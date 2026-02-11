"""
Tests for content simplification endpoint
Task 5.7.3: Create content simplification with LLM
"""

import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_simplify_text_success():
    """Test successful text simplification"""
    request_data = {
        "text": "The utilization of sophisticated methodologies facilitates the accomplishment of complex objectives.",
        "target_reading_level": "6th-8th grade",
        "preserve_formatting": True,
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    assert "simplified_text" in data
    assert "confidence" in data
    assert "reading_level" in data
    assert "metadata" in data
    
    # Confidence should be between 0 and 1
    assert 0.0 <= data["confidence"] <= 1.0
    
    # Simplified text should be different from original
    assert data["simplified_text"] != request_data["text"]
    
    # Metadata should contain expected fields
    assert "original_length" in data["metadata"]
    assert "simplified_length" in data["metadata"]
    assert "processing_time_ms" in data["metadata"]


def test_simplify_text_empty():
    """Test simplification with empty text"""
    request_data = {
        "text": "",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 422  # Validation error


def test_simplify_text_too_long():
    """Test simplification with text exceeding maximum length"""
    request_data = {
        "text": "a" * 10001,  # Exceeds 10,000 character limit
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 422  # Validation error


def test_simplify_text_minimum_length():
    """Test simplification with text at minimum length"""
    request_data = {
        "text": "Short text",  # 10 characters (minimum)
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200


def test_simplify_text_complex_sentence():
    """Test simplification of complex academic text"""
    request_data = {
        "text": "The implementation of comprehensive educational frameworks necessitates the utilization of multifaceted pedagogical approaches.",
        "target_reading_level": "6th-8th grade",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Simplified text should be shorter or similar length
    original_length = len(request_data["text"])
    simplified_length = data["metadata"]["simplified_length"]
    
    # Allow some flexibility in length
    assert simplified_length <= original_length * 1.2


def test_simplify_text_preserve_formatting():
    """Test that formatting preservation flag is respected"""
    request_data = {
        "text": "This is a test. This is another sentence. And one more.",
        "preserve_formatting": False,
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200


def test_simplify_text_reading_level_detection():
    """Test that reading level is detected correctly"""
    request_data = {
        "text": "The cat sat on the mat. It was a sunny day.",
        "target_reading_level": "6th-8th grade",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Reading level should be one of the expected values
    valid_levels = ["4th-6th grade", "6th-8th grade", "8th-10th grade", "10th-12th grade"]
    assert data["reading_level"] in valid_levels


def test_simplify_text_word_replacements():
    """Test that complex words are replaced with simpler alternatives"""
    request_data = {
        "text": "We will utilize this methodology to facilitate the implementation.",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    simplified = data["simplified_text"].lower()
    
    # Check that complex words are replaced
    assert "utilize" not in simplified or "use" in simplified
    assert "facilitate" not in simplified or "help" in simplified


def test_simplify_text_confidence_score():
    """Test that confidence score is calculated reasonably"""
    request_data = {
        "text": "This is a very simple sentence with easy words.",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Simple text should have high confidence
    assert data["confidence"] >= 0.5


def test_simplify_text_metadata_completeness():
    """Test that all metadata fields are present"""
    request_data = {
        "text": "This is a test sentence for metadata validation.",
        "target_reading_level": "6th-8th grade",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    metadata = data["metadata"]
    assert "original_length" in metadata
    assert "simplified_length" in metadata
    assert "processing_time_ms" in metadata
    assert "target_reading_level" in metadata
    assert "timestamp" in metadata
    
    # Verify metadata values are reasonable
    assert metadata["original_length"] > 0
    assert metadata["simplified_length"] > 0
    assert metadata["processing_time_ms"] >= 0


def test_simplify_text_missing_tenant_id():
    """Test that tenant_id is required"""
    request_data = {
        "text": "This is a test sentence."
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 422  # Validation error


def test_simplify_text_different_reading_levels():
    """Test simplification with different target reading levels"""
    text = "The comprehensive analysis demonstrates significant correlations."
    
    for level in ["6th-8th grade", "9th-12th grade", "college"]:
        request_data = {
            "text": text,
            "target_reading_level": level,
            "tenant_id": "tenant_123"
        }
        
        response = client.post("/simplify-text", json=request_data)
        
        assert response.status_code == 200
        data = response.json()
        assert data["metadata"]["target_reading_level"] == level


def test_simplify_text_whitespace_handling():
    """Test that whitespace is handled correctly"""
    request_data = {
        "text": "  This text has extra   spaces.  ",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Simplified text should be trimmed
    assert data["simplified_text"] == data["simplified_text"].strip()


def test_simplify_text_special_characters():
    """Test simplification with special characters"""
    request_data = {
        "text": "The student's performance (90%) demonstrates exceptional achievement!",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200


def test_simplify_text_multiple_sentences():
    """Test simplification of multiple sentences"""
    request_data = {
        "text": "First sentence. Second sentence. Third sentence. Fourth sentence.",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Should maintain sentence structure
    assert "." in data["simplified_text"]


def test_simplify_text_processing_time():
    """Test that processing time is reasonable"""
    request_data = {
        "text": "This is a test sentence for processing time validation.",
        "tenant_id": "tenant_123"
    }
    
    response = client.post("/simplify-text", json=request_data)
    
    assert response.status_code == 200
    data = response.json()
    
    # Processing should be fast (< 5 seconds = 5000ms)
    assert data["metadata"]["processing_time_ms"] < 5000


def test_simplify_text_idempotency():
    """Test that same input produces consistent output"""
    request_data = {
        "text": "This is a test for idempotency.",
        "tenant_id": "tenant_123"
    }
    
    response1 = client.post("/simplify-text", json=request_data)
    response2 = client.post("/simplify-text", json=request_data)
    
    assert response1.status_code == 200
    assert response2.status_code == 200
    
    # Results should be consistent
    assert response1.json()["simplified_text"] == response2.json()["simplified_text"]


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
