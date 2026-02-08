"""
Intervention Logging Module
Task 5.3.4: Build explainability and intervention logging

Provides:
- Intervention logging for staff actions
- Intervention outcome tracking
- Feedback loop for model retraining
- Intervention history and analytics
"""

import uuid
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from enum import Enum

logger = logging.getLogger(__name__)


class InterventionType(str, Enum):
    """Types of interventions that can be logged"""
    ONE_ON_ONE_MEETING = "one_on_one_meeting"
    ACADEMIC_COUNSELING = "academic_counseling"
    TUTORING_REFERRAL = "tutoring_referral"
    PARENT_CONTACT = "parent_contact"
    STUDY_PLAN_CREATED = "study_plan_created"
    ATTENDANCE_FOLLOW_UP = "attendance_follow_up"
    MENTAL_HEALTH_REFERRAL = "mental_health_referral"
    PEER_MENTORING = "peer_mentoring"
    COURSE_ADJUSTMENT = "course_adjustment"
    OTHER = "other"


class InterventionOutcome(str, Enum):
    """Outcomes of interventions for model retraining"""
    IMPROVED = "improved"
    NO_CHANGE = "no_change"
    DECLINED = "declined"
    DROPPED_OUT = "dropped_out"
    GRADUATED = "graduated"
    TRANSFERRED = "transferred"
    PENDING = "pending"


class InterventionLogger:
    """
    Logger for staff interventions on at-risk students
    
    Features:
    - Log interventions with detailed notes
    - Track intervention outcomes
    - Provide feedback loop for model retraining
    - Generate intervention analytics
    """
    
    def __init__(self):
        """Initialize the intervention logger"""
        # In-memory storage for demo (replace with database in production)
        self.interventions: List[Dict[str, Any]] = []
        logger.info("InterventionLogger initialized")
    
    def log_intervention(
        self,
        student_id: str,
        risk_score_at_intervention: int,
        intervention_type: InterventionType,
        notes: str,
        counselor_id: str,
        counselor_name: str,
        tenant_id: str,
        follow_up_date: Optional[str] = None,
        tags: Optional[List[str]] = None
    ) -> Dict[str, Any]:
        """
        Log an intervention taken by staff
        
        Args:
            student_id: ID of the student
            risk_score_at_intervention: Risk score when intervention was taken
            intervention_type: Type of intervention
            notes: Detailed notes about the intervention
            counselor_id: ID of the staff member who intervened
            counselor_name: Name of the staff member
            tenant_id: Tenant ID for multi-tenancy
            follow_up_date: Optional follow-up date (ISO format)
            tags: Optional tags for categorization
        
        Returns:
            Dictionary with intervention details
        """
        intervention_id = f"intervention_{uuid.uuid4().hex[:12]}"
        created_at = datetime.now(timezone.utc)
        
        intervention = {
            'intervention_id': intervention_id,
            'student_id': student_id,
            'risk_score_at_intervention': risk_score_at_intervention,
            'intervention_type': intervention_type.value,
            'notes': notes,
            'counselor_id': counselor_id,
            'counselor_name': counselor_name,
            'tenant_id': tenant_id,
            'follow_up_date': follow_up_date,
            'tags': tags or [],
            'outcome': InterventionOutcome.PENDING.value,
            'outcome_notes': None,
            'outcome_recorded_at': None,
            'outcome_recorded_by': None,
            'created_at': created_at.isoformat(),
            'updated_at': created_at.isoformat()
        }
        
        self.interventions.append(intervention)
        
        logger.info(f"Intervention logged: {intervention_id} for student {student_id} by {counselor_name}")
        logger.info(f"Intervention type: {intervention_type.value}, Risk score: {risk_score_at_intervention}")
        
        return intervention
    
    def update_intervention_outcome(
        self,
        intervention_id: str,
        outcome: InterventionOutcome,
        outcome_notes: Optional[str] = None,
        recorded_by_id: Optional[str] = None,
        recorded_by_name: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Update the outcome of an intervention
        
        Args:
            intervention_id: ID of the intervention
            outcome: Outcome of the intervention
            outcome_notes: Optional notes about the outcome
            recorded_by_id: ID of the person recording the outcome
            recorded_by_name: Name of the person recording the outcome
        
        Returns:
            Updated intervention dictionary
        
        Raises:
            ValueError: If intervention not found
        """
        # Find the intervention
        intervention = None
        for i in self.interventions:
            if i['intervention_id'] == intervention_id:
                intervention = i
                break
        
        if not intervention:
            raise ValueError(f"Intervention {intervention_id} not found")
        
        # Update outcome
        intervention['outcome'] = outcome.value
        intervention['outcome_notes'] = outcome_notes
        intervention['outcome_recorded_at'] = datetime.now(timezone.utc).isoformat()
        intervention['outcome_recorded_by'] = recorded_by_id
        intervention['updated_at'] = datetime.now(timezone.utc).isoformat()
        
        logger.info(f"Intervention outcome updated: {intervention_id} -> {outcome.value}")
        
        return intervention
    
    def get_intervention(self, intervention_id: str) -> Optional[Dict[str, Any]]:
        """
        Get a specific intervention by ID
        
        Args:
            intervention_id: ID of the intervention
        
        Returns:
            Intervention dictionary or None if not found
        """
        for intervention in self.interventions:
            if intervention['intervention_id'] == intervention_id:
                return intervention
        return None
    
    def get_student_interventions(
        self,
        student_id: str,
        tenant_id: str,
        limit: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Get all interventions for a specific student
        
        Args:
            student_id: ID of the student
            tenant_id: Tenant ID for multi-tenancy
            limit: Optional limit on number of results
        
        Returns:
            List of intervention dictionaries
        """
        student_interventions = [
            i for i in self.interventions
            if i['student_id'] == student_id and i['tenant_id'] == tenant_id
        ]
        
        # Sort by created_at descending (most recent first)
        student_interventions.sort(
            key=lambda x: x['created_at'],
            reverse=True
        )
        
        if limit:
            student_interventions = student_interventions[:limit]
        
        return student_interventions
    
    def get_counselor_interventions(
        self,
        counselor_id: str,
        tenant_id: str,
        limit: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Get all interventions by a specific counselor
        
        Args:
            counselor_id: ID of the counselor
            tenant_id: Tenant ID for multi-tenancy
            limit: Optional limit on number of results
        
        Returns:
            List of intervention dictionaries
        """
        counselor_interventions = [
            i for i in self.interventions
            if i['counselor_id'] == counselor_id and i['tenant_id'] == tenant_id
        ]
        
        # Sort by created_at descending (most recent first)
        counselor_interventions.sort(
            key=lambda x: x['created_at'],
            reverse=True
        )
        
        if limit:
            counselor_interventions = counselor_interventions[:limit]
        
        return counselor_interventions
    
    def get_interventions_by_outcome(
        self,
        outcome: InterventionOutcome,
        tenant_id: str,
        limit: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Get interventions by outcome (for model retraining)
        
        Args:
            outcome: Outcome to filter by
            tenant_id: Tenant ID for multi-tenancy
            limit: Optional limit on number of results
        
        Returns:
            List of intervention dictionaries
        """
        outcome_interventions = [
            i for i in self.interventions
            if i['outcome'] == outcome.value and i['tenant_id'] == tenant_id
        ]
        
        # Sort by created_at descending (most recent first)
        outcome_interventions.sort(
            key=lambda x: x['created_at'],
            reverse=True
        )
        
        if limit:
            outcome_interventions = outcome_interventions[:limit]
        
        return outcome_interventions
    
    def get_intervention_analytics(
        self,
        tenant_id: str,
        days: int = 30
    ) -> Dict[str, Any]:
        """
        Get analytics on interventions for reporting
        
        Args:
            tenant_id: Tenant ID for multi-tenancy
            days: Number of days to analyze
        
        Returns:
            Dictionary with intervention analytics
        """
        from datetime import timedelta
        
        cutoff_time = datetime.now(timezone.utc) - timedelta(days=days)
        
        # Filter interventions for this tenant and time range
        relevant_interventions = [
            i for i in self.interventions
            if i['tenant_id'] == tenant_id
            and datetime.fromisoformat(i['created_at']) >= cutoff_time
        ]
        
        if not relevant_interventions:
            return {
                'tenant_id': tenant_id,
                'days': days,
                'total_interventions': 0,
                'message': 'No interventions in time range'
            }
        
        # Count by intervention type
        type_counts = {}
        for intervention in relevant_interventions:
            itype = intervention['intervention_type']
            type_counts[itype] = type_counts.get(itype, 0) + 1
        
        # Count by outcome
        outcome_counts = {}
        for intervention in relevant_interventions:
            outcome = intervention['outcome']
            outcome_counts[outcome] = outcome_counts.get(outcome, 0) + 1
        
        # Calculate average risk score at intervention
        risk_scores = [i['risk_score_at_intervention'] for i in relevant_interventions]
        avg_risk_score = sum(risk_scores) / len(risk_scores) if risk_scores else 0
        
        # Count unique students and counselors
        unique_students = len(set(i['student_id'] for i in relevant_interventions))
        unique_counselors = len(set(i['counselor_id'] for i in relevant_interventions))
        
        # Calculate success rate (improved outcomes)
        improved_count = outcome_counts.get(InterventionOutcome.IMPROVED.value, 0)
        completed_interventions = sum(
            1 for i in relevant_interventions
            if i['outcome'] != InterventionOutcome.PENDING.value
        )
        success_rate = (improved_count / completed_interventions * 100) if completed_interventions > 0 else 0
        
        return {
            'tenant_id': tenant_id,
            'days': days,
            'total_interventions': len(relevant_interventions),
            'unique_students': unique_students,
            'unique_counselors': unique_counselors,
            'avg_risk_score_at_intervention': round(avg_risk_score, 2),
            'interventions_by_type': type_counts,
            'interventions_by_outcome': outcome_counts,
            'success_rate_percentage': round(success_rate, 2),
            'pending_follow_ups': outcome_counts.get(InterventionOutcome.PENDING.value, 0)
        }
    
    def get_retraining_dataset(
        self,
        tenant_id: str,
        min_interventions: int = 10
    ) -> List[Dict[str, Any]]:
        """
        Get dataset for model retraining
        
        Returns interventions with outcomes for feedback loop.
        Only includes students with completed outcomes (not pending).
        
        Args:
            tenant_id: Tenant ID for multi-tenancy
            min_interventions: Minimum number of interventions required
        
        Returns:
            List of training examples with features and outcomes
        """
        # Get all interventions with completed outcomes
        completed_interventions = [
            i for i in self.interventions
            if i['tenant_id'] == tenant_id
            and i['outcome'] != InterventionOutcome.PENDING.value
        ]
        
        if len(completed_interventions) < min_interventions:
            logger.warning(f"Insufficient data for retraining: {len(completed_interventions)} < {min_interventions}")
            return []
        
        # Format for model retraining
        training_data = []
        
        for intervention in completed_interventions:
            # Map outcomes to binary labels for model
            # improved/graduated = 0 (retained), declined/dropped_out = 1 (at-risk)
            if intervention['outcome'] in [
                InterventionOutcome.IMPROVED.value,
                InterventionOutcome.GRADUATED.value
            ]:
                label = 0  # Student retained/improved
            elif intervention['outcome'] in [
                InterventionOutcome.DECLINED.value,
                InterventionOutcome.DROPPED_OUT.value
            ]:
                label = 1  # Student at-risk/dropped
            else:
                continue  # Skip transferred/no_change for now
            
            training_example = {
                'student_id': intervention['student_id'],
                'risk_score_at_intervention': intervention['risk_score_at_intervention'],
                'intervention_type': intervention['intervention_type'],
                'outcome': intervention['outcome'],
                'label': label,
                'intervention_date': intervention['created_at'],
                'outcome_date': intervention['outcome_recorded_at']
            }
            
            training_data.append(training_example)
        
        logger.info(f"Generated retraining dataset: {len(training_data)} examples")
        
        return training_data


# Global intervention logger instance
_intervention_logger_instance: Optional[InterventionLogger] = None


def get_intervention_logger() -> InterventionLogger:
    """
    Get or create the global InterventionLogger instance
    """
    global _intervention_logger_instance
    
    if _intervention_logger_instance is None:
        _intervention_logger_instance = InterventionLogger()
    
    return _intervention_logger_instance
