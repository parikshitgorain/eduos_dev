/**
 * Content Simplification Service
 * 
 * Provides LLM-powered text simplification for accessibility compliance.
 * Simplifies complex text to 6th-8th grade reading level while preserving meaning.
 * 
 * Features:
 * - LLM integration for text simplification
 * - Reading level targeting (6th-8th grade)
 * - Meaning preservation validation
 * - User preference tracking
 * - Confidence scoring
 * - Audit logging
 */

const axios = require('axios');
const { Pool } = require('pg');
const pool = new Pool();

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/**
 * Simplify text using LLM
 * @param {string} originalText - Text to simplify
 * @param {string} tenantId - Tenant ID
 * @param {string} userId - User ID requesting simplification
 * @param {Object} options - Simplification options
 * @returns {Promise<Object>} Simplified text with metadata
 */
async function simplifyText(originalText, tenantId, userId, options = {}) {
  if (!originalText || typeof originalText !== 'string') {
    throw new Error('Original text is required and must be a string');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  if (!userId) {
    throw new Error('User ID is required');
  }

  // Validate text length
  if (originalText.length < 10) {
    throw new Error('Text must be at least 10 characters long');
  }

  if (originalText.length > 10000) {
    throw new Error('Text must not exceed 10,000 characters');
  }

  const targetReadingLevel = options.targetReadingLevel || '6th-8th grade';
  const preserveFormatting = options.preserveFormatting !== false;

  try {
    // Call AI service for text simplification
    const response = await axios.post(
      `${AI_SERVICE_URL}/simplify-text`,
      {
        text: originalText,
        target_reading_level: targetReadingLevel,
        preserve_formatting: preserveFormatting,
        tenant_id: tenantId
      },
      {
        timeout: 30000, // 30 second timeout
        headers: {
          'Content-Type': 'application/json'
        }
      }
    );

    const { simplified_text, confidence, reading_level, metadata } = response.data;

    // Store simplification in database
    const result = await pool.query(
      `INSERT INTO content_simplifications 
       (tenant_id, user_id, original_text, simplified_text, confidence, 
        reading_level, target_reading_level, metadata, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING id, created_at`,
      [
        tenantId,
        userId,
        originalText,
        simplified_text,
        confidence,
        reading_level,
        targetReadingLevel,
        JSON.stringify(metadata || {})
      ]
    );

    return {
      id: result.rows[0].id,
      originalText,
      simplifiedText: simplified_text,
      confidence,
      readingLevel: reading_level,
      targetReadingLevel,
      metadata,
      createdAt: result.rows[0].created_at
    };
  } catch (error) {
    if (error.response) {
      throw new Error(`AI service error: ${error.response.data.detail || error.response.statusText}`);
    } else if (error.request) {
      throw new Error('AI service is unavailable');
    } else {
      throw error;
    }
  }
}

/**
 * Get simplification history for a user
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {Object} options - Query options
 * @returns {Promise<Array>} Simplification history
 */
async function getSimplificationHistory(userId, tenantId, options = {}) {
  if (!userId) {
    throw new Error('User ID is required');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  const limit = options.limit || 50;
  const offset = options.offset || 0;

  const result = await pool.query(
    `SELECT id, original_text, simplified_text, confidence, reading_level, 
            target_reading_level, metadata, created_at
     FROM content_simplifications
     WHERE tenant_id = $1 AND user_id = $2
     ORDER BY created_at DESC
     LIMIT $3 OFFSET $4`,
    [tenantId, userId, limit, offset]
  );

  return result.rows.map(row => ({
    id: row.id,
    originalText: row.original_text,
    simplifiedText: row.simplified_text,
    confidence: row.confidence,
    readingLevel: row.reading_level,
    targetReadingLevel: row.target_reading_level,
    metadata: row.metadata,
    createdAt: row.created_at
  }));
}

/**
 * Get a specific simplification by ID
 * @param {string} simplificationId - Simplification ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} Simplification details
 */
async function getSimplificationById(simplificationId, tenantId) {
  if (!simplificationId) {
    throw new Error('Simplification ID is required');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  const result = await pool.query(
    `SELECT id, user_id, original_text, simplified_text, confidence, 
            reading_level, target_reading_level, metadata, created_at
     FROM content_simplifications
     WHERE id = $1 AND tenant_id = $2`,
    [simplificationId, tenantId]
  );

  if (result.rows.length === 0) {
    throw new Error('Simplification not found');
  }

  const row = result.rows[0];
  return {
    id: row.id,
    userId: row.user_id,
    originalText: row.original_text,
    simplifiedText: row.simplified_text,
    confidence: row.confidence,
    readingLevel: row.reading_level,
    targetReadingLevel: row.target_reading_level,
    metadata: row.metadata,
    createdAt: row.created_at
  };
}

/**
 * Set user simplification preference
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {Object} preferences - User preferences
 * @returns {Promise<Object>} Updated preferences
 */
async function setUserPreference(userId, tenantId, preferences) {
  if (!userId) {
    throw new Error('User ID is required');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  if (!preferences || typeof preferences !== 'object') {
    throw new Error('Preferences must be an object');
  }

  const {
    autoSimplify = false,
    targetReadingLevel = '6th-8th grade',
    preserveFormatting = true
  } = preferences;

  const result = await pool.query(
    `INSERT INTO user_simplification_preferences 
     (tenant_id, user_id, auto_simplify, target_reading_level, preserve_formatting, updated_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (tenant_id, user_id) 
     DO UPDATE SET 
       auto_simplify = EXCLUDED.auto_simplify,
       target_reading_level = EXCLUDED.target_reading_level,
       preserve_formatting = EXCLUDED.preserve_formatting,
       updated_at = NOW()
     RETURNING *`,
    [tenantId, userId, autoSimplify, targetReadingLevel, preserveFormatting]
  );

  const row = result.rows[0];
  return {
    userId: row.user_id,
    autoSimplify: row.auto_simplify,
    targetReadingLevel: row.target_reading_level,
    preserveFormatting: row.preserve_formatting,
    updatedAt: row.updated_at
  };
}

/**
 * Get user simplification preference
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} User preferences
 */
async function getUserPreference(userId, tenantId) {
  if (!userId) {
    throw new Error('User ID is required');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  const result = await pool.query(
    `SELECT user_id, auto_simplify, target_reading_level, preserve_formatting, updated_at
     FROM user_simplification_preferences
     WHERE tenant_id = $1 AND user_id = $2`,
    [tenantId, userId]
  );

  if (result.rows.length === 0) {
    // Return default preferences
    return {
      userId,
      autoSimplify: false,
      targetReadingLevel: '6th-8th grade',
      preserveFormatting: true,
      updatedAt: null
    };
  }

  const row = result.rows[0];
  return {
    userId: row.user_id,
    autoSimplify: row.auto_simplify,
    targetReadingLevel: row.target_reading_level,
    preserveFormatting: row.preserve_formatting,
    updatedAt: row.updated_at
  };
}

/**
 * Batch simplify multiple texts
 * @param {Array<Object>} texts - Array of text objects with {text, id}
 * @param {string} tenantId - Tenant ID
 * @param {string} userId - User ID
 * @param {Object} options - Simplification options
 * @returns {Promise<Array>} Array of simplified texts
 */
async function batchSimplifyTexts(texts, tenantId, userId, options = {}) {
  if (!Array.isArray(texts) || texts.length === 0) {
    throw new Error('Texts must be a non-empty array');
  }

  if (texts.length > 100) {
    throw new Error('Cannot simplify more than 100 texts at once');
  }

  if (!tenantId) {
    throw new Error('Tenant ID is required');
  }

  if (!userId) {
    throw new Error('User ID is required');
  }

  const results = [];
  const errors = [];

  for (const textObj of texts) {
    try {
      const result = await simplifyText(textObj.text, tenantId, userId, options);
      results.push({
        id: textObj.id,
        success: true,
        ...result
      });
    } catch (error) {
      errors.push({
        id: textObj.id,
        success: false,
        error: error.message
      });
    }
  }

  return {
    results,
    errors,
    total: texts.length,
    successful: results.length,
    failed: errors.length
  };
}

module.exports = {
  simplifyText,
  getSimplificationHistory,
  getSimplificationById,
  setUserPreference,
  getUserPreference,
  batchSimplifyTexts
};
