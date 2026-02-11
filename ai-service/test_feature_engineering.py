"""
Unit Tests for Feature Engineering Pipeline
Task 5.3.2: Implement feature engineering pipeline
"""

import pytest
from datetime import datetime, timedelta, timezone
from feature_engineering import (
    FeatureEngineeringPipeline,
    StudentFeatures,
    get_feature_pipeline
)


class TestFeatureEngineeringPipeline:
    """Test suite for feature engineering pipeline"""
    
    def setup_method(self):
        """Setup test fixtures"""
        self.pipeline = FeatureEngineeringPipeline()
        self.now = datetime.now(timezone.utc)
    
    def test_pipeline_initialization(self):
        """Test pipeline initializes correctly"""
        pipeline = FeatureEngineeringPipeline()
        assert pipeline is not None
        assert pipeline.cache_ttl == 3600
    
    def test_extract_features_complete_data(self):
        """Test feature extraction with complete data"""
        raw_data = self._create_complete_raw_data()
        
        features = self.pipeline.extract_features(raw_data)
        
        assert features.student_id == "student_123"
        assert features.tenant_id == "tenant_456"
        assert features.attendance_rate_30d >= 0.0
        assert features.attendance_rate_30d <= 1.0
        assert features.lms_logins_30d >= 0
        assert features.current_gpa >= 0.0
        assert features.current_gpa <= 4.0
    
    def test_extract_attendance_features(self):
        """Test attendance feature extraction"""
        attendance_records = [
            {"date": (self.now - timedelta(days=i)).isoformat(), "status": "present"}
            for i in range(20)
        ]
        # Add some absences
        attendance_records.extend([
            {"date": (self.now - timedelta(days=i)).isoformat(), "status": "absent"}
            for i in range(20, 25)
        ])
        
        features = self.pipeline._extract_attendance_features(attendance_records)
        
        assert "attendance_rate_7d" in features
        assert "attendance_rate_30d" in features
        assert "consecutive_absences" in features
        assert features["attendance_rate_30d"] == 20 / 25  # 20 present out of 25 total
    
    def test_consecutive_absences_calculation(self):
        """Test consecutive absences counting"""
        # Most recent 3 days absent
        attendance_records = [
            {"date": (self.now - timedelta(days=0)).isoformat(), "status": "absent"},
            {"date": (self.now - timedelta(days=1)).isoformat(), "status": "absent"},
            {"date": (self.now - timedelta(days=2)).isoformat(), "status": "absent"},
            {"date": (self.now - timedelta(days=3)).isoformat(), "status": "present"},
        ]
        
        consecutive = self.pipeline._count_consecutive_absences(attendance_records)
        assert consecutive == 3
    
    def test_extract_assignment_features(self):
        """Test assignment feature extraction"""
        assignments = []
        
        # On-time submissions
        for i in range(5):
            due_date = self.now - timedelta(days=i)
            submitted_date = due_date - timedelta(hours=1)
            assignments.append({
                "due_date": due_date.isoformat(),
                "submitted": True,
                "submitted_at": submitted_date.isoformat()
            })
        
        # Late submissions
        for i in range(5, 7):
            due_date = self.now - timedelta(days=i)
            submitted_date = due_date + timedelta(hours=24)
            assignments.append({
                "due_date": due_date.isoformat(),
                "submitted": True,
                "submitted_at": submitted_date.isoformat()
            })
        
        # Not submitted
        for i in range(7, 9):
            due_date = self.now - timedelta(days=i)
            assignments.append({
                "due_date": due_date.isoformat(),
                "submitted": False
            })
        
        features = self.pipeline._extract_assignment_features(assignments)
        
        assert features["assignments_submitted_on_time_30d"] == 5
        assert features["assignments_submitted_late_30d"] == 2
        assert features["assignments_not_submitted_30d"] == 2
        assert features["completion_rate_30d"] == 7 / 9  # 7 submitted out of 9 total
    
    def test_submission_delay_calculation(self):
        """Test average submission delay calculation"""
        assignments = [
            {
                "due_date": (self.now - timedelta(days=1)).isoformat(),
                "submitted": True,
                "submitted_at": (self.now - timedelta(days=1) + timedelta(hours=24)).isoformat()
            },
            {
                "due_date": (self.now - timedelta(days=2)).isoformat(),
                "submitted": True,
                "submitted_at": (self.now - timedelta(days=2) + timedelta(hours=48)).isoformat()
            }
        ]
        
        avg_delay = self.pipeline._calculate_avg_submission_delay(assignments)
        assert avg_delay == 36.0  # Average of 24 and 48 hours
    
    def test_extract_engagement_features(self):
        """Test LMS engagement feature extraction"""
        lms_sessions = [
            {
                "login_time": (self.now - timedelta(days=i)).isoformat(),
                "duration_minutes": 30
            }
            for i in range(15)
        ]
        
        forum_posts = [
            {"posted_at": (self.now - timedelta(days=i)).isoformat()}
            for i in range(5)
        ]
        
        video_views = [
            {
                "viewed_at": (self.now - timedelta(days=i)).isoformat(),
                "completion_percentage": 90
            }
            for i in range(10)
        ]
        
        resource_downloads = [
            {"downloaded_at": (self.now - timedelta(days=i)).isoformat()}
            for i in range(8)
        ]
        
        features = self.pipeline._extract_engagement_features(
            lms_sessions, forum_posts, video_views, resource_downloads
        )
        
        assert features["lms_logins_30d"] == 15
        assert features["avg_session_duration_minutes"] == 30.0
        assert features["forum_posts_30d"] == 5
        assert features["video_watch_completion_rate"] == 1.0  # All above 80%
        assert features["resource_downloads_30d"] == 8
    
    def test_video_completion_rate_calculation(self):
        """Test video completion rate calculation"""
        video_views = [
            {"completion_percentage": 90},  # Completed
            {"completion_percentage": 85},  # Completed
            {"completion_percentage": 50},  # Not completed
            {"completion_percentage": 30},  # Not completed
        ]
        
        completion_rate = self.pipeline._calculate_video_completion_rate(video_views)
        assert completion_rate == 0.5  # 2 out of 4 completed
    
    def test_extract_academic_features(self):
        """Test academic performance feature extraction"""
        grades = {
            "current_gpa": 3.5,
            "gpa_history": [
                {"date": "2025-09-01", "gpa": 3.2},
                {"date": "2025-12-01", "gpa": 3.4},
                {"date": "2026-02-01", "gpa": 3.5}
            ]
        }
        
        courses = [
            {"term": "current", "grade": "A"},
            {"term": "current", "grade": "B"},
            {"term": "current", "grade": "F"},
            {"term": "previous", "grade": "A"}
        ]
        
        features = self.pipeline._extract_academic_features(grades, courses)
        
        assert features["current_gpa"] == 3.5
        assert abs(features["gpa_trend"] - 0.3) < 0.01  # Use approximate comparison
        assert features["failed_courses_current_term"] == 1
    
    def test_gpa_trend_calculation(self):
        """Test GPA trend calculation"""
        # Improving GPA
        gpa_history_improving = [
            {"date": "2025-09-01", "gpa": 2.8},
            {"date": "2025-12-01", "gpa": 3.2},
            {"date": "2026-02-01", "gpa": 3.5}
        ]
        trend = self.pipeline._calculate_gpa_trend(gpa_history_improving)
        assert abs(trend - 0.7) < 0.01  # Use approximate comparison
        
        # Declining GPA
        gpa_history_declining = [
            {"date": "2025-09-01", "gpa": 3.5},
            {"date": "2025-12-01", "gpa": 3.2},
            {"date": "2026-02-01", "gpa": 2.8}
        ]
        trend = self.pipeline._calculate_gpa_trend(gpa_history_declining)
        assert abs(trend - (-0.7)) < 0.01  # Use approximate comparison
    
    def test_normalize_features(self):
        """Test feature normalization"""
        features = StudentFeatures(
            student_id="student_123",
            tenant_id="tenant_456",
            computed_at=self.now.isoformat(),
            attendance_rate_7d=0.85,
            attendance_rate_30d=0.80,
            attendance_rate_90d=0.82,
            consecutive_absences=3,
            late_arrivals_7d=1,
            late_arrivals_30d=2,
            assignments_submitted_on_time_7d=3,
            assignments_submitted_on_time_30d=12,
            assignments_submitted_late_7d=1,
            assignments_submitted_late_30d=2,
            assignments_not_submitted_7d=0,
            assignments_not_submitted_30d=1,
            avg_submission_delay_hours=12.0,
            completion_rate_30d=0.93,
            lms_logins_7d=5,
            lms_logins_30d=18,
            avg_session_duration_minutes=25.0,
            total_session_time_hours_30d=7.5,
            forum_posts_7d=1,
            forum_posts_30d=4,
            video_watch_completion_rate=0.85,
            resource_downloads_30d=6,
            current_gpa=3.2,
            gpa_trend=0.3,
            failed_courses_current_term=0
        )
        
        normalized = self.pipeline.normalize_features(features)
        
        # Check all values are between 0 and 1
        for key, value in normalized.items():
            assert 0.0 <= value <= 1.0, f"{key} = {value} is out of range [0, 1]"
        
        # Check specific normalizations
        assert normalized["attendance_rate_30d"] == 0.80
        assert normalized["current_gpa"] == 3.2 / 4.0
        assert normalized["consecutive_absences"] == 3 / 10.0
    
    def test_feature_to_dict(self):
        """Test StudentFeatures to_dict conversion"""
        features = StudentFeatures(
            student_id="student_123",
            tenant_id="tenant_456",
            computed_at=self.now.isoformat(),
            attendance_rate_7d=0.85,
            attendance_rate_30d=0.80,
            attendance_rate_90d=0.82,
            consecutive_absences=2,
            late_arrivals_7d=1,
            late_arrivals_30d=2,
            assignments_submitted_on_time_7d=3,
            assignments_submitted_on_time_30d=12,
            assignments_submitted_late_7d=1,
            assignments_submitted_late_30d=2,
            assignments_not_submitted_7d=0,
            assignments_not_submitted_30d=1,
            avg_submission_delay_hours=12.0,
            completion_rate_30d=0.93,
            lms_logins_7d=5,
            lms_logins_30d=18,
            avg_session_duration_minutes=25.0,
            total_session_time_hours_30d=7.5,
            forum_posts_7d=1,
            forum_posts_30d=4,
            video_watch_completion_rate=0.85,
            resource_downloads_30d=6,
            current_gpa=3.2,
            gpa_trend=0.3,
            failed_courses_current_term=0
        )
        
        feature_dict = features.to_dict()
        
        assert isinstance(feature_dict, dict)
        assert feature_dict["student_id"] == "student_123"
        assert feature_dict["attendance_rate_30d"] == 0.80
        assert feature_dict["current_gpa"] == 3.2
    
    def test_feature_to_json(self):
        """Test StudentFeatures to_json conversion"""
        features = StudentFeatures(
            student_id="student_123",
            tenant_id="tenant_456",
            computed_at=self.now.isoformat(),
            attendance_rate_7d=0.85,
            attendance_rate_30d=0.80,
            attendance_rate_90d=0.82,
            consecutive_absences=2,
            late_arrivals_7d=1,
            late_arrivals_30d=2,
            assignments_submitted_on_time_7d=3,
            assignments_submitted_on_time_30d=12,
            assignments_submitted_late_7d=1,
            assignments_submitted_late_30d=2,
            assignments_not_submitted_7d=0,
            assignments_not_submitted_30d=1,
            avg_submission_delay_hours=12.0,
            completion_rate_30d=0.93,
            lms_logins_7d=5,
            lms_logins_30d=18,
            avg_session_duration_minutes=25.0,
            total_session_time_hours_30d=7.5,
            forum_posts_7d=1,
            forum_posts_30d=4,
            video_watch_completion_rate=0.85,
            resource_downloads_30d=6,
            current_gpa=3.2,
            gpa_trend=0.3,
            failed_courses_current_term=0
        )
        
        json_str = features.to_json()
        
        assert isinstance(json_str, str)
        assert "student_123" in json_str
        assert "tenant_456" in json_str
    
    def test_singleton_pattern(self):
        """Test get_feature_pipeline returns singleton"""
        pipeline1 = get_feature_pipeline()
        pipeline2 = get_feature_pipeline()
        
        assert pipeline1 is pipeline2
    
    # Helper methods
    
    def _create_complete_raw_data(self) -> dict:
        """Create complete raw data for testing"""
        return {
            "student_id": "student_123",
            "tenant_id": "tenant_456",
            "attendance_records": [
                {"date": (self.now - timedelta(days=i)).isoformat(), "status": "present"}
                for i in range(20)
            ],
            "assignments": [
                {
                    "due_date": (self.now - timedelta(days=i)).isoformat(),
                    "submitted": True,
                    "submitted_at": (self.now - timedelta(days=i) - timedelta(hours=1)).isoformat()
                }
                for i in range(10)
            ],
            "lms_sessions": [
                {
                    "login_time": (self.now - timedelta(days=i)).isoformat(),
                    "duration_minutes": 30
                }
                for i in range(15)
            ],
            "forum_posts": [
                {"posted_at": (self.now - timedelta(days=i)).isoformat()}
                for i in range(5)
            ],
            "video_views": [
                {
                    "viewed_at": (self.now - timedelta(days=i)).isoformat(),
                    "completion_percentage": 85
                }
                for i in range(10)
            ],
            "resource_downloads": [
                {"downloaded_at": (self.now - timedelta(days=i)).isoformat()}
                for i in range(8)
            ],
            "grades": {
                "current_gpa": 3.5,
                "gpa_history": [
                    {"date": "2025-09-01", "gpa": 3.2},
                    {"date": "2026-02-01", "gpa": 3.5}
                ]
            },
            "courses": [
                {"term": "current", "grade": "A"},
                {"term": "current", "grade": "B"}
            ]
        }


class TestFeatureEngineeringEdgeCases:
    """Test edge cases and error handling"""
    
    def setup_method(self):
        """Setup test fixtures"""
        self.pipeline = FeatureEngineeringPipeline()
    
    def test_empty_attendance_records(self):
        """Test with no attendance records"""
        features = self.pipeline._extract_attendance_features([])
        
        assert features["attendance_rate_30d"] == 1.0  # Default to 100%
        assert features["consecutive_absences"] == 0
        assert features["late_arrivals_30d"] == 0
    
    def test_empty_assignments(self):
        """Test with no assignments"""
        features = self.pipeline._extract_assignment_features([])
        
        assert features["assignments_submitted_on_time_30d"] == 0
        assert features["assignments_not_submitted_30d"] == 0
        assert features["avg_submission_delay_hours"] == 0.0
        assert features["completion_rate_30d"] == 1.0  # Default to 100%
    
    def test_empty_lms_sessions(self):
        """Test with no LMS sessions"""
        features = self.pipeline._extract_engagement_features([], [], [], [])
        
        assert features["lms_logins_30d"] == 0
        assert features["avg_session_duration_minutes"] == 0.0
        assert features["video_watch_completion_rate"] == 1.0  # Default to 100%
    
    def test_missing_gpa_history(self):
        """Test with insufficient GPA history"""
        grades = {
            "current_gpa": 3.0,
            "gpa_history": [{"date": "2026-02-01", "gpa": 3.0}]
        }
        
        features = self.pipeline._extract_academic_features(grades, [])
        
        assert features["gpa_trend"] == 0.0  # No trend with single data point
    
    def test_invalid_date_formats(self):
        """Test with invalid date formats"""
        attendance_records = [
            {"date": "invalid-date", "status": "present"},
            {"date": None, "status": "present"}
        ]
        
        features = self.pipeline._extract_attendance_features(attendance_records)
        
        # Should handle gracefully without crashing
        assert features["attendance_rate_30d"] >= 0.0
    
    def test_normalize_extreme_values(self):
        """Test normalization with extreme values"""
        now = datetime.now(timezone.utc)
        features = StudentFeatures(
            student_id="student_123",
            tenant_id="tenant_456",
            computed_at=now.isoformat(),
            attendance_rate_7d=0.0,
            attendance_rate_30d=0.0,
            attendance_rate_90d=0.0,
            consecutive_absences=20,  # Very high
            late_arrivals_7d=15,
            late_arrivals_30d=30,
            assignments_submitted_on_time_7d=0,
            assignments_submitted_on_time_30d=0,
            assignments_submitted_late_7d=0,
            assignments_submitted_late_30d=0,
            assignments_not_submitted_7d=10,
            assignments_not_submitted_30d=30,
            avg_submission_delay_hours=200.0,  # Very high
            completion_rate_30d=0.0,
            lms_logins_7d=0,
            lms_logins_30d=0,
            avg_session_duration_minutes=0.0,
            total_session_time_hours_30d=0.0,
            forum_posts_7d=0,
            forum_posts_30d=0,
            video_watch_completion_rate=0.0,
            resource_downloads_30d=0,
            current_gpa=0.0,
            gpa_trend=-2.0,  # Very negative
            failed_courses_current_term=5
        )
        
        normalized = self.pipeline.normalize_features(features)
        
        # All values should still be capped at 0-1
        for key, value in normalized.items():
            assert 0.0 <= value <= 1.0, f"{key} = {value} is out of range"
    
    def test_cache_without_redis(self):
        """Test caching when Redis is not available"""
        pipeline = FeatureEngineeringPipeline(redis_client=None)
        now = datetime.now(timezone.utc)
        
        features = StudentFeatures(
            student_id="student_123",
            tenant_id="tenant_456",
            computed_at=now.isoformat(),
            attendance_rate_7d=0.85,
            attendance_rate_30d=0.80,
            attendance_rate_90d=0.82,
            consecutive_absences=2,
            late_arrivals_7d=1,
            late_arrivals_30d=2,
            assignments_submitted_on_time_7d=3,
            assignments_submitted_on_time_30d=12,
            assignments_submitted_late_7d=1,
            assignments_submitted_late_30d=2,
            assignments_not_submitted_7d=0,
            assignments_not_submitted_30d=1,
            avg_submission_delay_hours=12.0,
            completion_rate_30d=0.93,
            lms_logins_7d=5,
            lms_logins_30d=18,
            avg_session_duration_minutes=25.0,
            total_session_time_hours_30d=7.5,
            forum_posts_7d=1,
            forum_posts_30d=4,
            video_watch_completion_rate=0.85,
            resource_downloads_30d=6,
            current_gpa=3.2,
            gpa_trend=0.3,
            failed_courses_current_term=0
        )
        
        result = pipeline.cache_features(features)
        assert result is False  # Should return False when Redis not available
    
    def test_get_cached_features_without_redis(self):
        """Test retrieving cached features when Redis is not available"""
        pipeline = FeatureEngineeringPipeline(redis_client=None)
        
        features = pipeline.get_cached_features("tenant_456", "student_123")
        assert features is None  # Should return None when Redis not available


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
