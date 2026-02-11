"""
API Integration Tests for Intervention Logging Endpoints
Task 5.3.4: Build explainability and intervention logging
"""

import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


class TestInterventionAPI:
    """Test suite for intervention logging API endpoints"""
    
    def test_log_intervention_success(self):
        """Test POST /api/v1/interventions - successful intervention logging"""
        request_data = {
            "student_id": "student_001",
            "risk_score_at_intervention": 85,
            "intervention_type": "one_on_one_meeting",
            "notes": "Discussed academic challenges and created action plan. Student committed to attending tutoring sessions.",
            "counselor_id": "counselor_123",
            "counselor_name": "Dr. Sarah Johnson",
            "tenant_id": "tenant_abc",
            "follow_up_date": "2026-02-15",
            "tags": ["attendance", "academic_support"]
        }
        
        response = client.post("/api/v1/interventions", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        
        assert data['student_id'] == "student_001"
        assert data['risk_score_at_intervention'] == 85
        assert data['intervention_type'] == "one_on_one_meeting"
        assert data['counselor_name'] == "Dr. Sarah Johnson"
        assert data['outcome'] == "pending"
        assert 'intervention_id' in data
        assert data['intervention_id'].startswith('intervention_')
    
    def test_log_intervention_invalid_type(self):
        """Test POST /api/v1/interventions - invalid intervention type"""
        request_data = {
            "student_id": "student_001",
            "risk_score_at_intervention": 85,
            "intervention_type": "invalid_type",
            "notes": "Test notes",
            "counselor_id": "counselor_123",
            "counselor_name": "Dr. Sarah Johnson",
            "tenant_id": "tenant_abc"
        }
        
        response = client.post("/api/v1/interventions", json=request_data)
        
        assert response.status_code == 400
        assert "Invalid intervention type" in response.json()['detail']
    
    def test_get_intervention_success(self):
        """Test GET /api/v1/interventions/{intervention_id} - successful retrieval"""
        # First, log an intervention
        request_data = {
            "student_id": "student_002",
            "risk_score_at_intervention": 78,
            "intervention_type": "tutoring_referral",
            "notes": "Referred student to math tutoring program.",
            "counselor_id": "counselor_456",
            "counselor_name": "Prof. John Smith",
            "tenant_id": "tenant_xyz"
        }
        
        create_response = client.post("/api/v1/interventions", json=request_data)
        assert create_response.status_code == 200
        intervention_id = create_response.json()['intervention_id']
        
        # Now retrieve it
        response = client.get(f"/api/v1/interventions/{intervention_id}")
        
        assert response.status_code == 200
        data = response.json()
        assert data['intervention_id'] == intervention_id
        assert data['student_id'] == "student_002"
    
    def test_get_intervention_not_found(self):
        """Test GET /api/v1/interventions/{intervention_id} - not found"""
        response = client.get("/api/v1/interventions/nonexistent_id")
        
        assert response.status_code == 404
        assert "not found" in response.json()['detail']
    
    def test_update_intervention_outcome_success(self):
        """Test PUT /api/v1/interventions/{intervention_id}/outcome - successful update"""
        # First, log an intervention
        request_data = {
            "student_id": "student_003",
            "risk_score_at_intervention": 90,
            "intervention_type": "academic_counseling",
            "notes": "Comprehensive academic counseling session.",
            "counselor_id": "counselor_789",
            "counselor_name": "Dr. Emily Brown",
            "tenant_id": "tenant_abc"
        }
        
        create_response = client.post("/api/v1/interventions", json=request_data)
        assert create_response.status_code == 200
        intervention_id = create_response.json()['intervention_id']
        
        # Update outcome
        outcome_data = {
            "outcome": "improved",
            "outcome_notes": "Student's attendance improved to 95% and grades increased by 15 points.",
            "recorded_by_id": "counselor_789",
            "recorded_by_name": "Dr. Emily Brown"
        }
        
        response = client.put(f"/api/v1/interventions/{intervention_id}/outcome", json=outcome_data)
        
        assert response.status_code == 200
        data = response.json()
        assert data['outcome'] == "improved"
        assert data['outcome_notes'] == "Student's attendance improved to 95% and grades increased by 15 points."
        assert data['outcome_recorded_at'] is not None
    
    def test_update_intervention_outcome_invalid(self):
        """Test PUT /api/v1/interventions/{intervention_id}/outcome - invalid outcome"""
        # First, log an intervention
        request_data = {
            "student_id": "student_004",
            "risk_score_at_intervention": 80,
            "intervention_type": "parent_contact",
            "notes": "Contacted parent about attendance.",
            "counselor_id": "counselor_123",
            "counselor_name": "Dr. Sarah Johnson",
            "tenant_id": "tenant_abc"
        }
        
        create_response = client.post("/api/v1/interventions", json=request_data)
        assert create_response.status_code == 200
        intervention_id = create_response.json()['intervention_id']
        
        # Try to update with invalid outcome
        outcome_data = {
            "outcome": "invalid_outcome"
        }
        
        response = client.put(f"/api/v1/interventions/{intervention_id}/outcome", json=outcome_data)
        
        assert response.status_code == 400
        assert "Invalid outcome" in response.json()['detail']
    
    def test_get_student_interventions(self):
        """Test GET /api/v1/interventions/student/{student_id} - retrieve student interventions"""
        student_id = "student_005"
        tenant_id = "tenant_abc"
        
        # Log multiple interventions for the same student
        for i in range(3):
            request_data = {
                "student_id": student_id,
                "risk_score_at_intervention": 75 + i,
                "intervention_type": "one_on_one_meeting",
                "notes": f"Meeting {i+1} with student.",
                "counselor_id": "counselor_123",
                "counselor_name": "Dr. Sarah Johnson",
                "tenant_id": tenant_id
            }
            
            response = client.post("/api/v1/interventions", json=request_data)
            assert response.status_code == 200
        
        # Retrieve student interventions
        response = client.get(f"/api/v1/interventions/student/{student_id}?tenant_id={tenant_id}")
        
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 3
        assert all(i['student_id'] == student_id for i in data)
    
    def test_get_student_interventions_with_limit(self):
        """Test GET /api/v1/interventions/student/{student_id} - with limit parameter"""
        student_id = "student_006"
        tenant_id = "tenant_abc"
        
        # Log multiple interventions
        for i in range(5):
            request_data = {
                "student_id": student_id,
                "risk_score_at_intervention": 80,
                "intervention_type": "tutoring_referral",
                "notes": f"Tutoring session {i+1}.",
                "counselor_id": "counselor_123",
                "counselor_name": "Dr. Sarah Johnson",
                "tenant_id": tenant_id
            }
            
            response = client.post("/api/v1/interventions", json=request_data)
            assert response.status_code == 200
        
        # Retrieve with limit
        response = client.get(f"/api/v1/interventions/student/{student_id}?tenant_id={tenant_id}&limit=2")
        
        assert response.status_code == 200
        data = response.json()
        assert len(data) == 2
    
    def test_get_counselor_interventions(self):
        """Test GET /api/v1/interventions/counselor/{counselor_id} - retrieve counselor interventions"""
        counselor_id = "counselor_999"
        tenant_id = "tenant_abc"
        
        # Log interventions for different students by same counselor
        for i in range(3):
            request_data = {
                "student_id": f"student_{100+i}",
                "risk_score_at_intervention": 75,
                "intervention_type": "academic_counseling",
                "notes": f"Counseling session {i+1}.",
                "counselor_id": counselor_id,
                "counselor_name": "Dr. Test Counselor",
                "tenant_id": tenant_id
            }
            
            response = client.post("/api/v1/interventions", json=request_data)
            assert response.status_code == 200
        
        # Retrieve counselor interventions
        response = client.get(f"/api/v1/interventions/counselor/{counselor_id}?tenant_id={tenant_id}")
        
        assert response.status_code == 200
        data = response.json()
        assert len(data) >= 3
        assert all(i['counselor_id'] == counselor_id for i in data)
    
    def test_get_intervention_analytics(self):
        """Test GET /api/v1/interventions/analytics - retrieve intervention analytics"""
        tenant_id = "tenant_analytics"
        
        # Log some interventions
        intervention_types = ["one_on_one_meeting", "tutoring_referral", "parent_contact"]
        
        for i, itype in enumerate(intervention_types):
            request_data = {
                "student_id": f"student_analytics_{i}",
                "risk_score_at_intervention": 75 + i * 5,
                "intervention_type": itype,
                "notes": f"Intervention {i+1}.",
                "counselor_id": "counselor_analytics",
                "counselor_name": "Dr. Analytics",
                "tenant_id": tenant_id
            }
            
            response = client.post("/api/v1/interventions", json=request_data)
            assert response.status_code == 200
        
        # Get analytics
        response = client.get(f"/api/v1/interventions/analytics?tenant_id={tenant_id}&days=30")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data['tenant_id'] == tenant_id
        assert data['total_interventions'] >= 3
        assert 'unique_students' in data
        assert 'unique_counselors' in data
        assert 'avg_risk_score_at_intervention' in data
        assert 'interventions_by_type' in data
        assert 'interventions_by_outcome' in data
    
    def test_get_retraining_dataset(self):
        """Test GET /api/v1/interventions/retraining-dataset - retrieve retraining dataset"""
        tenant_id = "tenant_retraining"
        
        # Log interventions with outcomes
        outcomes = ["improved", "declined", "dropped_out", "graduated"]
        
        for i, outcome in enumerate(outcomes):
            # Create intervention
            request_data = {
                "student_id": f"student_retraining_{i}",
                "risk_score_at_intervention": 80,
                "intervention_type": "one_on_one_meeting",
                "notes": f"Meeting {i+1}.",
                "counselor_id": "counselor_retraining",
                "counselor_name": "Dr. Retraining",
                "tenant_id": tenant_id
            }
            
            create_response = client.post("/api/v1/interventions", json=request_data)
            assert create_response.status_code == 200
            intervention_id = create_response.json()['intervention_id']
            
            # Update outcome
            outcome_data = {
                "outcome": outcome,
                "outcome_notes": f"Outcome: {outcome}"
            }
            
            outcome_response = client.put(f"/api/v1/interventions/{intervention_id}/outcome", json=outcome_data)
            assert outcome_response.status_code == 200
        
        # Get retraining dataset
        response = client.get(f"/api/v1/interventions/retraining-dataset?tenant_id={tenant_id}&min_interventions=1")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data['tenant_id'] == tenant_id
        assert data['total_examples'] >= 4
        assert len(data['examples']) >= 4
        
        # Check dataset format
        for example in data['examples']:
            assert 'student_id' in example
            assert 'risk_score_at_intervention' in example
            assert 'intervention_type' in example
            assert 'outcome' in example
            assert 'label' in example
            assert example['label'] in [0, 1]
    
    def test_retraining_dataset_insufficient_data(self):
        """Test GET /api/v1/interventions/retraining-dataset - insufficient data"""
        tenant_id = "tenant_insufficient"
        
        # Log only one intervention
        request_data = {
            "student_id": "student_insufficient",
            "risk_score_at_intervention": 80,
            "intervention_type": "one_on_one_meeting",
            "notes": "Single meeting.",
            "counselor_id": "counselor_insufficient",
            "counselor_name": "Dr. Insufficient",
            "tenant_id": tenant_id
        }
        
        create_response = client.post("/api/v1/interventions", json=request_data)
        assert create_response.status_code == 200
        intervention_id = create_response.json()['intervention_id']
        
        # Update outcome
        outcome_data = {
            "outcome": "improved"
        }
        
        outcome_response = client.put(f"/api/v1/interventions/{intervention_id}/outcome", json=outcome_data)
        assert outcome_response.status_code == 200
        
        # Request dataset with high minimum
        response = client.get(f"/api/v1/interventions/retraining-dataset?tenant_id={tenant_id}&min_interventions=100")
        
        assert response.status_code == 200
        data = response.json()
        
        assert data['total_examples'] == 0
        assert 'message' in data
        assert "Insufficient data" in data['message']


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
