"""
Person Tracker - Multi-object tracking with unique ID assignment
Uses simple centroid tracking with IoU matching for robustness
"""

import numpy as np
from collections import defaultdict, OrderedDict
from scipy.spatial.distance import cdist
from scipy.optimize import linear_sum_assignment


class PersonTracker:
    """
    Multi-object tracker for person tracking across video frames
    Maintains unique IDs and calculates dwell times
    """

    def __init__(self, max_disappeared: int = 30, max_distance: float = 100):
        """
        Initialize tracker
        
        Args:
            max_disappeared: Frames to keep track before deletion
            max_distance: Maximum distance for centroid matching
        """
        self.next_object_id = 0
        self.objects = OrderedDict()  # {id: centroid}
        self.bboxes = OrderedDict()   # {id: bbox}
        self.disappeared = OrderedDict()
        self.max_disappeared = max_disappeared
        self.max_distance = max_distance
        
        # Track history for dwell time calculation
        self.track_history = defaultdict(list)  # {id: [frame_numbers]}
        self.first_seen = {}  # {id: frame_number}
        self.last_seen = {}   # {id: frame_number}

    def reset(self):
        """Reset tracker state"""
        self.next_object_id = 0
        self.objects = OrderedDict()
        self.bboxes = OrderedDict()
        self.disappeared = OrderedDict()
        self.track_history = defaultdict(list)
        self.first_seen = {}
        self.last_seen = {}

    def register(self, centroid, bbox, frame_num: int):
        """Register new object with unique ID"""
        self.objects[self.next_object_id] = centroid
        self.bboxes[self.next_object_id] = bbox
        self.disappeared[self.next_object_id] = 0
        self.first_seen[self.next_object_id] = frame_num
        self.last_seen[self.next_object_id] = frame_num
        self.track_history[self.next_object_id].append(frame_num)
        self.next_object_id += 1

    def deregister(self, object_id):
        """Deregister object (mark as disappeared too long)"""
        del self.objects[object_id]
        del self.bboxes[object_id]
        del self.disappeared[object_id]

    def update(self, detections: list, frame_num: int) -> list:
        """
        Update tracker with new detections
        
        Args:
            detections: List of detection dicts with 'bbox' key
            frame_num: Current frame number
            
        Returns:
            List of active track IDs
        """
        # If no detections, increment disappeared counters
        if len(detections) == 0:
            for object_id in list(self.disappeared.keys()):
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)
            return list(self.objects.keys())

        # Calculate centroids from bboxes
        input_centroids = np.zeros((len(detections), 2), dtype="int")
        input_bboxes = []
        
        for i, det in enumerate(detections):
            bbox = det['bbox']
            cX = int((bbox[0] + bbox[2]) / 2.0)
            cY = int((bbox[1] + bbox[3]) / 2.0)
            input_centroids[i] = (cX, cY)
            input_bboxes.append(bbox)

        # If no existing objects, register all
        if len(self.objects) == 0:
            for i in range(len(input_centroids)):
                self.register(input_centroids[i], input_bboxes[i], frame_num)
        else:
            # Match existing objects to new detections
            object_ids = list(self.objects.keys())
            object_centroids = list(self.objects.values())

            # Calculate distance matrix
            D = cdist(np.array(object_centroids), input_centroids)

            # Hungarian algorithm for optimal assignment
            rows, cols = linear_sum_assignment(D)

            used_rows = set()
            used_cols = set()

            for (row, col) in zip(rows, cols):
                if row in used_rows or col in used_cols:
                    continue

                # Skip if distance too large
                if D[row, col] > self.max_distance:
                    continue

                object_id = object_ids[row]
                self.objects[object_id] = input_centroids[col]
                self.bboxes[object_id] = input_bboxes[col]
                self.disappeared[object_id] = 0
                self.last_seen[object_id] = frame_num
                self.track_history[object_id].append(frame_num)

                used_rows.add(row)
                used_cols.add(col)

            # Handle unmatched objects
            unused_rows = set(range(len(object_centroids))) - used_rows
            unused_cols = set(range(len(input_centroids))) - used_cols

            # Mark unmatched objects as disappeared
            for row in unused_rows:
                object_id = object_ids[row]
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)

            # Register new objects
            for col in unused_cols:
                self.register(input_centroids[col], input_bboxes[col], frame_num)

        return list(self.objects.keys())

    def get_bbox(self, object_id: int) -> list:
        """Get bounding box for object ID"""
        return self.bboxes.get(object_id)

    def get_dwell_frames(self, object_id: int) -> int:
        """Get number of frames object was tracked"""
        return len(self.track_history.get(object_id, []))

    def get_all_tracks(self) -> dict:
        """
        Get all track data including completed tracks
        
        Returns:
            Dict of {track_id: track_info}
        """
        all_tracks = {}
        
        # Include both active and completed tracks
        all_track_ids = set(self.track_history.keys())
        
        for track_id in all_track_ids:
            history = self.track_history[track_id]
            first = self.first_seen.get(track_id, history[0] if history else 0)
            last = self.last_seen.get(track_id, history[-1] if history else 0)
            
            all_tracks[track_id] = {
                'track_id': track_id,
                'first_frame': first,
                'last_frame': last,
                'total_frames': len(history),
                'frame_history': history
            }

        return all_tracks

    def get_active_count(self) -> int:
        """Get number of currently active tracks"""
        return len(self.objects)


class IoUTracker(PersonTracker):
    """
    Enhanced tracker using IoU (Intersection over Union) for matching
    Better for crowded scenes with overlapping detections
    """

    def __init__(self, max_disappeared: int = 30, iou_threshold: float = 0.3):
        super().__init__(max_disappeared)
        self.iou_threshold = iou_threshold

    def _calculate_iou(self, box1: list, box2: list) -> float:
        """Calculate IoU between two bounding boxes"""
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
        """Update with IoU-based matching"""
        if len(detections) == 0:
            for object_id in list(self.disappeared.keys()):
                self.disappeared[object_id] += 1
                if self.disappeared[object_id] > self.max_disappeared:
                    self.deregister(object_id)
            return list(self.objects.keys())

        input_bboxes = [det['bbox'] for det in detections]
        input_centroids = []
        for bbox in input_bboxes:
            cX = int((bbox[0] + bbox[2]) / 2.0)
            cY = int((bbox[1] + bbox[3]) / 2.0)
            input_centroids.append((cX, cY))

        if len(self.objects) == 0:
            for i in range(len(input_bboxes)):
                self.register(input_centroids[i], input_bboxes[i], frame_num)
            return list(self.objects.keys())

        # Calculate IoU matrix
        object_ids = list(self.objects.keys())
        object_bboxes = list(self.bboxes.values())
        
        iou_matrix = np.zeros((len(object_bboxes), len(input_bboxes)))
        for i, obj_bbox in enumerate(object_bboxes):
            for j, det_bbox in enumerate(input_bboxes):
                iou_matrix[i, j] = self._calculate_iou(obj_bbox, det_bbox)

        # Use 1 - IoU as cost for assignment (higher IoU = lower cost)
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

            used_rows.add(row)
            used_cols.add(col)

        # Handle unmatched
        for row in set(range(len(object_bboxes))) - used_rows:
            object_id = object_ids[row]
            self.disappeared[object_id] += 1
            if self.disappeared[object_id] > self.max_disappeared:
                self.deregister(object_id)

        for col in set(range(len(input_bboxes))) - used_cols:
            self.register(input_centroids[col], input_bboxes[col], frame_num)

        return list(self.objects.keys())
