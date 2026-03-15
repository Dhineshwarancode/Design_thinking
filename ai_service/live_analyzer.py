"""
Live Analyzer - Real-time frame analysis for webcam/IP camera feeds
"""

import cv2
import numpy as np
import base64
import requests
from datetime import datetime
from collections import defaultdict
from tracker import PersonTracker
from demographics import DemographicsAnalyzer
from engagement import EngagementClassifier

try:
    from ultralytics import YOLO
    YOLO_AVAILABLE = True
except ImportError:
    YOLO_AVAILABLE = False


class LiveAnalyzer:
    """Real-time frame analyzer for live camera feeds"""

    def __init__(self, backend_url='http://localhost:5000'):
        self.backend_url = backend_url
        self.sessions = {}
        self.yolo = None
        
        if YOLO_AVAILABLE:
            try:
                self.yolo = YOLO('yolov8n.pt')  # Nano for speed
            except:
                pass

    def start_session(self, session_id: str, camera_url: str = None):
        """Initialize a new live session"""
        self.sessions[session_id] = {
            'tracker': PersonTracker(),
            'demographics': DemographicsAnalyzer(),
            'engagement': EngagementClassifier(fps=2.0),
            'frame_count': 0,
            'start_time': datetime.now(),
            'camera_url': camera_url,
            'history': []
        }

    def stop_session(self, session_id: str) -> dict:
        """Stop session and return summary"""
        if session_id not in self.sessions:
            return {}
        
        session = self.sessions[session_id]
        tracks = session['tracker'].get_all_tracks()
        engagement = session['engagement'].classify_all(tracks)
        
        summary = {
            'totalPeople': len(tracks),
            'engagedPeople': sum(1 for e in engagement.values() if e['is_engaged']),
            'duration': (datetime.now() - session['start_time']).total_seconds()
        }
        
        del self.sessions[session_id]
        return summary

    def process_frame(self, session_id: str, frame_data: str, timestamp: str) -> dict:
        """Process single frame from base64 encoded image"""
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

        # Detect people
        detections = []
        if self.yolo:
            results = self.yolo(frame, classes=[0], conf=0.45, imgsz=640, verbose=False)
            for r in results:
                if r.boxes is not None and len(r.boxes) > 0:
                    for box in r.boxes:
                        x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                        detections.append({
                            'bbox': [int(x1), int(y1), int(x2), int(y2)],
                            'confidence': float(box.conf[0])
                        })

        # Track and analyze
        tracked_ids = session['tracker'].update(detections, session['frame_count'])
        demographics = session['demographics'].analyze_batch(frame, tracked_ids, session['tracker'].bboxes)
        
        # Get all tracks for engagement classification
        all_tracks = session['tracker'].get_all_tracks()
        
        # Build rich output detections for frontend
        output_detections = []
        for tid in tracked_ids:
            bbox = session['tracker'].bboxes.get(tid)
            if not bbox: continue
            
            # Only return bounding boxes for actively seen objects (not disappeared ghosts)
            if session['tracker'].disappeared.get(tid, 0) > 0:
                continue
                
            # Get demographics
            demo = demographics.get(tid, {})
            
            # Get engagement
            track_data = all_tracks.get(tid, {})
            engagement = session['engagement'].classify(track_data)
            
            output_detections.append({
                'id': tid,
                'bbox': bbox,
                'gender': demo.get('gender', 'Unknown'),
                'age': demo.get('age', 0),
                'age_group': demo.get('age_group', 'Unknown'),
                'is_engaged': engagement.get('is_engaged', False),
                'classification': engagement.get('classification', 'None')
            })

        # Calculate current stats
        male = sum(1 for d in demographics.values() if d.get('gender') == 'Male')
        female = sum(1 for d in demographics.values() if d.get('gender') == 'Female')
        
        result = {
            'people_count': len(tracked_ids),
            'male_count': male,
            'female_count': female,
            'timestamp': timestamp,
            'frame_number': session['frame_count'],
            'detections': output_detections
        }
        
        # Send to backend
        try:
            requests.post(f"{self.backend_url}/api/livefeed", 
                json={'sessionId': session_id, 'frameData': result, 'timestamp': timestamp},
                timeout=2)
        except:
            pass

        return result

    def _empty_result(self):
        return {'people_count': 0, 'male_count': 0, 'female_count': 0}
