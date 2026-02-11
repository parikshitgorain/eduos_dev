const axios = require('axios');
const { pool } = require('../config/database');
const { logAuditEvent } = require('./auditService');

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8001';

/**
 * Simplify text content using LLM
 * @param {string} text - Original text to simplify
 * @param {string} userId - User requesting simplification
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} Simplified text with metadata
 */
async function simplifyText(text, userId, tenantId) {
  try {
    // Call AI service for text simplification
    const response = await axios.post(`${AI_SERVICE_URL}/simplify-text`, {
      text,
      target_reading_level: '6-8',
      preserve_meaning: true
    }, {
      timeout: 30000 // 30 second timeout
    });

    const { simplified_text, confidence_score, reading_level, changes_made } = response.data;

    // Store simplification in database
    const result = await pool.query(
      `INSERT INTO content_simplifications 
       (tenant_id, user_id, original_text, simplified_text, confidence_score, reading_level, changes_made, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, simplified_text, confidence_score, reading_level, created_at`,
      [tenantId, userId, text, simplified_text, confidence_score, reading_level, JSON.stringify(changes_made)]
    );

    // Log audit event
    await logAuditEvent({
      tenant_id: tenantId,
      user_id: userId,
      action: 'content_simplification',
      resource_type: 'content',
      resource_id: result.rows[0].id,
      details: {
        original_length: text.length,
        simplified_length: simplified_text.length,
        confidence_score,
        reading_level
      }
    });

    return {
      id: result.rows[0].id,
      simplified_text,
      confidence_score,
      reading_level,
      changes_made,
      created_at: result.rows[0].created_at,
      source: 'ai-generated'
    };
  } catch (error) {
    if (error.code === 'ECONNREFUSED' || error.code === 'ETIMEDOUT') {
      throw new Error('AI service unavailable');
    }
    throw error;
  }
}

/**
 * Get user's simplification preference
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} User preference
 */
async function getUserPreference(userId, tenantId) {
  const result = await pool.query(
    `SELECT auto_simplify, preferred_reading_level 
     FROM user_accessibility_preferences 
     WHERE tenant_id = $1 AND user_id = $2`,
    [tenantId, userId]
  );

  if (result.rows.length === 0) {
    return {
      auto_simplify: false,
      preferred_reading_level: '6-8'
    };
  }

  return result.rows[0];
}

/**
 * Set user's simplification preference
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {boolean} autoSimplify - Enable auto-simplification
 * @param {string} readingLevel - Preferred reading level
 * @returns {Promise<Object>} Updated preference
 */
async function setUserPreference(userId, tenantId, autoSimplify, readingLevel = '6-8') {
  const result = await pool.query(
    `INSERT INTO user_accessibility_preferences 
     (tenant_id, user_id, auto_simplify, preferred_reading_level, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (tenant_id, user_id) 
     DO UPDATE SET 
       auto_simplify = EXCLUDED.auto_simplify,
       preferred_reading_level = EXCLUDED.preferred_reading_level,
       updated_at = NOW()
     RETURNING auto_simplify, preferred_reading_level, updated_at`,
    [tenantId, userId, autoSimplify, readingLevel]
  );

  // Log audit event
  await logAuditEvent({
    tenant_id: tenantId,
    user_id: userId,
    action: 'update_accessibility_preference',
    resource_type: 'user_preference',
    resource_id: userId,
    details: {
      auto_simplify: autoSimplify,
      preferred_reading_level: readingLevel
    }
  });

  return result.rows[0];
}

/**
 * Get simplification history for user
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @param {number} limit - Number of records to return
 * @returns {Promise<Array>} Simplification history
 */
async function getSimplificationHistory(userId, tenantId, limit = 10) {
  const result = await pool.query(
    `SELECT id, original_text, simplified_text, confidence_score, reading_level, created_at
     FROM content_simplifications
     WHERE tenant_id = $1 AND user_id = $2
     ORDER BY created_at DESC
     LIMIT $3`,
    [tenantId, userId, limit]
  );

  return result.rows;
}

/**
 * Override AI-generated simplification
 * @param {string} simplificationId - Simplification ID
 * @param {string} manualText - Manually edited text
 * @param {string} userId - User making the override
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Object>} Updated simplification
 */
async function overrideSimplification(simplificationId, manualText, userId, tenantId) {
  const result = await pool.query(
    `UPDATE content_simplifications
     SET simplified_text = $1, 
         manual_override = true,
         overridden_by = $2,
         overridden_at = NOW()
     WHERE id = $3 AND tenant_id = $4
     RETURNING id, simplified_text, manual_override, overridden_at`,
    [manualText, userId, simplificationId, tenantId]
  );

  if (result.rows.length === 0) {
    throw new Error('Simplification not found');
  }

  // Log audit event
  await logAuditEvent({
    tenant_id: tenantId,
    user_id: userId,
    action: 'override_simplification',
    resource_type: 'content_simplification',
    resource_id: simplificationId,
    details: {
      manual_override: true
    }
  });

  return result.rows[0];
}

module.exports = {
  simplifyText,
  getUserPreference,
  setUserPreference,
  getSimplificationHistory,
  overrideSimplification
};
