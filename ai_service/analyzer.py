"""
Video Analyzer - Production-Grade AI Processing Engine
Multi-scale detection, ByteTrack tracking, multi-frame demographics voting,
miscellaneous detection handling, head-pose engagement, and TRP calculation.
"""

import cv2
import numpy as np
import requests
import time
import os
from collections import defaultdict, deque
from datetime import datetime
from ultralytics import YOLO
from tracker import ByteTracker, IoUTracker
from demographics import DemographicsAnalyzer
from engagement import EngagementClassifier
from misc_handler import MiscellaneousHandler
from trp_calculator import TRPCalculator


class VideoAnalyzer:
    """
    Main video analysis engine — production grade.
    
    Pipeline per frame:
    1. Multi-scale YOLO detection (full-frame + sliced tiles)
    2. Cross-scale NMS deduplication
    3. ByteTrack two-stage tracking with Kalman prediction
    4. Demographics analysis (DeepFace multi-frame voting)
    5. Engagement analysis (dwell + head pose + proximity)
    6. Miscellaneous classification
    7. Temporal smoothing of counts
    """

    def __init__(self, backend_url='http://localhost:5000'):
        self.backend_url = backend_url
        self.models_loaded = False
        self.yolo = None

        self._load_models()

        # Tracking — use ByteTracker for production accuracy
        self.tracker = ByteTracker(max_disappeared=60, iou_threshold_high=0.25,
                                   iou_threshold_low=0.15, confidence_split=0.50)
        self.demographics = DemographicsAnalyzer()
        self.engagement = EngagementClassifier()
        self.misc_handler = MiscellaneousHandler()
        self.trp_calculator = TRPCalculator()

        # Processing parameters
        self.frame_skip = 3
        self.temporal_window = 10  # Frames for rolling average smoothing

        # Multi-scale detection config
        self.primary_imgsz = 1280
        self.tile_imgsz = 640
        self.use_multiscale = True
        self.num_tiles = 4  # 2×2 grid with overlap
        self.tile_overlap = 0.15

        # Confidence thresholds — adaptive per detection size
        self.conf_large = 0.40   # Detections > 5000px² area
        self.conf_medium = 0.30  # 2000–5000px²
        self.conf_small = 0.20   # < 2000px²

        # Temporal smoothing buffer
        self.count_buffer = deque(maxlen=self.temporal_window)

        # Peak crowd tracking
        self.peak_crowd_count = 0

    def _load_models(self):
        """Load YOLOv8 model."""
        try:
            print("🔄 Loading YOLOv8 model...")
            self.yolo = YOLO('yolov8m.pt')
            self.models_loaded = True
            print("✅ YOLOv8 Medium loaded")
        except Exception as e:
            print(f"❌ Failed to load YOLOv8m: {e}")
            try:
                print("🔄 Falling back to YOLOv8n...")
                self.yolo = YOLO('yolov8n.pt')
                self.models_loaded = True
                print("✅ YOLOv8 Nano loaded (fallback)")
            except Exception as e2:
                print(f"❌ Failed to load any YOLO model: {e2}")
                self.models_loaded = False
                self.yolo = None

    # =========================================================================
    # VIDEO PROCESSING
    # =========================================================================

    def process_video(self, video_id: str, video_path: str, video_name: str):
        """Process entire video and extract analytics."""
        print(f"🎬 Starting analysis for: {video_name}")

        if not self.models_loaded:
            self._send_error(video_id, "AI models failed to load.")
            return

        start_time = time.time()

        try:
            cap = cv2.VideoCapture(video_path)
            if not cap.isOpened():
                raise Exception(f"Cannot open video: {video_path}")

            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            fps = cap.get(cv2.CAP_PROP_FPS)
            duration = total_frames / fps if fps > 0 else 0
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

            print(f"📹 {total_frames} frames, {fps:.1f} FPS, {duration:.1f}s, {width}×{height}")

            # Configure
            effective_fps = fps / self.frame_skip if fps > 0 else 10.0
            self.engagement.set_fps(effective_fps)

            # Reset state
            self.tracker.reset()
            self.demographics.clear_cache()
            self.engagement.reset()
            self.misc_handler.reset()
            self.count_buffer.clear()
            self.peak_crowd_count = 0

            interval_data = []
            interval_frames = int(fps * 5) if fps > 0 else 150
            current_interval = self._create_empty_interval()

            frame_count = 0
            processed_frames = 0

            while True:
                ret, frame = cap.read()
                if not ret:
                    break

                frame_count += 1
                if frame_count % self.frame_skip != 0:
                    continue

                processed_frames += 1

                # --- Step 1: Multi-scale detection ---
                detections = self._detect_people_multiscale(frame)

                # --- Step 2: Track ---
                tracked_ids = self.tracker.update(detections, frame_count)

                # Filter active count for peak crowd logic to only include somewhat stable tracks (optional, but good for accuracy)
                # But since live frame counts are immediate, we just use len(tracked_ids) for smoothing 
                active_count = len(tracked_ids)
                self.peak_crowd_count = max(self.peak_crowd_count, active_count)

                # Temporal smoothing
                self.count_buffer.append(active_count)
                smoothed_count = int(np.mean(self.count_buffer))

                # --- Step 3: Demographics ---
                demographics_data = self.demographics.analyze_batch(
                    frame, tracked_ids, self.tracker.bboxes
                )

                # --- Step 4: Head pose for engagement ---
                for tid in tracked_ids:
                    bbox = self.tracker.bboxes.get(tid)
                    if bbox and self.tracker.disappeared.get(tid, 0) == 0:
                        self.engagement.analyze_head_pose(frame, bbox, tid)

                # --- Step 5: Miscellaneous classification ---
                misc_results = self._classify_misc_batch(tracked_ids, demographics_data)

                # --- Step 6: Accumulate interval data ---
                self._accumulate_interval_data(
                    current_interval, tracked_ids, demographics_data,
                    misc_results, smoothed_count
                )

                # Save interval
                if frame_count % interval_frames == 0:
                    ts = frame_count / fps if fps > 0 else frame_count
                    current_interval['timestamp'] = datetime.now().isoformat()
                    current_interval['video_time'] = round(ts, 2)
                    interval_data.append(current_interval.copy())
                    current_interval = self._create_empty_interval()

                # Progress update
                progress = int((frame_count / total_frames) * 100)
                if processed_frames % max(total_frames // 10, 1) == 0:
                    self._send_progress(video_id, progress, frame_count, total_frames)

            cap.release()

            # Final interval
            if current_interval['people_count'] > 0:
                current_interval['timestamp'] = datetime.now().isoformat()
                current_interval['video_time'] = round(frame_count / fps, 2) if fps > 0 else 0
                interval_data.append(current_interval)

            # --- Generate Summary ---
            all_tracks = self.tracker.get_all_tracks()
            valid_tracks = self._get_valid_tracks(all_tracks)
            
            engagement_data = self.engagement.classify_all(valid_tracks, height)
            misc_summary = self.misc_handler.get_misc_summary()

            summary = self._generate_summary(
                interval_data, engagement_data, duration, fps,
                misc_summary, height, valid_tracks
            )

            self._send_results(video_id, interval_data, summary)

            elapsed = time.time() - start_time
            print(f"✅ Analysis complete in {elapsed:.1f}s")
            print(f"   Total valid footfall: {summary['totalPeople']}")
            print(f"   Engaged: {summary['engagedPeople']} | Non-Engaged: {summary['nonEngagedPeople']}")
            print(f"   Engagement Rate: {summary['engagementRate']}%")
            print(f"   TRP Score: {summary.get('trpScore', '?')}")

        except Exception as e:
            print(f"❌ Video processing error: {e}")
            import traceback
            traceback.print_exc()
            self._send_error(video_id, str(e))

    # =========================================================================
    # MULTI-SCALE DETECTION
    # =========================================================================

    def _get_valid_tracks(self, tracks: dict, min_frames: int = 5) -> dict:
        """Filter out transient tracking noise to prevent footfall overcounting."""
        return {
            tid: data for tid, data in tracks.items()
            if data.get('total_frames', 0) >= min_frames
        }

    def _detect_people_multiscale(self, frame: np.ndarray) -> list:
        """
        Multi-scale YOLO detection with SAHI-style tile inference.
        Runs full-frame + overlapping tiles, then merges with cross-scale NMS.
        """
        all_detections = []

        # --- Full-frame detection ---
        full_dets = self._run_yolo(frame, imgsz=self.primary_imgsz, conf=self.conf_small)
        all_detections.extend(full_dets)

        # --- Tiled detection (for small / distant people) ---
        if self.use_multiscale:
            h, w = frame.shape[:2]
            tile_h = int(h / 2 * (1 + self.tile_overlap))
            tile_w = int(w / 2 * (1 + self.tile_overlap))

            offsets = [
                (0, 0),                                      # Top-left
                (w - tile_w, 0),                             # Top-right
                (0, h - tile_h),                             # Bottom-left
                (w - tile_w, h - tile_h)                     # Bottom-right
            ]

            for ox, oy in offsets:
                tile = frame[oy:oy + tile_h, ox:ox + tile_w]
                if tile.size == 0:
                    continue

                tile_dets = self._run_yolo(tile, imgsz=self.tile_imgsz, conf=self.conf_small)

                # Remap bboxes to full-frame coordinates
                for det in tile_dets:
                    det['bbox'][0] += ox
                    det['bbox'][1] += oy
                    det['bbox'][2] += ox
                    det['bbox'][3] += oy
                    all_detections.append(det)

        # --- Cross-scale NMS ---
        filtered = self._cross_scale_nms(all_detections, iou_threshold=0.50)

        # --- Adaptive confidence filtering ---
        result = []
        for det in filtered:
            area = det['area']
            conf = det['confidence']
            if area > 5000 and conf >= self.conf_large:
                result.append(det)
            elif area > 2000 and conf >= self.conf_medium:
                result.append(det)
            elif conf >= self.conf_small:
                result.append(det)

        return result

    def _run_yolo(self, image: np.ndarray, imgsz: int = 1280, conf: float = 0.20) -> list:
        """Run YOLO inference on a single image."""
        results = self.yolo(
            image, classes=[0], conf=conf, iou=0.45,
            imgsz=imgsz, verbose=False
        )

        detections = []
        for result in results:
            boxes = result.boxes
            if boxes is not None:
                for box in boxes:
                    x1, y1, x2, y2 = box.xyxy[0].cpu().numpy()
                    c = float(box.conf[0])
                    area = (x2 - x1) * (y2 - y1)
                    detections.append({
                        'bbox': [int(x1), int(y1), int(x2), int(y2)],
                        'confidence': c,
                        'area': area
                    })
        return detections

    def _cross_scale_nms(self, detections: list, iou_threshold: float = 0.50) -> list:
        """Non-maximum suppression across multi-scale detections."""
        if not detections:
            return []

        boxes = np.array([d['bbox'] for d in detections], dtype=float)
        scores = np.array([d['confidence'] for d in detections])

        x1 = boxes[:, 0]
        y1 = boxes[:, 1]
        x2 = boxes[:, 2]
        y2 = boxes[:, 3]
        areas = (x2 - x1) * (y2 - y1)

        order = scores.argsort()[::-1]
        keep = []

        while order.size > 0:
            i = order[0]
            keep.append(i)

            xx1 = np.maximum(x1[i], x1[order[1:]])
            yy1 = np.maximum(y1[i], y1[order[1:]])
            xx2 = np.minimum(x2[i], x2[order[1:]])
            yy2 = np.minimum(y2[i], y2[order[1:]])

            w = np.maximum(0.0, xx2 - xx1)
            h = np.maximum(0.0, yy2 - yy1)
            inter = w * h

            iou = inter / (areas[i] + areas[order[1:]] - inter + 1e-6)
            inds = np.where(iou <= iou_threshold)[0]
            order = order[inds + 1]

        return [detections[i] for i in keep]

    # =========================================================================
    # MISCELLANEOUS CLASSIFICATION
    # =========================================================================

    def _classify_misc_batch(self, tracked_ids: list, demographics: dict) -> dict:
        """Classify all tracked people as misc or analyzable."""
        all_bboxes = [self.tracker.bboxes[tid] for tid in tracked_ids
                      if tid in self.tracker.bboxes]
        results = {}

        for tid in tracked_ids:
            bbox = self.tracker.bboxes.get(tid, [0, 0, 0, 0])
            demo = demographics.get(tid, {})
            avg_conf = self.tracker.get_avg_confidence(tid)
            total_frames = len(self.tracker.track_history.get(tid, []))
            face_detected = demo.get('face_detected', False)
            face_conf = demo.get('confidence', 0.0)

            results[tid] = self.misc_handler.classify(
                track_id=tid,
                detection_confidence=avg_conf,
                bbox=bbox,
                total_frames_seen=total_frames,
                face_detected=face_detected,
                face_confidence=face_conf,
                all_bboxes=all_bboxes
            )

        return results

    # =========================================================================
    # INTERVAL DATA
    # =========================================================================

    def _create_empty_interval(self) -> dict:
        return {
            'timestamp': None,
            'video_time': 0,
            'people_count': 0,
            'smoothed_count': 0,
            'engaged_count': 0,
            'male_count': 0,
            'female_count': 0,
            'misc_count': 0,
            'misc_reasons': {},
            'age_groups': {
                '0-12': 0, '13-18': 0, '19-25': 0,
                '26-35': 0, '36-50': 0, '50+': 0
            },
            'avg_age_group': 'Unknown'
        }

    def _accumulate_interval_data(self, interval: dict, tracked: list,
                                   demographics: dict, misc_results: dict,
                                   smoothed_count: int):
        """Accumulate detection data for current interval."""
        interval['people_count'] = len(tracked)
        interval['smoothed_count'] = smoothed_count

        for track_id in tracked:
            misc = misc_results.get(track_id, {})
            demo = demographics.get(track_id, {})

            if misc.get('is_misc', False):
                # Count in misc
                interval['misc_count'] += 1
                for reason in misc.get('reasons', []):
                    interval['misc_reasons'][reason] = \
                        interval['misc_reasons'].get(reason, 0) + 1
                continue  # Skip demographics for misc

            # Analyzable person — count demographics
            gender = demo.get('gender', 'Unknown')
            age_group = demo.get('age_group', 'Unknown')

            if gender in ('Male', 'Boy'):
                interval['male_count'] += 1
            elif gender in ('Female', 'Girl'):
                interval['female_count'] += 1

            if age_group in interval['age_groups']:
                interval['age_groups'][age_group] += 1

        # Dominant age group
        if interval['people_count'] > 0:
            dominant = max(interval['age_groups'], key=interval['age_groups'].get)
            if interval['age_groups'][dominant] > 0:
                interval['avg_age_group'] = dominant

    # =========================================================================
    # SUMMARY GENERATION
    # =========================================================================

    def _generate_summary(self, interval_data: list, engagement_data: dict,
                          duration: float, fps: float, misc_summary: dict,
                          frame_height: int, valid_tracks: dict) -> dict:
        """Generate comprehensive summary statistics."""

        total_people = len(valid_tracks)
        misc_count = misc_summary.get('miscellaneous_count', 0)
        analyzable_count = total_people - misc_count if total_people >= misc_count else total_people

        # Engaged (only from analyzable tracks)
        engaged_people = sum(
            1 for tid, e in engagement_data.items()
            if e['classification'] in ['Engaged', 'Highly Engaged']
            and not self.misc_handler.is_misc(tid)
        )
        non_engaged_people = total_people - engaged_people

        # Gender
        male_total = sum(i['male_count'] for i in interval_data)
        female_total = sum(i['female_count'] for i in interval_data)
        gender_total = male_total + female_total

        # Age
        age_totals = defaultdict(int)
        for interval in interval_data:
            for ag, count in interval['age_groups'].items():
                age_totals[ag] += count
        dominant_age = max(age_totals, key=age_totals.get) if age_totals else 'Unknown'

        # Peak times
        peak_intervals = sorted(interval_data, key=lambda x: x['people_count'], reverse=True)[:3]
        peak_times = [i['video_time'] for i in peak_intervals]

        # Engagement distribution
        eng_dist = {
            'No Interaction': 0, 'Glance': 0, 'Viewed': 0,
            'Engaged': 0, 'Highly Engaged': 0
        }
        for e in engagement_data.values():
            c = e['classification']
            if c in eng_dist:
                eng_dist[c] += 1

        # Rates
        engagement_rate = (engaged_people / total_people * 100) if total_people > 0 else 0
        attention_rate = sum(1 for e in engagement_data.values()
                            if e['classification'] != 'No Interaction') / total_people * 100 if total_people > 0 else 0
        avg_dwell = np.mean([e['dwell_time'] for e in engagement_data.values()]) if engagement_data else 0

        # Misc reasons aggregated
        all_misc_reasons = {}
        for interval in interval_data:
            for reason, count in interval.get('misc_reasons', {}).items():
                all_misc_reasons[reason] = all_misc_reasons.get(reason, 0) + count

        # --- TRP Calculation ---
        trp_result = self.trp_calculator.calculate(
            total_footfall=total_people,
            engaged_people=engaged_people,
            avg_dwell_time=float(avg_dwell),
            repeat_viewers=self.trp_calculator._count_repeat_viewers(valid_tracks),
            unique_viewers=total_people,
            peak_crowd_count=self.peak_crowd_count
        )

        return {
            'totalPeople': total_people,
            'analyzableCount': analyzable_count,
            'miscellaneousCount': misc_count,
            'miscReasons': all_misc_reasons,
            'engagedPeople': engaged_people,
            'nonEngagedPeople': non_engaged_people,
            'engagementRate': round(engagement_rate, 2),
            'attentionRate': round(attention_rate, 2),
            'avgDwellTime': round(float(avg_dwell), 2),
            'maleCount': male_total,
            'femaleCount': female_total,
            'malePercentage': round(male_total / gender_total * 100, 1) if gender_total > 0 else 0,
            'femalePercentage': round(female_total / gender_total * 100, 1) if gender_total > 0 else 0,
            'dominantAgeGroup': dominant_age,
            'ageDistribution': dict(age_totals),
            'peakTimes': peak_times,
            'peakCrowdDensity': self.peak_crowd_count,
            'engagementDistribution': eng_dist,
            'trpScore': trp_result['trp_score'],
            'trpBreakdown': trp_result['breakdown'],
            'outdoorTRP': trp_result['trp_score'],  # Backward compat
            'videoDuration': round(duration, 2),
            'repeatViewers': self.trp_calculator._count_repeat_viewers(valid_tracks)
        }

    # =========================================================================
    # BACKEND COMMUNICATION
    # =========================================================================

    def _send_progress(self, video_id: str, progress: int, current: int, total: int):
        try:
            requests.post(
                f"{self.backend_url}/api/analytics/progress",
                json={'videoId': video_id, 'progress': progress,
                      'currentFrame': current, 'totalFrames': total},
                timeout=5
            )
        except Exception as e:
            print(f"⚠️ Failed to send progress: {e}")

    def _send_results(self, video_id: str, interval_data: list, summary: dict):
        try:
            response = requests.post(
                f"{self.backend_url}/api/analytics",
                json={'videoId': video_id, 'intervalData': interval_data,
                      'summary': summary, 'status': 'completed'},
                timeout=30
            )
            if response.ok:
                print(f"✅ Results sent for video: {video_id}")
            else:
                print(f"⚠️ Backend error: {response.text}")
        except Exception as e:
            print(f"❌ Failed to send results: {e}")

    def _send_error(self, video_id: str, error: str):
        try:
            requests.post(
                f"{self.backend_url}/api/analytics",
                json={'videoId': video_id, 'status': 'error', 'error': error},
                timeout=10
            )
        except Exception as e:
            print(f"❌ Failed to send error status: {e}")
