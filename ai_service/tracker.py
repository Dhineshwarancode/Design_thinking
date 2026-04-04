"""
Person Tracker - Production-grade multi-object tracking
ByteTrack-style two-stage matching with Kalman filter prediction
"""

import numpy as np
from collections import defaultdict, OrderedDict
from scipy.optimize import linear_sum_assignment

# Optional Kalman filter
try:
    from filterpy.kalman import KalmanFilter
    KALMAN_AVAILABLE = True
except ImportError:
    KALMAN_AVAILABLE = False
    print("⚠️ filterpy not available — Kalman prediction disabled")


def _bbox_to_z(bbox):
    """Convert [x1,y1,x2,y2] to [cx, cy, area, aspect_ratio]."""
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    cx = bbox[0] + w / 2.0
    cy = bbox[1] + h / 2.0
    area = w * h
    r = w / max(h, 1e-6)
    return np.array([cx, cy, area, r]).reshape((4, 1))


def _z_to_bbox(z):
    """Convert [cx, cy, area, aspect_ratio] back to [x1,y1,x2,y2]."""
    w = np.sqrt(max(z[2] * z[3], 1e-6))
    h = max(z[2] / max(w, 1e-6), 1e-6)
    return [
        int(z[0] - w / 2.0),
        int(z[1] - h / 2.0),
        int(z[0] + w / 2.0),
        int(z[1] + h / 2.0)
    ]


def _create_kalman_filter(bbox):
    """Create a Kalman filter for a bounding box track."""
    if not KALMAN_AVAILABLE:
        return None

    kf = KalmanFilter(dim_x=7, dim_z=4)
    # State: [cx, cy, area, ratio, vx, vy, va]
    kf.F = np.array([
        [1, 0, 0, 0, 1, 0, 0],
        [0, 1, 0, 0, 0, 1, 0],
        [0, 0, 1, 0, 0, 0, 1],
        [0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 0, 0, 1]
    ], dtype=float)

    kf.H = np.array([
        [1, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0]
    ], dtype=float)

    kf.R[2:, 2:] *= 10.0
    kf.P[4:, 4:] *= 1000.0
    kf.P *= 10.0
    kf.Q[-1, -1] *= 0.01
    kf.Q[4:, 4:] *= 0.01

    kf.x[:4] = _bbox_to_z(bbox)
    return kf


class PersonTracker:
    """
    Multi-object centroid tracker with unique ID assignment.
    Base class used by IoUTracker and ByteTracker.
    """

    def __init__(self, max_disappeared: int = 30, max_distance: float = 100):
        self.next_object_id = 0
        self.objects = OrderedDict()   # {id: centroid}
        self.bboxes = OrderedDict()    # {id: bbox}
        self.disappeared = OrderedDict()
        self.max_disappeared = max_disappeared
        self.max_distance = max_distance

        # Track history
        self.track_history = defaultdict(list)
        self.first_seen = {}
        self.last_seen = {}

        # Per-track metadata for misc handler / demographics
        self.confidence_history = defaultdict(list)
        self.bbox_history = defaultdict(list)

    def reset(self):
        self.next_object_id = 0
        self.objects = OrderedDict()
        self.bboxes = OrderedDict()
        self.disappeared = OrderedDict()
        self.track_history = defaultdict(list)
        self.first_seen = {}
        self.last_seen = {}
        self.confidence_history = defaultdict(list)
        self.bbox_history = defaultdict(list)

    def register(self, centroid, bbox, frame_num: int, confidence: float = 0.5):
        self.objects[self.next_object_id] = centroid
        self.bboxes[self.next_object_id] = bbox
        self.disappeared[self.next_object_id] = 0
        self.first_seen[self.next_object_id] = frame_num
        self.last_seen[self.next_object_id] = frame_num
        self.track_history[self.next_object_id].append(frame_num)
        self.confidence_history[self.next_object_id].append(confidence)
        self.bbox_history[self.next_object_id].append(bbox)
        self.next_object_id += 1

    def deregister(self, object_id):
        del self.objects[object_id]
        del self.bboxes[object_id]
        del self.disappeared[object_id]

    def update(self, detections: list, frame_num: int) -> list:
        if len(detections) == 0:
            for object_id in list(self.disappeared.keys()):
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)
            return list(self.objects.keys())

        input_centroids = np.zeros((len(detections), 2), dtype="int")
        input_bboxes = []
        input_confs = []

        for i, det in enumerate(detections):
            bbox = det['bbox']
            cX = int((bbox[0] + bbox[2]) / 2.0)
            cY = int((bbox[1] + bbox[3]) / 2.0)
            input_centroids[i] = (cX, cY)
            input_bboxes.append(bbox)
            input_confs.append(det.get('confidence', 0.5))

        if len(self.objects) == 0:
            for i in range(len(input_centroids)):
                self.register(input_centroids[i], input_bboxes[i], frame_num, input_confs[i])
        else:
            from scipy.spatial.distance import cdist
            object_ids = list(self.objects.keys())
            object_centroids = list(self.objects.values())
            D = cdist(np.array(object_centroids), input_centroids)
            rows, cols = linear_sum_assignment(D)

            used_rows = set()
            used_cols = set()

            for (row, col) in zip(rows, cols):
                if D[row, col] > self.max_distance:
                    continue
                object_id = object_ids[row]
                self.objects[object_id] = input_centroids[col]
                self.bboxes[object_id] = input_bboxes[col]
                self.disappeared[object_id] = 0
                self.last_seen[object_id] = frame_num
                self.track_history[object_id].append(frame_num)
                self.confidence_history[object_id].append(input_confs[col])
                self.bbox_history[object_id].append(input_bboxes[col])
                used_rows.add(row)
                used_cols.add(col)

            for row in set(range(len(object_centroids))) - used_rows:
                object_id = object_ids[row]
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)

            for col in set(range(len(input_centroids))) - used_cols:
                self.register(input_centroids[col], input_bboxes[col], frame_num, input_confs[col])

        return list(self.objects.keys())

    def get_bbox(self, object_id: int) -> list:
        return self.bboxes.get(object_id)

    def get_dwell_frames(self, object_id: int) -> int:
        return len(self.track_history.get(object_id, []))

    def get_avg_confidence(self, object_id: int) -> float:
        confs = self.confidence_history.get(object_id, [])
        return float(np.mean(confs)) if confs else 0.0

    def get_all_tracks(self) -> dict:
        all_tracks = {}
        for track_id in set(self.track_history.keys()):
            history = self.track_history[track_id]
            first = self.first_seen.get(track_id, history[0] if history else 0)
            last = self.last_seen.get(track_id, history[-1] if history else 0)
            all_tracks[track_id] = {
                'track_id': track_id,
                'first_frame': first,
                'last_frame': last,
                'total_frames': len(history),
                'frame_history': history,
                'avg_confidence': self.get_avg_confidence(track_id)
            }
        return all_tracks

    def get_active_count(self) -> int:
        return len(self.objects)


class IoUTracker(PersonTracker):
    """IoU-based tracker for crowded scenes."""

    def __init__(self, max_disappeared: int = 30, iou_threshold: float = 0.3):
        super().__init__(max_disappeared)
        self.iou_threshold = iou_threshold

    @staticmethod
    def _calculate_iou(box1: list, box2: list) -> float:
        x1 = max(box1[0], box2[0])
        y1 = max(box1[1], box2[1])
        x2 = min(box1[2], box2[2])
        y2 = min(box1[3], box2[3])
        intersection = max(0, x2 - x1) * max(0, y2 - y1)
        area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
        area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
        union = area1 + area2 - intersection
        return intersection / union if union > 0 else 0

    def update(self, detections: list, frame_num: int) -> list:
        if len(detections) == 0:
            for object_id in list(self.disappeared.keys()):
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)
            return list(self.objects.keys())

        input_bboxes = [det['bbox'] for det in detections]
        input_confs = [det.get('confidence', 0.5) for det in detections]
        input_centroids = []
        for bbox in input_bboxes:
            cX = int((bbox[0] + bbox[2]) / 2.0)
            cY = int((bbox[1] + bbox[3]) / 2.0)
            input_centroids.append((cX, cY))

        if len(self.objects) == 0:
            for i in range(len(input_bboxes)):
                self.register(input_centroids[i], input_bboxes[i], frame_num, input_confs[i])
            return list(self.objects.keys())

        object_ids = list(self.objects.keys())
        object_bboxes = list(self.bboxes.values())

        iou_matrix = np.zeros((len(object_bboxes), len(input_bboxes)))
        for i, obj_bbox in enumerate(object_bboxes):
            for j, det_bbox in enumerate(input_bboxes):
                iou_matrix[i, j] = self._calculate_iou(obj_bbox, det_bbox)

        cost_matrix = 1 - iou_matrix
        rows, cols = linear_sum_assignment(cost_matrix)

        used_rows = set()
        used_cols = set()

        for (row, col) in zip(rows, cols):
            if iou_matrix[row, col] < self.iou_threshold:
                continue
            object_id = object_ids[row]
            self.objects[object_id] = input_centroids[col]
            self.bboxes[object_id] = input_bboxes[col]
            self.disappeared[object_id] = 0
            self.last_seen[object_id] = frame_num
            self.track_history[object_id].append(frame_num)
            self.confidence_history[object_id].append(input_confs[col])
            self.bbox_history[object_id].append(input_bboxes[col])
            used_rows.add(row)
            used_cols.add(col)

        for row in set(range(len(object_bboxes))) - used_rows:
            object_id = object_ids[row]
            self.disappeared[object_id] += 1
            if self.disappeared[object_id] > self.max_disappeared:
                self.deregister(object_id)

        for col in set(range(len(input_bboxes))) - used_cols:
            self.register(input_centroids[col], input_bboxes[col], frame_num, input_confs[col])

        return list(self.objects.keys())


class ByteTracker(PersonTracker):
    """
    ByteTrack-style two-stage tracker with Kalman prediction.
    
    Stage 1: Match high-confidence detections to existing tracks via IoU
    Stage 2: Match remaining low-confidence detections to unmatched tracks
    
    Kalman filter predicts position during occlusion for better re-association.
    """

    def __init__(
        self,
        max_disappeared: int = 60,
        iou_threshold_high: float = 0.25,
        iou_threshold_low: float = 0.15,
        confidence_split: float = 0.50
    ):
        super().__init__(max_disappeared)
        self.iou_threshold_high = iou_threshold_high
        self.iou_threshold_low = iou_threshold_low
        self.confidence_split = confidence_split

        # Kalman filters per track
        self.kalman_filters = {}

    def reset(self):
        super().reset()
        self.kalman_filters = {}

    def register(self, centroid, bbox, frame_num: int, confidence: float = 0.5):
        tid = self.next_object_id
        super().register(centroid, bbox, frame_num, confidence)

        # Create Kalman filter for new track
        kf = _create_kalman_filter(bbox)
        if kf is not None:
            self.kalman_filters[tid] = kf

    def deregister(self, object_id):
        super().deregister(object_id)
        self.kalman_filters.pop(object_id, None)

    @staticmethod
    def _calculate_iou(box1, box2):
        x1 = max(box1[0], box2[0])
        y1 = max(box1[1], box2[1])
        x2 = min(box1[2], box2[2])
        y2 = min(box1[3], box2[3])
        intersection = max(0, x2 - x1) * max(0, y2 - y1)
        area1 = (box1[2] - box1[0]) * (box1[3] - box1[1])
        area2 = (box2[2] - box2[0]) * (box2[3] - box2[1])
        union = area1 + area2 - intersection
        return intersection / union if union > 0 else 0

    def _predict_kalman(self):
        """Predict next position for all tracked objects using Kalman filters."""
        for tid in list(self.kalman_filters.keys()):
            if tid not in self.objects:
                continue
            kf = self.kalman_filters[tid]
            try:
                kf.predict()
                predicted_bbox = _z_to_bbox(kf.x)
                # Update predicted bbox for disappeared tracks
                if self.disappeared.get(tid, 0) > 0:
                    self.bboxes[tid] = predicted_bbox
                    cx = int((predicted_bbox[0] + predicted_bbox[2]) / 2)
                    cy = int((predicted_bbox[1] + predicted_bbox[3]) / 2)
                    self.objects[tid] = (cx, cy)
            except Exception:
                pass

    def _update_kalman(self, tid, bbox):
        """Update Kalman filter with observed measurement."""
        if tid in self.kalman_filters:
            try:
                self.kalman_filters[tid].update(_bbox_to_z(bbox))
            except Exception:
                pass

    def update(self, detections: list, frame_num: int) -> list:
        """ByteTrack-style two-stage update."""

        # Step 0: Kalman predict for all existing tracks
        if KALMAN_AVAILABLE:
            self._predict_kalman()

        if len(detections) == 0:
            for oid in list(self.disappeared.keys()):
                self.disappeared[oid] += 1
                if self.disappeared[oid] > self.max_disappeared:
                    self.deregister(oid)
            return list(self.objects.keys())

        # Split detections into high-confidence and low-confidence
        det_high = [d for d in detections if d.get('confidence', 0) >= self.confidence_split]
        det_low = [d for d in detections if d.get('confidence', 0) < self.confidence_split]

        # First registration if no existing tracks
        if len(self.objects) == 0:
            for det in detections:
                bbox = det['bbox']
                cx = int((bbox[0] + bbox[2]) / 2.0)
                cy = int((bbox[1] + bbox[3]) / 2.0)
                self.register((cx, cy), bbox, frame_num, det.get('confidence', 0.5))
            return list(self.objects.keys())

        # === STAGE 1: Match high-confidence detections ===
        matched_track_ids, matched_det_indices, unmatched_tracks, unmatched_det_high = \
            self._match_stage(det_high, self.iou_threshold_high, frame_num)

        # === STAGE 2: Match low-confidence to remaining unmatched tracks ===
        if det_low and unmatched_tracks:
            matched2, matched_det2, still_unmatched_tracks, _ = \
                self._match_stage_with_tracks(
                    det_low, unmatched_tracks, self.iou_threshold_low, frame_num
                )
            unmatched_tracks = still_unmatched_tracks

        # Handle unmatched tracks (disappeared)
        for tid in unmatched_tracks:
            self.disappeared[tid] += 1
            if self.disappeared[tid] > self.max_disappeared:
                self.deregister(tid)

        # Register new tracks from unmatched high-confidence detections
        for det in unmatched_det_high:
            bbox = det['bbox']
            cx = int((bbox[0] + bbox[2]) / 2.0)
            cy = int((bbox[1] + bbox[3]) / 2.0)
            self.register((cx, cy), bbox, frame_num, det.get('confidence', 0.5))

        return list(self.objects.keys())

    def _match_stage(self, dets, iou_threshold, frame_num):
        """Match detections to all current tracks. Returns matched/unmatched."""
        track_ids = list(self.objects.keys())
        return self._match_stage_with_tracks(dets, track_ids, iou_threshold, frame_num)

    def _match_stage_with_tracks(self, dets, track_ids, iou_threshold, frame_num):
        """Match detections to a specific subset of tracks."""
        if not dets or not track_ids:
            return [], [], list(track_ids), list(dets)

        track_bboxes = [self.bboxes[tid] for tid in track_ids]
        det_bboxes = [d['bbox'] for d in dets]
        det_confs = [d.get('confidence', 0.5) for d in dets]

        # Build IoU matrix
        iou_matrix = np.zeros((len(track_bboxes), len(det_bboxes)))
        for i, tb in enumerate(track_bboxes):
            for j, db in enumerate(det_bboxes):
                iou_matrix[i, j] = self._calculate_iou(tb, db)

        cost_matrix = 1 - iou_matrix
        rows, cols = linear_sum_assignment(cost_matrix)

        matched_tracks = []
        matched_dets_idx = set()

        for row, col in zip(rows, cols):
            if iou_matrix[row, col] < iou_threshold:
                continue

            tid = track_ids[row]
            bbox = det_bboxes[col]
            cx = int((bbox[0] + bbox[2]) / 2.0)
            cy = int((bbox[1] + bbox[3]) / 2.0)

            self.objects[tid] = (cx, cy)
            self.bboxes[tid] = bbox
            self.disappeared[tid] = 0
            self.last_seen[tid] = frame_num
            self.track_history[tid].append(frame_num)
            self.confidence_history[tid].append(det_confs[col])
            self.bbox_history[tid].append(bbox)

            if KALMAN_AVAILABLE:
                self._update_kalman(tid, bbox)

            matched_tracks.append(tid)
            matched_dets_idx.add(col)

        unmatched_tracks = [tid for tid in track_ids if tid not in matched_tracks]
        unmatched_dets = [dets[i] for i in range(len(dets)) if i not in matched_dets_idx]

        return matched_tracks, list(matched_dets_idx), unmatched_tracks, unmatched_dets

    def get_all_tracks(self) -> dict:
        all_tracks = {}
        for track_id in set(self.track_history.keys()):
            history = self.track_history[track_id]
            first = self.first_seen.get(track_id, history[0] if history else 0)
            last = self.last_seen.get(track_id, history[-1] if history else 0)
            all_tracks[track_id] = {
                'track_id': track_id,
                'first_frame': first,
                'last_frame': last,
                'total_frames': len(history),
                'frame_history': history,
                'avg_confidence': self.get_avg_confidence(track_id)
            }
        return all_tracks
