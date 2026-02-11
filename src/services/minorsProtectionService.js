const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');
const consentService = require('./consentService');

/**
 * Minors Protection Service
 * Implements enhanced protections and parental consent for users under age of majority
 * 
 * Features:
 * - Age verification (18 years as default age of majority)
 * - Parental consent workflow
 * - Enhanced data protections for minors
 * - Annual consent re-verification
 * - Audit trail for all minor-related actions
 */

/**
 * Age of majority (configurable per jurisdiction)
 */
const AGE_OF_MAJORITY = 18;

/**
 * Consent request statuses
 */
const CONSENT_REQUEST_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  DENIED: 'denied',
  EXPIRED: 'expired'
};

/**
 * Calculate age from date of birth
 * @param {Date|string} dateOfBirth - Date of birth
 * @returns {number} Age in years
 */
function calculateAge(dateOfBirth) {
  const dob = new Date(dateOfBirth);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  
  return age;
}

/**
 * Check if user is a minor
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} { isMinor: boolean, age: number, dateOfBirth: Date }
 */
async function checkIfMinor(userId, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      'SELECT date_of_birth FROM students WHERE student_id = $1 AND tenant_id = $2',
      [userId, tenantId]
    );
    
    if (result.rows.length === 0) {
      throw new Error('User not found');
    }
    
    const dateOfBirth = result.rows[0].date_of_birth;
    
    if (!dateOfBirth) {
      throw new Error('Date of birth not set for user');
    }
    
    const age = calculateAge(dateOfBirth);
    const isMinor = age < AGE_OF_MAJORITY;
    
    return {
      isMinor,
      age,
      dateOfBirth
    };
  } finally {
    client.release();
  }
}

/**
 * Request parental consent for a minor
 * @param {string} studentId - Student ID (minor)
 * @param {string} guardianId - Guardian ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @param {object} metadata - Additional metadata
 * @returns {Promise<object>} Consent request record
 */
async function requestParentalConsent(studentId, guardianId, purpose, tenantId, metadata = {}) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Verify student is a minor
    const minorCheck = await checkIfMinor(studentId, tenantId);
    if (!minorCheck.isMinor) {
      throw new Error('User is not a minor, parental consent not required');
    }
    
    // Check if guardian exists and is linked to student
    const guardianCheck = await client.query(
      `SELECT * FROM guardians 
       WHERE guardian_id = $1 AND student_id = $2 AND tenant_id = $3`,
      [guardianId, studentId, tenantId]
    );
    
    if (guardianCheck.rows.length === 0) {
      throw new Error('Guardian not found or not linked to student');
    }
    
    const requestId = uuidv4();
    const expiresAt = new Date(Date.now() + 30 * 86400000); // 30 days
    
    const result = await client.query(
      `INSERT INTO parental_consent_requests (
        request_id, student_id, guardian_id, purpose, status,
        created_at, expires_at, metadata, tenant_id
      ) VALUES ($1, $2, $3, $4, $5, NOW(), $6, $7, $8)
      RETURNING *`,
      [
        requestId, studentId, guardianId, purpose, 
        CONSENT_REQUEST_STATUS.PENDING, expiresAt, 
        JSON.stringify(metadata), tenantId
      ]
    );
    
    // Create audit entry
    await client.query(
      `INSERT INTO audit_log (
        audit_id, tenant_id, user_id, action, resource_type, 
        resource_id, metadata, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        uuidv4(), tenantId, studentId, 'parental_consent_requested',
        'parental_consent_request', requestId,
        JSON.stringify({ guardian_id: guardianId, purpose })
      ]
    );
    
    await client.query('COMMIT');
    
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Approve parental consent request
 * @param {string} requestId - Consent request ID
 * @param {string} guardianId - Guardian ID (for verification)
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} Updated consent request and created consent
 */
async function approveParentalConsent(requestId, guardianId, tenantId) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Get consent request
    const requestResult = await client.query(
      `SELECT * FROM parental_consent_requests 
       WHERE request_id = $1 AND guardian_id = $2 AND tenant_id = $3`,
      [requestId, guardianId, tenantId]
    );
    
    if (requestResult.rows.length === 0) {
      throw new Error('Consent request not found or guardian mismatch');
    }
    
    const request = requestResult.rows[0];
    
    if (request.status !== CONSENT_REQUEST_STATUS.PENDING) {
      throw new Error(`Consent request already ${request.status}`);
    }
    
    if (new Date() > new Date(request.expires_at)) {
      throw new Error('Consent request has expired');
    }
    
    // Update request status
    await client.query(
      `UPDATE parental_consent_requests 
       SET status = $1, approved_at = NOW(), updated_at = NOW()
       WHERE request_id = $2 AND tenant_id = $3`,
      [CONSENT_REQUEST_STATUS.APPROVED, requestId, tenantId]
    );
    
    // Create consent record with guardian_id
    const consentId = uuidv4();
    const nextReviewDate = new Date(Date.now() + 365 * 86400000); // 1 year
    
    await client.query(
      `INSERT INTO consents (
        consent_id, user_id, guardian_id, purpose, status, version,
        granted_at, next_review_date, metadata, tenant_id
      ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7, $8, $9)`,
      [
        consentId, request.student_id, guardianId, request.purpose,
        'granted', '1.0', nextReviewDate,
        JSON.stringify({ parental_consent: true, request_id: requestId }),
        tenantId
      ]
    );
    
    // Create audit entry
    await client.query(
      `INSERT INTO audit_log (
        audit_id, tenant_id, user_id, action, resource_type,
        resource_id, metadata, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        uuidv4(), tenantId, request.student_id, 'parental_consent_approved',
        'parental_consent_request', requestId,
        JSON.stringify({ guardian_id: guardianId, purpose: request.purpose })
      ]
    );
    
    await client.query('COMMIT');
    
    return {
      request_id: requestId,
      consent_id: consentId,
      status: CONSENT_REQUEST_STATUS.APPROVED,
      next_review_date: nextReviewDate
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Deny parental consent request
 * @param {string} requestId - Consent request ID
 * @param {string} guardianId - Guardian ID (for verification)
 * @param {string} tenantId - Tenant ID
 * @param {string} reason - Reason for denial
 * @returns {Promise<object>} Updated consent request
 */
async function denyParentalConsent(requestId, guardianId, tenantId, reason = '') {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Get consent request
    const requestResult = await client.query(
      `SELECT * FROM parental_consent_requests 
       WHERE request_id = $1 AND guardian_id = $2 AND tenant_id = $3`,
      [requestId, guardianId, tenantId]
    );
    
    if (requestResult.rows.length === 0) {
      throw new Error('Consent request not found or guardian mismatch');
    }
    
    const request = requestResult.rows[0];
    
    if (request.status !== CONSENT_REQUEST_STATUS.PENDING) {
      throw new Error(`Consent request already ${request.status}`);
    }
    
    // Update request status
    await client.query(
      `UPDATE parental_consent_requests 
       SET status = $1, denied_at = NOW(), denial_reason = $2, updated_at = NOW()
       WHERE request_id = $3 AND tenant_id = $4`,
      [CONSENT_REQUEST_STATUS.DENIED, reason, requestId, tenantId]
    );
    
    // Create audit entry
    await client.query(
      `INSERT INTO audit_log (
        audit_id, tenant_id, user_id, action, resource_type,
        resource_id, metadata, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
      [
        uuidv4(), tenantId, request.student_id, 'parental_consent_denied',
        'parental_consent_request', requestId,
        JSON.stringify({ guardian_id: guardianId, purpose: request.purpose, reason })
      ]
    );
    
    await client.query('COMMIT');
    
    return {
      request_id: requestId,
      status: CONSENT_REQUEST_STATUS.DENIED,
      reason
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get pending consent requests for a guardian
 * @param {string} guardianId - Guardian ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Array>} Array of pending consent requests
 */
async function getPendingConsentRequests(guardianId, tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT pcr.*, s.first_name, s.last_name, s.email
       FROM parental_consent_requests pcr
       JOIN students s ON pcr.student_id = s.student_id
       WHERE pcr.guardian_id = $1 
         AND pcr.status = $2 
         AND pcr.tenant_id = $3
         AND pcr.expires_at > NOW()
       ORDER BY pcr.created_at DESC`,
      [guardianId, CONSENT_REQUEST_STATUS.PENDING, tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Get consents requiring annual review
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<Array>} Array of consents needing review
 */
async function getConsentsRequiringReview(tenantId) {
  const client = await pool.connect();
  
  try {
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    const result = await client.query(
      `SELECT c.*, s.first_name, s.last_name, s.email, s.date_of_birth
       FROM consents c
       JOIN students s ON c.user_id = s.student_id
       WHERE c.guardian_id IS NOT NULL
         AND c.status = 'granted'
         AND c.next_review_date <= NOW()
         AND c.tenant_id = $1
       ORDER BY c.next_review_date ASC`,
      [tenantId]
    );
    
    return result.rows;
  } finally {
    client.release();
  }
}

/**
 * Re-verify consent (annual review)
 * @param {string} consentId - Consent ID
 * @param {string} guardianId - Guardian ID
 * @param {string} tenantId - Tenant ID
 * @param {boolean} approved - Whether consent is re-approved
 * @returns {Promise<object>} Updated consent or withdrawal record
 */
async function reverifyConsent(consentId, guardianId, tenantId, approved) {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Set tenant context
    await client.query('SELECT set_config($1, $2, true)', ['app.current_tenant_id', tenantId]);
    
    // Get consent
    const consentResult = await client.query(
      `SELECT * FROM consents 
       WHERE consent_id = $1 AND guardian_id = $2 AND tenant_id = $3`,
      [consentId, guardianId, tenantId]
    );
    
    if (consentResult.rows.length === 0) {
      throw new Error('Consent not found or guardian mismatch');
    }
    
    const consent = consentResult.rows[0];
    
    if (approved) {
      // Extend consent for another year
      const nextReviewDate = new Date(Date.now() + 365 * 86400000);
      
      await client.query(
        `UPDATE consents 
         SET next_review_date = $1, updated_at = NOW()
         WHERE consent_id = $2 AND tenant_id = $3`,
        [nextReviewDate, consentId, tenantId]
      );
      
      // Create audit entry
      await client.query(
        `INSERT INTO audit_log (
          audit_id, tenant_id, user_id, action, resource_type,
          resource_id, metadata, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
        [
          uuidv4(), tenantId, consent.user_id, 'parental_consent_reverified',
          'consent', consentId,
          JSON.stringify({ guardian_id: guardianId, next_review_date: nextReviewDate })
        ]
      );
      
      await client.query('COMMIT');
      
      return {
        consent_id: consentId,
        status: 'reverified',
        next_review_date: nextReviewDate
      };
    } else {
      // Withdraw consent
      await client.query('ROLLBACK');
      
      return await consentService.withdrawConsent(
        consent.user_id,
        consent.purpose,
        tenantId,
        { reason: 'Parental consent not renewed during annual review' }
      );
    }
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Check if minor has required parental consent for purpose
 * @param {string} userId - User ID
 * @param {string} purpose - Consent purpose
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} { hasConsent: boolean, requiresParentalConsent: boolean }
 */
async function checkMinorConsent(userId, purpose, tenantId) {
  const minorCheck = await checkIfMinor(userId, tenantId);
  
  if (!minorCheck.isMinor) {
    // Not a minor, check regular consent
    const hasConsent = await consentService.hasConsent(userId, purpose, tenantId);
    return {
      hasConsent,
      requiresParentalConsent: false,
      isMinor: false
    };
  }
  
  // Is a minor, check for parental consent
  const consent = await consentService.getConsent(userId, purpose, tenantId);
  
  if (!consent) {
    return {
      hasConsent: false,
      requiresParentalConsent: true,
      isMinor: true
    };
  }
  
  const hasParentalConsent = consent.guardian_id !== null && consent.status === 'granted';
  
  return {
    hasConsent: hasParentalConsent,
    requiresParentalConsent: true,
    isMinor: true,
    consent
  };
}

/**
 * Get enhanced protection status for minor
 * @param {string} userId - User ID
 * @param {string} tenantId - Tenant ID
 * @returns {Promise<object>} Protection status and restrictions
 */
async function getMinorProtectionStatus(userId, tenantId) {
  const minorCheck = await checkIfMinor(userId, tenantId);
  
  if (!minorCheck.isMinor) {
    return {
      isMinor: false,
      enhancedProtections: false,
      restrictions: []
    };
  }
  
  // Get all consents for minor
  const consents = await consentService.getUserConsents(userId, tenantId);
  
  // Enhanced protections for minors
  const restrictions = [
    'marketing_communications_restricted',
    'third_party_sharing_prohibited',
    'profiling_restricted',
    'automated_decision_making_restricted',
    'data_retention_limited'
  ];
  
  return {
    isMinor: true,
    age: minorCheck.age,
    enhancedProtections: true,
    restrictions,
    consents: consents.filter(c => c.guardian_id !== null),
    requiresAnnualReview: true
  };
}

module.exports = {
  AGE_OF_MAJORITY,
  CONSENT_REQUEST_STATUS,
  calculateAge,
  checkIfMinor,
  requestParentalConsent,
  approveParentalConsent,
  denyParentalConsent,
  getPendingConsentRequests,
  getConsentsRequiringReview,
  reverifyConsent,
  checkMinorConsent,
  getMinorProtectionStatus
};
