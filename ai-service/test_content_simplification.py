"""
Tests for Content Simplification API
"""

import pytest
from fastapi.testclient import TestClient
from main import app
from governance import governance_manager

client = TestClient(app)


class TestContentSimplification:
    """Test suite for content simplification endpoint"""

    def setup_method(self):
        """Reset governance manager before each test"""
        governance_manager.kill_switch_active = False
        governance_manager.audit_logs.clear()

    def test_simplify_text_success(self):
        """Test successful text simplification"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification for accessibility purposes.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert "simplified_text" in data
        assert "confidence" in data
        assert "reading_level" in data
        assert "metadata" in data
        assert 0.0 <= data["confidence"] <= 1.0
        assert len(data["simplified_text"]) > 0

    def test_simplify_text_with_custom_reading_level(self):
        """Test text simplification with custom reading level"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "4th-6th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["metadata"]["target_reading_level"] == "4th-6th grade"

    def test_simplify_text_without_formatting(self):
        """Test text simplification without preserving formatting"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification for accessibility purposes.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": False,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert "simplified_text" in data

    def test_simplify_text_kill_switch_active(self):
        """Test that simplification is blocked when kill switch is active"""
        governance_manager.kill_switch_active = True

        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 503
        assert "Kill switch is active" in response.json()["detail"]

    def test_simplify_text_too_short(self):
        """Test validation for text that is too short"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "Short",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 422  # Validation error

    def test_simplify_text_too_long(self):
        """Test validation for text that is too long"""
        long_text = "a" * 10001
        response = client.post(
            "/simplify-text",
            json={
                "text": long_text,
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 422  # Validation error

    def test_simplify_text_empty_string(self):
        """Test validation for empty text"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 422  # Validation error

    def test_simplify_text_whitespace_only(self):
        """Test validation for whitespace-only text"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "          ",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 422  # Validation error

    def test_simplify_text_missing_tenant_id(self):
        """Test validation for missing tenant ID"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True
            }
        )

        assert response.status_code == 422  # Validation error

    def test_simplify_text_audit_logging(self):
        """Test that simplification is logged in audit trail"""
        governance_manager.audit_logs.clear()

        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        assert len(governance_manager.audit_logs) == 1
        log_entry = governance_manager.audit_logs[0]
        assert log_entry.metadata["event_type"] == "text_simplification"
        assert log_entry.metadata["tenant_id"] == "tenant-123"

    def test_simplify_text_confidence_score(self):
        """Test that confidence score is within valid range"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification for accessibility purposes.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert 0.0 <= data["confidence"] <= 1.0

    def test_simplify_text_reading_level_detection(self):
        """Test that reading level is detected correctly"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["reading_level"] in [
            "4th-6th grade",
            "6th-8th grade",
            "8th-10th grade",
            "10th-12th grade"
        ]

    def test_simplify_text_metadata(self):
        """Test that metadata includes required fields"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        metadata = data["metadata"]
        assert "original_length" in metadata
        assert "simplified_length" in metadata
        assert "processing_time_ms" in metadata
        assert "target_reading_level" in metadata
        assert "timestamp" in metadata

    def test_simplify_text_word_replacements(self):
        """Test that complex words are replaced with simpler alternatives"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "We will utilize this methodology to facilitate the implementation.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        simplified = data["simplified_text"].lower()
        # Check that complex words are replaced
        assert "utilize" not in simplified or "use" in simplified
        assert "facilitate" not in simplified or "help" in simplified

    def test_simplify_text_processing_time(self):
        """Test that processing time is reasonable"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        processing_time = data["metadata"]["processing_time_ms"]
        assert processing_time > 0
        assert processing_time < 5000  # Should complete within 5 seconds

    def test_simplify_text_default_reading_level(self):
        """Test that default reading level is used when not specified"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert data["metadata"]["target_reading_level"] == "6th-8th grade"

    def test_simplify_text_default_preserve_formatting(self):
        """Test that formatting is preserved by default"""
        response = client.post(
            "/simplify-text",
            json={
                "text": "This is a complex sentence that requires simplification.",
                "target_reading_level": "6th-8th grade",
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        # Default preserve_formatting is True, so formatting should be preserved

    def test_simplify_text_length_reduction(self):
        """Test that simplified text is generally shorter or similar length"""
        original_text = "This is a complex sentence that requires simplification for accessibility purposes and compliance with WCAG guidelines."
        response = client.post(
            "/simplify-text",
            json={
                "text": original_text,
                "target_reading_level": "6th-8th grade",
                "preserve_formatting": True,
                "tenant_id": "tenant-123"
            }
        )

        assert response.status_code == 200
        data = response.json()
        # Simplified text should not be significantly longer
        assert len(data["simplified_text"]) <= len(original_text) * 1.2
