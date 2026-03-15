"""
Video Analyzer - Core AI Processing Engine
High-accuracy detection even for small/distant people
"""

import cv2
import numpy as np
import requests
import time
import os
from collections import defaultdict
from datetime import datetime
from ultralytics import YOLO
from tracker import PersonTracker, IoUTracker
from demographics import DemographicsAnalyzer
from engagement import EngagementClassifier


class VideoAnalyzer:
    """
    Main video analysis engine with YOLOv8, tracking, and demographics
    Optimized for high accuracy with small/distant people
    """

    def __init__(self, backend_url='http://localhost:5000'):
        self.backend_url = backend_url
        self.models_loaded = False
        self.yolo = None  # Initialize to prevent AttributeError
        
        # Initialize models
        self._load_models()
        
        # Tracking configuration - Use IoUTracker for more robust tracking against fast movement
        self.tracker = IoUTracker(max_disappeared=60, iou_threshold=0.1)
        self.demographics = DemographicsAnalyzer()
        self.engagement = EngagementClassifier()
        
        # Processing parameters
        self.frame_skip = 3  # Process every Nth frame for speed
        self.min_detection_confidence = 0.25  # Lower threshold for small objects
        self.temporal_window = 30  # Frames for temporal smoothing

    def _load_models(self):
        """Load YOLOv8 model optimized for person detection"""
        try:
            print("🔄 Loading YOLOv8 model...")
            # Use YOLOv8 medium for better accuracy on small objects
            self.yolo = YOLO('yolov8m.pt')
            self.models_loaded = True
            print("✅ YOLOv8 model loaded successfully")
        except Exception as e:
            print(f"❌ Failed to load YOLO model (Medium): {e}")
            # Fallback to nano model
            try:
                print("🔄 Attempting to load YOLOv8n (Nano) fallback...")
                self.yolo = YOLO('yolov8n.pt')
                self.models_loaded = True
                print("✅ Loaded YOLOv8 nano as fallback")
            except Exception as e2:
                print(f"❌ Failed to load YOLO model (Nano): {e2}")
                self.models_loaded = False
                self.yolo = None

    def process_video(self, video_id: str, video_path: str, video_name: str):
        """
        Process entire video and extract analytics
        Sends progress updates and final results to backend
        """
        print(f"🎬 Starting analysis for video: {video_name}")
        
        if not self.models_loaded:
            print("❌ Cannot process video: AI models failed to load.")
            self._send_error(video_id, "AI Service Error: YOLO models failed to load. Check internet connection or disk space.")
            return

        start_time = time.time()

        try:
            # Open video
            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                raise Exception(f"Cannot open video: {video_path}")

            # Get video properties
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS)
            duration = total_frames / fps if fps > 0 else 0
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

            print(f"📹 Video: {total_frames} frames, {fps:.2f} FPS, {duration:.1f}s, {width}x{height}")

            # Configure engagement calculator with effective tracking FPS
            effective_fps = fps / self.frame_skip if fps > 0 else 10.0
            self.engagement.set_fps(effective_fps)

            # Initialize tracking data
            self.tracker.reset()
            interval_data = []
            frame_detections = []
            
            # Calculate interval for data points (every 5 seconds)
            interval_frames = int(fps * 5) if fps > 0 else 150
            current_interval_data = self._create_empty_interval()

            frame_count = 0
            processed_frames = 0

            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                frame_count += 1

                # Skip frames for efficiency
                if frame_count % self.frame_skip != 0:
                    continue

                processed_frames += 1

                # Detect people in frame
                detections = self._detect_people(frame)
                
                # Track people across frames
                tracked_people = self.tracker.update(detections, frame_count)
                
                # Analyze demographics for tracked individuals
                demographics_data = self.demographics.analyze_batch(
                    frame, tracked_people, self.tracker.bboxes
                )
                
                # Accumulate interval data
                self._accumulate_interval_data(
                    current_interval_data, 
                    tracked_people, 
                    demographics_data
                )

                # Save interval data every N frames
                if frame_count % interval_frames == 0:
                    timestamp = frame_count / fps if fps > 0 else frame_count
                    current_interval_data['timestamp'] = datetime.now().isoformat()
                    current_interval_data['video_time'] = round(timestamp, 2)
                    interval_data.append(current_interval_data.copy())
                    current_interval_data = self._create_empty_interval()

                # Send progress update every 10%
                progress = int((frame_count / total_frames) * 100)
                if processed_frames % (total_frames // 10 + 1) == 0:
                    self._send_progress(video_id, progress, frame_count, total_frames)

            cap.release()

            # Add final interval if exists
            if current_interval_data['people_count'] > 0:
                current_interval_data['timestamp'] = datetime.now().isoformat()
                current_interval_data['video_time'] = round(frame_count / fps, 2) if fps > 0 else 0
                interval_data.append(current_interval_data)

            # Calculate engagement for all tracked people
            engagement_data = self.engagement.classify_all(
                self.tracker.get_all_tracks()
            )

            # Generate summary statistics
            summary = self._generate_summary(
                interval_data, 
                engagement_data,
                duration,
                fps
            )

            # Send results to backend
            self._send_results(video_id, interval_data, summary)

            elapsed = time.time() - start_time
            print(f"✅ Video analysis complete in {elapsed:.1f}s")
            print(f"   Total people detected: {summary['totalPeople']}")
            print(f"   Engaged viewers: {summary['engagedPeople']}")
            print(f"   Engagement rate: {summary['engagementRate']:.1f}%")

        except Exception as e:
            print(f"❌ Video processing error: {e}")
            self._send_error(video_id, str(e))

    def _detect_people(self, frame: np.ndarray) -> list:
        """
        Detect people in frame using YOLOv8
        Returns list of detections with bounding boxes and confidence
        """
        # Run inference with optimized parameters for small objects
        results = self.yolo(
            frame,
            classes=[0],  # Only detect persons (class 0 in COCO)
            conf=self.min_detection_confidence,
            iou=0.45,
            imgsz=1280,  # Higher resolution for small object detection
            verbose=False
        )

        detections = []
        for result in results:
            boxes = result.boxes
            if boxes is not None:
                for box in boxes:
                    x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                    conf = float(box.conf[0])
                    
                    # Calculate detection area for filtering
                    area = (x2 - x1) * (y2 - y1)
                    
                    detections.append({
                        'bbox': [int(x1), int(y1), int(x2), int(y2)],
                        'confidence': conf,
                        'area': area
                    })

        return detections

    def _create_empty_interval(self) -> dict:
        """Create empty interval data structure"""
        return {
            'timestamp': None,
            'video_time': 0,
            'people_count': 0,
            'engaged_count': 0,
            'male_count': 0,
            'female_count': 0,
            'age_groups': {
                '0-12': 0,
                '13-18': 0,
                '19-25': 0,
                '26-35': 0,
                '36-50': 0,
                '50+': 0
            },
            'avg_age_group': 'Unknown'
        }

    def _accumulate_interval_data(self, interval: dict, tracked: list, demographics: dict):
        """Accumulate detection data for current interval"""
        interval['people_count'] = len(tracked)
        
        for track_id in tracked:
            demo = demographics.get(track_id, {})
            gender = demo.get('gender', 'Unknown')
            age_group = demo.get('age_group', 'Unknown')
            
            if gender == 'Male':
                interval['male_count'] += 1
            elif gender == 'Female':
                interval['female_count'] += 1
            
            if age_group in interval['age_groups']:
                interval['age_groups'][age_group] += 1
        
        # Calculate dominant age group
        if interval['people_count'] > 0:
            dominant_age = max(interval['age_groups'], key=interval['age_groups'].get)
            if interval['age_groups'][dominant_age] > 0:
                interval['avg_age_group'] = dominant_age

    def _generate_summary(self, interval_data: list, engagement_data: dict, 
                         duration: float, fps: float) -> dict:
        """Generate summary statistics from all interval data"""
        
        total_people = len(self.tracker.get_all_tracks())
        
        # Count engaged viewers (viewed for 5+ seconds)
        engaged_people = sum(
            1 for e in engagement_data.values() 
            if e['classification'] in ['Engaged', 'Highly Engaged']
        )
        
        # Calculate gender distribution
        male_total = sum(i['male_count'] for i in interval_data)
        female_total = sum(i['female_count'] for i in interval_data)
        gender_total = male_total + female_total
        
        # Calculate age group distribution
        age_totals = defaultdict(int)
        for interval in interval_data:
            for age_group, count in interval['age_groups'].items():
                age_totals[age_group] += count
        
        dominant_age_group = max(age_totals, key=age_totals.get) if age_totals else 'Unknown'
        
        # Find peak hours (intervals with highest people count)
        peak_intervals = sorted(interval_data, key=lambda x: x['people_count'], reverse=True)[:3]
        peak_times = [i['video_time'] for i in peak_intervals]
        
        # Calculate engagement classification distribution
        engagement_distribution = {
            'No Interaction': 0,
            'Glance': 0,
            'Viewed': 0,
            'Engaged': 0,
            'Highly Engaged': 0
        }
        for e in engagement_data.values():
            classification = e['classification']
            if classification in engagement_distribution:
                engagement_distribution[classification] += 1
        
        # Calculate TRP-like metrics
        engagement_rate = (engaged_people / total_people * 100) if total_people > 0 else 0
        attention_rate = sum(1 for e in engagement_data.values() 
                            if e['classification'] != 'No Interaction') / total_people * 100 if total_people > 0 else 0
        
        avg_dwell_time = np.mean([e['dwell_time'] for e in engagement_data.values()]) if engagement_data else 0

        return {
            'totalPeople': total_people,
            'engagedPeople': engaged_people,
            'engagementRate': round(engagement_rate, 2),
            'attentionRate': round(attention_rate, 2),
            'avgDwellTime': round(avg_dwell_time, 2),
            'maleCount': male_total,
            'femaleCount': female_total,
            'malePercentage': round(male_total / gender_total * 100, 1) if gender_total > 0 else 0,
            'femalePercentage': round(female_total / gender_total * 100, 1) if gender_total > 0 else 0,
            'dominantAgeGroup': dominant_age_group,
            'ageDistribution': dict(age_totals),
            'peakTimes': peak_times,
            'engagementDistribution': engagement_distribution,
            'outdoorTRP': round(engagement_rate, 2),  # TRP = Engaged / Total
            'videoDuration': round(duration, 2)
        }

    def _send_progress(self, video_id: str, progress: int, current: int, total: int):
        """Send processing progress to backend"""
        try:
            requests.post(
                f"{self.backend_url}/api/analytics/progress",
                json={
                    'videoId': video_id,
                    'progress': progress,
                    'currentFrame': current,
                    'totalFrames': total
                },
                timeout=5
            )
        except Exception as e:
            print(f"⚠️ Failed to send progress: {e}")

    def _send_results(self, video_id: str, interval_data: list, summary: dict):
        """Send final results to backend"""
        try:
            response = requests.post(
                f"{self.backend_url}/api/analytics",
                json={
                    'videoId': video_id,
                    'intervalData': interval_data,
                    'summary': summary,
                    'status': 'completed'
                },
                timeout=30
            )
            if response.ok:
                print(f"✅ Results sent to backend for video: {video_id}")
            else:
                print(f"⚠️ Backend returned error: {response.text}")
        except Exception as e:
            print(f"❌ Failed to send results: {e}")

    def _send_error(self, video_id: str, error: str):
        """Send error status to backend"""
        try:
            requests.post(
                f"{self.backend_url}/api/analytics",
                json={
                    'videoId': video_id,
                    'status': 'error',
                    'error': error
                },
                timeout=10
            )
        except Exception as e:
            print(f"❌ Failed to send error status: {e}")
