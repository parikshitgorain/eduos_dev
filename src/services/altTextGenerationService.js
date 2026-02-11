/**
 * Alt-Text Generation Service
 * 
 * Provides AI-powered alt-text generation for images using Vision-Language Models (VLM).
 * Integrates with AI service for CLIP/BLIP model inference.
 * 
 * Features:
 * - Auto-generate alt-text for images without descriptions
 * - Confidence scoring for generated text
 * - Manual override support
 * - Source tracking (ai-generated vs manual)
 * - Quality validation
 */

const axios = require('axios');
const crypto = require('crypto');
const db = require('../config/database');

class AltTextGenerationService {
  constructor() {
    this.aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
    this.minConfidenceScore = parseFloat(process.env.ALT_TEXT_MIN_CONFIDENCE || '0.7');
    this.maxRetries = 3;
  }

  /**
   * Generate alt-text for an image using VLM
   * @param {Object} params - Generation parameters
   * @param {string} params.fileId - File ID from media_files table
   * @param {string} params.imageUrl - URL or base64 encoded image
   * @param {string} params.tenantId - Tenant identifier
   * @param {string} params.userId - User requesting generation
   * @param {Object} params.context - Optional context (e.g., page type, subject)
   * @returns {Promise<Object>} Generated alt-text with metadata
   */
  async generateAltText({ fileId, imageUrl, tenantId, userId, context = {} }) {
    try {
      // Validate inputs
      if (!fileId || !imageUrl || !tenantId || !userId) {
        throw new Error('Missing required parameters: fileId, imageUrl, tenantId, userId');
      }

      // Verify file exists and belongs to tenant
      const file = await db('media_files')
        .where({ file_id: fileId, tenant_id: tenantId })
        .first();

      if (!file) {
        throw new Error('File not found or access denied');
      }

      // Call AI service VLM endpoint
      const response = await this._callAIService({
        imageUrl,
        imageId: fileId,
        context
      });

      // Update database with generated alt-text
      await db('media_files')
        .where({ file_id: fileId })
        .update({
          alt_text: response.alt_text,
          alt_text_source: 'ai-generated',
          alt_text_confidence: response.confidence_score,
          updated_at: new Date()
        });

      // Process and validate response
      const result = {
        fileId,
        altText: response.alt_text,
        confidenceScore: response.confidence_score,
        source: 'ai-generated',
        model: response.model || 'CLIP',
        generatedAt: new Date().toISOString(),
        generatedBy: userId,
        tenantId,
        metadata: {
          context,
          processingTime: response.processing_time_ms,
          modelVersion: response.model_version
        }
      };

      // Quality check
      if (result.confidenceScore < this.minConfidenceScore) {
        result.qualityWarning = `Low confidence score: ${result.confidenceScore.toFixed(2)}. Manual review recommended.`;
      }

      return result;
    } catch (error) {
      throw new Error(`Alt-text generation failed: ${error.message}`);
    }
  }

  /**
   * Generate alt-text for multiple images in batch
   * @param {Array<Object>} images - Array of image objects with fileId and imageUrl
   * @param {string} tenantId - Tenant identifier
   * @param {string} userId - User requesting generation
   * @returns {Promise<Array<Object>>} Array of generated alt-texts
   */
  async generateBatchAltText(images, tenantId, userId) {
    try {
      if (!Array.isArray(images) || images.length === 0) {
        throw new Error('Images array is required and must not be empty');
      }

      if (images.length > 100) {
        throw new Error('Batch size limit exceeded. Maximum 100 images per batch.');
      }

      const results = [];
      const errors = [];

      // Process images in parallel with concurrency limit
      const batchSize = 10;
      for (let i = 0; i < images.length; i += batchSize) {
        const batch = images.slice(i, i + batchSize);
        const batchPromises = batch.map(async (image) => {
          try {
            const result = await this.generateAltText({
              fileId: image.fileId,
              imageUrl: image.imageUrl,
              tenantId,
              userId,
              context: image.context || {}
            });
            return { success: true, ...result };
          } catch (error) {
            return {
              success: false,
              fileId: image.fileId,
              error: error.message
            };
          }
        });

        const batchResults = await Promise.all(batchPromises);
        
        // Separate successful and failed results
        for (const result of batchResults) {
          if (result.success) {
            results.push(result);
          } else {
            errors.push(result);
          }
        }
      }

      return {
        total: images.length,
        successful: results.length,
        failed: errors.length,
        results,
        errors: errors.length > 0 ? errors : undefined
      };
    } catch (error) {
      throw new Error(`Batch alt-text generation failed: ${error.message}`);
    }
  }

  /**
   * Update alt-text with manual override
   * @param {Object} params - Update parameters
   * @param {string} params.fileId - File identifier
   * @param {string} params.altText - New alt-text
   * @param {string} params.userId - User making the update
   * @param {string} params.tenantId - Tenant identifier
   * @returns {Promise<Object>} Updated alt-text record
   */
  async updateAltText({ fileId, altText, userId, tenantId }) {
    try {
      if (!fileId || !altText || !userId || !tenantId) {
        throw new Error('Missing required parameters: fileId, altText, userId, tenantId');
      }

      // Verify file exists and belongs to tenant
      const file = await db('media_files')
        .where({ file_id: fileId, tenant_id: tenantId })
        .first();

      if (!file) {
        throw new Error('File not found or access denied');
      }

      // Trim whitespace
      const trimmedAltText = altText.trim();

      // Validate alt-text length
      if (trimmedAltText.length > 500) {
        throw new Error('Alt-text exceeds maximum length of 500 characters');
      }

      // Determine source based on whether it was previously AI-generated
      const source = file.alt_text_source === 'ai-generated' ? 'user-edited' : 'user-provided';

      // Update database
      await db('media_files')
        .where({ file_id: fileId })
        .update({
          alt_text: trimmedAltText,
          alt_text_source: source,
          alt_text_confidence: null, // Clear confidence for manual edits
          updated_at: new Date()
        });

      return {
        fileId,
        altText: trimmedAltText,
        source,
        updatedAt: new Date().toISOString(),
        updatedBy: userId,
        tenantId
      };
    } catch (error) {
      throw new Error(`Alt-text update failed: ${error.message}`);
    }
  }

  /**
   * Get alt-text for an image
   * @param {string} fileId - File identifier
   * @param {string} tenantId - Tenant identifier
   * @returns {Promise<Object|null>} Alt-text record or null if not found
   */
  async getAltText(fileId, tenantId) {
    try {
      if (!fileId || !tenantId) {
        throw new Error('Missing required parameters: fileId, tenantId');
      }

      const file = await db('media_files')
        .select('file_id', 'alt_text', 'alt_text_source', 'alt_text_confidence', 'updated_at')
        .where({ file_id: fileId, tenant_id: tenantId })
        .first();

      if (!file || !file.alt_text) {
        return null;
      }

      return {
        fileId: file.file_id,
        altText: file.alt_text,
        source: file.alt_text_source,
        confidenceScore: file.alt_text_confidence,
        updatedAt: file.updated_at
      };
    } catch (error) {
      throw new Error(`Failed to retrieve alt-text: ${error.message}`);
    }
  }

  /**
   * Validate alt-text quality
   * @param {string} altText - Alt-text to validate
   * @returns {Object} Validation result with score and suggestions
   */
  validateAltText(altText) {
    const issues = [];
    let score = 100;

    // Check length
    if (altText.length < 10) {
      issues.push('Alt-text is too short. Aim for at least 10 characters.');
      score -= 30;
    }
    if (altText.length > 500) {
      issues.push('Alt-text is too long. Keep it under 500 characters.');
      score -= 20;
    }

    // Check for common bad practices
    if (/^(image|picture|photo) of/i.test(altText)) {
      issues.push('Avoid starting with "image of" or "picture of". Screen readers already announce it as an image.');
      score -= 10;
    }

    // Check for file extensions
    if (/\.(jpg|jpeg|png|gif|svg|webp)$/i.test(altText)) {
      issues.push('Remove file extensions from alt-text.');
      score -= 15;
    }

    // Check for meaningful content
    if (/^(img|image|photo|picture)$/i.test(altText.trim())) {
      issues.push('Alt-text should describe the image content, not just say "image".');
      score -= 40;
    }

    const finalScore = Math.max(0, score);

    return {
      score: finalScore,
      isValid: finalScore >= 70,
      issues: issues.length > 0 ? issues : undefined,
      suggestions: this._generateSuggestions(altText, issues)
    };
  }

  /**
   * Call AI service for VLM inference
   * @private
   */
  async _callAIService({ imageUrl, imageId, context }) {
    let lastError;
    
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const response = await axios.post(
          `${this.aiServiceUrl}/generate-alt-text`,
          {
            image_url: imageUrl,
            image_id: imageId,
            context
          },
          {
            timeout: 30000, // 30 second timeout
            headers: {
              'Content-Type': 'application/json'
            }
          }
        );

        return response.data;
      } catch (error) {
        lastError = error;
        
        // Don't retry on client errors (4xx)
        if (error.response && error.response.status >= 400 && error.response.status < 500) {
          throw new Error(`AI service error: ${error.response.data?.detail || error.message}`);
        }

        // Exponential backoff for retries
        if (attempt < this.maxRetries) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        }
      }
    }

    throw new Error(`AI service unavailable after ${this.maxRetries} attempts: ${lastError.message}`);
  }

  /**
   * Generate suggestions for improving alt-text
   * @private
   */
  _generateSuggestions(altText, issues) {
    const suggestions = [];

    if (issues.some(i => i.includes('too short'))) {
      suggestions.push('Add more descriptive details about the image content.');
    }

    if (issues.some(i => i.includes('too long'))) {
      suggestions.push('Focus on the most important elements and be concise.');
    }

    if (issues.some(i => i.includes('image of'))) {
      suggestions.push('Start directly with the description, e.g., "A student reading a book" instead of "Image of a student reading a book".');
    }

    return suggestions.length > 0 ? suggestions : undefined;
  }
}

module.exports = new AltTextGenerationService();
