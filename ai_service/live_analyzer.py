"""
Live Analyzer - Real-time frame analysis for webcam/IP camera feeds
Integrated with MiscellaneousHandler and updated data structures.
"""

import cv2
import numpy as np
import base64
import requests
from datetime import datetime
from collections import defaultdict
from tracker import ByteTracker, PersonTracker
from demographics import DemographicsAnalyzer
from engagement import EngagementClassifier
from misc_handler import MiscellaneousHandler

try:
    from ultralytics import YOLO
    YOLO_AVAILABLE = True
except ImportError:
    YOLO_AVAILABLE = False


class LiveAnalyzer:
    """Real-time frame analyzer for live camera feeds."""

    def __init__(self, backend_url='http://localhost:5000'):
        self.backend_url = backend_url
        self.sessions = {}
        self.yolo = None

        if YOLO_AVAILABLE:
            try:
                self.yolo = YOLO('yolov8n.pt')  # Nano for live speed
            except:
                pass

    def start_session(self, session_id: str, camera_url: str = None):
        """Initialize a new live session."""
        self.sessions[session_id] = {
            'tracker': ByteTracker(max_disappeared=30,
                                   iou_threshold_high=0.25,
                                   iou_threshold_low=0.15,
                                   confidence_split=0.45),
            'demographics': DemographicsAnalyzer(),
            'engagement': EngagementClassifier(fps=2.0),
            'misc_handler': MiscellaneousHandler(),
            'frame_count': 0,
            'start_time': datetime.now(),
            'camera_url': camera_url,
            'history': [],
            'peak_count': 0
        }

    def stop_session(self, session_id: str) -> dict:
        """Stop session and return summary."""
        if session_id not in self.sessions:
            return {}

        session = self.sessions[session_id]
        all_tracks = session['tracker'].get_all_tracks()
        # Filter transient noise
        valid_tracks = {tid: data for tid, data in all_tracks.items() if data['total_frames'] >= 5}
        
        engagement = session['engagement'].classify_all(valid_tracks)
        misc_summary = session['misc_handler'].get_misc_summary()

        total_people = len(valid_tracks)
        engaged_people = sum(1 for e in engagement.values() if e['is_engaged'])

        summary = {
            'footfall': total_people,
            'engaged': engaged_people,
            'non_engaged': total_people - engaged_people,
            'engagement_rate': (engaged_people / total_people * 100) if total_people > 0 else 0,
            'miscellaneous_count': misc_summary.get('miscellaneous_count', 0),
            'duration': (datetime.now() - session['start_time']).total_seconds()
        }

        del self.sessions[session_id]
        return summary

    def process_frame(self, session_id: str, frame_data: str, timestamp: str) -> dict:
        """Process single frame from base64 encoded image."""
        if session_id not in self.sessions:
            self.start_session(session_id)

        session = self.sessions[session_id]
        session['frame_count'] += 1

        # Decode base64 image
        try:
            img_bytes = base64.b64decode(frame_data.split(',')[-1])
            nparr = np.frombuffer(img_bytes, np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        except:
            return self._empty_result()

        if frame is None:
            return self._empty_result()

        frame_height = frame.shape[0]

        # Detect people
        detections = []
        if self.yolo:
            results = self.yolo(frame, classes=[0], conf=0.35, imgsz=640, verbose=False)
            for r in results:
                if r.boxes is not None and len(r.boxes) > 0:
                    for box in r.boxes:
                        x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                        detections.append({
                            'bbox': [int(x1), int(y1), int(x2), int(y2)],
                            'confidence': float(box.conf[0]),
                            'area': float((x2 - x1) * (y2 - y1))
                        })

        # Track
        tracked_ids = session['tracker'].update(detections, session['frame_count'])

        # Update peak
        session['peak_count'] = max(session['peak_count'], len(tracked_ids))

        # Demographics
        demographics = session['demographics'].analyze_batch(
            frame, tracked_ids, session['tracker'].bboxes
        )

        # Head pose for engagement (every 3rd frame to save CPU)
        if session['frame_count'] % 3 == 0:
            for tid in tracked_ids:
                bbox = session['tracker'].bboxes.get(tid)
                if bbox and session['tracker'].disappeared.get(tid, 0) == 0:
                    session['engagement'].analyze_head_pose(frame, bbox, tid)

        # Misc classification
        all_bboxes = [session['tracker'].bboxes[tid] for tid in tracked_ids
                      if tid in session['tracker'].bboxes]
        misc_results = {}
        for tid in tracked_ids:
            bbox = session['tracker'].bboxes.get(tid, [0, 0, 0, 0])
            demo = demographics.get(tid, {})
            avg_conf = session['tracker'].get_avg_confidence(tid)
            total_frames = len(session['tracker'].track_history.get(tid, []))

            misc_results[tid] = session['misc_handler'].classify(
                track_id=tid,
                detection_confidence=avg_conf,
                bbox=bbox,
                total_frames_seen=total_frames,
                face_detected=demo.get('face_detected', False),
                face_confidence=demo.get('confidence', 0.0),
                all_bboxes=all_bboxes
            )

        # Build output detections
        all_tracks = session['tracker'].get_all_tracks()
        output_detections = []
        for tid in tracked_ids:
            bbox = session['tracker'].bboxes.get(tid)
            if not bbox:
                continue

            # Skip disappeared ghosts
            if session['tracker'].disappeared.get(tid, 0) > 0:
                continue

            demo = demographics.get(tid, {})
            track_data = all_tracks.get(tid, {})
            engagement = session['engagement'].classify(track_data, frame_height)
            is_misc = misc_results.get(tid, {}).get('is_misc', False)

            output_detections.append({
                'id': tid,
                'bbox': bbox,
                'gender': demo.get('gender', 'Unknown') if not is_misc else 'Misc',
                'age': demo.get('age', 0) if not is_misc else 0,
                'age_group': demo.get('age_group', 'Unknown') if not is_misc else 'Unknown',
                'is_engaged': engagement.get('is_engaged', False),
                'classification': engagement.get('classification', 'None'),
                'is_misc': is_misc,
                'misc_reasons': misc_results.get(tid, {}).get('reasons', [])
            })

        # Stats — only from analyzable, VALID detections
        valid_tracked_ids = [tid for tid in tracked_ids if len(session['tracker'].track_history.get(tid, [])) >= 5]
        
        analyzable = {tid: d for tid, d in demographics.items()
                      if not misc_results.get(tid, {}).get('is_misc', False) and tid in valid_tracked_ids}
                      
        male = sum(1 for d in analyzable.values() if d.get('gender') in ('Male', 'Boy'))
        female = sum(1 for d in analyzable.values() if d.get('gender') in ('Female', 'Girl'))
        misc_count = sum(1 for tid, m in misc_results.items() if m.get('is_misc', False) and tid in valid_tracked_ids)

        # Engagement stats for current frame
        engaged_count = sum(1 for d in output_detections if d['is_engaged'] and d['id'] in valid_tracked_ids)
        footfall_count = len(valid_tracked_ids)

        result = {
            'footfall': footfall_count,
            'engaged': engaged_count,
            'non_engaged': footfall_count - engaged_count,
            'engagement_rate': (engaged_count / footfall_count * 100) if footfall_count > 0 else 0,
            'people_count': footfall_count, # backward compat
            'male_count': male,
            'female_count': female,
            'misc_count': misc_count,
            'timestamp': timestamp,
            'frame_number': session['frame_count'],
            'detections': output_detections
        }

        # Send to backend
        try:
            requests.post(
                f"{self.backend_url}/api/livefeed",
                json={'sessionId': session_id, 'frameData': result, 'timestamp': timestamp},
                timeout=2
            )
        except:
            pass

        return result

    def _empty_result(self):
        return {
            'footfall': 0, 'engaged': 0, 'non_engaged': 0, 'engagement_rate': 0,
            'people_count': 0, 'male_count': 0,
            'female_count': 0, 'misc_count': 0
        }
