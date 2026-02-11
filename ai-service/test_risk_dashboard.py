"""
Unit tests for Risk Score Dashboard API
Task 5.3.3: Create risk score dashboard for staff
"""

import pytest
from fastapi.testclient import TestClient
from datetime import datetime, timezone
from main import app

client = TestClient(app)


class TestRiskDashboard:
    """Test suite for risk score dashboard endpoints"""
    
    def test_get_risk_dashboard_basic(self):
        """Test basic risk dashboard retrieval"""
        request_data = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify response structure
        assert "students" in data
        assert "total_count" in data
        assert "filtered_count" in data
        assert "high_risk_count" in data
        assert "medium_risk_count" in data
        assert "low_risk_count" in data
        assert "page" in data
        assert "page_size" in data
        assert "total_pages" in data
        assert "generated_at" in data
        
        # Verify students list
        assert isinstance(data["students"], list)
        assert len(data["students"]) <= request_data["page_size"]
        
        # Verify each student entry has required fields
        if len(data["students"]) > 0:
            student = data["students"][0]
            assert "student_id" in student
            assert "student_name" in student
            assert "risk_score" in student
            assert "risk_level" in student
            assert "risk_probability" in student
            assert "explanation" in student
            assert "top_factors" in student
            assert "intervention_status" in student
            assert "computed_at" in student
            assert "model_version" in student
    
    def test_get_risk_dashboard_filter_by_risk_level(self):
        """Test filtering dashboard by risk level"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "risk_level": "high"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students are high risk
        for student in data["students"]:
            assert student["risk_level"] == "high"
            assert student["risk_score"] >= 75
    
    def test_get_risk_dashboard_filter_by_min_risk_score(self):
        """Test filtering dashboard by minimum risk score"""
        min_score = 75
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "min_risk_score": min_score
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students meet minimum score
        for student in data["students"]:
            assert student["risk_score"] >= min_score
    
    def test_get_risk_dashboard_filter_by_max_risk_score(self):
        """Test filtering dashboard by maximum risk score"""
        max_score = 60
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "max_risk_score": max_score
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students meet maximum score
        for student in data["students"]:
            assert student["risk_score"] <= max_score
    
    def test_get_risk_dashboard_filter_by_score_range(self):
        """Test filtering dashboard by risk score range"""
        min_score = 50
        max_score = 80
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "min_risk_score": min_score,
                "max_risk_score": max_score
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students are within range
        for student in data["students"]:
            assert min_score <= student["risk_score"] <= max_score
    
    def test_get_risk_dashboard_filter_by_class(self):
        """Test filtering dashboard by class ID"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "class_id": "class_10a"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students are from specified class
        for student in data["students"]:
            assert student["class_id"] == "class_10a"
    
    def test_get_risk_dashboard_filter_by_program(self):
        """Test filtering dashboard by program ID"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "program_id": "prog_science"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students are from specified program
        for student in data["students"]:
            assert student["program_id"] == "prog_science"
    
    def test_get_risk_dashboard_filter_by_intervention_status(self):
        """Test filtering dashboard by intervention status"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "intervention_status": "pending"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all returned students have pending intervention
        for student in data["students"]:
            assert student["intervention_status"] == "pending"
    
    def test_get_risk_dashboard_sort_by_risk_score_desc(self):
        """Test sorting dashboard by risk score (descending)"""
        request_data = {
            "tenant_id": "tenant_123",
            "sort_options": {
                "sort_by": "risk_score",
                "sort_order": "desc"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify students are sorted by risk score (descending)
        if len(data["students"]) > 1:
            for i in range(len(data["students"]) - 1):
                assert data["students"][i]["risk_score"] >= data["students"][i + 1]["risk_score"]
    
    def test_get_risk_dashboard_sort_by_risk_score_asc(self):
        """Test sorting dashboard by risk score (ascending)"""
        request_data = {
            "tenant_id": "tenant_123",
            "sort_options": {
                "sort_by": "risk_score",
                "sort_order": "asc"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify students are sorted by risk score (ascending)
        if len(data["students"]) > 1:
            for i in range(len(data["students"]) - 1):
                assert data["students"][i]["risk_score"] <= data["students"][i + 1]["risk_score"]
    
    def test_get_risk_dashboard_sort_by_student_name(self):
        """Test sorting dashboard by student name"""
        request_data = {
            "tenant_id": "tenant_123",
            "sort_options": {
                "sort_by": "student_name",
                "sort_order": "asc"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify students are sorted by name (ascending)
        if len(data["students"]) > 1:
            for i in range(len(data["students"]) - 1):
                assert data["students"][i]["student_name"] <= data["students"][i + 1]["student_name"]
    
    def test_get_risk_dashboard_pagination(self):
        """Test dashboard pagination"""
        # Get first page
        request_data_page1 = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 2
        }
        
        response1 = client.post("/api/v1/risk/dashboard", json=request_data_page1)
        assert response1.status_code == 200
        data1 = response1.json()
        
        # Get second page
        request_data_page2 = {
            "tenant_id": "tenant_123",
            "page": 2,
            "page_size": 2
        }
        
        response2 = client.post("/api/v1/risk/dashboard", json=request_data_page2)
        assert response2.status_code == 200
        data2 = response2.json()
        
        # Verify pagination metadata
        assert data1["page"] == 1
        assert data2["page"] == 2
        assert data1["page_size"] == 2
        assert data2["page_size"] == 2
        
        # Verify different students on different pages
        if len(data1["students"]) > 0 and len(data2["students"]) > 0:
            student_ids_page1 = {s["student_id"] for s in data1["students"]}
            student_ids_page2 = {s["student_id"] for s in data2["students"]}
            assert student_ids_page1.isdisjoint(student_ids_page2)
    
    def test_get_risk_dashboard_combined_filters(self):
        """Test dashboard with multiple filters combined"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "risk_level": "high",
                "min_risk_score": 80,
                "intervention_status": "pending"
            },
            "sort_options": {
                "sort_by": "risk_score",
                "sort_order": "desc"
            },
            "page": 1,
            "page_size": 10
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify all filters are applied
        for student in data["students"]:
            assert student["risk_level"] == "high"
            assert student["risk_score"] >= 80
            assert student["intervention_status"] == "pending"
        
        # Verify sorting
        if len(data["students"]) > 1:
            for i in range(len(data["students"]) - 1):
                assert data["students"][i]["risk_score"] >= data["students"][i + 1]["risk_score"]
    
    def test_get_risk_dashboard_missing_tenant_id(self):
        """Test dashboard request without tenant ID"""
        request_data = {
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_get_risk_dashboard_invalid_page(self):
        """Test dashboard request with invalid page number"""
        request_data = {
            "tenant_id": "tenant_123",
            "page": 0,  # Invalid: must be >= 1
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_get_risk_dashboard_invalid_page_size(self):
        """Test dashboard request with invalid page size"""
        request_data = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 150  # Invalid: max is 100
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_get_risk_dashboard_summary(self):
        """Test risk dashboard summary endpoint"""
        response = client.get("/api/v1/risk/dashboard/summary?tenant_id=tenant_123")
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify summary structure
        assert "total_students" in data
        assert "high_risk_count" in data
        assert "high_risk_percentage" in data
        assert "medium_risk_count" in data
        assert "medium_risk_percentage" in data
        assert "low_risk_count" in data
        assert "low_risk_percentage" in data
        assert "avg_risk_score" in data
        assert "students_needing_intervention" in data
        assert "interventions_in_progress" in data
        assert "interventions_completed" in data
        assert "last_updated" in data
        
        # Verify data types
        assert isinstance(data["total_students"], int)
        assert isinstance(data["high_risk_count"], int)
        assert isinstance(data["high_risk_percentage"], (int, float))
        assert isinstance(data["avg_risk_score"], (int, float))
        
        # Verify percentages sum to ~100%
        total_percentage = (
            data["high_risk_percentage"] +
            data["medium_risk_percentage"] +
            data["low_risk_percentage"]
        )
        assert 99.0 <= total_percentage <= 101.0  # Allow for rounding
        
        # Verify counts sum to total
        total_count = (
            data["high_risk_count"] +
            data["medium_risk_count"] +
            data["low_risk_count"]
        )
        assert total_count == data["total_students"]
    
    def test_get_risk_dashboard_summary_missing_tenant_id(self):
        """Test summary endpoint without tenant ID"""
        response = client.get("/api/v1/risk/dashboard/summary")
        
        # Should return validation error
        assert response.status_code == 422
    
    def test_risk_dashboard_privacy_fields(self):
        """Test that dashboard includes privacy-related fields"""
        request_data = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify each student entry has intervention tracking
        if len(data["students"]) > 0:
            student = data["students"][0]
            assert "intervention_status" in student
            assert student["intervention_status"] in ["none", "pending", "in_progress", "completed"]
            
            # If intervention exists, should have date
            if student["intervention_status"] != "none":
                # last_intervention_date can be None for pending status
                assert "last_intervention_date" in student
    
    def test_risk_dashboard_explainability(self):
        """Test that dashboard includes explainability data"""
        request_data = {
            "tenant_id": "tenant_123",
            "filters": {
                "risk_level": "high"
            },
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify high-risk students have explanations
        for student in data["students"]:
            assert "explanation" in student
            assert len(student["explanation"]) > 0
            
            # Should have top contributing factors
            assert "top_factors" in student
            assert isinstance(student["top_factors"], list)
            
            # High-risk students should have factors
            if student["risk_level"] == "high":
                assert len(student["top_factors"]) > 0
                
                # Each factor should have feature and impact
                for factor in student["top_factors"]:
                    assert "feature" in factor
                    assert "impact" in factor
                    assert 0.0 <= factor["impact"] <= 1.0
    
    def test_risk_dashboard_model_version_tracking(self):
        """Test that dashboard tracks model version"""
        request_data = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 20
        }
        
        response = client.post("/api/v1/risk/dashboard", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        # Verify each student has model version
        for student in data["students"]:
            assert "model_version" in student
            assert len(student["model_version"]) > 0
            assert "risk-model" in student["model_version"]


class TestRiskDashboardIntegration:
    """Integration tests for risk dashboard with other components"""
    
    def test_dashboard_with_risk_scoring(self):
        """Test dashboard integration with risk scoring"""
        # First, compute a risk score
        risk_request = {
            "student_data": {
                "student_id": "student_test_001",
                "attendance_rate_30d": 0.65,
                "consecutive_absences": 4,
                "assignments_not_submitted_30d": 3,
                "current_gpa": 2.3
            }
        }
        
        risk_response = client.post("/api/v1/risk/compute", json=risk_request)
        assert risk_response.status_code == 200
        risk_data = risk_response.json()
        
        # Verify risk score was computed
        assert "risk_score" in risk_data
        assert "risk_level" in risk_data
        assert "explanation" in risk_data
        
        # Now get dashboard (in production, this would include the computed score)
        dashboard_request = {
            "tenant_id": "tenant_123",
            "page": 1,
            "page_size": 20
        }
        
        dashboard_response = client.post("/api/v1/risk/dashboard", json=dashboard_request)
        assert dashboard_response.status_code == 200
        dashboard_data = dashboard_response.json()
        
        # Verify dashboard structure matches risk score structure
        if len(dashboard_data["students"]) > 0:
            student = dashboard_data["students"][0]
            assert "risk_score" in student
            assert "risk_level" in student
            assert "explanation" in student
            assert "top_factors" in student


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
