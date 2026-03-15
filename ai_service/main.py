"""
Crowd-Based Outdoor Advertising Analytics - AI Service
Flask API for video processing with YOLOv8, DeepFace, and tracking
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import threading
import requests
from analyzer import VideoAnalyzer
from live_analyzer import LiveAnalyzer

app = Flask(__name__)
CORS(app)

# Configuration
BACKEND_URL = os.environ.get('BACKEND_URL', 'http://localhost:5000')

# Initialize analyzers
video_analyzer = VideoAnalyzer(backend_url=BACKEND_URL)
live_analyzer = LiveAnalyzer(backend_url=BACKEND_URL)

# Active processing threads
processing_threads = {}


@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'service': 'AI Processing Service',
        'models_loaded': video_analyzer.models_loaded
    })


@app.route('/process', methods=['POST'])
def process_video():
    """
    Process uploaded video for analytics
    Runs asynchronously and sends results to backend
    """
    try:
        data = request.json
        video_id = data.get('videoId')
        video_path = data.get('videoPath')
        video_name = data.get('videoName', 'Unknown')

        if not video_id or not video_path:
            return jsonify({'error': 'videoId and videoPath are required'}), 400

        if not os.path.exists(video_path):
            return jsonify({'error': f'Video file not found: {video_path}'}), 404

        # Start processing in background thread
        thread = threading.Thread(
            target=video_analyzer.process_video,
            args=(video_id, video_path, video_name)
        )
        thread.start()
        processing_threads[video_id] = thread

        return jsonify({
            'success': True,
            'message': 'Processing started',
            'videoId': video_id
        })

    except Exception as e:
        print(f"❌ Process video error: {str(e)}")
        return jsonify({'error': str(e)}), 500


@app.route('/process/frame', methods=['POST'])
def process_live_frame():
    """
    Process a single frame from live feed
    Returns immediate results for real-time display
    """
    try:
        data = request.json
        session_id = data.get('sessionId')
        frame_data = data.get('frameData')  # Base64 encoded image
        timestamp = data.get('timestamp')

        if not session_id or not frame_data:
            return jsonify({'error': 'sessionId and frameData are required'}), 400

        # Process frame synchronously for low latency
        result = live_analyzer.process_frame(session_id, frame_data, timestamp)

        return jsonify({
            'success': True,
            'data': result
        })

    except Exception as e:
        print(f"❌ Process frame error: {str(e)}")
        return jsonify({'error': str(e)}), 500


@app.route('/session/start', methods=['POST'])
def start_live_session():
    """Start a new live analysis session"""
    try:
        data = request.json
        session_id = data.get('sessionId')
        camera_url = data.get('cameraUrl', None)  # Optional IP camera URL

        if not session_id:
            return jsonify({'error': 'sessionId is required'}), 400

        live_analyzer.start_session(session_id, camera_url)

        return jsonify({
            'success': True,
            'sessionId': session_id,
            'message': 'Live session started'
        })

    except Exception as e:
        print(f"❌ Start session error: {str(e)}")
        return jsonify({'error': str(e)}), 500


@app.route('/session/stop', methods=['POST'])
def stop_live_session():
    """Stop a live analysis session"""
    try:
        data = request.json
        session_id = data.get('sessionId')

        if not session_id:
            return jsonify({'error': 'sessionId is required'}), 400

        summary = live_analyzer.stop_session(session_id)

        return jsonify({
            'success': True,
            'sessionId': session_id,
            'summary': summary,
            'message': 'Live session stopped'
        })

    except Exception as e:
        print(f"❌ Stop session error: {str(e)}")
        return jsonify({'error': str(e)}), 500


@app.route('/status/<video_id>', methods=['GET'])
def get_processing_status(video_id):
    """Get processing status for a video"""
    if video_id in processing_threads:
        thread = processing_threads[video_id]
        return jsonify({
            'videoId': video_id,
            'status': 'completed' if not thread.is_alive() else 'processing'
        })
    return jsonify({'videoId': video_id, 'status': 'unknown'})


if __name__ == '__main__':
    print("""
╔════════════════════════════════════════════════════════════╗
║   Crowd-Based Outdoor Advertising Analytics - AI Service   ║
╠════════════════════════════════════════════════════════════╣
║   🧠 YOLOv8 + DeepFace + Tracking                         ║
║   🚀 Running on: http://localhost:5001                     ║
╚════════════════════════════════════════════════════════════╝
    """)
    app.run(host='0.0.0.0', port=5001, debug=False, threaded=True)
