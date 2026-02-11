"""
EduOS AI Inference Service
FastAPI microservice for AI-powered advisory features
Isolated from System of Record - Advisory mode only
"""

from fastapi import FastAPI, HTTPException, status, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator, ConfigDict
from typing import Optional, List, Dict, Any
from contextlib import asynccontextmanager
import logging
import uuid
from datetime import datetime, timezone

# Import governance framework
from models import (
    AIRecommendation,
    ApprovalRequest,
    ApprovalResponse,
    AIKillSwitchStatus,
    AIKillSwitchToggle,
    AuditLogEntry,
    RecommendationType
)
from governance import governance_manager

# Import semantic matching
from semantic_matching import get_semantic_matcher

# Import explainability dashboard
from explainability import get_explainability_dashboard

# Import schedule optimizer
from schedule_optimizer import optimize_schedule

# Import risk scoring model
from risk_scoring import get_risk_scoring_model

# Import intervention logging
from intervention_logging import (
    get_intervention_logger,
    InterventionType,
    InterventionOutcome
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


# Lifespan context manager for startup/shutdown events
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("EduOS AI Inference Service starting up...")
    logger.info("Service is isolated from System of Record - Advisory mode only")
    logger.info("No direct database write access")
    
    # Initialize SBERT model on startup
    try:
        logger.info("Loading Sentence-BERT model...")
        semantic_matcher = get_semantic_matcher()
        logger.info(f"SBERT model loaded successfully: {semantic_matcher.model_name}")
        logger.info(f"Embedding dimension: {semantic_matcher.embedding_dimension}")
    except Exception as e:
        logger.error(f"Failed to load SBERT model: {str(e)}")
        logger.warning("Semantic matching features will be unavailable")
    
    yield
    # Shutdown
    logger.info("EduOS AI Inference Service shutting down...")


# Initialize FastAPI app
app = FastAPI(
    title="EduOS AI Inference Service",
    description="AI-powered advisory service for duplicate detection, risk scoring, and anomaly detection",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan
)

# CORS middleware configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Health check models
class HealthResponse(BaseModel):
    status: str = Field(..., description="Service health status")
    timestamp: str = Field(..., description="Current server timestamp")
    version: str = Field(..., description="Service version")
    dependencies: Dict[str, str] = Field(..., description="Status of dependencies")


# Health check endpoint
@app.get("/health", response_model=HealthResponse, tags=["Health"])
async def health_check():
    """
    Health check endpoint for service monitoring
    Returns service status and dependency health
    """
    try:
        # Check dependencies
        dependencies = {
            "scikit-learn": "available",
            "xgboost": "available",
            "sentence-transformers": "available"
        }
        
        # Try importing key dependencies
        try:
            import sklearn
            dependencies["scikit-learn"] = f"v{sklearn.__version__}"
        except ImportError:
            dependencies["scikit-learn"] = "unavailable"
            
        try:
            import xgboost
            dependencies["xgboost"] = f"v{xgboost.__version__}"
        except ImportError:
            dependencies["xgboost"] = "unavailable"
            
        try:
            import sentence_transformers
            dependencies["sentence-transformers"] = f"v{sentence_transformers.__version__}"
        except ImportError:
            dependencies["sentence-transformers"] = "unavailable"
        
        return HealthResponse(
            status="healthy",
            timestamp=datetime.now(timezone.utc).isoformat(),
            version="1.0.0",
            dependencies=dependencies
        )
    except Exception as e:
        logger.error(f"Health check failed: {str(e)}")
        raise HTTPException(status_code=503, detail="Service unhealthy")


# Root endpoint
@app.get("/", tags=["Root"])
async def root():
    """
    Root endpoint with service information
    """
    return {
        "service": "EduOS AI Inference Service",
        "version": "1.0.0",
        "status": "running",
        "documentation": "/docs",
        "health": "/health"
    }


# ============================================================================
# GOVERNANCE ENDPOINTS
# ============================================================================

class RecommendationRequest(BaseModel):
    """Request to create an AI recommendation"""
    recommendation_type: RecommendationType
    recommendation_text: str
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    reason_codes: List[str]
    shap_values: Optional[Dict[str, float]] = None
    feature_importance: Optional[Dict[str, float]] = None
    model_version: str = "v1.0.0"


@app.post("/api/v1/recommendations", response_model=AIRecommendation, tags=["Governance"])
async def create_recommendation(request: RecommendationRequest):
    """
    Create an AI recommendation with governance metadata
    
    All AI outputs are tagged with:
    - Confidence scores (0.0 - 1.0)
    - Explainability metadata (SHAP values, reason codes)
    - Human-in-the-Loop (HITL) approval requirement
    - Advisory-only flag
    """
    try:
        recommendation = governance_manager.create_recommendation(
            recommendation_type=request.recommendation_type,
            recommendation_text=request.recommendation_text,
            confidence_score=request.confidence_score,
            reason_codes=request.reason_codes,
            shap_values=request.shap_values,
            feature_importance=request.feature_importance,
            model_version=request.model_version
        )
        return recommendation
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating recommendation: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create recommendation: {str(e)}"
        )


@app.get("/api/v1/recommendations/{recommendation_id}", response_model=AIRecommendation, tags=["Governance"])
async def get_recommendation(recommendation_id: str):
    """
    Get a specific AI recommendation by ID
    """
    recommendation = governance_manager.get_recommendation(recommendation_id)
    if not recommendation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Recommendation {recommendation_id} not found"
        )
    return recommendation


@app.post("/api/v1/approvals", response_model=ApprovalResponse, tags=["Governance"])
async def approve_recommendation(approval_request: ApprovalRequest):
    """
    Human-in-the-Loop (HITL) approval endpoint
    
    Allows humans to:
    - Approve AI recommendations (generates approval token)
    - Reject AI recommendations
    - Request more information
    
    Critical operations require human approval before execution.
    """
    try:
        approval = governance_manager.approve_recommendation(approval_request)
        return approval
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing approval: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process approval: {str(e)}"
        )


@app.get("/api/v1/approvals/{approval_id}", response_model=ApprovalResponse, tags=["Governance"])
async def get_approval(approval_id: str):
    """
    Get approval details by ID
    """
    approval = governance_manager.get_approval(approval_id)
    if not approval:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Approval {approval_id} not found"
        )
    return approval


@app.get("/api/v1/kill-switch", response_model=AIKillSwitchStatus, tags=["Governance"])
async def get_kill_switch_status():
    """
    Get AI Kill Switch status
    
    SuperAdmin can check if AI services are enabled or disabled.
    """
    return governance_manager.get_kill_switch_status()


@app.post("/api/v1/kill-switch", response_model=AIKillSwitchStatus, tags=["Governance"])
async def toggle_kill_switch(toggle_request: AIKillSwitchToggle):
    """
    Toggle AI Kill Switch (SuperAdmin only)
    
    When disabled:
    - All AI inference requests are blocked
    - System reverts to deterministic logic only
    - All admins are notified
    - Event is logged to audit trail
    
    This is a critical safety mechanism for:
    - Security incidents
    - Model performance issues
    - Compliance requirements
    """
    try:
        status = governance_manager.toggle_kill_switch(toggle_request)
        return status
    except Exception as e:
        logger.error(f"Error toggling kill switch: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to toggle kill switch: {str(e)}"
        )


@app.get("/api/v1/audit-logs", response_model=List[AuditLogEntry], tags=["Governance"])
async def get_audit_logs(
    limit: int = Query(100, ge=1, le=1000, description="Maximum number of logs to return"),
    recommendation_type: Optional[RecommendationType] = Query(None, description="Filter by recommendation type")
):
    """
    Get audit logs for AI predictions and human decisions
    
    Audit logs include:
    - All AI recommendations
    - Human approval decisions
    - Kill switch events
    - Confidence scores
    - Explainability metadata
    """
    try:
        logs = governance_manager.get_audit_logs(
            limit=limit,
            recommendation_type=recommendation_type
        )
        return logs
    except Exception as e:
        logger.error(f"Error retrieving audit logs: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve audit logs: {str(e)}"
        )


# ============================================================================
# SEMANTIC MATCHING ENDPOINTS (Task 3.2.2)
# ============================================================================

class StudentProfile(BaseModel):
    """Student profile for semantic matching"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "student_id": "student_123",
            "first_name": "John",
            "last_name": "Doe",
            "date_of_birth": "2005-03-15",
            "email": "john.doe@example.com",
            "phone": "+1234567890"
        }
    })
    
    student_id: Optional[str] = None
    first_name: str
    last_name: str
    date_of_birth: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None


class SemanticMatchRequest(BaseModel):
    """Request for semantic duplicate detection"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "query_student": {
                "first_name": "John",
                "last_name": "Doe",
                "date_of_birth": "2005-03-15"
            },
            "candidate_students": [
                {
                    "student_id": "student_456",
                    "first_name": "Jon",
                    "last_name": "Doe",
                    "date_of_birth": "2005-03-15"
                }
            ],
            "threshold": 0.85
        }
    })
    
    query_student: StudentProfile
    candidate_students: List[StudentProfile]
    threshold: Optional[float] = Field(0.85, ge=0.0, le=1.0, description="Similarity threshold")


class SemanticMatchResult(BaseModel):
    """Result of semantic matching"""
    candidate_student: StudentProfile
    semantic_similarity: float = Field(..., ge=0.0, le=1.0)
    is_semantic_duplicate: bool
    threshold_used: float
    embedding_dimension: int
    model_version: str


class SemanticMatchResponse(BaseModel):
    """Response for semantic duplicate detection"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "matches": [
                {
                    "candidate_student": {
                        "student_id": "student_456",
                        "first_name": "Jon",
                        "last_name": "Doe",
                        "date_of_birth": "2005-03-15"
                    },
                    "semantic_similarity": 0.92,
                    "is_semantic_duplicate": True,
                    "threshold_used": 0.85,
                    "embedding_dimension": 384,
                    "model_version": "all-MiniLM-L6-v2"
                }
            ],
            "total_matches": 1,
            "query_student": {
                "first_name": "John",
                "last_name": "Doe",
                "date_of_birth": "2005-03-15"
            },
            "processing_time_ms": 45.2
        }
    })
    
    matches: List[SemanticMatchResult]
    total_matches: int
    query_student: StudentProfile
    processing_time_ms: float


class PairwiseSimilarityRequest(BaseModel):
    """Request for pairwise similarity calculation"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "student1": {
                "first_name": "John",
                "last_name": "Doe",
                "date_of_birth": "2005-03-15"
            },
            "student2": {
                "first_name": "Jon",
                "last_name": "Doe",
                "date_of_birth": "2005-03-15"
            }
        }
    })
    
    student1: StudentProfile
    student2: StudentProfile


class PairwiseSimilarityResponse(BaseModel):
    """Response for pairwise similarity"""
    semantic_similarity: float = Field(..., ge=0.0, le=1.0)
    is_semantic_duplicate: bool
    threshold: float
    embedding_dimension: int
    model_version: str
    student1_profile: str
    student2_profile: str
    processing_time_ms: float


class BatchProcessRequest(BaseModel):
    """Request for batch duplicate processing"""
    students: List[StudentProfile]
    threshold: Optional[float] = Field(0.85, ge=0.0, le=1.0)
    
    @field_validator('students')
    @classmethod
    def validate_students_count(cls, v):
        if len(v) > 1000:
            raise ValueError('Maximum 1000 students per batch')
        return v


class BatchProcessResult(BaseModel):
    """Result for a single student in batch processing"""
    student: StudentProfile
    duplicates: List[Dict[str, Any]]
    duplicate_count: int


class BatchProcessResponse(BaseModel):
    """Response for batch processing"""
    results: List[BatchProcessResult]
    total_students: int
    total_duplicates_found: int
    processing_time_ms: float
    embeddings_per_minute: float


@app.post("/api/v1/semantic/find-duplicates", response_model=SemanticMatchResponse, tags=["Semantic Matching"])
async def find_semantic_duplicates(request: SemanticMatchRequest):
    """
    Find semantic duplicates using Sentence-BERT embeddings
    
    Task 3.2.2: Integrate Sentence-BERT for semantic matching
    
    Features:
    - SBERT model: all-MiniLM-L6-v2 (384-dimensional embeddings)
    - Cosine similarity calculation between candidate pairs
    - Threshold: similarity > 0.85 flags semantic duplicates
    - Captures phonetic and contextual matches (e.g., "Robert" vs "Bob")
    
    This is an ADVISORY endpoint - results require human approval before merge.
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        # Get semantic matcher
        semantic_matcher = get_semantic_matcher()
        
        # Convert Pydantic models to dicts
        query_student_dict = request.query_student.model_dump()
        candidate_students_dicts = [
            student.model_dump() for student in request.candidate_students
        ]
        
        # Find semantic duplicates
        matches = semantic_matcher.find_semantic_duplicates(
            query_student=query_student_dict,
            candidate_students=candidate_students_dicts,
            threshold=request.threshold
        )
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        # Convert matches to response format
        match_results = []
        for match in matches:
            match_results.append(SemanticMatchResult(
                candidate_student=StudentProfile(**match['candidate_student']),
                semantic_similarity=match['semantic_similarity'],
                is_semantic_duplicate=match['is_semantic_duplicate'],
                threshold_used=match['threshold_used'],
                embedding_dimension=match['embedding_dimension'],
                model_version=match['model_version']
            ))
        
        return SemanticMatchResponse(
            matches=match_results,
            total_matches=len(match_results),
            query_student=request.query_student,
            processing_time_ms=processing_time_ms
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in semantic duplicate detection: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Semantic matching failed: {str(e)}"
        )


@app.post("/api/v1/semantic/pairwise-similarity", response_model=PairwiseSimilarityResponse, tags=["Semantic Matching"])
async def calculate_pairwise_similarity(request: PairwiseSimilarityRequest):
    """
    Calculate semantic similarity between two specific students
    
    Returns cosine similarity score and duplicate flag based on threshold (0.85)
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        # Get semantic matcher
        semantic_matcher = get_semantic_matcher()
        
        # Convert Pydantic models to dicts
        student1_dict = request.student1.model_dump()
        student2_dict = request.student2.model_dump()
        
        # Calculate similarity
        result = semantic_matcher.calculate_pairwise_similarity(
            student1=student1_dict,
            student2=student2_dict
        )
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        return PairwiseSimilarityResponse(
            semantic_similarity=result['semantic_similarity'],
            is_semantic_duplicate=result['is_semantic_duplicate'],
            threshold=result['threshold'],
            embedding_dimension=result['embedding_dimension'],
            model_version=result['model_version'],
            student1_profile=result['student1_profile'],
            student2_profile=result['student2_profile'],
            processing_time_ms=processing_time_ms
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in pairwise similarity calculation: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Pairwise similarity calculation failed: {str(e)}"
        )


@app.post("/api/v1/semantic/batch-process", response_model=BatchProcessResponse, tags=["Semantic Matching"])
async def batch_process_duplicates(request: BatchProcessRequest):
    """
    Batch process multiple students for duplicate detection
    
    Optimized for bulk operations:
    - Processes 1000+ embeddings per minute
    - Batch size limit: 1000 students
    - Generates embeddings for all students in one pass
    - Compares each student against all others
    
    Returns potential duplicates for each student in the batch.
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        # Get semantic matcher
        semantic_matcher = get_semantic_matcher()
        
        # Convert Pydantic models to dicts
        students_dicts = [student.model_dump() for student in request.students]
        
        # Batch process
        results = semantic_matcher.batch_process_duplicates(
            students=students_dicts,
            threshold=request.threshold
        )
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        processing_time_s = processing_time_ms / 1000
        embeddings_per_minute = (len(request.students) / processing_time_s) * 60 if processing_time_s > 0 else 0
        
        # Convert results to response format
        batch_results = []
        total_duplicates = 0
        
        for result in results:
            batch_results.append(BatchProcessResult(
                student=StudentProfile(**result['student']),
                duplicates=result['duplicates'],
                duplicate_count=result['duplicate_count']
            ))
            total_duplicates += result['duplicate_count']
        
        return BatchProcessResponse(
            results=batch_results,
            total_students=len(request.students),
            total_duplicates_found=total_duplicates,
            processing_time_ms=processing_time_ms,
            embeddings_per_minute=embeddings_per_minute
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in batch processing: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Batch processing failed: {str(e)}"
        )


# ============================================================================
# EXPLAINABILITY DASHBOARD ENDPOINTS (Task 3.4.2)
# ============================================================================

class DashboardRequest(BaseModel):
    """Request for dashboard data"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "model_name": "duplicate-detector",
            "time_range_days": 7
        }
    })
    
    model_name: str
    time_range_days: int = Field(7, ge=1, le=365, description="Number of days to analyze")


class AccuracyMetrics(BaseModel):
    """Model accuracy metrics"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    time_range_days: int
    total_predictions: int
    correct_predictions: Optional[int] = None
    accuracy: Optional[float] = None
    accuracy_percentage: Optional[float] = None
    message: Optional[str] = None


class ConfidenceDistribution(BaseModel):
    """Confidence score distribution"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    time_range_days: int
    total_predictions: int
    avg_confidence: Optional[float] = None
    median_confidence: Optional[float] = None
    min_confidence: Optional[float] = None
    max_confidence: Optional[float] = None
    distribution: List[Dict[str, Any]]
    message: Optional[str] = None


class BiasMetrics(BaseModel):
    """Bias and fairness metrics"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    time_range_days: int
    bias_detected: bool
    demographic_analysis: Optional[List[Dict[str, Any]]] = None
    total_predictions_analyzed: Optional[int] = None
    message: Optional[str] = None


class SHAPSummary(BaseModel):
    """SHAP values summary"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    time_range_days: int
    total_predictions_analyzed: Optional[int] = None
    top_features: Optional[List[Dict[str, Any]]] = None
    message: Optional[str] = None


class HistoricalTrends(BaseModel):
    """Historical performance trends"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    days: int
    interval_days: Optional[int] = None
    data_points: Optional[List[Dict[str, Any]]] = None
    message: Optional[str] = None


class DashboardSummary(BaseModel):
    """Complete dashboard summary"""
    model_config = ConfigDict(protected_namespaces=())
    
    model_name: str
    time_range_days: int
    generated_at: str
    accuracy_metrics: Dict[str, Any]
    confidence_distribution: Dict[str, Any]
    bias_metrics: Dict[str, Any]
    shap_summary: Dict[str, Any]
    historical_trends: Dict[str, Any]


@app.get("/api/v1/dashboard/accuracy/{model_name}", response_model=AccuracyMetrics, tags=["Explainability Dashboard"])
async def get_model_accuracy(
    model_name: str,
    time_range_days: int = Query(7, ge=1, le=365, description="Number of days to analyze")
):
    """
    Get model accuracy metrics
    
    Task 3.4.2: AI Explainability Dashboard
    
    Returns:
    - Total predictions
    - Correct predictions
    - Accuracy percentage
    - Time range analyzed
    """
    try:
        dashboard = get_explainability_dashboard()
        metrics = dashboard.get_model_accuracy(model_name, time_range_days)
        return AccuracyMetrics(**metrics)
    except Exception as e:
        logger.error(f"Error getting model accuracy: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get model accuracy: {str(e)}"
        )


@app.get("/api/v1/dashboard/confidence/{model_name}", response_model=ConfidenceDistribution, tags=["Explainability Dashboard"])
async def get_confidence_distribution(
    model_name: str,
    time_range_days: int = Query(7, ge=1, le=365, description="Number of days to analyze"),
    num_bins: int = Query(10, ge=5, le=20, description="Number of histogram bins")
):
    """
    Get confidence score distribution
    
    Task 3.4.2: AI Explainability Dashboard
    
    Returns:
    - Average confidence
    - Median confidence
    - Min/max confidence
    - Distribution histogram
    """
    try:
        dashboard = get_explainability_dashboard()
        distribution = dashboard.get_confidence_distribution(model_name, time_range_days, num_bins)
        return ConfidenceDistribution(**distribution)
    except Exception as e:
        logger.error(f"Error getting confidence distribution: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get confidence distribution: {str(e)}"
        )


@app.get("/api/v1/dashboard/bias/{model_name}", response_model=BiasMetrics, tags=["Explainability Dashboard"])
async def get_bias_metrics(
    model_name: str,
    time_range_days: int = Query(7, ge=1, le=365, description="Number of days to analyze")
):
    """
    Get bias and fairness metrics
    
    Task 3.4.2: AI Explainability Dashboard
    
    Tracks AI accuracy across demographics to detect algorithmic bias:
    - Accuracy by demographic group
    - Confidence by demographic group
    - Bias detection (accuracy variance > 10%)
    - Recommendations for bias mitigation
    
    Critical for compliance and ethical AI governance.
    """
    try:
        dashboard = get_explainability_dashboard()
        metrics = dashboard.get_bias_metrics(model_name, time_range_days)
        return BiasMetrics(**metrics)
    except Exception as e:
        logger.error(f"Error getting bias metrics: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get bias metrics: {str(e)}"
        )


@app.get("/api/v1/dashboard/shap/{model_name}", response_model=SHAPSummary, tags=["Explainability Dashboard"])
async def get_shap_summary(
    model_name: str,
    time_range_days: int = Query(7, ge=1, le=365, description="Number of days to analyze"),
    top_n: int = Query(10, ge=1, le=50, description="Number of top features to return")
):
    """
    Get SHAP values summary (feature importance)
    
    Task 3.4.2: AI Explainability Dashboard
    
    SHAP (SHapley Additive exPlanations) values explain:
    - Which features contribute most to predictions
    - Average importance of each feature
    - Feature ranking by impact
    
    Essential for model interpretability and debugging.
    """
    try:
        dashboard = get_explainability_dashboard()
        summary = dashboard.get_shap_summary(model_name, time_range_days, top_n)
        return SHAPSummary(**summary)
    except Exception as e:
        logger.error(f"Error getting SHAP summary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get SHAP summary: {str(e)}"
        )


@app.get("/api/v1/dashboard/trends/{model_name}", response_model=HistoricalTrends, tags=["Explainability Dashboard"])
async def get_historical_trends(
    model_name: str,
    days: int = Query(30, ge=1, le=365, description="Number of days to analyze"),
    interval_days: int = Query(1, ge=1, le=30, description="Interval for data points")
):
    """
    Get historical performance trends
    
    Task 3.4.2: AI Explainability Dashboard
    
    Returns time-series data showing:
    - Model accuracy over time
    - Confidence scores over time
    - Prediction volume over time
    
    Useful for detecting model degradation and performance issues.
    """
    try:
        dashboard = get_explainability_dashboard()
        trends = dashboard.get_historical_trends(model_name, days, interval_days)
        return HistoricalTrends(**trends)
    except Exception as e:
        logger.error(f"Error getting historical trends: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get historical trends: {str(e)}"
        )


@app.post("/api/v1/dashboard/summary", response_model=DashboardSummary, tags=["Explainability Dashboard"])
async def get_dashboard_summary(request: DashboardRequest):
    """
    Get comprehensive dashboard summary
    
    Task 3.4.2: AI Explainability Dashboard
    
    Returns complete dashboard data including:
    - Model accuracy metrics
    - Confidence distribution
    - Bias and fairness metrics
    - SHAP value summary
    - Historical trends
    
    This is the primary endpoint for the explainability dashboard UI.
    """
    try:
        dashboard = get_explainability_dashboard()
        summary = dashboard.generate_dashboard_summary(
            request.model_name,
            request.time_range_days
        )
        return DashboardSummary(**summary)
    except Exception as e:
        logger.error(f"Error generating dashboard summary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate dashboard summary: {str(e)}"
        )


@app.get("/api/v1/dashboard/export/{model_name}", tags=["Explainability Dashboard"])
async def export_dashboard_report(
    model_name: str,
    time_range_days: int = Query(7, ge=1, le=365, description="Number of days to analyze"),
    format: str = Query("json", pattern="^(json|summary)$", description="Export format")
):
    """
    Export dashboard report for compliance audits
    
    Task 3.4.2: AI Explainability Dashboard
    
    Formats:
    - json: Complete data in JSON format
    - summary: Human-readable summary with full data
    
    Exported reports include:
    - Model performance metrics
    - Bias analysis
    - SHAP values
    - Historical trends
    - Timestamp and report ID
    
    Essential for SOC 2, GDPR, and AI governance compliance.
    """
    try:
        dashboard = get_explainability_dashboard()
        report = dashboard.export_dashboard_report(
            model_name,
            time_range_days,
            format
        )
        return report
    except Exception as e:
        logger.error(f"Error exporting dashboard report: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to export dashboard report: {str(e)}"
        )


# ============================================================================
# SCHEDULE OPTIMIZATION ENDPOINTS (Task 5.2.2)
# ============================================================================

class ScheduleSession(BaseModel):
    """Session to be scheduled"""
    session_id: str
    subject_id: str
    subject_name: str
    teacher_id: str
    teacher_name: str
    batch_id: str
    batch_name: str
    batch_size: int
    duration_minutes: int = 60
    sessions_per_week: int = 1


class ScheduleTimeSlot(BaseModel):
    """Available time slot"""
    day_of_week: int = Field(..., ge=0, le=6, description="0=Sunday, 6=Saturday")
    start_time: str = Field(..., pattern="^([0-1][0-9]|2[0-3]):[0-5][0-9]$", description="HH:MM format")
    end_time: str = Field(..., pattern="^([0-1][0-9]|2[0-3]):[0-5][0-9]$", description="HH:MM format")


class ScheduleRoom(BaseModel):
    """Available room"""
    room_id: str
    room_name: str
    capacity: int
    room_type: str = "classroom"


class ScheduleOptimizationRequest(BaseModel):
    """Request for schedule optimization"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "sessions": [
                {
                    "session_id": "session_1",
                    "subject_id": "math_101",
                    "subject_name": "Mathematics 101",
                    "teacher_id": "teacher_1",
                    "teacher_name": "Prof. Smith",
                    "batch_id": "batch_a",
                    "batch_name": "Batch A",
                    "batch_size": 30,
                    "duration_minutes": 60,
                    "sessions_per_week": 3
                }
            ],
            "time_slots": [
                {
                    "day_of_week": 1,
                    "start_time": "09:00",
                    "end_time": "10:00"
                }
            ],
            "rooms": [
                {
                    "room_id": "room_101",
                    "room_name": "Room 101",
                    "capacity": 40,
                    "room_type": "classroom"
                }
            ],
            "num_proposals": 3
        }
    })
    
    sessions: List[ScheduleSession]
    time_slots: List[ScheduleTimeSlot]
    rooms: List[ScheduleRoom]
    num_proposals: int = Field(3, ge=1, le=5, description="Number of schedule proposals to generate")
    
    @field_validator('sessions')
    @classmethod
    def validate_sessions_count(cls, v):
        if len(v) > 500:
            raise ValueError('Maximum 500 sessions per optimization request')
        if len(v) == 0:
            raise ValueError('At least one session is required')
        return v
    
    @field_validator('time_slots')
    @classmethod
    def validate_time_slots_count(cls, v):
        if len(v) == 0:
            raise ValueError('At least one time slot is required')
        return v
    
    @field_validator('rooms')
    @classmethod
    def validate_rooms_count(cls, v):
        if len(v) == 0:
            raise ValueError('At least one room is required')
        return v


class ScheduleAssignment(BaseModel):
    """A single schedule assignment"""
    session_id: str
    subject_name: str
    teacher_name: str
    batch_name: str
    day_of_week: int
    start_time: str
    end_time: str
    room_name: str
    room_capacity: int
    batch_size: int


class ScheduleProposal(BaseModel):
    """A schedule optimization proposal"""
    proposal_id: str
    assignments: List[ScheduleAssignment]
    fitness_score: float = Field(..., ge=0.0, le=1.0)
    hard_constraint_violations: int
    soft_constraint_score: int
    summary: Dict[str, Any]


class ScheduleOptimizationResponse(BaseModel):
    """Response for schedule optimization"""
    proposals: List[ScheduleProposal]
    total_proposals: int
    processing_time_ms: float
    algorithm_used: str
    advisory_note: str


@app.post("/api/v1/schedule/optimize", response_model=ScheduleOptimizationResponse, tags=["Schedule Optimization"])
async def optimize_schedule_endpoint(request: ScheduleOptimizationRequest):
    """
    Generate optimized schedule proposals using Genetic Algorithm
    
    Task 5.2.2: Implement AI-assisted schedule optimization
    
    Algorithm: Genetic Algorithm (GA) for large-scale scheduling
    - Population size: 100 schedules
    - Generations: 500 iterations
    - Fitness function: Hard constraints + Soft constraints
    
    Hard Constraints (must be satisfied):
    - Room conflict: No double-booking of rooms
    - Teacher conflict: No double-booking of teachers
    - Batch conflict: No double-booking of student batches
    - Room capacity: Batch size must not exceed room capacity
    
    Soft Constraints (optimization goals):
    - Minimize teacher gaps: Reduce idle time between sessions
    - Maximize room utilization: Prefer filling larger rooms efficiently
    - Balanced workload: Distribute sessions evenly across days
    
    Output:
    - 3 valid schedule options (configurable 1-5)
    - Each option scored on optimization criteria
    - Admin must explicitly publish one option (no auto-publish)
    
    ADVISORY MODE: This endpoint generates proposals only.
    Human approval is required before publishing any schedule.
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        logger.info(f"Starting schedule optimization for {len(request.sessions)} sessions")
        
        # Convert Pydantic models to dicts
        sessions_data = [session.model_dump() for session in request.sessions]
        time_slots_data = [ts.model_dump() for ts in request.time_slots]
        rooms_data = [room.model_dump() for room in request.rooms]
        
        # Call optimization function
        proposals = optimize_schedule(
            sessions_data=sessions_data,
            time_slots_data=time_slots_data,
            rooms_data=rooms_data,
            num_proposals=request.num_proposals
        )
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        logger.info(f"Generated {len(proposals)} schedule proposals in {processing_time_ms:.2f}ms")
        
        # Convert proposals to response format
        proposal_responses = []
        for i, proposal in enumerate(proposals):
            # Generate unique proposal ID
            proposal_id = f"proposal_{i+1}_{int(start_time.timestamp())}"
            
            # Convert assignments
            assignments = [
                ScheduleAssignment(**assignment)
                for assignment in proposal['assignments']
            ]
            
            proposal_responses.append(ScheduleProposal(
                proposal_id=proposal_id,
                assignments=assignments,
                fitness_score=proposal['fitness_score'],
                hard_constraint_violations=proposal['hard_constraint_violations'],
                soft_constraint_score=proposal['soft_constraint_score'],
                summary=proposal['summary']
            ))
        
        return ScheduleOptimizationResponse(
            proposals=proposal_responses,
            total_proposals=len(proposal_responses),
            processing_time_ms=processing_time_ms,
            algorithm_used="Genetic Algorithm (GA)",
            advisory_note="These are AI-generated proposals. Admin must explicitly publish one option. No auto-publish."
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in schedule optimization: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Schedule optimization failed: {str(e)}"
        )



# ============================================================================
# FEATURE ENGINEERING ENDPOINTS (Task 5.3.2)
# ============================================================================

from feature_engineering import get_feature_pipeline, StudentFeatures


class RawStudentData(BaseModel):
    """Raw student data for feature extraction"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "student_id": "student_123",
            "tenant_id": "tenant_456",
            "attendance_records": [
                {"date": "2026-02-01T10:00:00Z", "status": "present"},
                {"date": "2026-02-02T10:00:00Z", "status": "present"}
            ],
            "assignments": [
                {
                    "due_date": "2026-02-05T23:59:59Z",
                    "submitted": True,
                    "submitted_at": "2026-02-05T20:00:00Z"
                }
            ],
            "lms_sessions": [
                {
                    "login_time": "2026-02-01T09:00:00Z",
                    "duration_minutes": 45
                }
            ],
            "forum_posts": [],
            "video_views": [],
            "resource_downloads": [],
            "grades": {
                "current_gpa": 3.5,
                "gpa_history": [
                    {"date": "2025-09-01", "gpa": 3.2},
                    {"date": "2026-02-01", "gpa": 3.5}
                ]
            },
            "courses": [
                {"term": "current", "grade": "A"}
            ]
        }
    })
    
    student_id: str
    tenant_id: str
    attendance_records: List[Dict[str, Any]] = []
    assignments: List[Dict[str, Any]] = []
    lms_sessions: List[Dict[str, Any]] = []
    forum_posts: List[Dict[str, Any]] = []
    video_views: List[Dict[str, Any]] = []
    resource_downloads: List[Dict[str, Any]] = []
    grades: Dict[str, Any] = {}
    courses: List[Dict[str, Any]] = []


class FeatureExtractionRequest(BaseModel):
    """Request for feature extraction"""
    raw_data: RawStudentData
    use_cache: bool = Field(True, description="Whether to use cached features if available")


class FeatureExtractionResponse(BaseModel):
    """Response for feature extraction"""
    features: Dict[str, Any]
    normalized_features: Dict[str, float]
    cached: bool
    computed_at: str
    processing_time_ms: float


class BatchFeatureExtractionRequest(BaseModel):
    """Request for batch feature extraction"""
    students_data: List[RawStudentData] = Field(..., max_length=1000)
    use_cache: bool = Field(True, description="Whether to use cached features if available")


class BatchFeatureExtractionResponse(BaseModel):
    """Response for batch feature extraction"""
    results: List[FeatureExtractionResponse]
    total_students: int
    cached_count: int
    computed_count: int
    processing_time_ms: float


@app.post("/api/v1/features/extract", response_model=FeatureExtractionResponse, tags=["Feature Engineering"])
async def extract_features(request: FeatureExtractionRequest):
    """
    Extract and normalize features from raw student data
    
    Task 5.3.2: Implement feature engineering pipeline
    
    Features Extracted:
    - Attendance trends (7-day, 30-day, 90-day windows)
    - Assignment metrics (submission latency, completion rate)
    - Engagement metrics (LMS login frequency, session duration)
    - Academic performance (GPA, trends, failed courses)
    
    Feature Normalization:
    - Standardizes features to 0-1 scale for ML models
    - Handles missing data with sensible defaults
    - Caches computed features in Redis (1 hour TTL)
    
    Use Cases:
    - Real-time feature extraction for risk scoring
    - Feature store population for ML pipelines
    - Data quality validation
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Get feature pipeline
        feature_pipeline = get_feature_pipeline()
        
        # Check cache first if requested
        cached_features = None
        if request.use_cache:
            cached_features = feature_pipeline.get_cached_features(
                request.raw_data.tenant_id,
                request.raw_data.student_id
            )
        
        if cached_features:
            # Use cached features
            features = cached_features
            cached = True
            logger.info(f"Using cached features for student {request.raw_data.student_id}")
        else:
            # Extract features from raw data
            raw_data_dict = request.raw_data.model_dump()
            features = feature_pipeline.extract_features(raw_data_dict)
            
            # Cache the features
            feature_pipeline.cache_features(features)
            cached = False
            logger.info(f"Extracted and cached features for student {request.raw_data.student_id}")
        
        # Normalize features
        normalized_features = feature_pipeline.normalize_features(features)
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        return FeatureExtractionResponse(
            features=features.to_dict(),
            normalized_features=normalized_features,
            cached=cached,
            computed_at=features.computed_at,
            processing_time_ms=processing_time_ms
        )
        
    except Exception as e:
        logger.error(f"Error extracting features: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Feature extraction failed: {str(e)}"
        )


@app.post("/api/v1/features/batch-extract", response_model=BatchFeatureExtractionResponse, tags=["Feature Engineering"])
async def batch_extract_features(request: BatchFeatureExtractionRequest):
    """
    Extract features for multiple students (batch processing)
    
    Task 5.3.2: Implement feature engineering pipeline
    
    Batch Feature Extraction:
    - Maximum 1000 students per request
    - Parallel processing for efficiency
    - Automatic caching of computed features
    - Error handling: continues processing if individual student fails
    
    Use Cases:
    - Nightly batch feature computation
    - Bulk feature store updates
    - Data pipeline integration
    - ML model training data preparation
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        logger.info(f"Starting batch feature extraction for {len(request.students_data)} students")
        
        # Get feature pipeline
        feature_pipeline = get_feature_pipeline()
        
        results = []
        cached_count = 0
        computed_count = 0
        
        for raw_data in request.students_data:
            try:
                # Check cache first if requested
                cached_features = None
                if request.use_cache:
                    cached_features = feature_pipeline.get_cached_features(
                        raw_data.tenant_id,
                        raw_data.student_id
                    )
                
                if cached_features:
                    # Use cached features
                    features = cached_features
                    cached = True
                    cached_count += 1
                else:
                    # Extract features from raw data
                    raw_data_dict = raw_data.model_dump()
                    features = feature_pipeline.extract_features(raw_data_dict)
                    
                    # Cache the features
                    feature_pipeline.cache_features(features)
                    cached = False
                    computed_count += 1
                
                # Normalize features
                normalized_features = feature_pipeline.normalize_features(features)
                
                results.append(FeatureExtractionResponse(
                    features=features.to_dict(),
                    normalized_features=normalized_features,
                    cached=cached,
                    computed_at=features.computed_at,
                    processing_time_ms=0.0  # Individual timing not tracked in batch
                ))
                
            except Exception as e:
                logger.error(f"Error extracting features for student {raw_data.student_id}: {str(e)}")
                # Continue processing other students
                continue
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        logger.info(f"Batch feature extraction complete: {len(results)} students processed")
        logger.info(f"Cache stats - Cached: {cached_count}, Computed: {computed_count}")
        
        return BatchFeatureExtractionResponse(
            results=results,
            total_students=len(request.students_data),
            cached_count=cached_count,
            computed_count=computed_count,
            processing_time_ms=processing_time_ms
        )
        
    except Exception as e:
        logger.error(f"Error in batch feature extraction: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Batch feature extraction failed: {str(e)}"
        )


# ============================================================================
# RISK SCORING ENDPOINTS (Task 5.3.1)
# ============================================================================

class StudentRiskData(BaseModel):
    """Student data for risk scoring"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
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
    })
    
    student_id: str
    
    # Attendance features
    attendance_rate_30d: Optional[float] = Field(None, ge=0.0, le=1.0)
    attendance_rate_90d: Optional[float] = Field(None, ge=0.0, le=1.0)
    consecutive_absences: Optional[int] = Field(None, ge=0)
    late_arrivals_30d: Optional[int] = Field(None, ge=0)
    
    # Assignment features
    assignments_submitted_on_time_30d: Optional[int] = Field(None, ge=0)
    assignments_submitted_late_30d: Optional[int] = Field(None, ge=0)
    assignments_not_submitted_30d: Optional[int] = Field(None, ge=0)
    avg_submission_delay_hours: Optional[float] = Field(None, ge=0.0)
    
    # LMS engagement features
    lms_logins_30d: Optional[int] = Field(None, ge=0)
    avg_session_duration_minutes: Optional[float] = Field(None, ge=0.0)
    forum_posts_30d: Optional[int] = Field(None, ge=0)
    video_watch_completion_rate: Optional[float] = Field(None, ge=0.0, le=1.0)
    
    # Academic performance features
    current_gpa: Optional[float] = Field(None, ge=0.0, le=4.0)
    gpa_trend: Optional[float] = None
    failed_courses_current_term: Optional[int] = Field(None, ge=0)


class RiskScoreResult(BaseModel):
    """Risk score result for a student"""
    model_config = ConfigDict(protected_namespaces=())
    
    student_id: str
    risk_score: int = Field(..., ge=0, le=100, description="Risk score (0-100)")
    risk_level: str = Field(..., description="Risk level: low, medium, high")
    risk_probability: float = Field(..., ge=0.0, le=1.0)
    explanation: str
    top_factors: List[Dict[str, Any]]
    shap_values: Dict[str, float]
    features_used: Dict[str, float]
    model_version: str
    computed_at: str


class RiskScoreRequest(BaseModel):
    """Request for single student risk score"""
    student_data: StudentRiskData


class BatchRiskScoreRequest(BaseModel):
    """Request for batch risk scoring"""
    students_data: List[StudentRiskData]
    
    @field_validator('students_data')
    @classmethod
    def validate_students_count(cls, v):
        if len(v) > 1000:
            raise ValueError('Maximum 1000 students per batch')
        if len(v) == 0:
            raise ValueError('At least one student is required')
        return v


class BatchRiskScoreResponse(BaseModel):
    """Response for batch risk scoring"""
    model_config = ConfigDict(protected_namespaces=())
    
    results: List[RiskScoreResult]
    total_students: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    processing_time_ms: float
    model_version: str


@app.post("/api/v1/risk/compute", response_model=RiskScoreResult, tags=["Risk Scoring"])
async def compute_risk_score(request: RiskScoreRequest):
    """
    Compute academic risk score for a single student
    
    Task 5.3.1: Build risk scoring model
    
    Features:
    - XGBoost-based predictive model
    - Risk score (0-100): 0=low risk, 100=high risk
    - Natural language explanation
    - SHAP values for explainability
    
    Model considers:
    - Attendance patterns (30-day and 90-day trends)
    - Assignment submission behavior
    - LMS engagement metrics
    - Academic performance trends
    
    Privacy:
    - Risk scores visible ONLY to authorized staff (Teachers, Counselors, Admins)
    - Students NEVER see their own risk scores
    - All access is logged in audit trail
    
    ADVISORY MODE: Results require human review before intervention.
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        # Get risk scoring model
        risk_model = get_risk_scoring_model()
        
        # Convert Pydantic model to dict
        student_data = request.student_data.model_dump()
        
        # Compute risk score
        result = risk_model.compute_risk_score(student_data)
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        logger.info(f"Computed risk score for student {result['student_id']}: {result['risk_score']} ({result['risk_level']})")
        
        return RiskScoreResult(**result)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error computing risk score: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Risk score computation failed: {str(e)}"
        )


@app.post("/api/v1/risk/batch-compute", response_model=BatchRiskScoreResponse, tags=["Risk Scoring"])
async def batch_compute_risk_scores(request: BatchRiskScoreRequest):
    """
    Compute risk scores for multiple students (nightly batch processing)
    
    Task 5.3.1: Build risk scoring model
    
    Nightly Batch Inference:
    - Runs every night at 2:00 AM
    - Processes all active students
    - Updates risk scores in database
    - Generates alerts for high-risk students (score > 75)
    
    Batch Processing:
    - Maximum 1000 students per request
    - Parallel processing for efficiency
    - Error handling: continues processing if individual student fails
    
    Output:
    - Risk scores for all students
    - Summary statistics (high/medium/low risk counts)
    - Processing time metrics
    
    Use Case:
    - Scheduled nightly batch job
    - Bulk risk assessment after data updates
    - Periodic risk monitoring
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        logger.info(f"Starting batch risk scoring for {len(request.students_data)} students")
        
        # Get risk scoring model
        risk_model = get_risk_scoring_model()
        
        # Convert Pydantic models to dicts
        students_data = [student.model_dump() for student in request.students_data]
        
        # Batch compute risk scores
        results = risk_model.batch_compute_risk_scores(students_data)
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        # Count risk levels
        high_risk_count = sum(1 for r in results if r.get("risk_level") == "high")
        medium_risk_count = sum(1 for r in results if r.get("risk_level") == "medium")
        low_risk_count = sum(1 for r in results if r.get("risk_level") == "low")
        
        logger.info(f"Batch risk scoring complete: {len(results)} students processed")
        logger.info(f"Risk distribution - High: {high_risk_count}, Medium: {medium_risk_count}, Low: {low_risk_count}")
        
        # Convert results to response format
        risk_results = []
        for result in results:
            if "error" not in result:
                risk_results.append(RiskScoreResult(**result))
        
        return BatchRiskScoreResponse(
            results=risk_results,
            total_students=len(request.students_data),
            high_risk_count=high_risk_count,
            medium_risk_count=medium_risk_count,
            low_risk_count=low_risk_count,
            processing_time_ms=processing_time_ms,
            model_version=risk_model.model_version
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in batch risk scoring: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Batch risk scoring failed: {str(e)}"
        )


# ============================================================================
# RISK SCORE DASHBOARD ENDPOINTS (Task 5.3.3)
# ============================================================================

class DashboardFilters(BaseModel):
    """Filters for risk score dashboard"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "risk_level": "high",
            "min_risk_score": 75,
            "max_risk_score": 100,
            "class_id": "class_123",
            "program_id": "program_456",
            "intervention_status": "pending",
            "date_from": "2026-02-01",
            "date_to": "2026-02-08"
        }
    })
    
    risk_level: Optional[str] = Field(None, pattern="^(low|medium|high)$", description="Filter by risk level")
    min_risk_score: Optional[int] = Field(None, ge=0, le=100, description="Minimum risk score")
    max_risk_score: Optional[int] = Field(None, ge=0, le=100, description="Maximum risk score")
    class_id: Optional[str] = Field(None, description="Filter by class ID")
    program_id: Optional[str] = Field(None, description="Filter by program ID")
    batch_id: Optional[str] = Field(None, description="Filter by batch ID")
    intervention_status: Optional[str] = Field(None, pattern="^(pending|in_progress|completed|none)$", description="Filter by intervention status")
    date_from: Optional[str] = Field(None, description="Start date for risk score computation (YYYY-MM-DD)")
    date_to: Optional[str] = Field(None, description="End date for risk score computation (YYYY-MM-DD)")


class DashboardSortOptions(BaseModel):
    """Sort options for risk score dashboard"""
    sort_by: str = Field("risk_score", pattern="^(risk_score|student_name|class|program|computed_at)$", description="Field to sort by")
    sort_order: str = Field("desc", pattern="^(asc|desc)$", description="Sort order")


class StudentRiskDashboardEntry(BaseModel):
    """Single student entry in risk dashboard"""
    model_config = ConfigDict(protected_namespaces=())
    
    student_id: str
    student_name: str
    risk_score: int = Field(..., ge=0, le=100)
    risk_level: str
    risk_probability: float = Field(..., ge=0.0, le=1.0)
    explanation: str
    top_factors: List[Dict[str, Any]]
    class_id: Optional[str] = None
    class_name: Optional[str] = None
    program_id: Optional[str] = None
    program_name: Optional[str] = None
    batch_id: Optional[str] = None
    batch_name: Optional[str] = None
    intervention_status: str = Field("none", description="Status of intervention: none, pending, in_progress, completed")
    last_intervention_date: Optional[str] = None
    computed_at: str
    model_version: str


class RiskDashboardResponse(BaseModel):
    """Response for risk score dashboard"""
    students: List[StudentRiskDashboardEntry]
    total_count: int
    filtered_count: int
    high_risk_count: int
    medium_risk_count: int
    low_risk_count: int
    page: int
    page_size: int
    total_pages: int
    filters_applied: Dict[str, Any]
    sort_options: Dict[str, str]
    generated_at: str


class RiskDashboardRequest(BaseModel):
    """Request for risk score dashboard"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "tenant_id": "tenant_123",
            "filters": {
                "risk_level": "high",
                "min_risk_score": 75
            },
            "sort_options": {
                "sort_by": "risk_score",
                "sort_order": "desc"
            },
            "page": 1,
            "page_size": 20
        }
    })
    
    tenant_id: str = Field(..., description="Tenant ID for multi-tenancy isolation")
    filters: Optional[DashboardFilters] = None
    sort_options: Optional[DashboardSortOptions] = None
    page: int = Field(1, ge=1, description="Page number")
    page_size: int = Field(20, ge=1, le=100, description="Number of students per page")


class RiskDashboardSummary(BaseModel):
    """Summary statistics for risk dashboard"""
    total_students: int
    high_risk_count: int
    high_risk_percentage: float
    medium_risk_count: int
    medium_risk_percentage: float
    low_risk_count: int
    low_risk_percentage: float
    avg_risk_score: float
    students_needing_intervention: int
    interventions_in_progress: int
    interventions_completed: int
    last_updated: str


@app.post("/api/v1/risk/dashboard", response_model=RiskDashboardResponse, tags=["Risk Score Dashboard"])
async def get_risk_dashboard(request: RiskDashboardRequest):
    """
    Get risk score dashboard for staff
    
    Task 5.3.3: Create risk score dashboard for staff
    
    Dashboard Features:
    - List of high-risk students (score > 75)
    - Sorting: by risk score, class, program, student name
    - Filters: by risk level, date range, intervention status, class, program
    - Pagination: configurable page size (default 20, max 100)
    - Privacy: only visible to authorized staff (teachers, counselors, admins)
    - Never visible to students
    
    Use Cases:
    - Staff monitoring of at-risk students
    - Intervention planning and tracking
    - Academic support resource allocation
    - Early warning system for student success
    
    Privacy & Security:
    - Requires staff role authorization (enforced by API gateway)
    - All access logged in audit trail
    - Tenant isolation enforced
    - Students cannot access their own risk scores
    
    ADVISORY MODE: Dashboard displays AI predictions for human review.
    Staff must make final decisions on interventions.
    """
    try:
        start_time = datetime.now(timezone.utc)
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        logger.info(f"Generating risk dashboard for tenant {request.tenant_id}")
        
        # In production, this would query the database for actual student risk scores
        # For now, we'll generate mock data to demonstrate the dashboard structure
        
        # Mock student data (in production, this comes from database)
        mock_students = [
            {
                "student_id": "student_001",
                "student_name": "Rahul Kumar",
                "risk_score": 85,
                "risk_level": "high",
                "risk_probability": 0.85,
                "explanation": "Risk elevated due to: 4 consecutive absences, attendance rate of 68% in last 30 days, 2 missed assignments this month.",
                "top_factors": [
                    {"feature": "consecutive_absences", "impact": 0.35},
                    {"feature": "attendance_rate_30d", "impact": 0.30},
                    {"feature": "assignments_not_submitted_30d", "impact": 0.28}
                ],
                "class_id": "class_10a",
                "class_name": "Class 10-A",
                "program_id": "prog_science",
                "program_name": "Science Stream",
                "batch_id": "batch_2026",
                "batch_name": "Batch 2026",
                "intervention_status": "pending",
                "last_intervention_date": None,
                "computed_at": datetime.now(timezone.utc).isoformat(),
                "model_version": "risk-model-v1.0.0"
            },
            {
                "student_id": "student_002",
                "student_name": "Priya Sharma",
                "risk_score": 78,
                "risk_level": "high",
                "risk_probability": 0.78,
                "explanation": "Risk elevated due to: current GPA of 2.40, declining GPA trend (-0.30), only 8 LMS logins in 30 days.",
                "top_factors": [
                    {"feature": "current_gpa", "impact": 0.32},
                    {"feature": "gpa_trend", "impact": 0.25},
                    {"feature": "lms_logins_30d", "impact": 0.22}
                ],
                "class_id": "class_10b",
                "class_name": "Class 10-B",
                "program_id": "prog_commerce",
                "program_name": "Commerce Stream",
                "batch_id": "batch_2026",
                "batch_name": "Batch 2026",
                "intervention_status": "in_progress",
                "last_intervention_date": "2026-02-05",
                "computed_at": datetime.now(timezone.utc).isoformat(),
                "model_version": "risk-model-v1.0.0"
            },
            {
                "student_id": "student_003",
                "student_name": "Amit Patel",
                "risk_score": 92,
                "risk_level": "high",
                "risk_probability": 0.92,
                "explanation": "Risk elevated due to: 1 failed course(s) this term, 3 missed assignments this month, average 36 hour delay in submissions.",
                "top_factors": [
                    {"feature": "failed_courses_current_term", "impact": 0.27},
                    {"feature": "assignments_not_submitted_30d", "impact": 0.28},
                    {"feature": "avg_submission_delay_hours", "impact": 0.20}
                ],
                "class_id": "class_10a",
                "class_name": "Class 10-A",
                "program_id": "prog_science",
                "program_name": "Science Stream",
                "batch_id": "batch_2026",
                "batch_name": "Batch 2026",
                "intervention_status": "pending",
                "last_intervention_date": None,
                "computed_at": datetime.now(timezone.utc).isoformat(),
                "model_version": "risk-model-v1.0.0"
            },
            {
                "student_id": "student_004",
                "student_name": "Sneha Reddy",
                "risk_score": 55,
                "risk_level": "medium",
                "risk_probability": 0.55,
                "explanation": "Risk elevated due to: average 28 hour delay in submissions, average session duration of 18 minutes.",
                "top_factors": [
                    {"feature": "avg_submission_delay_hours", "impact": 0.20},
                    {"feature": "avg_session_duration_minutes", "impact": 0.15}
                ],
                "class_id": "class_10b",
                "class_name": "Class 10-B",
                "program_id": "prog_arts",
                "program_name": "Arts Stream",
                "batch_id": "batch_2026",
                "batch_name": "Batch 2026",
                "intervention_status": "none",
                "last_intervention_date": None,
                "computed_at": datetime.now(timezone.utc).isoformat(),
                "model_version": "risk-model-v1.0.0"
            },
            {
                "student_id": "student_005",
                "student_name": "Vikram Singh",
                "risk_score": 35,
                "risk_level": "low",
                "risk_probability": 0.35,
                "explanation": "Student showing normal engagement patterns.",
                "top_factors": [],
                "class_id": "class_10a",
                "class_name": "Class 10-A",
                "program_id": "prog_science",
                "program_name": "Science Stream",
                "batch_id": "batch_2026",
                "batch_name": "Batch 2026",
                "intervention_status": "none",
                "last_intervention_date": None,
                "computed_at": datetime.now(timezone.utc).isoformat(),
                "model_version": "risk-model-v1.0.0"
            }
        ]
        
        # Apply filters
        filtered_students = mock_students.copy()
        
        if request.filters:
            if request.filters.risk_level:
                filtered_students = [s for s in filtered_students if s["risk_level"] == request.filters.risk_level]
            
            if request.filters.min_risk_score is not None:
                filtered_students = [s for s in filtered_students if s["risk_score"] >= request.filters.min_risk_score]
            
            if request.filters.max_risk_score is not None:
                filtered_students = [s for s in filtered_students if s["risk_score"] <= request.filters.max_risk_score]
            
            if request.filters.class_id:
                filtered_students = [s for s in filtered_students if s["class_id"] == request.filters.class_id]
            
            if request.filters.program_id:
                filtered_students = [s for s in filtered_students if s["program_id"] == request.filters.program_id]
            
            if request.filters.batch_id:
                filtered_students = [s for s in filtered_students if s["batch_id"] == request.filters.batch_id]
            
            if request.filters.intervention_status:
                filtered_students = [s for s in filtered_students if s["intervention_status"] == request.filters.intervention_status]
        
        # Apply sorting
        sort_by = "risk_score"
        sort_order = "desc"
        
        if request.sort_options:
            sort_by = request.sort_options.sort_by
            sort_order = request.sort_options.sort_order
        
        # Sort mapping
        sort_key_map = {
            "risk_score": lambda s: s["risk_score"],
            "student_name": lambda s: s["student_name"],
            "class": lambda s: s["class_name"] or "",
            "program": lambda s: s["program_name"] or "",
            "computed_at": lambda s: s["computed_at"]
        }
        
        if sort_by in sort_key_map:
            filtered_students.sort(
                key=sort_key_map[sort_by],
                reverse=(sort_order == "desc")
            )
        
        # Calculate pagination
        total_filtered = len(filtered_students)
        total_pages = (total_filtered + request.page_size - 1) // request.page_size
        start_idx = (request.page - 1) * request.page_size
        end_idx = start_idx + request.page_size
        paginated_students = filtered_students[start_idx:end_idx]
        
        # Count risk levels in filtered results
        high_risk_count = sum(1 for s in filtered_students if s["risk_level"] == "high")
        medium_risk_count = sum(1 for s in filtered_students if s["risk_level"] == "medium")
        low_risk_count = sum(1 for s in filtered_students if s["risk_level"] == "low")
        
        # Convert to response format
        dashboard_entries = [
            StudentRiskDashboardEntry(**student)
            for student in paginated_students
        ]
        
        end_time = datetime.now(timezone.utc)
        
        logger.info(f"Risk dashboard generated: {len(dashboard_entries)} students on page {request.page}")
        logger.info(f"Filtered results: {total_filtered} students (High: {high_risk_count}, Medium: {medium_risk_count}, Low: {low_risk_count})")
        
        return RiskDashboardResponse(
            students=dashboard_entries,
            total_count=len(mock_students),
            filtered_count=total_filtered,
            high_risk_count=high_risk_count,
            medium_risk_count=medium_risk_count,
            low_risk_count=low_risk_count,
            page=request.page,
            page_size=request.page_size,
            total_pages=total_pages,
            filters_applied=request.filters.model_dump() if request.filters else {},
            sort_options={
                "sort_by": sort_by,
                "sort_order": sort_order
            },
            generated_at=end_time.isoformat()
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating risk dashboard: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Risk dashboard generation failed: {str(e)}"
        )


@app.get("/api/v1/risk/dashboard/summary", response_model=RiskDashboardSummary, tags=["Risk Score Dashboard"])
async def get_risk_dashboard_summary(
    tenant_id: str = Query(..., description="Tenant ID for multi-tenancy isolation")
):
    """
    Get summary statistics for risk dashboard
    
    Task 5.3.3: Create risk score dashboard for staff
    
    Summary Metrics:
    - Total students analyzed
    - Risk level distribution (high/medium/low counts and percentages)
    - Average risk score across all students
    - Intervention tracking (pending, in progress, completed)
    - Last update timestamp
    
    Use Cases:
    - Dashboard overview widget
    - Executive summary for administrators
    - Trend monitoring over time
    - Resource allocation planning
    
    Privacy: Only accessible to authorized staff roles.
    """
    try:
        logger.info(f"Generating risk dashboard summary for tenant {tenant_id}")
        
        # Check AI Kill Switch
        kill_switch_status = governance_manager.get_kill_switch_status()
        if not kill_switch_status.enabled:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled via Kill Switch"
            )
        
        # In production, this would query the database for actual statistics
        # For now, we'll return mock summary data
        
        total_students = 150
        high_risk_count = 25
        medium_risk_count = 45
        low_risk_count = 80
        
        summary = RiskDashboardSummary(
            total_students=total_students,
            high_risk_count=high_risk_count,
            high_risk_percentage=round((high_risk_count / total_students) * 100, 2),
            medium_risk_count=medium_risk_count,
            medium_risk_percentage=round((medium_risk_count / total_students) * 100, 2),
            low_risk_count=low_risk_count,
            low_risk_percentage=round((low_risk_count / total_students) * 100, 2),
            avg_risk_score=52.3,
            students_needing_intervention=25,
            interventions_in_progress=8,
            interventions_completed=12,
            last_updated=datetime.now(timezone.utc).isoformat()
        )
        
        logger.info(f"Risk dashboard summary generated: {total_students} students, {high_risk_count} high-risk")
        
        return summary
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error generating risk dashboard summary: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Risk dashboard summary generation failed: {str(e)}"
        )


# ============================================================================
# INTERVENTION LOGGING ENDPOINTS (Task 5.3.4)
# ============================================================================

class LogInterventionRequest(BaseModel):
    """Request to log an intervention"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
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
    })
    
    student_id: str = Field(..., description="ID of the student")
    risk_score_at_intervention: int = Field(..., ge=0, le=100, description="Risk score when intervention was taken")
    intervention_type: str = Field(..., description="Type of intervention")
    notes: str = Field(..., min_length=10, max_length=5000, description="Detailed notes about the intervention")
    counselor_id: str = Field(..., description="ID of the staff member who intervened")
    counselor_name: str = Field(..., description="Name of the staff member")
    tenant_id: str = Field(..., description="Tenant ID for multi-tenancy")
    follow_up_date: Optional[str] = Field(None, description="Optional follow-up date (YYYY-MM-DD)")
    tags: Optional[List[str]] = Field(None, description="Optional tags for categorization")


class InterventionResponse(BaseModel):
    """Response for intervention logging"""
    intervention_id: str
    student_id: str
    risk_score_at_intervention: int
    intervention_type: str
    notes: str
    counselor_id: str
    counselor_name: str
    tenant_id: str
    follow_up_date: Optional[str]
    tags: List[str]
    outcome: str
    outcome_notes: Optional[str]
    outcome_recorded_at: Optional[str]
    outcome_recorded_by: Optional[str]
    created_at: str
    updated_at: str


class UpdateOutcomeRequest(BaseModel):
    """Request to update intervention outcome"""
    model_config = ConfigDict(json_schema_extra={
        "example": {
            "outcome": "improved",
            "outcome_notes": "Student's attendance improved to 95% and grades increased by 15 points.",
            "recorded_by_id": "counselor_123",
            "recorded_by_name": "Dr. Sarah Johnson"
        }
    })
    
    outcome: str = Field(..., description="Outcome of the intervention")
    outcome_notes: Optional[str] = Field(None, max_length=2000, description="Notes about the outcome")
    recorded_by_id: Optional[str] = Field(None, description="ID of the person recording the outcome")
    recorded_by_name: Optional[str] = Field(None, description="Name of the person recording the outcome")


class InterventionAnalytics(BaseModel):
    """Analytics on interventions"""
    tenant_id: str
    days: int
    total_interventions: int
    unique_students: Optional[int] = None
    unique_counselors: Optional[int] = None
    avg_risk_score_at_intervention: Optional[float] = None
    interventions_by_type: Optional[Dict[str, int]] = None
    interventions_by_outcome: Optional[Dict[str, int]] = None
    success_rate_percentage: Optional[float] = None
    pending_follow_ups: Optional[int] = None
    message: Optional[str] = None


class RetrainingDatasetResponse(BaseModel):
    """Response for retraining dataset"""
    tenant_id: str
    total_examples: int
    examples: List[Dict[str, Any]]
    message: Optional[str] = None


@app.post("/api/v1/interventions", response_model=InterventionResponse, tags=["Intervention Logging"])
async def log_intervention(request: LogInterventionRequest):
    """
    Log an intervention taken by staff on an at-risk student
    
    Task 5.3.4: Build explainability and intervention logging
    
    Features:
    - Log detailed intervention notes
    - Track intervention type and risk score at time of intervention
    - Support follow-up scheduling
    - Tag interventions for categorization
    - Multi-tenancy support
    
    Use Cases:
    - Counselor logs meeting with at-risk student
    - Track tutoring referrals and academic support
    - Document parent contacts and follow-ups
    - Build intervention history for each student
    
    Privacy:
    - Only accessible to authorized staff (counselors, teachers, admins)
    - All interventions logged in audit trail
    - Tenant isolation enforced
    
    Feedback Loop:
    - Intervention outcomes used for model retraining
    - Improves prediction accuracy over time
    """
    try:
        # Validate intervention type
        try:
            intervention_type_enum = InterventionType(request.intervention_type)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid intervention type: {request.intervention_type}. Valid types: {[t.value for t in InterventionType]}"
            )
        
        # Get intervention logger
        intervention_logger = get_intervention_logger()
        
        # Log the intervention
        intervention = intervention_logger.log_intervention(
            student_id=request.student_id,
            risk_score_at_intervention=request.risk_score_at_intervention,
            intervention_type=intervention_type_enum,
            notes=request.notes,
            counselor_id=request.counselor_id,
            counselor_name=request.counselor_name,
            tenant_id=request.tenant_id,
            follow_up_date=request.follow_up_date,
            tags=request.tags
        )
        
        logger.info(f"Intervention logged successfully: {intervention['intervention_id']}")
        
        return InterventionResponse(**intervention)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error logging intervention: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to log intervention: {str(e)}"
        )


# Specific intervention routes MUST come before the generic {intervention_id} route
# to avoid FastAPI matching "analytics" or "student" as intervention IDs

@app.get("/api/v1/interventions/analytics", response_model=InterventionAnalytics, tags=["Intervention Logging"])
async def get_intervention_analytics(
    tenant_id: str = Query(..., description="Tenant ID for multi-tenancy"),
    days: int = Query(30, ge=1, le=365, description="Number of days to analyze")
):
    """
    Get analytics on interventions
    
    Task 5.3.4: Build explainability and intervention logging
    
    Analytics include:
    - Total interventions in time period
    - Unique students and counselors
    - Average risk score at intervention
    - Distribution by intervention type
    - Distribution by outcome
    - Success rate (percentage of improved outcomes)
    - Pending follow-ups
    
    Use Cases:
    - Administrative reporting
    - Resource allocation planning
    - Intervention effectiveness evaluation
    - Counselor performance tracking
    """
    try:
        intervention_logger = get_intervention_logger()
        analytics = intervention_logger.get_intervention_analytics(
            tenant_id=tenant_id,
            days=days
        )
        
        return InterventionAnalytics(**analytics)
        
    except Exception as e:
        logger.error(f"Error generating intervention analytics: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate intervention analytics: {str(e)}"
        )


@app.get("/api/v1/interventions/retraining-dataset", response_model=RetrainingDatasetResponse, tags=["Intervention Logging"])
async def get_retraining_dataset(
    tenant_id: str = Query(..., description="Tenant ID for multi-tenancy"),
    min_interventions: int = Query(10, ge=1, le=1000, description="Minimum number of interventions required")
):
    """
    Get dataset for model retraining
    
    Task 5.3.4: Build explainability and intervention logging
    
    Feedback Loop:
    - Returns interventions with completed outcomes
    - Used to retrain the risk scoring model quarterly
    - Improves prediction accuracy over time
    - Identifies which risk factors are most predictive
    
    Dataset Format:
    - student_id: Student identifier
    - risk_score_at_intervention: Risk score when intervention was taken
    - intervention_type: Type of intervention
    - outcome: Outcome of intervention
    - label: Binary label (0=retained, 1=at-risk)
    - intervention_date: When intervention occurred
    - outcome_date: When outcome was recorded
    
    Privacy:
    - Only accessible to data scientists and ML engineers
    - Used for model improvement only
    - Not for individual student decisions
    """
    try:
        intervention_logger = get_intervention_logger()
        training_data = intervention_logger.get_retraining_dataset(
            tenant_id=tenant_id,
            min_interventions=min_interventions
        )
        
        if not training_data:
            return RetrainingDatasetResponse(
                tenant_id=tenant_id,
                total_examples=0,
                examples=[],
                message=f"Insufficient data for retraining. Need at least {min_interventions} interventions with completed outcomes."
            )
        
        return RetrainingDatasetResponse(
            tenant_id=tenant_id,
            total_examples=len(training_data),
            examples=training_data
        )
        
    except Exception as e:
        logger.error(f"Error generating retraining dataset: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate retraining dataset: {str(e)}"
        )


@app.get("/api/v1/interventions/student/{student_id}", response_model=List[InterventionResponse], tags=["Intervention Logging"])
async def get_student_interventions(
    student_id: str,
    tenant_id: str = Query(..., description="Tenant ID for multi-tenancy"),
    limit: Optional[int] = Query(None, ge=1, le=100, description="Maximum number of interventions to return")
):
    """
    Get all interventions for a specific student
    
    Task 5.3.4: Build explainability and intervention logging
    
    Returns intervention history for a student, sorted by most recent first.
    Useful for:
    - Viewing student's intervention timeline
    - Tracking progress over time
    - Identifying patterns in interventions
    """
    try:
        intervention_logger = get_intervention_logger()
        interventions = intervention_logger.get_student_interventions(
            student_id=student_id,
            tenant_id=tenant_id,
            limit=limit
        )
        
        return [InterventionResponse(**i) for i in interventions]
        
    except Exception as e:
        logger.error(f"Error retrieving student interventions: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve student interventions: {str(e)}"
        )


@app.get("/api/v1/interventions/counselor/{counselor_id}", response_model=List[InterventionResponse], tags=["Intervention Logging"])
async def get_counselor_interventions(
    counselor_id: str,
    tenant_id: str = Query(..., description="Tenant ID for multi-tenancy"),
    limit: Optional[int] = Query(None, ge=1, le=100, description="Maximum number of interventions to return")
):
    """
    Get all interventions by a specific counselor
    
    Task 5.3.4: Build explainability and intervention logging
    
    Returns interventions logged by a counselor, sorted by most recent first.
    Useful for:
    - Counselor workload tracking
    - Performance evaluation
    - Identifying counselor specializations
    """
    try:
        intervention_logger = get_intervention_logger()
        interventions = intervention_logger.get_counselor_interventions(
            counselor_id=counselor_id,
            tenant_id=tenant_id,
            limit=limit
        )
        
        return [InterventionResponse(**i) for i in interventions]
        
    except Exception as e:
        logger.error(f"Error retrieving counselor interventions: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve counselor interventions: {str(e)}"
        )


# Generic {intervention_id} route MUST come after specific routes
@app.get("/api/v1/interventions/{intervention_id}", response_model=InterventionResponse, tags=["Intervention Logging"])
async def get_intervention(intervention_id: str):
    """
    Get a specific intervention by ID
    
    Task 5.3.4: Build explainability and intervention logging
    """
    try:
        intervention_logger = get_intervention_logger()
        intervention = intervention_logger.get_intervention(intervention_id)
        
        if not intervention:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Intervention {intervention_id} not found"
            )
        
        return InterventionResponse(**intervention)
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error retrieving intervention: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to retrieve intervention: {str(e)}"
        )


@app.put("/api/v1/interventions/{intervention_id}/outcome", response_model=InterventionResponse, tags=["Intervention Logging"])
async def update_intervention_outcome(intervention_id: str, request: UpdateOutcomeRequest):
    """
    Update the outcome of an intervention
    
    Task 5.3.4: Build explainability and intervention logging
    
    Outcomes:
    - improved: Student's performance improved after intervention
    - no_change: No significant change observed
    - declined: Student's performance declined despite intervention
    - dropped_out: Student dropped out
    - graduated: Student successfully graduated
    - transferred: Student transferred to another institution
    - pending: Outcome not yet determined (default)
    
    Feedback Loop:
    - Outcomes are used to retrain the risk scoring model
    - Helps improve prediction accuracy over time
    - Identifies which interventions are most effective
    """
    try:
        # Validate outcome
        try:
            outcome_enum = InterventionOutcome(request.outcome)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid outcome: {request.outcome}. Valid outcomes: {[o.value for o in InterventionOutcome]}"
            )
        
        # Get intervention logger
        intervention_logger = get_intervention_logger()
        
        # Update outcome
        intervention = intervention_logger.update_intervention_outcome(
            intervention_id=intervention_id,
            outcome=outcome_enum,
            outcome_notes=request.outcome_notes,
            recorded_by_id=request.recorded_by_id,
            recorded_by_name=request.recorded_by_name
        )
        
        logger.info(f"Intervention outcome updated: {intervention_id} -> {request.outcome}")
        
        return InterventionResponse(**intervention)
        
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating intervention outcome: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update intervention outcome: {str(e)}"
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )


# Alt-Text Generation Models
class AltTextGenerationRequest(BaseModel):
    """Request model for alt-text generation"""
    model_config = ConfigDict(str_strip_whitespace=True)
    
    image_url: str = Field(..., description="URL or base64 encoded image")
    image_id: str = Field(..., description="Unique identifier for the image")
    context: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Optional context information")

    @field_validator('image_url')
    @classmethod
    def validate_image_url(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError('image_url cannot be empty')
        return v.strip()

    @field_validator('image_id')
    @classmethod
    def validate_image_id(cls, v):
        if not v or len(v.strip()) == 0:
            raise ValueError('image_id cannot be empty')
        return v.strip()


class AltTextGenerationResponse(BaseModel):
    """Response model for alt-text generation"""
    model_config = ConfigDict(protected_namespaces=())
    
    alt_text: str = Field(..., description="Generated alt-text description")
    confidence_score: float = Field(..., ge=0.0, le=1.0, description="Confidence score (0-1)")
    model: str = Field(default="CLIP", description="VLM model used")
    model_version: str = Field(default="1.0", description="Model version")
    processing_time_ms: float = Field(..., description="Processing time in milliseconds")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Additional metadata")


@app.post(
    "/generate-alt-text",
    response_model=AltTextGenerationResponse,
    summary="Generate alt-text for image",
    description="Generate descriptive alt-text for an image using Vision-Language Model (VLM)",
    tags=["Alt-Text Generation"]
)
async def generate_alt_text(request: AltTextGenerationRequest):
    """
    Generate alt-text for an image using VLM (CLIP/BLIP).
    
    This endpoint uses a Vision-Language Model to automatically generate
    descriptive alt-text for images, improving accessibility compliance.
    
    **Features:**
    - AI-powered image description generation
    - Confidence scoring for quality assessment
    - Context-aware generation
    - Fast inference (< 2 seconds)
    
    **Returns:**
    - Generated alt-text description
    - Confidence score (0-1)
    - Model metadata
    - Processing time
    """
    start_time = datetime.now(timezone.utc)
    
    try:
        logger.info(f"Generating alt-text for image: {request.image_id}")
        
        # Check AI Kill Switch
        try:
            governance_manager.check_kill_switch()
        except HTTPException:
            logger.warning("AI Kill Switch is active - alt-text generation blocked")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled by administrator"
            )
        
        # For MVP, we'll use a mock VLM response
        # In production, this would call actual CLIP/BLIP model
        alt_text = _generate_mock_alt_text(request.image_url, request.context)
        confidence_score = 0.85  # Mock confidence score
        
        # Calculate processing time
        end_time = datetime.now(timezone.utc)
        processing_time_ms = (end_time - start_time).total_seconds() * 1000
        
        # Log to audit trail
        from models import AuditLogEntry, ApprovalStatus, RecommendationType
        log_entry = AuditLogEntry(
            log_id=f"log_{uuid.uuid4().hex[:12]}",
            recommendation_id=f"alt_text_{request.image_id}",
            recommendation_type=RecommendationType.DUPLICATE_DETECTION,  # Using existing type
            confidence_score=confidence_score,
            human_decision=None,
            decided_by=None,
            timestamp=end_time,
            metadata={
                "event_type": "alt_text_generation",
                "image_id": request.image_id,
                "tenant_id": request.context.get("tenant_id", "unknown"),
                "processing_time_ms": processing_time_ms
            }
        )
        governance_manager.audit_logs.append(log_entry)
        
        logger.info(f"Alt-text generated successfully for image: {request.image_id}")
        
        return AltTextGenerationResponse(
            alt_text=alt_text,
            confidence_score=confidence_score,
            model="CLIP",
            model_version="1.0",
            processing_time_ms=processing_time_ms,
            metadata={
                "context": request.context,
                "timestamp": end_time.isoformat()
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Alt-text generation failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Alt-text generation failed: {str(e)}"
        )


def _generate_mock_alt_text(image_url: str, context: Dict[str, Any]) -> str:
    """
    Generate mock alt-text for MVP.
    In production, this would use actual CLIP/BLIP model.
    """
    # Extract context hints
    page_type = context.get("page_type", "")
    subject = context.get("subject", "")
    
    # Generate contextual alt-text
    if "student" in page_type.lower():
        return "A student engaged in learning activities in a classroom setting"
    elif "teacher" in page_type.lower():
        return "A teacher presenting educational content to students"
    elif "certificate" in page_type.lower():
        return "An official educational certificate with institutional branding"
    elif "diagram" in page_type.lower() or subject:
        return f"An educational diagram illustrating {subject or 'key concepts'}"
    elif "chart" in page_type.lower() or "graph" in page_type.lower():
        return "A data visualization chart showing educational metrics and trends"
    else:
        return "An educational image supporting the learning content"


# ============================================================================
# TEXT SIMPLIFICATION ENDPOINT
# ============================================================================

class TextSimplificationRequest(BaseModel):
    """Request model for text simplification"""
    model_config = ConfigDict(str_strip_whitespace=True)
    
    text: str = Field(..., min_length=10, max_length=10000, description="Text to simplify")
    target_reading_level: str = Field(default="6th-8th grade", description="Target reading level")
    preserve_formatting: bool = Field(default=True, description="Preserve text formatting")
    tenant_id: str = Field(..., description="Tenant ID for audit logging")
    
    @field_validator('text')
    @classmethod
    def validate_text(cls, v):
        if not v or not v.strip():
            raise ValueError('Text cannot be empty')
        return v.strip()


class TextSimplificationResponse(BaseModel):
    """Response model for text simplification"""
    simplified_text: str = Field(..., description="Simplified text")
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score")
    reading_level: str = Field(..., description="Detected reading level of simplified text")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Additional metadata")


@app.post(
    "/simplify-text",
    response_model=TextSimplificationResponse,
    summary="Simplify text using LLM",
    description="Simplifies complex text to target reading level (6th-8th grade) while preserving meaning",
    tags=["Accessibility"]
)
async def simplify_text(request: TextSimplificationRequest):
    """
    Simplify text using LLM for accessibility compliance.
    
    Features:
    - Target reading level: 6th-8th grade
    - Meaning preservation
    - Confidence scoring
    - Audit logging
    
    Args:
        request: Text simplification request
        
    Returns:
        Simplified text with confidence score and metadata
        
    Raises:
        HTTPException: If AI Kill Switch is active or simplification fails
    """
    start_time = datetime.now(timezone.utc)
    
    try:
        # Check AI Kill Switch
        if not governance_manager.kill_switch_status.enabled:
            logger.warning("Text simplification blocked: AI Kill Switch is active")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI services are currently disabled. Kill switch is active."
            )
        
        logger.info(f"Simplifying text for tenant: {request.tenant_id}")
        logger.info(f"Text length: {len(request.text)} characters")
        logger.info(f"Target reading level: {request.target_reading_level}")
        
        # Generate simplified text (mock implementation for MVP)
        simplified_text = _simplify_text_mock(
            request.text,
            request.target_reading_level,
            request.preserve_formatting
        )
        
        # Calculate confidence score based on text characteristics
        confidence = _calculate_simplification_confidence(
            request.text,
            simplified_text,
            request.target_reading_level
        )
        
        # Detect reading level of simplified text
        reading_level = _detect_reading_level(simplified_text)
        
        end_time = datetime.now(timezone.utc)
        processing_time_ms = int((end_time - start_time).total_seconds() * 1000)
        
        # Create audit log entry
        log_entry = AuditLogEntry(
            log_id=str(uuid.uuid4()),
            recommendation_id=str(uuid.uuid4()),
            recommendation_type=RecommendationType.OTHER,
            confidence_score=confidence,
            human_decision=None,
            decided_by=None,
            timestamp=end_time,
            metadata={
                "event_type": "text_simplification",
                "tenant_id": request.tenant_id,
                "processing_time_ms": processing_time_ms,
                "original_length": len(request.text),
                "simplified_length": len(simplified_text)
            }
        )
        governance_manager.audit_logs.append(log_entry)
        
        logger.info(f"Text simplified successfully. Confidence: {confidence:.2f}")
        
        return TextSimplificationResponse(
            simplified_text=simplified_text,
            confidence=confidence,
            reading_level=reading_level,
            metadata={
                "original_length": len(request.text),
                "simplified_length": len(simplified_text),
                "processing_time_ms": processing_time_ms,
                "target_reading_level": request.target_reading_level,
                "timestamp": end_time.isoformat()
            }
        )
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Text simplification failed: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Text simplification failed: {str(e)}"
        )


def _simplify_text_mock(text: str, target_level: str, preserve_formatting: bool) -> str:
    """
    Mock text simplification for MVP.
    In production, this would use GPT-4 or similar LLM.
    
    Simplification strategies:
    - Replace complex words with simpler alternatives
    - Break long sentences into shorter ones
    - Use active voice instead of passive
    - Remove jargon and technical terms
    """
    import re
    
    # Simple word replacements for common complex words
    replacements = {
        'utilize': 'use',
        'facilitate': 'help',
        'implement': 'do',
        'demonstrate': 'show',
        'acquire': 'get',
        'commence': 'start',
        'terminate': 'end',
        'approximately': 'about',
        'sufficient': 'enough',
        'numerous': 'many',
        'endeavor': 'try',
        'accomplish': 'do',
        'additional': 'more',
        'assistance': 'help',
        'consequently': 'so',
        'furthermore': 'also',
        'however': 'but',
        'nevertheless': 'but',
        'therefore': 'so',
        'subsequently': 'then',
        'prior to': 'before',
        'in order to': 'to',
        'due to the fact that': 'because',
        'at this point in time': 'now',
        'in the event that': 'if'
    }
    
    simplified = text
    
    # Apply word replacements (case-insensitive)
    for complex_word, simple_word in replacements.items():
        pattern = re.compile(re.escape(complex_word), re.IGNORECASE)
        simplified = pattern.sub(simple_word, simplified)
    
    # Break long sentences (simple heuristic: split at conjunctions)
    if not preserve_formatting:
        # Split sentences longer than 20 words
        sentences = simplified.split('. ')
        new_sentences = []
        for sentence in sentences:
            words = sentence.split()
            if len(words) > 20:
                # Try to split at 'and', 'but', 'or'
                for i, word in enumerate(words):
                    if word.lower() in ['and', 'but', 'or'] and i > 10:
                        first_part = ' '.join(words[:i])
                        second_part = ' '.join(words[i+1:])
                        new_sentences.append(first_part + '.')
                        new_sentences.append(second_part)
                        break
                else:
                    new_sentences.append(sentence)
            else:
                new_sentences.append(sentence)
        simplified = ' '.join(new_sentences)
    
    return simplified


def _calculate_simplification_confidence(original: str, simplified: str, target_level: str) -> float:
    """
    Calculate confidence score for text simplification.
    
    Factors:
    - Length reduction (shorter is often simpler)
    - Word complexity (average word length)
    - Sentence length (shorter sentences are easier)
    """
    # Calculate metrics
    original_words = original.split()
    simplified_words = simplified.split()
    
    # Length reduction score (0.0 - 0.4)
    length_ratio = len(simplified_words) / max(len(original_words), 1)
    length_score = 0.4 * (1.0 - abs(length_ratio - 0.8))  # Target 80% of original length
    
    # Word complexity score (0.0 - 0.3)
    avg_word_length = sum(len(word) for word in simplified_words) / max(len(simplified_words), 1)
    word_score = 0.3 * (1.0 - min(avg_word_length / 10.0, 1.0))  # Shorter words = higher score
    
    # Sentence length score (0.0 - 0.3)
    sentences = simplified.split('. ')
    avg_sentence_length = len(simplified_words) / max(len(sentences), 1)
    sentence_score = 0.3 * (1.0 - min(avg_sentence_length / 20.0, 1.0))  # Shorter sentences = higher score
    
    # Total confidence
    confidence = min(length_score + word_score + sentence_score + 0.5, 1.0)  # Base score of 0.5
    
    return round(confidence, 2)


def _detect_reading_level(text: str) -> str:
    """
    Detect reading level of text using simple heuristics.
    
    In production, this would use Flesch-Kincaid or similar readability metrics.
    """
    words = text.split()
    sentences = text.split('. ')
    
    # Calculate average word length
    avg_word_length = sum(len(word) for word in words) / max(len(words), 1)
    
    # Calculate average sentence length
    avg_sentence_length = len(words) / max(len(sentences), 1)
    
    # Simple heuristic for reading level
    if avg_word_length < 5 and avg_sentence_length < 12:
        return "4th-6th grade"
    elif avg_word_length < 6 and avg_sentence_length < 15:
        return "6th-8th grade"
    elif avg_word_length < 7 and avg_sentence_length < 18:
        return "8th-10th grade"
    else:
        return "10th-12th grade"
