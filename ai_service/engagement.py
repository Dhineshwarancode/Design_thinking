"""
Engagement Classifier - Classify viewer engagement based on dwell time
"""

class EngagementClassifier:
    """Classify viewer engagement based on time spent viewing"""

    def __init__(self, fps: float = 30.0):
        self.fps = fps
        self.thresholds = {'glance': 2.0, 'viewed': 5.0, 'engaged': 10.0}

    def set_fps(self, fps: float):
        self.fps = fps if fps > 0 else 30.0

    def classify(self, track_data: dict) -> dict:
        total_frames = track_data.get('total_frames', 0)
        dwell_time = total_frames / self.fps if self.fps > 0 else 0
        
        if dwell_time < 0.2:
            classification = 'No Interaction'
        elif dwell_time < 1.0:
            classification = 'Glance'
        elif dwell_time < 3.0:
            classification = 'Viewed'
        elif dwell_time < 8.0:
            classification = 'Engaged'
        else:
            classification = 'Highly Engaged'

        return {
            'track_id': track_data.get('track_id', 0),
            'dwell_time': round(dwell_time, 2),
            'dwell_frames': total_frames,
            'classification': classification,
            'is_engaged': classification in ['Engaged', 'Highly Engaged']
        }

    def classify_all(self, all_tracks: dict) -> dict:
        return {tid: self.classify(data) for tid, data in all_tracks.items()}
