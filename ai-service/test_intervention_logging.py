"""
Tests for Intervention Logging Module
Task 5.3.4: Build explainability and intervention logging
"""

import pytest
from datetime import datetime, timezone
from intervention_logging import (
    InterventionLogger,
    InterventionType,
    InterventionOutcome,
    get_intervention_logger
)


class TestInterventionLogger:
    """Test suite for InterventionLogger"""
    
    def setup_method(self):
        """Setup test fixtures"""
        self.logger = InterventionLogger()
        self.tenant_id = "tenant_test_123"
        self.student_id = "student_001"
        self.counselor_id = "counselor_001"
        self.counselor_name = "Dr. Sarah Johnson"
    
    def test_log_intervention_success(self):
        """Test successful intervention logging"""
        intervention = self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=85,
            intervention_type=InterventionType.ONE_ON_ONE_MEETING,
            notes="Discussed academic challenges and created action plan.",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=self.tenant_id,
            follow_up_date="2026-02-15",
            tags=["attendance", "academic_support"]
        )
        
        assert intervention['intervention_id'].startswith('intervention_')
        assert intervention['student_id'] == self.student_id
        assert intervention['risk_score_at_intervention'] == 85
        assert intervention['intervention_type'] == InterventionType.ONE_ON_ONE_MEETING.value
        assert intervention['counselor_id'] == self.counselor_id
        assert intervention['counselor_name'] == self.counselor_name
        assert intervention['tenant_id'] == self.tenant_id
        assert intervention['follow_up_date'] == "2026-02-15"
        assert intervention['tags'] == ["attendance", "academic_support"]
        assert intervention['outcome'] == InterventionOutcome.PENDING.value
        assert intervention['created_at'] is not None
    
    def test_log_intervention_without_optional_fields(self):
        """Test logging intervention without optional fields"""
        intervention = self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=75,
            intervention_type=InterventionType.TUTORING_REFERRAL,
            notes="Referred student to math tutoring program.",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=self.tenant_id
        )
        
        assert intervention['follow_up_date'] is None
        assert intervention['tags'] == []
        assert intervention['outcome'] == InterventionOutcome.PENDING.value
    
    def test_update_intervention_outcome_success(self):
        """Test successful outcome update"""
        # Log intervention first
        intervention = self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=85,
            intervention_type=InterventionType.ONE_ON_ONE_MEETING,
            notes="Initial meeting",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=self.tenant_id
        )
        
        intervention_id = intervention['intervention_id']
        
        # Update outcome
        updated = self.logger.update_intervention_outcome(
            intervention_id=intervention_id,
            outcome=InterventionOutcome.IMPROVED,
            outcome_notes="Student's attendance improved to 95%",
            recorded_by_id=self.counselor_id,
            recorded_by_name=self.counselor_name
        )
        
        assert updated['outcome'] == InterventionOutcome.IMPROVED.value
        assert updated['outcome_notes'] == "Student's attendance improved to 95%"
        assert updated['outcome_recorded_at'] is not None
        assert updated['outcome_recorded_by'] == self.counselor_id
    
    def test_update_intervention_outcome_not_found(self):
        """Test updating outcome for non-existent intervention"""
        with pytest.raises(ValueError, match="Intervention .* not found"):
            self.logger.update_intervention_outcome(
                intervention_id="nonexistent_id",
                outcome=InterventionOutcome.IMPROVED
            )
    
    def test_get_intervention_success(self):
        """Test retrieving intervention by ID"""
        # Log intervention
        intervention = self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=80,
            intervention_type=InterventionType.PARENT_CONTACT,
            notes="Contacted parent about attendance",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=self.tenant_id
        )
        
        intervention_id = intervention['intervention_id']
        
        # Retrieve intervention
        retrieved = self.logger.get_intervention(intervention_id)
        
        assert retrieved is not None
        assert retrieved['intervention_id'] == intervention_id
        assert retrieved['student_id'] == self.student_id
    
    def test_get_intervention_not_found(self):
        """Test retrieving non-existent intervention"""
        result = self.logger.get_intervention("nonexistent_id")
        assert result is None
    
    def test_get_student_interventions(self):
        """Test retrieving all interventions for a student"""
        # Log multiple interventions
        for i in range(3):
            self.logger.log_intervention(
                student_id=self.student_id,
                risk_score_at_intervention=80 + i,
                intervention_type=InterventionType.ONE_ON_ONE_MEETING,
                notes=f"Meeting {i+1}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
        
        # Retrieve student interventions
        interventions = self.logger.get_student_interventions(
            student_id=self.student_id,
            tenant_id=self.tenant_id
        )
        
        assert len(interventions) == 3
        # Should be sorted by most recent first
        assert interventions[0]['notes'] == "Meeting 3"
        assert interventions[1]['notes'] == "Meeting 2"
        assert interventions[2]['notes'] == "Meeting 1"
    
    def test_get_student_interventions_with_limit(self):
        """Test retrieving student interventions with limit"""
        # Log multiple interventions
        for i in range(5):
            self.logger.log_intervention(
                student_id=self.student_id,
                risk_score_at_intervention=80,
                intervention_type=InterventionType.ONE_ON_ONE_MEETING,
                notes=f"Meeting {i+1}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
        
        # Retrieve with limit
        interventions = self.logger.get_student_interventions(
            student_id=self.student_id,
            tenant_id=self.tenant_id,
            limit=2
        )
        
        assert len(interventions) == 2
    
    def test_get_counselor_interventions(self):
        """Test retrieving all interventions by a counselor"""
        # Log interventions for different students
        for i in range(3):
            self.logger.log_intervention(
                student_id=f"student_{i:03d}",
                risk_score_at_intervention=75,
                intervention_type=InterventionType.ACADEMIC_COUNSELING,
                notes=f"Counseling session {i+1}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
        
        # Retrieve counselor interventions
        interventions = self.logger.get_counselor_interventions(
            counselor_id=self.counselor_id,
            tenant_id=self.tenant_id
        )
        
        assert len(interventions) >= 3
        for intervention in interventions[:3]:
            assert intervention['counselor_id'] == self.counselor_id
    
    def test_get_interventions_by_outcome(self):
        """Test retrieving interventions by outcome"""
        # Log interventions with different outcomes
        for outcome in [InterventionOutcome.IMPROVED, InterventionOutcome.DECLINED, InterventionOutcome.PENDING]:
            intervention = self.logger.log_intervention(
                student_id=self.student_id,
                risk_score_at_intervention=80,
                intervention_type=InterventionType.ONE_ON_ONE_MEETING,
                notes=f"Meeting for {outcome.value}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
            
            if outcome != InterventionOutcome.PENDING:
                self.logger.update_intervention_outcome(
                    intervention_id=intervention['intervention_id'],
                    outcome=outcome
                )
        
        # Retrieve improved interventions
        improved = self.logger.get_interventions_by_outcome(
            outcome=InterventionOutcome.IMPROVED,
            tenant_id=self.tenant_id
        )
        
        assert len(improved) >= 1
        assert all(i['outcome'] == InterventionOutcome.IMPROVED.value for i in improved)
    
    def test_get_intervention_analytics(self):
        """Test intervention analytics generation"""
        # Log multiple interventions with different types and outcomes
        intervention_types = [
            InterventionType.ONE_ON_ONE_MEETING,
            InterventionType.TUTORING_REFERRAL,
            InterventionType.PARENT_CONTACT
        ]
        
        for i, itype in enumerate(intervention_types):
            intervention = self.logger.log_intervention(
                student_id=f"student_{i:03d}",
                risk_score_at_intervention=75 + i * 5,
                intervention_type=itype,
                notes=f"Intervention {i+1}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
            
            # Update some outcomes
            if i < 2:
                outcome = InterventionOutcome.IMPROVED if i == 0 else InterventionOutcome.DECLINED
                self.logger.update_intervention_outcome(
                    intervention_id=intervention['intervention_id'],
                    outcome=outcome
                )
        
        # Get analytics
        analytics = self.logger.get_intervention_analytics(
            tenant_id=self.tenant_id,
            days=30
        )
        
        assert analytics['tenant_id'] == self.tenant_id
        assert analytics['total_interventions'] >= 3
        assert analytics['unique_students'] >= 3
        assert analytics['unique_counselors'] >= 1
        assert analytics['avg_risk_score_at_intervention'] > 0
        assert 'interventions_by_type' in analytics
        assert 'interventions_by_outcome' in analytics
        assert 'success_rate_percentage' in analytics
    
    def test_get_retraining_dataset(self):
        """Test retraining dataset generation"""
        # Log interventions with completed outcomes
        outcomes = [
            InterventionOutcome.IMPROVED,
            InterventionOutcome.DECLINED,
            InterventionOutcome.DROPPED_OUT,
            InterventionOutcome.GRADUATED
        ]
        
        for i, outcome in enumerate(outcomes):
            intervention = self.logger.log_intervention(
                student_id=f"student_{i:03d}",
                risk_score_at_intervention=80,
                intervention_type=InterventionType.ONE_ON_ONE_MEETING,
                notes=f"Meeting {i+1}",
                counselor_id=self.counselor_id,
                counselor_name=self.counselor_name,
                tenant_id=self.tenant_id
            )
            
            self.logger.update_intervention_outcome(
                intervention_id=intervention['intervention_id'],
                outcome=outcome
            )
        
        # Get retraining dataset
        dataset = self.logger.get_retraining_dataset(
            tenant_id=self.tenant_id,
            min_interventions=1
        )
        
        assert len(dataset) >= 4
        
        # Check dataset format
        for example in dataset:
            assert 'student_id' in example
            assert 'risk_score_at_intervention' in example
            assert 'intervention_type' in example
            assert 'outcome' in example
            assert 'label' in example
            assert example['label'] in [0, 1]
    
    def test_get_retraining_dataset_insufficient_data(self):
        """Test retraining dataset with insufficient data"""
        # Log only one intervention
        intervention = self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=80,
            intervention_type=InterventionType.ONE_ON_ONE_MEETING,
            notes="Single meeting",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=self.tenant_id
        )
        
        self.logger.update_intervention_outcome(
            intervention_id=intervention['intervention_id'],
            outcome=InterventionOutcome.IMPROVED
        )
        
        # Request dataset with high minimum
        dataset = self.logger.get_retraining_dataset(
            tenant_id=self.tenant_id,
            min_interventions=10
        )
        
        assert len(dataset) == 0
    
    def test_intervention_type_enum(self):
        """Test intervention type enum values"""
        assert InterventionType.ONE_ON_ONE_MEETING.value == "one_on_one_meeting"
        assert InterventionType.ACADEMIC_COUNSELING.value == "academic_counseling"
        assert InterventionType.TUTORING_REFERRAL.value == "tutoring_referral"
        assert InterventionType.PARENT_CONTACT.value == "parent_contact"
        assert InterventionType.STUDY_PLAN_CREATED.value == "study_plan_created"
        assert InterventionType.ATTENDANCE_FOLLOW_UP.value == "attendance_follow_up"
        assert InterventionType.MENTAL_HEALTH_REFERRAL.value == "mental_health_referral"
        assert InterventionType.PEER_MENTORING.value == "peer_mentoring"
        assert InterventionType.COURSE_ADJUSTMENT.value == "course_adjustment"
        assert InterventionType.OTHER.value == "other"
    
    def test_intervention_outcome_enum(self):
        """Test intervention outcome enum values"""
        assert InterventionOutcome.IMPROVED.value == "improved"
        assert InterventionOutcome.NO_CHANGE.value == "no_change"
        assert InterventionOutcome.DECLINED.value == "declined"
        assert InterventionOutcome.DROPPED_OUT.value == "dropped_out"
        assert InterventionOutcome.GRADUATED.value == "graduated"
        assert InterventionOutcome.TRANSFERRED.value == "transferred"
        assert InterventionOutcome.PENDING.value == "pending"
    
    def test_get_intervention_logger_singleton(self):
        """Test that get_intervention_logger returns singleton instance"""
        logger1 = get_intervention_logger()
        logger2 = get_intervention_logger()
        
        assert logger1 is logger2
    
    def test_tenant_isolation(self):
        """Test that interventions are isolated by tenant"""
        tenant1 = "tenant_001"
        tenant2 = "tenant_002"
        
        # Log interventions for different tenants
        self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=80,
            intervention_type=InterventionType.ONE_ON_ONE_MEETING,
            notes="Tenant 1 meeting",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=tenant1
        )
        
        self.logger.log_intervention(
            student_id=self.student_id,
            risk_score_at_intervention=85,
            intervention_type=InterventionType.ACADEMIC_COUNSELING,
            notes="Tenant 2 meeting",
            counselor_id=self.counselor_id,
            counselor_name=self.counselor_name,
            tenant_id=tenant2
        )
        
        # Retrieve interventions for tenant 1
        tenant1_interventions = self.logger.get_student_interventions(
            student_id=self.student_id,
            tenant_id=tenant1
        )
        
        # Should only see tenant 1 interventions
        assert len(tenant1_interventions) == 1
        assert tenant1_interventions[0]['notes'] == "Tenant 1 meeting"
        assert tenant1_interventions[0]['tenant_id'] == tenant1


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
