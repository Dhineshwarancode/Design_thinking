"""
Smoke Test - Billboard Analytics Pipeline
Tests all modules with synthetic data to verify correct integration.
Run: python test_pipeline.py
"""

import sys
import traceback


def test_misc_handler():
    """Test MiscellaneousHandler classification logic."""
    print("🧪 Test 1: MiscellaneousHandler...")
    from misc_handler import MiscellaneousHandler

    handler = MiscellaneousHandler()

    # Test: low confidence → misc
    r1 = handler.classify(track_id=1, detection_confidence=0.20,
                          bbox=[100, 100, 200, 300], total_frames_seen=10,
                          face_detected=False, face_confidence=0.0)
    assert r1['is_misc'], "Low-confidence should be misc"
    assert 'low_confidence' in r1['reasons']
    assert 'no_face' in r1['reasons']
    assert r1['count_in_footfall'] is True
    assert r1['count_in_demographics'] is False

    # Test: high confidence + face → analyzable
    r2 = handler.classify(track_id=2, detection_confidence=0.85,
                          bbox=[100, 100, 300, 500], total_frames_seen=10,
                          face_detected=True, face_confidence=0.90)
    assert not r2['is_misc'], "High-confidence with face should be analyzable"
    assert r2['count_in_demographics'] is True

    # Test: too small
    r3 = handler.classify(track_id=3, detection_confidence=0.80,
                          bbox=[0, 0, 30, 30], total_frames_seen=10,
                          face_detected=True, face_confidence=0.80)
    assert r3['is_misc'], "Tiny bbox should be misc"
    assert 'too_small' in r3['reasons']

    # Test: transient
    r4 = handler.classify(track_id=4, detection_confidence=0.80,
                          bbox=[100, 100, 300, 500], total_frames_seen=1,
                          face_detected=True, face_confidence=0.80)
    assert r4['is_misc'], "1-frame detection should be misc"
    assert 'transient' in r4['reasons']

    # Summary
    summary = handler.get_misc_summary()
    assert summary['miscellaneous_count'] == 3
    assert summary['analyzable_count'] == 1
    assert summary['total_count'] == 4

    print("   ✅ MiscellaneousHandler: All tests passed")


def test_trp_calculator():
    """Test TRP score calculation."""
    print("🧪 Test 2: TRPCalculator...")
    from trp_calculator import TRPCalculator

    calc = TRPCalculator()

    result = calc.calculate(
        total_footfall=100,
        engaged_people=40,
        avg_dwell_time=12.0,
        repeat_viewers=10,
        unique_viewers=100,
        peak_crowd_count=50
    )

    assert 'trp_score' in result
    assert 'breakdown' in result
    assert 0 <= result['trp_score'] <= 100
    assert result['breakdown']['engagement_component'] > 0
    assert result['breakdown']['dwell_component'] > 0
    assert result['breakdown']['repeat_component'] > 0
    assert result['breakdown']['density_component'] > 0

    # Test zero case
    result_zero = calc.calculate(0, 0, 0, 0, 0, 0)
    assert result_zero['trp_score'] == 0

    print(f"   ✅ TRP Score = {result['trp_score']}, Breakdown = {result['breakdown']}")


def test_tracker():
    """Test ByteTracker tracking."""
    print("🧪 Test 3: ByteTracker...")
    from tracker import ByteTracker

    tracker = ByteTracker(max_disappeared=5)

    # Frame 1: 2 detections
    dets1 = [
        {'bbox': [100, 100, 200, 300], 'confidence': 0.90},
        {'bbox': [400, 100, 500, 300], 'confidence': 0.85}
    ]
    ids1 = tracker.update(dets1, frame_num=1)
    assert len(ids1) == 2, f"Expected 2 tracks, got {len(ids1)}"

    # Frame 2: same 2 people, slightly moved
    dets2 = [
        {'bbox': [105, 102, 205, 302], 'confidence': 0.88},
        {'bbox': [403, 98, 503, 298], 'confidence': 0.82}
    ]
    ids2 = tracker.update(dets2, frame_num=2)
    assert len(ids2) == 2, f"Expected 2 tracks, got {len(ids2)}"

    # IDs should be stable
    all_tracks = tracker.get_all_tracks()
    for tid, data in all_tracks.items():
        assert data['total_frames'] >= 1

    # Frame 3: 1 person disappears
    dets3 = [{'bbox': [110, 104, 210, 304], 'confidence': 0.87}]
    ids3 = tracker.update(dets3, frame_num=3)
    assert len(ids3) >= 1

    # Confidence history
    for tid in ids1:
        conf = tracker.get_avg_confidence(tid)
        assert 0 < conf <= 1, f"Invalid avg confidence: {conf}"

    print(f"   ✅ ByteTracker: Tracked {len(all_tracks)} unique people across 3 frames")


def test_engagement():
    """Test EngagementClassifier."""
    print("🧪 Test 4: EngagementClassifier...")
    from engagement import EngagementClassifier

    eng = EngagementClassifier(fps=10.0)

    # Short track → No Interaction or Glance
    r1 = eng.classify({'track_id': 1, 'total_frames': 1})
    assert r1['classification'] in ['No Interaction', 'Glance']
    assert r1['dwell_time'] < 1.0

    # Long track → Engaged or Highly Engaged
    r2 = eng.classify({'track_id': 2, 'total_frames': 100})
    assert r2['classification'] in ['Viewed', 'Engaged', 'Highly Engaged']
    assert r2['is_engaged'] or r2['classification'] == 'Viewed'

    # Engagement score should be between 0 and 1
    assert 0 <= r2['engagement_score'] <= 1.0

    print(f"   ✅ Engagement: 1-frame='{r1['classification']}', 100-frame='{r2['classification']}' (score={r2['engagement_score']})")


def test_demographics():
    """Test DemographicsAnalyzer voting system."""
    print("🧪 Test 5: DemographicsAnalyzer...")
    from demographics import DemographicsAnalyzer

    demo = DemographicsAnalyzer(use_deepface=False)  # Don't require DeepFace for test

    # Without DeepFace, should return default demographics
    result = demo.analyze_batch(
        frame=None, track_ids=[1, 2, 3], bboxes=None
    )
    assert len(result) == 3
    for tid in [1, 2, 3]:
        assert 'gender' in result[tid]
        assert 'age_group' in result[tid]
        assert 'confidence' in result[tid]

    print("   ✅ DemographicsAnalyzer: Voting system initialized correctly")


def test_full_pipeline():
    """Test that all modules integrate correctly."""
    print("🧪 Test 6: Full Pipeline Integration...")
    from tracker import ByteTracker
    from demographics import DemographicsAnalyzer
    from engagement import EngagementClassifier
    from misc_handler import MiscellaneousHandler
    from trp_calculator import TRPCalculator

    tracker = ByteTracker(max_disappeared=10)
    demographics = DemographicsAnalyzer(use_deepface=False)
    engagement = EngagementClassifier(fps=10.0)
    misc_handler = MiscellaneousHandler()
    trp_calc = TRPCalculator()

    # Simulate 5 frames
    for frame_num in range(1, 6):
        dets = [
            {'bbox': [100 + frame_num, 100, 200 + frame_num, 300], 'confidence': 0.90},
            {'bbox': [400, 200, 450, 280], 'confidence': 0.30},  # Low confidence
        ]
        tracked_ids = tracker.update(dets, frame_num)

        # Demographics (no frame needed without DeepFace)
        demo_results = demographics.analyze_batch(None, tracked_ids, None)

        # Misc classification
        for tid in tracked_ids:
            bbox = tracker.bboxes.get(tid, [0, 0, 0, 0])
            demo = demo_results.get(tid, {})
            misc_handler.classify(
                track_id=tid,
                detection_confidence=tracker.get_avg_confidence(tid),
                bbox=bbox,
                total_frames_seen=len(tracker.track_history.get(tid, [])),
                face_detected=demo.get('face_detected', False),
                face_confidence=demo.get('confidence', 0.0)
            )

    # Engagement
    all_tracks = tracker.get_all_tracks()
    eng_data = engagement.classify_all(all_tracks)

    # Misc summary
    misc_summary = misc_handler.get_misc_summary()

    # TRP
    engaged = sum(1 for e in eng_data.values() if e['is_engaged'])
    trp = trp_calc.calculate(
        total_footfall=len(all_tracks),
        engaged_people=engaged,
        avg_dwell_time=2.0,
        repeat_viewers=0,
        unique_viewers=len(all_tracks),
        peak_crowd_count=2
    )

    assert trp['trp_score'] >= 0
    assert misc_summary['total_count'] > 0

    print(f"   ✅ Pipeline: {len(all_tracks)} tracks, "
          f"{misc_summary['miscellaneous_count']} misc, "
          f"TRP={trp['trp_score']}")


if __name__ == '__main__':
    print("=" * 60)
    print("  Billboard Analytics — Pipeline Smoke Test")
    print("=" * 60)

    tests = [
        test_misc_handler,
        test_trp_calculator,
        test_tracker,
        test_engagement,
        test_demographics,
        test_full_pipeline
    ]

    passed = 0
    failed = 0

    for test_fn in tests:
        try:
            test_fn()
            passed += 1
        except Exception as e:
            failed += 1
            print(f"   ❌ FAILED: {e}")
            traceback.print_exc()
        print()

    print("=" * 60)
    print(f"  Results: {passed} passed, {failed} failed")
    print("=" * 60)

    sys.exit(0 if failed == 0 else 1)
