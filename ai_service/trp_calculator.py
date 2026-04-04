"""
TRP (Television Rating Point) Calculator for Billboard Analytics
Computes a weighted TRP score from engagement, dwell time, repeat viewers, and crowd density.
"""

import numpy as np


class TRPCalculator:
    """
    Calculates a billboard TRP score on a 0–100 scale.

    Formula:
        TRP = w1×EngagementRate + w2×NormalizedDwellTime + w3×RepeatViewerRatio + w4×PeakDensityScore

    Default weights: engagement=0.35, dwell=0.25, repeat=0.20, density=0.20
    """

    def __init__(
        self,
        w_engagement: float = 0.35,
        w_dwell: float = 0.25,
        w_repeat: float = 0.20,
        w_density: float = 0.20,
        max_dwell_seconds: float = 30.0,
        max_expected_crowd: int = 100
    ):
        self.w_engagement = w_engagement
        self.w_dwell = w_dwell
        self.w_repeat = w_repeat
        self.w_density = w_density
        self.max_dwell_seconds = max_dwell_seconds
        self.max_expected_crowd = max_expected_crowd

    def calculate(
        self,
        total_footfall: int,
        engaged_people: int,
        avg_dwell_time: float,
        repeat_viewers: int,
        unique_viewers: int,
        peak_crowd_count: int
    ) -> dict:
        """
        Calculate the TRP score and component breakdown.

        Args:
            total_footfall: Total unique people detected
            engaged_people: Number classified as Engaged or Highly Engaged
            avg_dwell_time: Average dwell time in seconds
            repeat_viewers: Number of viewers seen multiple times
            unique_viewers: Total unique viewers (usually == total_footfall)
            peak_crowd_count: Maximum simultaneous people in a single frame

        Returns:
            dict with 'trp_score' and 'breakdown'
        """
        # --- Component 1: Engagement Rate (0-100) ---
        if total_footfall > 0:
            engagement_rate = (engaged_people / total_footfall) * 100
        else:
            engagement_rate = 0.0
        engagement_component = self.w_engagement * min(engagement_rate, 100.0)

        # --- Component 2: Normalized Dwell Time (0-100) ---
        normalized_dwell = min(avg_dwell_time / self.max_dwell_seconds, 1.0) * 100
        dwell_component = self.w_dwell * normalized_dwell

        # --- Component 3: Repeat Viewer Ratio (0-100) ---
        if unique_viewers > 0:
            repeat_ratio = (repeat_viewers / unique_viewers) * 100
        else:
            repeat_ratio = 0.0
        repeat_component = self.w_repeat * min(repeat_ratio, 100.0)

        # --- Component 4: Peak Density Score (0-100) ---
        density_score = min(peak_crowd_count / max(self.max_expected_crowd, 1), 1.0) * 100
        density_component = self.w_density * density_score

        # --- Final TRP ---
        trp_score = engagement_component + dwell_component + repeat_component + density_component
        trp_score = round(min(trp_score, 100.0), 2)

        return {
            'trp_score': trp_score,
            'breakdown': {
                'engagement_component': round(engagement_component, 2),
                'dwell_component': round(dwell_component, 2),
                'repeat_component': round(repeat_component, 2),
                'density_component': round(density_component, 2)
            },
            'raw_metrics': {
                'engagement_rate': round(engagement_rate, 2),
                'normalized_dwell': round(normalized_dwell, 2),
                'repeat_ratio': round(repeat_ratio, 2),
                'density_score': round(density_score, 2)
            }
        }

    def calculate_from_summary(self, summary: dict, tracker_data: dict = None) -> dict:
        """
        Convenience method that extracts values from a summary dict.

        Args:
            summary: Analytics summary dict
            tracker_data: Optional tracker data for repeat viewer detection
        """
        total_footfall = summary.get('totalPeople', 0)
        engaged_people = summary.get('engagedPeople', 0)
        avg_dwell_time = summary.get('avgDwellTime', 0.0)
        peak_crowd_count = summary.get('peakCrowdDensity', 0)

        # Estimate repeat viewers from tracker data
        repeat_viewers = 0
        unique_viewers = total_footfall
        if tracker_data:
            repeat_viewers = self._count_repeat_viewers(tracker_data)

        return self.calculate(
            total_footfall=total_footfall,
            engaged_people=engaged_people,
            avg_dwell_time=avg_dwell_time,
            repeat_viewers=repeat_viewers,
            unique_viewers=unique_viewers,
            peak_crowd_count=peak_crowd_count
        )

    def _count_repeat_viewers(self, tracker_data: dict) -> int:
        """
        Estimate repeat viewers from tracker data.
        A 'repeat viewer' is someone whose track spans multiple disjoint intervals
        (disappeared and reappeared), indicating they passed by more than once.
        """
        repeat_count = 0
        for track_id, data in tracker_data.items():
            history = data.get('frame_history', [])
            if len(history) < 4:
                continue

            # Check for gaps in frame history (person left and came back)
            gaps = 0
            for i in range(1, len(history)):
                # If gap between consecutive tracked frames is > 60 frames (~2s at 30fps)
                if history[i] - history[i - 1] > 60:
                    gaps += 1

            if gaps >= 1:
                repeat_count += 1

        return repeat_count
