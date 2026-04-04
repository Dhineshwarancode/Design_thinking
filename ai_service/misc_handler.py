"""
Miscellaneous Detection Handler
Classifies detections as 'miscellaneous' when reliable demographics cannot be determined.
Misc detections are counted in footfall but excluded from gender/age/engagement stats.
"""

import numpy as np


class MiscellaneousHandler:
    """
    Evaluates each tracked detection and classifies it as Miscellaneous or Analyzable.
    
    Miscellaneous conditions:
    - No face detected in crop
    - Detection confidence too low
    - Bounding box area too small for reliable demographics
    - Heavy occlusion (high overlap with other detections)
    - Seen for too few frames (transient flash)
    - Back-facing / side-view only
    """

    def __init__(
        self,
        min_confidence: float = 0.35,
        min_bbox_area: int = 2000,
        min_frames_for_analysis: int = 3,
        occlusion_overlap_threshold: float = 0.50,
        min_face_confidence: float = 0.60
    ):
        self.min_confidence = min_confidence
        self.min_bbox_area = min_bbox_area
        self.min_frames_for_analysis = min_frames_for_analysis
        self.occlusion_overlap_threshold = occlusion_overlap_threshold
        self.min_face_confidence = min_face_confidence

        # Per-track misc classification cache
        self.track_classifications = {}  # track_id -> {'is_misc': bool, 'reasons': []}

    def classify(
        self,
        track_id: int,
        detection_confidence: float,
        bbox: list,
        total_frames_seen: int,
        face_detected: bool,
        face_confidence: float = 0.0,
        all_bboxes: list = None
    ) -> dict:
        """
        Classify a single tracked person as misc or analyzable.

        Args:
            track_id: Unique track ID
            detection_confidence: YOLO detection confidence
            bbox: [x1, y1, x2, y2]
            total_frames_seen: How many frames this track has been observed
            face_detected: Whether DeepFace found a face
            face_confidence: DeepFace gender/age confidence
            all_bboxes: List of all current bboxes for occlusion calculation

        Returns:
            dict with 'is_misc', 'reasons', 'count_in_footfall', 'count_in_demographics'
        """
        reasons = []

        # --- Check 1: Detection confidence ---
        if detection_confidence < self.min_confidence:
            reasons.append("low_confidence")

        # --- Check 2: Bounding box area ---
        x1, y1, x2, y2 = bbox
        area = (x2 - x1) * (y2 - y1)
        if area < self.min_bbox_area:
            reasons.append("too_small")

        # --- Check 3: Face not detected ---
        if not face_detected:
            reasons.append("no_face")

        # --- Check 4: Low face confidence (even if face found) ---
        if face_detected and face_confidence < self.min_face_confidence:
            reasons.append("low_face_confidence")

        # --- Check 5: Too few frames seen ---
        if total_frames_seen < self.min_frames_for_analysis:
            reasons.append("transient")

        # --- Check 6: Occlusion ---
        if all_bboxes and len(all_bboxes) > 1:
            occlusion_ratio = self._calculate_occlusion(bbox, all_bboxes)
            if occlusion_ratio > self.occlusion_overlap_threshold:
                reasons.append("occluded")

        is_misc = len(reasons) > 0

        result = {
            'is_misc': is_misc,
            'reasons': reasons,
            'count_in_footfall': True,        # Always count in footfall
            'count_in_demographics': not is_misc  # Only if NOT misc
        }

        self.track_classifications[track_id] = result
        return result

    def classify_batch(
        self,
        tracked_ids: list,
        detections_map: dict,
        tracker_data: dict,
        face_results: dict,
        all_current_bboxes: list
    ) -> dict:
        """
        Classify a batch of tracked people.

        Args:
            tracked_ids: List of active track IDs
            detections_map: {track_id: {'confidence': float, 'bbox': [...]}}
            tracker_data: {track_id: {'total_frames': int, ...}}
            face_results: {track_id: {'face_detected': bool, 'confidence': float}}
            all_current_bboxes: List of all bbox lists for occlusion check

        Returns:
            dict: {track_id: classification_result}
        """
        results = {}
        for tid in tracked_ids:
            det = detections_map.get(tid, {})
            track = tracker_data.get(tid, {})
            face = face_results.get(tid, {'face_detected': False, 'confidence': 0.0})

            results[tid] = self.classify(
                track_id=tid,
                detection_confidence=det.get('confidence', 0.0),
                bbox=det.get('bbox', [0, 0, 0, 0]),
                total_frames_seen=track.get('total_frames', 0),
                face_detected=face.get('face_detected', False),
                face_confidence=face.get('confidence', 0.0),
                all_bboxes=all_current_bboxes
            )

        return results

    def _calculate_occlusion(self, bbox: list, all_bboxes: list) -> float:
        """
        Calculate occlusion ratio for a bbox against all other bboxes.
        Returns max overlap ratio with any single other bbox.
        """
        x1, y1, x2, y2 = bbox
        own_area = max((x2 - x1) * (y2 - y1), 1)
        max_overlap = 0.0

        for other_bbox in all_bboxes:
            ox1, oy1, ox2, oy2 = other_bbox
            if ox1 == x1 and oy1 == y1 and ox2 == x2 and oy2 == y2:
                continue  # Skip self

            # Calculate intersection
            ix1 = max(x1, ox1)
            iy1 = max(y1, oy1)
            ix2 = min(x2, ox2)
            iy2 = min(y2, oy2)

            if ix2 > ix1 and iy2 > iy1:
                intersection = (ix2 - ix1) * (iy2 - iy1)
                overlap_ratio = intersection / own_area
                max_overlap = max(max_overlap, overlap_ratio)

        return max_overlap

    def get_misc_summary(self) -> dict:
        """
        Get summary of all miscellaneous classifications.

        Returns:
            dict with misc_count, analyzable_count, reasons breakdown
        """
        misc_tracks = {
            tid: c for tid, c in self.track_classifications.items()
            if c['is_misc']
        }

        # Aggregate reasons
        reason_counts = {}
        for c in misc_tracks.values():
            for reason in c['reasons']:
                reason_counts[reason] = reason_counts.get(reason, 0) + 1

        return {
            'miscellaneous_count': len(misc_tracks),
            'analyzable_count': len(self.track_classifications) - len(misc_tracks),
            'total_count': len(self.track_classifications),
            'reasons': reason_counts
        }

    def is_misc(self, track_id: int) -> bool:
        """Quick check if a track is classified as misc."""
        return self.track_classifications.get(track_id, {}).get('is_misc', False)

    def reset(self):
        """Reset all classifications."""
        self.track_classifications.clear()
