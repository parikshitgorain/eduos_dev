"""
Feature Engineering Pipeline for Academic Risk Scoring
Task 5.3.2: Implement feature engineering pipeline

Automated feature extraction, normalization, and caching for risk prediction.
"""

import logging
from typing import Dict, List, Any, Optional
from datetime import datetime, timedelta, timezone
from dataclasses import dataclass, asdict
import json

logger = logging.getLogger(__name__)


@dataclass
class StudentFeatures:
    """
    Structured representation of student features for risk scoring
    """
    # Metadata
    student_id: str
    tenant_id: str
    computed_at: str
    
    # Attendance features (7-day and 30-day windows)
    attendance_rate_7d: float
    attendance_rate_30d: float
    attendance_rate_90d: float
    consecutive_absences: int
    late_arrivals_7d: int
    late_arrivals_30d: int
    
    # Assignment metrics
    assignments_submitted_on_time_7d: int
    assignments_submitted_on_time_30d: int
    assignments_submitted_late_7d: int
    assignments_submitted_late_30d: int
    assignments_not_submitted_7d: int
    assignments_not_submitted_30d: int
    avg_submission_delay_hours: float
    completion_rate_30d: float
    
    # Engagement metrics
    lms_logins_7d: int
    lms_logins_30d: int
    avg_session_duration_minutes: float
    total_session_time_hours_30d: float
    forum_posts_7d: int
    forum_posts_30d: int
    video_watch_completion_rate: float
    resource_downloads_30d: int
    
    # Academic performance
    current_gpa: float
    gpa_trend: float
    failed_courses_current_term: int
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary"""
        return asdict(self)
    
    def to_json(self) -> str:
        """Convert to JSON string"""
        return json.dumps(self.to_dict())


class FeatureEngineeringPipeline:
    """
    Feature Engineering Pipeline for Academic Risk Scoring
    
    Responsibilities:
    - Extract features from raw student data
    - Compute trend analysis (7-day, 30-day, 90-day windows)
    - Normalize features for model input
    - Cache computed features in Redis
    """
    
    def __init__(self, redis_client=None):
        """
        Initialize feature engineering pipeline
        
        Args:
            redis_client: Optional Redis client for feature caching
        """
        self.redis_client = redis_client
        self.cache_ttl = 3600  # 1 hour cache TTL
        logger.info("Feature Engineering Pipeline initialized")
    
    def extract_features(self, raw_data: Dict[str, Any]) -> StudentFeatures:
        """
        Extract and compute features from raw student data
        
        Args:
            raw_data: Dictionary containing raw student data including:
                - student_id, tenant_id
                - attendance_records: List of attendance events
                - assignments: List of assignment submissions
                - lms_sessions: List of LMS login sessions
                - grades: Academic performance data
        
        Returns:
            StudentFeatures object with computed features
        """
        student_id = raw_data.get("student_id")
        tenant_id = raw_data.get("tenant_id")
        
        logger.info(f"Extracting features for student {student_id}")
        
        # Extract attendance features
        attendance_features = self._extract_attendance_features(
            raw_data.get("attendance_records", [])
        )
        
        # Extract assignment features
        assignment_features = self._extract_assignment_features(
            raw_data.get("assignments", [])
        )
        
        # Extract engagement features
        engagement_features = self._extract_engagement_features(
            raw_data.get("lms_sessions", []),
            raw_data.get("forum_posts", []),
            raw_data.get("video_views", []),
            raw_data.get("resource_downloads", [])
        )
        
        # Extract academic features
        academic_features = self._extract_academic_features(
            raw_data.get("grades", {}),
            raw_data.get("courses", [])
        )
        
        # Combine all features
        features = StudentFeatures(
            student_id=student_id,
            tenant_id=tenant_id,
            computed_at=datetime.now(timezone.utc).isoformat(),
            **attendance_features,
            **assignment_features,
            **engagement_features,
            **academic_features
        )
        
        logger.info(f"Features extracted successfully for student {student_id}")
        return features
    
    def _extract_attendance_features(self, attendance_records: List[Dict]) -> Dict[str, Any]:
        """
        Extract attendance-related features
        
        Args:
            attendance_records: List of attendance events with timestamps and status
        
        Returns:
            Dictionary of attendance features
        """
        now = datetime.now(timezone.utc)
        
        # Filter records by time windows
        records_7d = [r for r in attendance_records if self._is_within_days(r.get("date"), 7)]
        records_30d = [r for r in attendance_records if self._is_within_days(r.get("date"), 30)]
        records_90d = [r for r in attendance_records if self._is_within_days(r.get("date"), 90)]
        
        # Calculate attendance rates
        attendance_rate_7d = self._calculate_attendance_rate(records_7d)
        attendance_rate_30d = self._calculate_attendance_rate(records_30d)
        attendance_rate_90d = self._calculate_attendance_rate(records_90d)
        
        # Count consecutive absences
        consecutive_absences = self._count_consecutive_absences(attendance_records)
        
        # Count late arrivals
        late_arrivals_7d = len([r for r in records_7d if r.get("status") == "late"])
        late_arrivals_30d = len([r for r in records_30d if r.get("status") == "late"])
        
        return {
            "attendance_rate_7d": attendance_rate_7d,
            "attendance_rate_30d": attendance_rate_30d,
            "attendance_rate_90d": attendance_rate_90d,
            "consecutive_absences": consecutive_absences,
            "late_arrivals_7d": late_arrivals_7d,
            "late_arrivals_30d": late_arrivals_30d
        }
    
    def _extract_assignment_features(self, assignments: List[Dict]) -> Dict[str, Any]:
        """
        Extract assignment submission features
        
        Args:
            assignments: List of assignment submissions with due dates and submission dates
        
        Returns:
            Dictionary of assignment features
        """
        # Filter assignments by time windows
        assignments_7d = [a for a in assignments if self._is_within_days(a.get("due_date"), 7)]
        assignments_30d = [a for a in assignments if self._is_within_days(a.get("due_date"), 30)]
        
        # Count on-time submissions
        on_time_7d = len([a for a in assignments_7d if self._is_on_time(a)])
        on_time_30d = len([a for a in assignments_30d if self._is_on_time(a)])
        
        # Count late submissions
        late_7d = len([a for a in assignments_7d if self._is_late(a)])
        late_30d = len([a for a in assignments_30d if self._is_late(a)])
        
        # Count not submitted
        not_submitted_7d = len([a for a in assignments_7d if not a.get("submitted")])
        not_submitted_30d = len([a for a in assignments_30d if not a.get("submitted")])
        
        # Calculate average submission delay
        avg_delay = self._calculate_avg_submission_delay(assignments_30d)
        
        # Calculate completion rate
        total_30d = len(assignments_30d)
        submitted_30d = total_30d - not_submitted_30d
        completion_rate_30d = submitted_30d / total_30d if total_30d > 0 else 1.0
        
        return {
            "assignments_submitted_on_time_7d": on_time_7d,
            "assignments_submitted_on_time_30d": on_time_30d,
            "assignments_submitted_late_7d": late_7d,
            "assignments_submitted_late_30d": late_30d,
            "assignments_not_submitted_7d": not_submitted_7d,
            "assignments_not_submitted_30d": not_submitted_30d,
            "avg_submission_delay_hours": avg_delay,
            "completion_rate_30d": completion_rate_30d
        }
    
    def _extract_engagement_features(
        self,
        lms_sessions: List[Dict],
        forum_posts: List[Dict],
        video_views: List[Dict],
        resource_downloads: List[Dict]
    ) -> Dict[str, Any]:
        """
        Extract LMS engagement features
        
        Args:
            lms_sessions: List of LMS login sessions with duration
            forum_posts: List of forum posts
            video_views: List of video viewing sessions
            resource_downloads: List of resource downloads
        
        Returns:
            Dictionary of engagement features
        """
        # Filter by time windows
        sessions_7d = [s for s in lms_sessions if self._is_within_days(s.get("login_time"), 7)]
        sessions_30d = [s for s in lms_sessions if self._is_within_days(s.get("login_time"), 30)]
        
        forum_7d = [p for p in forum_posts if self._is_within_days(p.get("posted_at"), 7)]
        forum_30d = [p for p in forum_posts if self._is_within_days(p.get("posted_at"), 30)]
        
        videos_30d = [v for v in video_views if self._is_within_days(v.get("viewed_at"), 30)]
        downloads_30d = [d for d in resource_downloads if self._is_within_days(d.get("downloaded_at"), 30)]
        
        # Count logins
        lms_logins_7d = len(sessions_7d)
        lms_logins_30d = len(sessions_30d)
        
        # Calculate average session duration
        avg_session_duration = self._calculate_avg_session_duration(sessions_30d)
        
        # Calculate total session time
        total_session_time = sum(s.get("duration_minutes", 0) for s in sessions_30d) / 60.0
        
        # Count forum posts
        forum_posts_7d = len(forum_7d)
        forum_posts_30d = len(forum_30d)
        
        # Calculate video completion rate
        video_completion_rate = self._calculate_video_completion_rate(videos_30d)
        
        # Count resource downloads
        resource_downloads_30d = len(downloads_30d)
        
        return {
            "lms_logins_7d": lms_logins_7d,
            "lms_logins_30d": lms_logins_30d,
            "avg_session_duration_minutes": avg_session_duration,
            "total_session_time_hours_30d": total_session_time,
            "forum_posts_7d": forum_posts_7d,
            "forum_posts_30d": forum_posts_30d,
            "video_watch_completion_rate": video_completion_rate,
            "resource_downloads_30d": resource_downloads_30d
        }
    
    def _extract_academic_features(
        self,
        grades: Dict[str, Any],
        courses: List[Dict]
    ) -> Dict[str, Any]:
        """
        Extract academic performance features
        
        Args:
            grades: Dictionary with current GPA and historical GPAs
            courses: List of courses with grades
        
        Returns:
            Dictionary of academic features
        """
        # Current GPA
        current_gpa = grades.get("current_gpa", 3.0)
        
        # Calculate GPA trend
        gpa_history = grades.get("gpa_history", [])
        gpa_trend = self._calculate_gpa_trend(gpa_history)
        
        # Count failed courses in current term
        current_term_courses = [c for c in courses if c.get("term") == "current"]
        failed_courses = len([c for c in current_term_courses if c.get("grade", "A") in ["F", "Fail"]])
        
        return {
            "current_gpa": current_gpa,
            "gpa_trend": gpa_trend,
            "failed_courses_current_term": failed_courses
        }
    
    def normalize_features(self, features: StudentFeatures) -> Dict[str, float]:
        """
        Normalize features for model input
        
        Standardizes features to have consistent scales for ML models.
        
        Args:
            features: StudentFeatures object
        
        Returns:
            Dictionary of normalized feature values
        """
        normalized = {}
        
        # Attendance features (already 0-1 for rates)
        normalized["attendance_rate_7d"] = features.attendance_rate_7d
        normalized["attendance_rate_30d"] = features.attendance_rate_30d
        normalized["attendance_rate_90d"] = features.attendance_rate_90d
        normalized["consecutive_absences"] = min(features.consecutive_absences / 10.0, 1.0)
        normalized["late_arrivals_30d"] = min(features.late_arrivals_30d / 10.0, 1.0)
        
        # Assignment features
        normalized["assignments_submitted_on_time_30d"] = min(features.assignments_submitted_on_time_30d / 20.0, 1.0)
        normalized["assignments_submitted_late_30d"] = min(features.assignments_submitted_late_30d / 10.0, 1.0)
        normalized["assignments_not_submitted_30d"] = min(features.assignments_not_submitted_30d / 10.0, 1.0)
        normalized["avg_submission_delay_hours"] = min(features.avg_submission_delay_hours / 72.0, 1.0)
        
        # Engagement features
        normalized["lms_logins_30d"] = min(features.lms_logins_30d / 30.0, 1.0)
        normalized["avg_session_duration_minutes"] = min(features.avg_session_duration_minutes / 60.0, 1.0)
        normalized["forum_posts_30d"] = min(features.forum_posts_30d / 10.0, 1.0)
        normalized["video_watch_completion_rate"] = features.video_watch_completion_rate
        
        # Academic features
        normalized["current_gpa"] = features.current_gpa / 4.0
        # GPA trend can be negative, so we need to handle it differently
        # Map from [-4, 4] range to [0, 1] range
        normalized["gpa_trend"] = max(0.0, min(1.0, (features.gpa_trend + 4.0) / 8.0))
        normalized["failed_courses_current_term"] = min(features.failed_courses_current_term / 3.0, 1.0)
        
        return normalized
    
    def cache_features(self, features: StudentFeatures) -> bool:
        """
        Cache computed features in Redis
        
        Args:
            features: StudentFeatures object to cache
        
        Returns:
            True if cached successfully, False otherwise
        """
        if not self.redis_client:
            logger.warning("Redis client not available, skipping cache")
            return False
        
        try:
            cache_key = f"features:{features.tenant_id}:{features.student_id}"
            self.redis_client.setex(
                cache_key,
                self.cache_ttl,
                features.to_json()
            )
            logger.info(f"Features cached for student {features.student_id}")
            return True
        except Exception as e:
            logger.error(f"Failed to cache features: {str(e)}")
            return False
    
    def get_cached_features(self, tenant_id: str, student_id: str) -> Optional[StudentFeatures]:
        """
        Retrieve cached features from Redis
        
        Args:
            tenant_id: Tenant identifier
            student_id: Student identifier
        
        Returns:
            StudentFeatures object if found in cache, None otherwise
        """
        if not self.redis_client:
            return None
        
        try:
            cache_key = f"features:{tenant_id}:{student_id}"
            cached_data = self.redis_client.get(cache_key)
            
            if cached_data:
                feature_dict = json.loads(cached_data)
                features = StudentFeatures(**feature_dict)
                logger.info(f"Features retrieved from cache for student {student_id}")
                return features
            
            return None
        except Exception as e:
            logger.error(f"Failed to retrieve cached features: {str(e)}")
            return None
    
    # Helper methods
    
    def _is_within_days(self, date_str: Optional[str], days: int) -> bool:
        """Check if date is within the last N days"""
        if not date_str:
            return False
        
        try:
            date = datetime.fromisoformat(date_str.replace('Z', '+00:00'))
            cutoff = datetime.now(timezone.utc) - timedelta(days=days)
            return date >= cutoff
        except (ValueError, AttributeError):
            return False
    
    def _calculate_attendance_rate(self, records: List[Dict]) -> float:
        """Calculate attendance rate from records"""
        if not records:
            return 1.0
        
        present = len([r for r in records if r.get("status") in ["present", "late"]])
        return present / len(records)
    
    def _count_consecutive_absences(self, records: List[Dict]) -> int:
        """Count consecutive absences from most recent records"""
        if not records:
            return 0
        
        # Filter out records with None dates
        valid_records = [r for r in records if r.get("date") is not None]
        
        if not valid_records:
            return 0
        
        # Sort by date descending
        sorted_records = sorted(
            valid_records,
            key=lambda r: r.get("date", ""),
            reverse=True
        )
        
        consecutive = 0
        for record in sorted_records:
            if record.get("status") == "absent":
                consecutive += 1
            else:
                break
        
        return consecutive
    
    def _is_on_time(self, assignment: Dict) -> bool:
        """Check if assignment was submitted on time"""
        if not assignment.get("submitted"):
            return False
        
        try:
            due_date = datetime.fromisoformat(assignment.get("due_date", "").replace('Z', '+00:00'))
            submitted_date = datetime.fromisoformat(assignment.get("submitted_at", "").replace('Z', '+00:00'))
            return submitted_date <= due_date
        except (ValueError, AttributeError):
            return False
    
    def _is_late(self, assignment: Dict) -> bool:
        """Check if assignment was submitted late"""
        if not assignment.get("submitted"):
            return False
        
        return not self._is_on_time(assignment)
    
    def _calculate_avg_submission_delay(self, assignments: List[Dict]) -> float:
        """Calculate average submission delay in hours"""
        delays = []
        
        for assignment in assignments:
            if not assignment.get("submitted"):
                continue
            
            try:
                due_date = datetime.fromisoformat(assignment.get("due_date", "").replace('Z', '+00:00'))
                submitted_date = datetime.fromisoformat(assignment.get("submitted_at", "").replace('Z', '+00:00'))
                
                if submitted_date > due_date:
                    delay_hours = (submitted_date - due_date).total_seconds() / 3600
                    delays.append(delay_hours)
            except (ValueError, AttributeError):
                continue
        
        return sum(delays) / len(delays) if delays else 0.0
    
    def _calculate_avg_session_duration(self, sessions: List[Dict]) -> float:
        """Calculate average session duration in minutes"""
        if not sessions:
            return 0.0
        
        durations = [s.get("duration_minutes", 0) for s in sessions]
        return sum(durations) / len(durations)
    
    def _calculate_video_completion_rate(self, video_views: List[Dict]) -> float:
        """Calculate video completion rate"""
        if not video_views:
            return 1.0
        
        completed = len([v for v in video_views if v.get("completion_percentage", 0) >= 80])
        return completed / len(video_views)
    
    def _calculate_gpa_trend(self, gpa_history: List[Dict]) -> float:
        """
        Calculate GPA trend from historical data
        
        Returns:
            Positive value for improving GPA, negative for declining
        """
        if len(gpa_history) < 2:
            return 0.0
        
        # Sort by date
        sorted_history = sorted(gpa_history, key=lambda x: x.get("date", ""))
        
        # Calculate trend (most recent - oldest)
        recent_gpa = sorted_history[-1].get("gpa", 3.0)
        oldest_gpa = sorted_history[0].get("gpa", 3.0)
        
        return recent_gpa - oldest_gpa


# Singleton instance
_feature_pipeline = None


def get_feature_pipeline(redis_client=None) -> FeatureEngineeringPipeline:
    """
    Get singleton instance of feature engineering pipeline
    
    Args:
        redis_client: Optional Redis client for caching
    
    Returns:
        FeatureEngineeringPipeline instance
    """
    global _feature_pipeline
    if _feature_pipeline is None:
        _feature_pipeline = FeatureEngineeringPipeline(redis_client)
    return _feature_pipeline
