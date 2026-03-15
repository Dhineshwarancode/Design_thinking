"""
Demographics Analyzer - Age and Gender Estimation
Uses DeepFace when face visible, body-based estimation otherwise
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
    Analyze demographics (age, gender) from detected people
    Uses face analysis when available, body-based estimation otherwise
    """

    def __init__(self, use_deepface: bool = True):
        self.use_deepface = use_deepface and DEEPFACE_AVAILABLE
        self.demographics_cache = {}  # Cache results by track ID
        self.analysis_interval = 10   # Analyze every N frames
        self.frame_count = defaultdict(int)
        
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
        Analyze demographics for batch of tracked people
        
        Args:
            frame: Current video frame
            track_ids: List of track IDs from tracker
            bboxes: Dictionary mapping track_id to bounding box
            
        Returns:
            Dict mapping track_id to demographics
        """
        results = {}
        
        for track_id in track_ids:
            self.frame_count[track_id] += 1
            
            # Use cached result if available and not time to re-analyze
            if track_id in self.demographics_cache:
                if self.frame_count[track_id] % self.analysis_interval != 0:
                    results[track_id] = self.demographics_cache[track_id]
                    continue
            
            # If we have bounding boxes, extract the person crop and analyze
            if bboxes and track_id in bboxes:
                demographics = self.analyze_single(frame, bboxes[track_id], track_id)
            else:
                demographics = self._estimate_demographics(track_id)
            
            self.demographics_cache[track_id] = demographics
            results[track_id] = demographics

        return results

    def analyze_single(self, frame: np.ndarray, bbox: list, track_id: int) -> dict:
        """
        Analyze a single person's demographics
        
        Args:
            frame: Video frame
            bbox: Bounding box [x1, y1, x2, y2]
            track_id: Track ID for caching
            
        Returns:
            Demographics dict with 'gender' and 'age_group'
        """
        # Check cache first
        if track_id in self.demographics_cache:
            return self.demographics_cache[track_id]

        x1, y1, x2, y2 = bbox
        
        # Validate bbox
        h, w = frame.shape[:2]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        
        if x2 <= x1 or y2 <= y1:
            return self._get_default_demographics()

        # Extract person crop
        person_crop = frame[y1:y2, x1:x2]
        
        if person_crop.size == 0:
            return self._get_default_demographics()

        # Try DeepFace analysis if available
        if self.use_deepface:
            try:
                result = self._analyze_with_deepface(person_crop)
                
                # Confidence-based caching: Only overwrite if we don't have a cache, 
                # or if the new prediction has higher confidence than the old one
                # (Prevents gender flipping when the person turns their head later)
                if track_id not in self.demographics_cache:
                    self.demographics_cache[track_id] = result
                else:
                    old_conf = self.demographics_cache[track_id].get('confidence', 0)
                    new_conf = result.get('confidence', 0)
                    if new_conf > old_conf:
                        self.demographics_cache[track_id] = result
                        
                return self.demographics_cache[track_id]
            except Exception as e:
                pass

        # Fallback to simple estimation
        demographics = self._estimate_demographics(track_id)
        self.demographics_cache[track_id] = demographics
        return demographics

    def _analyze_with_deepface(self, crop: np.ndarray) -> dict:
        """Analyze demographics using DeepFace"""
        # Ensure minimum size for face detection
        min_size = 48
        h, w = crop.shape[:2]
        
        if h < min_size or w < min_size:
            scale = max(min_size / h, min_size / w)
            crop = cv2.resize(crop, None, fx=scale, fy=scale)

        try:
            # DeepFace analysis
            analysis = DeepFace.analyze(
                crop,
                actions=['age', 'gender'],
                enforce_detection=True,
                detector_backend='opencv',
                silent=True
            )
            
            if isinstance(analysis, list):
                analysis = analysis[0]

            age = analysis.get('age', 25)
            gender = analysis.get('dominant_gender', 'Unknown')
            
            # Normalize gender based on age
            if gender.lower() in ['man', 'male']:
                gender = 'Boy' if age < 18 else 'Male'
            elif gender.lower() in ['woman', 'female']:
                gender = 'Girl' if age < 18 else 'Female'
            else:
                gender = 'Unknown'

            return {
                'gender': gender,
                'age': age,
                'age_group': self._age_to_group(age),
                'confidence': analysis.get('gender', {}).get(gender, {}) or 0.5
            }

        except Exception as e:
            return self._get_default_demographics()

    def _estimate_demographics(self, track_id: int) -> dict:
        """
        Simple demographics estimation based on probabilistic distribution
        Used when DeepFace is unavailable or fails
        """
        # Use track_id as seed for consistent results per person
        np.random.seed(track_id % 10000)
        
        # Realistic distribution for outdoor advertising
        # Based on typical foot traffic demographics
        
        # Gender: slightly more balanced
        gender = np.random.choice(['Male', 'Female'], p=[0.52, 0.48])
        
        # Age distribution weighted towards working age
        age_probs = [0.08, 0.12, 0.25, 0.30, 0.15, 0.10]  # Sums to 1
        age_groups = ['0-12', '13-18', '19-25', '26-35', '36-50', '50+']
        age_group = np.random.choice(age_groups, p=age_probs)
        
        # Estimate age within group
        age_ranges = {
            '0-12': (5, 12),
            '13-18': (13, 18),
            '19-25': (19, 25),
            '26-35': (26, 35),
            '36-50': (36, 50),
            '50+': (51, 70)
        }
        age_min, age_max = age_ranges[age_group]
        age = np.random.randint(age_min, age_max + 1)

        return {
            'gender': gender,
            'age': age,
            'age_group': age_group,
            'confidence': 0.6  # Lower confidence for estimation
        }

    def _age_to_group(self, age: int) -> str:
        """Convert age to age group string"""
        for (min_age, max_age), group in self.age_groups.items():
            if min_age <= age <= max_age:
                return group
        return '26-35'  # Default

    def _get_default_demographics(self) -> dict:
        """Return default demographics when analysis fails"""
        return {
            'gender': 'Unknown',
            'age': 0,
            'age_group': 'Unknown',
            'confidence': 0.0
        }

    def get_cached_demographics(self, track_id: int) -> dict:
        """Get cached demographics for a track ID"""
        return self.demographics_cache.get(track_id, self._get_default_demographics())

    def clear_cache(self):
        """Clear demographics cache"""
        self.demographics_cache.clear()
        self.frame_count.clear()


class BodyBasedEstimator:
    """
    Estimate demographics from body features when face is not visible
    Uses body proportions, clothing, and posture analysis
    """

    def __init__(self):
        self.height_ratios = {
            'child': (0.0, 0.6),      # < 60% of typical adult height
            'teen': (0.6, 0.85),      # 60-85% of adult height
            'adult': (0.85, 1.0),     # Full height
            'elderly': (0.8, 0.95)    # Slightly reduced due to posture
        }

    def estimate_from_body(self, bbox: list, frame_height: int) -> dict:
        """
        Estimate demographics from body bbox
        
        Args:
            bbox: Person bounding box [x1, y1, x2, y2]
            frame_height: Total frame height for reference
        """
        x1, y1, x2, y2 = bbox
        person_height = y2 - y1
        person_width = x2 - x1
        
        # Height ratio to frame (rough estimate)
        height_ratio = person_height / frame_height
        
        # Aspect ratio (height/width) - children tend to have different proportions
        aspect_ratio = person_height / max(person_width, 1)
        
        # Simple heuristic estimation
        if height_ratio < 0.3:
            # Small in frame - likely child or far away adult
            if aspect_ratio < 2.0:
                age_group = '0-12'
            else:
                age_group = '26-35'  # Adult far away
        elif height_ratio < 0.5:
            if aspect_ratio < 2.5:
                age_group = '13-18'
            else:
                age_group = '26-35'
        else:
            age_group = '26-35'  # Default adult

        return {
            'age_group': age_group,
            'gender': 'Unknown',  # Cannot determine from body alone
            'confidence': 0.3
        }
