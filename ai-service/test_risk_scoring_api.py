"""
Integration tests for Risk Scoring API endpoints
Task 5.3.1: Build risk scoring model
"""

import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


class TestRiskScoringAPI:
    """Test suite for Risk Scoring API endpoints"""
    
    def test_compute_risk_score_success(self):
        """Test successful risk score computation"""
        request_data = {
            "student_data": {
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
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Check response structure
        assert "student_id" in data
        assert "risk_score" in data
        assert "risk_level" in data
        assert "risk_probability" in data
        assert "explanation" in data
        assert "top_factors" in data
        assert "shap_values" in data
        assert "features_used" in data
        assert "model_version" in data
        assert "computed_at" in data
        
        # Check data types and ranges
        assert data["student_id"] == "student_123"
        assert 0 <= data["risk_score"] <= 100
        assert data["risk_level"] in ["low", "medium", "high"]
        assert 0.0 <= data["risk_probability"] <= 1.0
        assert isinstance(data["explanation"], str)
        assert isinstance(data["top_factors"], list)
        assert len(data["top_factors"]) <= 3
    
    def test_compute_risk_score_minimal_data(self):
        """Test risk score computation with minimal data"""
        request_data = {
            "student_data": {
                "student_id": "student_minimal"
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["student_id"] == "student_minimal"
        assert 0 <= data["risk_score"] <= 100
    
    def test_compute_risk_score_high_risk_student(self):
        """Test risk score for high-risk student"""
        request_data = {
            "student_data": {
                "student_id": "high_risk_student",
                "attendance_rate_30d": 0.50,
                "consecutive_absences": 7,
                "assignments_not_submitted_30d": 5,
                "lms_logins_30d": 3,
                "current_gpa": 1.8,
                "gpa_trend": -0.6,
                "failed_courses_current_term": 3
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Should be classified as high risk
        assert data["risk_level"] == "high"
        assert data["risk_score"] >= 75
        assert "Risk elevated due to:" in data["explanation"]
    
    def test_compute_risk_score_low_risk_student(self):
        """Test risk score for low-risk student"""
        request_data = {
            "student_data": {
                "student_id": "low_risk_student",
                "attendance_rate_30d": 0.95,
                "consecutive_absences": 0,
                "assignments_not_submitted_30d": 0,
                "lms_logins_30d": 25,
                "current_gpa": 3.7,
                "gpa_trend": 0.2,
                "failed_courses_current_term": 0
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Should be classified as low risk
        assert data["risk_level"] == "low"
        assert data["risk_score"] < 50
    
    def test_compute_risk_score_invalid_data(self):
        """Test risk score with invalid data"""
        request_data = {
            "student_data": {
                "student_id": "invalid_student",
                "attendance_rate_30d": 1.5,  # Invalid: > 1.0
                "current_gpa": 5.0  # Invalid: > 4.0
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_batch_compute_risk_scores_success(self):
        """Test batch risk score computation"""
        request_data = {
            "students_data": [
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
        }
        
        response = client.post("/api/v1/risk/batch-compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Check response structure
        assert "results" in data
        assert "total_students" in data
        assert "high_risk_count" in data
        assert "medium_risk_count" in data
        assert "low_risk_count" in data
        assert "processing_time_ms" in data
        assert "model_version" in data
        
        # Check data
        assert data["total_students"] == 3
        assert len(data["results"]) == 3
        assert data["high_risk_count"] + data["medium_risk_count"] + data["low_risk_count"] == 3
    
    def test_batch_compute_empty_list(self):
        """Test batch compute with empty student list"""
        request_data = {
            "students_data": []
        }
        
        response = client.post("/api/v1/risk/batch-compute", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_batch_compute_too_many_students(self):
        """Test batch compute with too many students"""
        request_data = {
            "students_data": [
                {"student_id": f"student_{i}"}
                for i in range(1001)  # Exceeds limit of 1000
            ]
        }
        
        response = client.post("/api/v1/risk/batch-compute", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_batch_compute_single_student(self):
        """Test batch compute with single student"""
        request_data = {
            "students_data": [
                {
                    "student_id": "single_student",
                    "attendance_rate_30d": 0.80,
                    "current_gpa": 3.2
                }
            ]
        }
        
        response = client.post("/api/v1/risk/batch-compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data["total_students"] == 1
        assert len(data["results"]) == 1
        assert data["results"][0]["student_id"] == "single_student"
    
    def test_risk_score_response_format(self):
        """Test that response format matches specification"""
        request_data = {
            "student_data": {
                "student_id": "format_test",
                "attendance_rate_30d": 0.75,
                "current_gpa": 3.0
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all required fields are present
        required_fields = [
            "student_id",
            "risk_score",
            "risk_level",
            "risk_probability",
            "explanation",
            "top_factors",
            "shap_values",
            "features_used",
            "model_version",
            "computed_at"
        ]
        
        for field in required_fields:
            assert field in data, f"Missing required field: {field}"
        
        # Verify top_factors structure
        for factor in data["top_factors"]:
            assert "feature" in factor
            assert "impact" in factor
            assert isinstance(factor["feature"], str)
            assert isinstance(factor["impact"], (int, float))
    
    def test_risk_score_with_all_features(self):
        """Test risk score computation with all features provided"""
        request_data = {
            "student_data": {
                "student_id": "complete_data",
                "attendance_rate_30d": 0.88,
                "attendance_rate_90d": 0.90,
                "consecutive_absences": 1,
                "late_arrivals_30d": 2,
                "assignments_submitted_on_time_30d": 8,
                "assignments_submitted_late_30d": 1,
                "assignments_not_submitted_30d": 0,
                "avg_submission_delay_hours": 5.0,
                "lms_logins_30d": 20,
                "avg_session_duration_minutes": 35,
                "forum_posts_30d": 4,
                "video_watch_completion_rate": 0.85,
                "current_gpa": 3.3,
                "gpa_trend": 0.1,
                "failed_courses_current_term": 0
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all features were used
        assert len(data["features_used"]) == 15
        
        # Verify SHAP values are present
        assert isinstance(data["shap_values"], dict)
        
        # Verify explanation is generated
        assert len(data["explanation"]) > 0


class TestRiskScoringAPIEdgeCases:
    """Test edge cases for Risk Scoring API"""
    
    def test_missing_student_id(self):
        """Test request without student_id"""
        request_data = {
            "student_data": {
                "attendance_rate_30d": 0.80
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_negative_values(self):
        """Test with negative values (should be rejected)"""
        request_data = {
            "student_data": {
                "student_id": "negative_test",
                "attendance_rate_30d": -0.5,  # Invalid
                "consecutive_absences": -1  # Invalid
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_boundary_values(self):
        """Test with boundary values"""
        request_data = {
            "student_data": {
                "student_id": "boundary_test",
                "attendance_rate_30d": 0.0,  # Minimum
                "attendance_rate_90d": 1.0,  # Maximum
                "current_gpa": 0.0,  # Minimum
                "video_watch_completion_rate": 1.0  # Maximum
            }
        }
        
        response = client.post("/api/v1/risk/compute", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        assert 0 <= data["risk_score"] <= 100
    
    def test_malformed_json(self):
        """Test with malformed JSON"""
        response = client.post(
            "/api/v1/risk/compute",
            data="not valid json",
            headers={"Content-Type": "application/json"}
        )
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_empty_request_body(self):
        """Test with empty request body"""
        response = client.post("/api/v1/risk/compute", json={})
        
        # Should return validation error
        assert response.status_code == 422


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
