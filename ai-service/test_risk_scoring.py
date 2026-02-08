"""
Unit tests for Risk Scoring Model
Task 5.3.1: Build risk scoring model
"""

import pytest
from risk_scoring import RiskScoringModel, get_risk_scoring_model


class TestRiskScoringModel:
    """Test suite for RiskScoringModel"""
    
    def setup_method(self):
        """Setup test fixtures"""
        self.model = RiskScoringModel()
    
    def test_model_initialization(self):
        """Test model initializes correctly"""
        assert self.model is not None
        assert self.model.model_version == "risk-model-v1.0.0"
        assert len(self.model.feature_names) == 15
        assert "attendance_rate_30d" in self.model.feature_names
        assert "current_gpa" in self.model.feature_names
    
    def test_extract_features_complete_data(self):
        """Test feature extraction with complete student data"""
        student_data = {
            "student_id": "student_123",
            "attendance_rate_30d": 0.72,
            "attendance_rate_90d": 0.85,
            "consecutive_absences": 3,
            "late_arrivals_30d": 5,
            "assignments_submitted_on_time_30d": 4,
            "assignments_submitted_late_30d": 2,
            "assignments_not_submitted_30d": 1,
            "avg_submission_delay_hours": 18.5,
            "lms_logins_30d": 12,
            "avg_session_duration_minutes": 25,
            "forum_posts_30d": 2,
            "video_watch_completion_rate": 0.65,
            "current_gpa": 2.8,
            "gpa_trend": -0.3,
            "failed_courses_current_term": 1
        }
        
        features = self.model.extract_features(student_data)
        
        assert len(features) == 15
        assert features["attendance_rate_30d"] == 0.72
        assert features["consecutive_absences"] == 3
        assert features["current_gpa"] == 2.8
        assert features["gpa_trend"] == -0.3
    
    def test_extract_features_missing_data(self):
        """Test feature extraction with missing data (uses defaults)"""
        student_data = {
            "student_id": "student_456"
        }
        
        features = self.model.extract_features(student_data)
        
        assert len(features) == 15
        # Check defaults are applied
        assert features["attendance_rate_30d"] == 0.85
        assert features["consecutive_absences"] == 0
        assert features["current_gpa"] == 3.0
    
    def test_predict_risk_score_high_risk(self):
        """Test risk prediction for high-risk student"""
        features = {
            "attendance_rate_30d": 0.60,  # Low attendance
            "attendance_rate_90d": 0.65,
            "consecutive_absences": 5,  # Many absences
            "late_arrivals_30d": 8,
            "assignments_submitted_on_time_30d": 2,
            "assignments_submitted_late_30d": 3,
            "assignments_not_submitted_30d": 3,  # Missing assignments
            "avg_submission_delay_hours": 48.0,  # Late submissions
            "lms_logins_30d": 5,  # Low engagement
            "avg_session_duration_minutes": 10,  # Short sessions
            "forum_posts_30d": 0,
            "video_watch_completion_rate": 0.30,
            "current_gpa": 2.0,  # Low GPA
            "gpa_trend": -0.5,  # Declining
            "failed_courses_current_term": 2  # Failed courses
        }
        
        risk_probability = self.model.predict_risk_score(features)
        
        assert 0.0 <= risk_probability <= 1.0
        assert risk_probability > 0.7  # Should be high risk
    
    def test_predict_risk_score_low_risk(self):
        """Test risk prediction for low-risk student"""
        features = {
            "attendance_rate_30d": 0.95,  # High attendance
            "attendance_rate_90d": 0.93,
            "consecutive_absences": 0,
            "late_arrivals_30d": 1,
            "assignments_submitted_on_time_30d": 10,
            "assignments_submitted_late_30d": 0,
            "assignments_not_submitted_30d": 0,
            "avg_submission_delay_hours": 0.0,
            "lms_logins_30d": 25,  # High engagement
            "avg_session_duration_minutes": 45,
            "forum_posts_30d": 5,
            "video_watch_completion_rate": 0.90,
            "current_gpa": 3.5,  # High GPA
            "gpa_trend": 0.1,  # Improving
            "failed_courses_current_term": 0
        }
        
        risk_probability = self.model.predict_risk_score(features)
        
        assert 0.0 <= risk_probability <= 1.0
        assert risk_probability < 0.3  # Should be low risk
    
    def test_calculate_shap_values(self):
        """Test SHAP value calculation"""
        features = {
            "attendance_rate_30d": 0.60,
            "attendance_rate_90d": 0.65,
            "consecutive_absences": 5,
            "late_arrivals_30d": 8,
            "assignments_submitted_on_time_30d": 2,
            "assignments_submitted_late_30d": 3,
            "assignments_not_submitted_30d": 3,
            "avg_submission_delay_hours": 48.0,
            "lms_logins_30d": 5,
            "avg_session_duration_minutes": 10,
            "forum_posts_30d": 0,
            "video_watch_completion_rate": 0.30,
            "current_gpa": 2.0,
            "gpa_trend": -0.5,
            "failed_courses_current_term": 2
        }
        
        shap_values = self.model.calculate_shap_values(features)
        
        assert isinstance(shap_values, dict)
        assert len(shap_values) > 0
        
        # Check that SHAP values are normalized (sum to ~1.0)
        total = sum(shap_values.values())
        assert 0.99 <= total <= 1.01
        
        # Check that all values are between 0 and 1
        for value in shap_values.values():
            assert 0.0 <= value <= 1.0
    
    def test_generate_explanation_high_risk(self):
        """Test explanation generation for high-risk student"""
        features = {
            "attendance_rate_30d": 0.60,
            "attendance_rate_90d": 0.65,
            "consecutive_absences": 5,
            "late_arrivals_30d": 8,
            "assignments_submitted_on_time_30d": 2,
            "assignments_submitted_late_30d": 3,
            "assignments_not_submitted_30d": 3,
            "avg_submission_delay_hours": 48.0,
            "lms_logins_30d": 5,
            "avg_session_duration_minutes": 10,
            "forum_posts_30d": 0,
            "video_watch_completion_rate": 0.30,
            "current_gpa": 2.0,
            "gpa_trend": -0.5,
            "failed_courses_current_term": 2
        }
        
        shap_values = self.model.calculate_shap_values(features)
        explanation = self.model.generate_explanation(features, shap_values)
        
        assert isinstance(explanation, str)
        assert len(explanation) > 0
        assert "Risk elevated due to:" in explanation
    
    def test_generate_explanation_low_risk(self):
        """Test explanation generation for low-risk student"""
        features = {
            "attendance_rate_30d": 0.95,
            "attendance_rate_90d": 0.93,
            "consecutive_absences": 0,
            "late_arrivals_30d": 1,
            "assignments_submitted_on_time_30d": 10,
            "assignments_submitted_late_30d": 0,
            "assignments_not_submitted_30d": 0,
            "avg_submission_delay_hours": 0.0,
            "lms_logins_30d": 25,
            "avg_session_duration_minutes": 45,
            "forum_posts_30d": 5,
            "video_watch_completion_rate": 0.90,
            "current_gpa": 3.5,
            "gpa_trend": 0.1,
            "failed_courses_current_term": 0
        }
        
        shap_values = self.model.calculate_shap_values(features)
        explanation = self.model.generate_explanation(features, shap_values)
        
        assert isinstance(explanation, str)
        assert len(explanation) > 0
    
    def test_compute_risk_score_complete(self):
        """Test complete risk score computation"""
        student_data = {
            "student_id": "student_789",
            "attendance_rate_30d": 0.72,
            "attendance_rate_90d": 0.85,
            "consecutive_absences": 3,
            "late_arrivals_30d": 5,
            "assignments_submitted_on_time_30d": 4,
            "assignments_submitted_late_30d": 2,
            "assignments_not_submitted_30d": 1,
            "avg_submission_delay_hours": 18.5,
            "lms_logins_30d": 12,
            "avg_session_duration_minutes": 25,
            "forum_posts_30d": 2,
            "video_watch_completion_rate": 0.65,
            "current_gpa": 2.8,
            "gpa_trend": -0.3,
            "failed_courses_current_term": 1
        }
        
        result = self.model.compute_risk_score(student_data)
        
        # Check result structure
        assert "student_id" in result
        assert "risk_score" in result
        assert "risk_level" in result
        assert "risk_probability" in result
        assert "explanation" in result
        assert "top_factors" in result
        assert "shap_values" in result
        assert "features_used" in result
        assert "model_version" in result
        assert "computed_at" in result
        
        # Check data types and ranges
        assert result["student_id"] == "student_789"
        assert 0 <= result["risk_score"] <= 100
        assert result["risk_level"] in ["low", "medium", "high"]
        assert 0.0 <= result["risk_probability"] <= 1.0
        assert isinstance(result["explanation"], str)
        assert isinstance(result["top_factors"], list)
        assert len(result["top_factors"]) <= 3
        assert isinstance(result["shap_values"], dict)
        assert result["model_version"] == "risk-model-v1.0.0"
    
    def test_risk_level_classification(self):
        """Test risk level classification thresholds"""
        # High risk (>= 75)
        student_high = {
            "student_id": "high_risk",
            "attendance_rate_30d": 0.50,
            "consecutive_absences": 7,
            "assignments_not_submitted_30d": 5,
            "current_gpa": 1.8,
            "failed_courses_current_term": 3
        }
        result_high = self.model.compute_risk_score(student_high)
        assert result_high["risk_level"] == "high"
        assert result_high["risk_score"] >= 75
        
        # Low risk (< 50)
        student_low = {
            "student_id": "low_risk",
            "attendance_rate_30d": 0.95,
            "consecutive_absences": 0,
            "assignments_not_submitted_30d": 0,
            "current_gpa": 3.7,
            "failed_courses_current_term": 0
        }
        result_low = self.model.compute_risk_score(student_low)
        assert result_low["risk_level"] == "low"
        assert result_low["risk_score"] < 50
    
    def test_batch_compute_risk_scores(self):
        """Test batch risk score computation"""
        students_data = [
            {
                "student_id": "student_1",
                "attendance_rate_30d": 0.90,
                "current_gpa": 3.5
            },
            {
                "student_id": "student_2",
                "attendance_rate_30d": 0.60,
                "consecutive_absences": 5,
                "current_gpa": 2.0
            },
            {
                "student_id": "student_3",
                "attendance_rate_30d": 0.85,
                "current_gpa": 3.0
            }
        ]
        
        results = self.model.batch_compute_risk_scores(students_data)
        
        assert len(results) == 3
        assert all("student_id" in r for r in results)
        assert all("risk_score" in r for r in results)
    
    def test_batch_compute_with_errors(self):
        """Test batch computation handles individual errors gracefully"""
        students_data = [
            {
                "student_id": "student_1",
                "attendance_rate_30d": 0.90
            },
            {
                "student_id": None,  # Invalid data
                "attendance_rate_30d": 0.60
            },
            {
                "student_id": "student_3",
                "attendance_rate_30d": 0.85
            }
        ]
        
        results = self.model.batch_compute_risk_scores(students_data)
        
        # Should still process valid students
        assert len(results) == 3
        
        # Check that valid students were processed
        valid_results = [r for r in results if "error" not in r]
        assert len(valid_results) >= 2
    
    def test_top_factors_structure(self):
        """Test top factors have correct structure"""
        student_data = {
            "student_id": "student_test",
            "consecutive_absences": 5,
            "assignments_not_submitted_30d": 3,
            "lms_logins_30d": 5
        }
        
        result = self.model.compute_risk_score(student_data)
        
        assert "top_factors" in result
        assert isinstance(result["top_factors"], list)
        assert len(result["top_factors"]) <= 3
        
        for factor in result["top_factors"]:
            assert "feature" in factor
            assert "impact" in factor
            assert isinstance(factor["feature"], str)
            assert isinstance(factor["impact"], float)
            assert 0.0 <= factor["impact"] <= 1.0
    
    def test_singleton_pattern(self):
        """Test get_risk_scoring_model returns singleton"""
        model1 = get_risk_scoring_model()
        model2 = get_risk_scoring_model()
        
        assert model1 is model2
        assert model1.model_version == model2.model_version


class TestRiskScoringEdgeCases:
    """Test edge cases and boundary conditions"""
    
    def setup_method(self):
        """Setup test fixtures"""
        self.model = RiskScoringModel()
    
    def test_all_zeros(self):
        """Test with all zero values"""
        student_data = {
            "student_id": "student_zeros",
            "attendance_rate_30d": 0.0,
            "attendance_rate_90d": 0.0,
            "consecutive_absences": 0,
            "late_arrivals_30d": 0,
            "assignments_submitted_on_time_30d": 0,
            "assignments_submitted_late_30d": 0,
            "assignments_not_submitted_30d": 0,
            "avg_submission_delay_hours": 0.0,
            "lms_logins_30d": 0,
            "avg_session_duration_minutes": 0,
            "forum_posts_30d": 0,
            "video_watch_completion_rate": 0.0,
            "current_gpa": 0.0,
            "gpa_trend": 0.0,
            "failed_courses_current_term": 0
        }
        
        result = self.model.compute_risk_score(student_data)
        
        assert 0 <= result["risk_score"] <= 100
        assert result["risk_level"] in ["low", "medium", "high"]
    
    def test_all_maximum_values(self):
        """Test with all maximum values"""
        student_data = {
            "student_id": "student_max",
            "attendance_rate_30d": 1.0,
            "attendance_rate_90d": 1.0,
            "consecutive_absences": 0,
            "late_arrivals_30d": 0,
            "assignments_submitted_on_time_30d": 100,
            "assignments_submitted_late_30d": 0,
            "assignments_not_submitted_30d": 0,
            "avg_submission_delay_hours": 0.0,
            "lms_logins_30d": 100,
            "avg_session_duration_minutes": 120,
            "forum_posts_30d": 50,
            "video_watch_completion_rate": 1.0,
            "current_gpa": 4.0,
            "gpa_trend": 0.5,
            "failed_courses_current_term": 0
        }
        
        result = self.model.compute_risk_score(student_data)
        
        assert 0 <= result["risk_score"] <= 100
        assert result["risk_level"] == "low"
    
    def test_empty_student_data(self):
        """Test with minimal student data"""
        student_data = {
            "student_id": "student_minimal"
        }
        
        result = self.model.compute_risk_score(student_data)
        
        assert result["student_id"] == "student_minimal"
        assert 0 <= result["risk_score"] <= 100
    
    def test_negative_gpa_trend(self):
        """Test with negative GPA trend"""
        student_data = {
            "student_id": "student_declining",
            "current_gpa": 3.0,
            "gpa_trend": -0.8  # Significant decline
        }
        
        result = self.model.compute_risk_score(student_data)
        
        # Should detect declining performance
        assert result["risk_score"] > 0


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
