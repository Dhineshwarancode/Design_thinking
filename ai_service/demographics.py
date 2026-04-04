"""
Demographics Analyzer - Production-grade Age and Gender Estimation
Multi-frame voting system for stable, accurate predictions.
Uses DeepFace when face visible, with confidence gating for miscellaneous classification.
"""

import numpy as np
import cv2
from collections import defaultdict
import warnings
warnings.filterwarnings('ignore')

# Try to import DeepFace
try:
    from deepface import DeepFace
    DEEPFACE_AVAILABLE = True
except ImportError:
    DEEPFACE_AVAILABLE = False
    print("⚠️ DeepFace not available, using simplified demographics")


class DemographicsAnalyzer:
    """
    Analyze demographics (age, gender) with multi-frame voting.
    Accumulates predictions per track and uses confidence-weighted majority vote.
    """

    # Face analysis backends in priority order
    FACE_BACKENDS = ['retinaface', 'opencv']

    def __init__(self, use_deepface: bool = True):
        self.use_deepface = use_deepface and DEEPFACE_AVAILABLE
        self.analysis_interval = 8   # Analyze every N frames per track
        self.frame_count = defaultdict(int)
        self.min_crop_size = 64  # Minimum pixel size for reliable analysis

        # --- Multi-frame voting accumulators ---
        # {track_id: {'gender_votes': {'Male': [conf1, conf2,...], 'Female': [...]}, 
        #             'age_votes': [age1, age2, ...], 'committed': dict or None}}
        self.vote_accumulators = defaultdict(lambda: {
            'gender_votes': defaultdict(list),
            'age_votes': [],
            'committed': None,
            'face_detected_count': 0,
            'face_analysis_attempts': 0
        })

        self.min_votes_to_commit = 3  # Minimum observations before committing

        # Age group mapping
        self.age_groups = {
            (0, 12): '0-12',
            (13, 18): '13-18',
            (19, 25): '19-25',
            (26, 35): '26-35',
            (36, 50): '36-50',
            (51, 100): '50+'
        }

    def analyze_batch(self, frame: np.ndarray, track_ids: list, bboxes: dict = None) -> dict:
        """
        Analyze demographics for batch of tracked people.
        Returns dict mapping track_id to demographics + face detection status.
        """
        results = {}

        for track_id in track_ids:
            self.frame_count[track_id] += 1

            # If committed prediction exists and not time to re-check, use it
            accum = self.vote_accumulators[track_id]
            if accum['committed'] is not None:
                if self.frame_count[track_id] % (self.analysis_interval * 3) != 0:
                    results[track_id] = accum['committed']
                    continue

            # Skip analysis on non-interval frames (use last result)
            if self.frame_count[track_id] % self.analysis_interval != 0:
                if accum['committed']:
                    results[track_id] = accum['committed']
                else:
                    results[track_id] = self._get_current_vote(track_id)
                continue

            # Analyze this track
            if bboxes and track_id in bboxes:
                demographics = self._analyze_single(frame, bboxes[track_id], track_id)
            else:
                demographics = self._get_current_vote(track_id)

            results[track_id] = demographics

        return results

    def _analyze_single(self, frame: np.ndarray, bbox: list, track_id: int) -> dict:
        """Analyze a single person and accumulate vote."""
        x1, y1, x2, y2 = bbox
        h, w = frame.shape[:2]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)

        if x2 <= x1 or y2 <= y1:
            return self._get_current_vote(track_id)

        person_crop = frame[y1:y2, x1:x2]
        if person_crop.size == 0:
            return self._get_current_vote(track_id)

        accum = self.vote_accumulators[track_id]
        accum['face_analysis_attempts'] += 1

        # Try DeepFace analysis
        if self.use_deepface:
            result = self._analyze_with_deepface(person_crop, track_id)
            if result is not None:
                return result

        # Analysis failed (no face detected)
        return self._get_current_vote(track_id)

    def _analyze_with_deepface(self, crop: np.ndarray, track_id: int) -> dict:
        """Analyze crop with DeepFace, accumulate vote, return committed if ready."""
        ch, cw = crop.shape[:2]

        # Upscale if too small
        if ch < self.min_crop_size or cw < self.min_crop_size:
            scale = max(self.min_crop_size / ch, self.min_crop_size / cw)
            crop = cv2.resize(crop, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

        # Try each backend in priority order
        for backend in self.FACE_BACKENDS:
            try:
                analysis = DeepFace.analyze(
                    crop,
                    actions=['age', 'gender'],
                    enforce_detection=True,
                    detector_backend=backend,
                    silent=True
                )

                if isinstance(analysis, list):
                    analysis = analysis[0]

                age = analysis.get('age', 25)
                gender_scores = analysis.get('gender', {})

                # Extract gender with confidence
                if isinstance(gender_scores, dict):
                    man_score = gender_scores.get('Man', 0)
                    woman_score = gender_scores.get('Woman', 0)
                    if man_score >= woman_score:
                        raw_gender = 'Male'
                        confidence = man_score / 100.0
                    else:
                        raw_gender = 'Female'
                        confidence = woman_score / 100.0
                else:
                    dominant = analysis.get('dominant_gender', 'Unknown')
                    raw_gender = 'Male' if dominant.lower() in ['man', 'male'] else \
                                 'Female' if dominant.lower() in ['woman', 'female'] else 'Unknown'
                    confidence = 0.5

                # Apply age-based label
                if raw_gender == 'Male':
                    gender = 'Boy' if age < 18 else 'Male'
                elif raw_gender == 'Female':
                    gender = 'Girl' if age < 18 else 'Female'
                else:
                    gender = 'Unknown'

                # Accumulate vote
                accum = self.vote_accumulators[track_id]
                accum['face_detected_count'] += 1
                base_gender = 'Male' if gender in ['Male', 'Boy'] else \
                              'Female' if gender in ['Female', 'Girl'] else 'Unknown'
                accum['gender_votes'][base_gender].append(confidence)
                accum['age_votes'].append(age)

                # Check if ready to commit
                total_votes = sum(len(v) for v in accum['gender_votes'].values())
                if total_votes >= self.min_votes_to_commit and accum['committed'] is None:
                    self._commit_vote(track_id)

                return accum['committed'] if accum['committed'] else self._get_current_vote(track_id)

            except Exception:
                continue  # Try next backend

        return None  # All backends failed (no face detected)

    def _commit_vote(self, track_id: int):
        """Commit the majority vote as final prediction for this track."""
        accum = self.vote_accumulators[track_id]

        # Gender: confidence-weighted majority vote
        best_gender = 'Unknown'
        best_score = 0
        for gender, confs in accum['gender_votes'].items():
            if gender == 'Unknown':
                continue
            weighted_score = sum(confs)  # Sum of confidences = weighted vote count
            if weighted_score > best_score:
                best_score = weighted_score
                best_gender = gender

        # Age: weighted median
        if accum['age_votes']:
            avg_age = int(np.median(accum['age_votes']))
        else:
            avg_age = 25

        # Apply child labels
        if best_gender == 'Male':
            display_gender = 'Boy' if avg_age < 18 else 'Male'
        elif best_gender == 'Female':
            display_gender = 'Girl' if avg_age < 18 else 'Female'
        else:
            display_gender = 'Unknown'

        total_votes = sum(len(v) for v in accum['gender_votes'].values())
        avg_conf = best_score / total_votes if total_votes > 0 else 0

        accum['committed'] = {
            'gender': display_gender,
            'age': avg_age,
            'age_group': self._age_to_group(avg_age),
            'confidence': round(avg_conf, 3),
            'face_detected': True,
            'vote_count': total_votes
        }

    def _get_current_vote(self, track_id: int) -> dict:
        """Get current best-guess from accumulated votes (before commit threshold)."""
        accum = self.vote_accumulators[track_id]

        if accum['committed']:
            return accum['committed']

        # Partial vote result
        best_gender = 'Unknown'
        best_score = 0
        for gender, confs in accum['gender_votes'].items():
            if gender == 'Unknown':
                continue
            score = sum(confs)
            if score > best_score:
                best_score = score
                best_gender = gender

        total_votes = sum(len(v) for v in accum['gender_votes'].values())

        if total_votes == 0:
            return self._get_default_demographics()

        avg_age = int(np.median(accum['age_votes'])) if accum['age_votes'] else 25
        avg_conf = best_score / total_votes if total_votes > 0 else 0

        if best_gender == 'Male':
            display = 'Boy' if avg_age < 18 else 'Male'
        elif best_gender == 'Female':
            display = 'Girl' if avg_age < 18 else 'Female'
        else:
            display = 'Unknown'

        return {
            'gender': display,
            'age': avg_age,
            'age_group': self._age_to_group(avg_age),
            'confidence': round(avg_conf, 3),
            'face_detected': accum['face_detected_count'] > 0,
            'vote_count': total_votes
        }

    def get_face_detection_status(self, track_id: int) -> dict:
        """Return face detection info for misc handler."""
        accum = self.vote_accumulators[track_id]
        return {
            'face_detected': accum['face_detected_count'] > 0,
            'confidence': self._get_current_vote(track_id).get('confidence', 0.0),
            'attempts': accum['face_analysis_attempts']
        }

    def _age_to_group(self, age: int) -> str:
        for (min_age, max_age), group in self.age_groups.items():
            if min_age <= age <= max_age:
                return group
        return '26-35'

    def _get_default_demographics(self) -> dict:
        return {
            'gender': 'Unknown',
            'age': 0,
            'age_group': 'Unknown',
            'confidence': 0.0,
            'face_detected': False,
            'vote_count': 0
        }

    def get_cached_demographics(self, track_id: int) -> dict:
        return self._get_current_vote(track_id)

    def clear_cache(self):
        self.vote_accumulators.clear()
        self.frame_count.clear()


class BodyBasedEstimator:
    """
    Estimate demographics from body features when face is not visible.
    Uses body proportions analysis.
    """

    def __init__(self):
        self.height_ratios = {
            'child': (0.0, 0.6),
            'teen': (0.6, 0.85),
            'adult': (0.85, 1.0),
            'elderly': (0.8, 0.95)
        }

    def estimate_from_body(self, bbox: list, frame_height: int) -> dict:
        x1, y1, x2, y2 = bbox
        person_height = y2 - y1
        person_width = x2 - x1
        height_ratio = person_height / max(frame_height, 1)
        aspect_ratio = person_height / max(person_width, 1)

        if height_ratio < 0.3:
            age_group = '0-12' if aspect_ratio < 2.0 else '26-35'
        elif height_ratio < 0.5:
            age_group = '13-18' if aspect_ratio < 2.5 else '26-35'
        else:
            age_group = '26-35'

        return {
            'age_group': age_group,
            'gender': 'Unknown',
            'confidence': 0.3,
            'face_detected': False
        }
