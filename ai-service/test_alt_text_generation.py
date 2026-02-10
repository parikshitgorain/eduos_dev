"""
Tests for Alt-Text Generation API
"""

import pytest
from fastapi.testclient import TestClient
from main import app
from governance import governance_manager
from models import AIKillSwitchToggle

client = TestClient(app)


class TestAltTextGeneration:
    """Test suite for alt-text generation endpoint"""

    def test_generate_alt_text_success(self):
        """Test successful alt-text generation"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/student.jpg",
                "image_id": "img-123",
                "context": {
                    "page_type": "student_profile",
                    "tenant_id": "tenant-1"
                }
            }
        )

        assert response.status_code == 200
        data = response.json()
        
        assert "alt_text" in data
        assert "confidence_score" in data
        assert "model" in data
        assert "processing_time_ms" in data
        
        assert isinstance(data["alt_text"], str)
        assert len(data["alt_text"]) > 0
        assert 0.0 <= data["confidence_score"] <= 1.0
        assert data["model"] == "CLIP"

    def test_generate_alt_text_with_context(self):
        """Test alt-text generation with different contexts"""
        contexts = [
            {"page_type": "student_profile"},
            {"page_type": "teacher_dashboard"},
            {"page_type": "certificate"},
            {"page_type": "diagram", "subject": "mathematics"},
            {"page_type": "chart"}
        ]

        for context in contexts:
            response = client.post(
                "/generate-alt-text",
                json={
                    "image_url": "https://example.com/image.jpg",
                    "image_id": f"img-{context['page_type']}",
                    "context": context
                }
            )

            assert response.status_code == 200
            data = response.json()
            assert len(data["alt_text"]) > 0

    def test_generate_alt_text_missing_image_url(self):
        """Test error when image_url is missing"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 422  # Validation error

    def test_generate_alt_text_missing_image_id(self):
        """Test error when image_id is missing"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "context": {}
            }
        )

        assert response.status_code == 422  # Validation error

    def test_generate_alt_text_empty_image_url(self):
        """Test error when image_url is empty"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "",
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 422  # Validation error

    def test_generate_alt_text_empty_image_id(self):
        """Test error when image_id is empty"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "",
                "context": {}
            }
        )

        assert response.status_code == 422  # Validation error

    def test_generate_alt_text_whitespace_trimming(self):
        """Test that whitespace is trimmed from inputs"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "  https://example.com/image.jpg  ",
                "image_id": "  img-123  ",
                "context": {}
            }
        )

        assert response.status_code == 200

    def test_generate_alt_text_with_kill_switch_active(self):
        """Test that alt-text generation is blocked when kill switch is active"""
        # Disable AI via kill switch
        governance_manager.toggle_kill_switch(
            AIKillSwitchToggle(
                enable=False,
                toggled_by="test-admin",
                reason="Testing kill switch"
            )
        )

        try:
            response = client.post(
                "/generate-alt-text",
                json={
                    "image_url": "https://example.com/image.jpg",
                    "image_id": "img-123",
                    "context": {}
                }
            )

            assert response.status_code == 503
            assert "AI services are currently disabled" in str(response.json())
        finally:
            # Re-enable AI
            governance_manager.toggle_kill_switch(
                AIKillSwitchToggle(
                    enable=True,
                    toggled_by="test-admin",
                    reason="Re-enabling after test"
                )
            )

    def test_generate_alt_text_confidence_score_range(self):
        """Test that confidence score is within valid range"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert 0.0 <= data["confidence_score"] <= 1.0

    def test_generate_alt_text_metadata(self):
        """Test that response includes proper metadata"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {"page_type": "student"}
            }
        )

        assert response.status_code == 200
        data = response.json()
        
        assert "metadata" in data
        assert "context" in data["metadata"]
        assert "timestamp" in data["metadata"]
        assert data["metadata"]["context"]["page_type"] == "student"

    def test_generate_alt_text_processing_time(self):
        """Test that processing time is recorded"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 200
        data = response.json()
        
        assert "processing_time_ms" in data
        assert data["processing_time_ms"] > 0
        assert isinstance(data["processing_time_ms"], (int, float))

    def test_generate_alt_text_model_version(self):
        """Test that model version is included"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 200
        data = response.json()
        
        assert "model_version" in data
        assert isinstance(data["model_version"], str)
        assert len(data["model_version"]) > 0

    def test_generate_alt_text_multiple_requests(self):
        """Test multiple alt-text generation requests"""
        for i in range(5):
            response = client.post(
                "/generate-alt-text",
                json={
                    "image_url": f"https://example.com/image{i}.jpg",
                    "image_id": f"img-{i}",
                    "context": {}
                }
            )

            assert response.status_code == 200
            data = response.json()
            assert len(data["alt_text"]) > 0

    def test_generate_alt_text_context_optional(self):
        """Test that context is optional"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123"
                # No context provided
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["alt_text"]) > 0

    def test_generate_alt_text_empty_context(self):
        """Test with empty context object"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["alt_text"]) > 0


class TestAltTextGenerationEdgeCases:
    """Test edge cases for alt-text generation"""

    def test_very_long_image_url(self):
        """Test with very long image URL"""
        long_url = "https://example.com/" + "a" * 1000 + ".jpg"
        
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": long_url,
                "image_id": "img-123",
                "context": {}
            }
        )

        assert response.status_code == 200

    def test_special_characters_in_image_id(self):
        """Test with special characters in image_id"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123-abc_def",
                "context": {}
            }
        )

        assert response.status_code == 200

    def test_unicode_in_context(self):
        """Test with Unicode characters in context"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {
                    "subject": "数学",  # Chinese characters
                    "description": "Математика"  # Cyrillic characters
                }
            }
        )

        assert response.status_code == 200

    def test_nested_context_object(self):
        """Test with nested context object"""
        response = client.post(
            "/generate-alt-text",
            json={
                "image_url": "https://example.com/image.jpg",
                "image_id": "img-123",
                "context": {
                    "page": {
                        "type": "student",
                        "section": "profile"
                    },
                    "metadata": {
                        "uploaded_by": "teacher-1"
                    }
                }
            }
        )

        assert response.status_code == 200
