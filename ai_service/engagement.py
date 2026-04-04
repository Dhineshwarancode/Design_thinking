"""
Engagement Classifier - Multi-signal engagement scoring
Combines dwell time, head pose estimation, and proximity for accurate billboard engagement.
"""

import numpy as np
import cv2

# Optional MediaPipe for head pose
try:
    import mediapipe as mp
    MP_AVAILABLE = True
except ImportError:
    MP_AVAILABLE = False

# Reusable MediaPipe face mesh singleton
_face_mesh = None


def _get_face_mesh():
    global _face_mesh
    if _face_mesh is None and MP_AVAILABLE:
        _face_mesh = mp.solutions.face_mesh.FaceMesh(
            static_image_mode=True,
            max_num_faces=1,
            refine_landmarks=False,
            min_detection_confidence=0.5
        )
    return _face_mesh


class EngagementClassifier:
    """
    Classify viewer engagement using multiple signals:
    1. Dwell time (how long person is in frame)
    2. Head pose / gaze direction (is person looking at billboard)
    3. Proximity (size of bbox as proxy for distance to billboard)
    """

    def __init__(self, fps: float = 30.0):
        self.fps = fps
        self.use_head_pose = MP_AVAILABLE

        # Per-track gaze data: {track_id: {'facing_frames': int, 'total_analyzed': int}}
        self.gaze_data = {}

        # Engagement score weights
        self.w_dwell = 0.50
        self.w_gaze = 0.30
        self.w_proximity = 0.20

        # If no head pose available, redistribute weight to dwell
        if not self.use_head_pose:
            self.w_dwell = 0.70
            self.w_gaze = 0.0
            self.w_proximity = 0.30

    def set_fps(self, fps: float):
        self.fps = fps if fps > 0 else 30.0

    def analyze_head_pose(self, frame: np.ndarray, bbox: list, track_id: int) -> dict:
        """
        Estimate head pose from face within a bounding box crop.
        
        Returns:
            dict with 'facing_billboard' (bool), 'yaw' (degrees), 'pitch' (degrees)
        """
        if not self.use_head_pose:
            return {'facing_billboard': None, 'yaw': None, 'pitch': None}

        x1, y1, x2, y2 = bbox
        h, w = frame.shape[:2]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)

        if x2 <= x1 or y2 <= y1:
            return {'facing_billboard': None, 'yaw': None, 'pitch': None}

        # Focus on upper body / head region (top 40% of bbox)
        head_y2 = y1 + int((y2 - y1) * 0.4)
        head_crop = frame[y1:head_y2, x1:x2]

        if head_crop.size == 0 or head_crop.shape[0] < 20 or head_crop.shape[1] < 20:
            return {'facing_billboard': None, 'yaw': None, 'pitch': None}

        try:
            face_mesh = _get_face_mesh()
            if face_mesh is None:
                return {'facing_billboard': None, 'yaw': None, 'pitch': None}

            rgb_crop = cv2.cvtColor(head_crop, cv2.COLOR_BGR2RGB)
            results = face_mesh.process(rgb_crop)

            if not results.multi_face_landmarks:
                return {'facing_billboard': False, 'yaw': None, 'pitch': None}

            landmarks = results.multi_face_landmarks[0]
            ih, iw = head_crop.shape[:2]

            # Key landmarks for head pose estimation
            # Nose tip (1), chin (152), left eye outer (33), right eye outer (263),
            # left mouth (61), right mouth (291)
            nose = landmarks.landmark[1]
            left_eye = landmarks.landmark[33]
            right_eye = landmarks.landmark[263]

            # Estimate yaw from eye positions
            eye_center_x = (left_eye.x + right_eye.x) / 2.0
            nose_x = nose.x

            # Yaw: if nose is significantly left/right of eye center
            yaw = (nose_x - eye_center_x) * 180.0  # Rough degrees

            # Pitch: nose tip y relative to eye center y
            eye_center_y = (left_eye.y + right_eye.y) / 2.0
            pitch = (nose.y - eye_center_y) * 180.0

            # "Facing billboard" = roughly looking towards camera
            facing = abs(yaw) < 30.0 and abs(pitch) < 25.0

            # Update gaze tracking data
            if track_id not in self.gaze_data:
                self.gaze_data[track_id] = {'facing_frames': 0, 'total_analyzed': 0}

            self.gaze_data[track_id]['total_analyzed'] += 1
            if facing:
                self.gaze_data[track_id]['facing_frames'] += 1

            return {
                'facing_billboard': facing,
                'yaw': round(yaw, 1),
                'pitch': round(pitch, 1)
            }

        except Exception:
            return {'facing_billboard': None, 'yaw': None, 'pitch': None}

    def get_gaze_ratio(self, track_id: int) -> float:
        """Get the fraction of frames where person was facing the billboard."""
        data = self.gaze_data.get(track_id, {})
        total = data.get('total_analyzed', 0)
        if total == 0:
            return 0.5  # Neutral default when no gaze data
        return data.get('facing_frames', 0) / total

    def classify(self, track_data: dict, frame_height: int = 1080) -> dict:
        """
        Classify engagement with multi-signal scoring.

        Args:
            track_data: dict with 'track_id', 'total_frames', and optionally 'avg_bbox_height'
            frame_height: Video frame height for proximity calculation
        """
        track_id = track_data.get('track_id', 0)
        total_frames = track_data.get('total_frames', 0)
        dwell_time = total_frames / self.fps if self.fps > 0 else 0

        # --- Signal 1: Dwell factor (logistic curve, 0-1) ---
        # Saturates around 15s for a score of ~0.95
        dwell_factor = min(1.0, np.log1p(dwell_time) / np.log1p(15.0))

        # --- Signal 2: Gaze factor (0-1) ---
        gaze_factor = self.get_gaze_ratio(track_id)

        # --- Signal 3: Proximity factor (0-1) ---
        # Larger bbox = closer to billboard = higher engagement potential
        avg_bbox_height = track_data.get('avg_bbox_height', 0)
        if avg_bbox_height > 0 and frame_height > 0:
            proximity_factor = min(1.0, avg_bbox_height / (frame_height * 0.5))
        else:
            proximity_factor = 0.5  # Neutral

        # --- Composite Score ---
        score = (
            self.w_dwell * dwell_factor +
            self.w_gaze * gaze_factor +
            self.w_proximity * proximity_factor
        )

        # --- Classification ---
        # STRICT RULE: Must be visible > 2.0 seconds AND must have looked at billboard
        if dwell_time <= 2.0:
            classification = 'No Interaction'
        elif gaze_factor == 0 and self.use_head_pose:
            # If head pose is active and they NEVER looked at the billboard, they aren't engaged
            classification = 'Glance' if score > 0.15 else 'No Interaction'
        elif score < 0.25:
            classification = 'Glance'
        elif score < 0.40:
            classification = 'Viewed'
        elif score < 0.65:
            classification = 'Engaged'
        else:
            classification = 'Highly Engaged'

        return {
            'track_id': track_id,
            'dwell_time': round(dwell_time, 2),
            'dwell_frames': total_frames,
            'classification': classification,
            'is_engaged': classification in ['Engaged', 'Highly Engaged'],
            'engagement_score': round(score, 4),
            'signals': {
                'dwell_factor': round(dwell_factor, 3),
                'gaze_factor': round(gaze_factor, 3),
                'proximity_factor': round(proximity_factor, 3)
            }
        }

    def classify_all(self, all_tracks: dict, frame_height: int = 1080) -> dict:
        """Classify engagement for all tracks."""
        return {
            tid: self.classify(data, frame_height)
            for tid, data in all_tracks.items()
        }

    def reset(self):
        """Reset gaze data between videos."""
        self.gaze_data.clear()
