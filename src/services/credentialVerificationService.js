/**
 * Credential Verification Service
 * Task 5.6.3: Create cryptographic credential verification
 * 
 * Provides cryptographic verification for academic credentials (certificates, diplomas, transcripts)
 * using RSA-2048 digital signatures with optional blockchain anchoring for Enterprise tier.
 */

const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const QRCode = require('qrcode');
const pool = require('../config/database');

class CredentialVerificationService {
  constructor() {
    if (CredentialVerificationService.instance) {
      return CredentialVerificationService.instance;
    }
    CredentialVerificationService.instance = this;
  }

  /**
   * Generate RSA-2048 key pair for credential signing
   * @param {string} tenantId - Tenant identifier
   * @returns {Promise<{publicKey: string, privateKey: string}>}
   */
  async generateKeyPair(_tenantId) {
    return new Promise((resolve, reject) => {
      crypto.generateKeyPair('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: {
          type: 'spki',
          format: 'pem'
        },
        privateKeyEncoding: {
          type: 'pkcs8',
          format: 'pem'
        }
      }, (err, publicKey, privateKey) => {
        if (err) {
          reject(err);
        } else {
          resolve({ publicKey, privateKey });
        }
      });
    });
  }

  /**
   * Issue a verifiable credential with digital signature
   * @param {Object} params - Credential parameters
   * @param {string} params.studentId - Student identifier
   * @param {string} params.tenantId - Tenant identifier
   * @param {string} params.credentialType - Type: 'graduation', 'certificate', 'transcript'
   * @param {Object} params.credentialData - Credential content
   * @param {string} params.issuedBy - Issuer identifier
   * @param {string} params.issuerName - Issuer name
   * @returns {Promise<Object>} Issued credential with signature
   */
  async issueCredential({
    studentId,
    tenantId,
    credentialType,
    credentialData,
    issuedBy,
    issuerName
  }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Generate credential ID
      const credentialId = uuidv4();
      const issuedAt = new Date().toISOString();

      // Create credential object
      const credential = {
        id: credentialId,
        type: credentialType,
        studentId,
        tenantId,
        issuedAt,
        issuedBy,
        issuerName,
        data: credentialData
      };

      // Get tenant's private key
      const keyResult = await client.query(
        'SELECT private_key FROM credential_signing_keys WHERE tenant_id = $1 AND is_active = true',
        [tenantId]
      );

      let privateKey;
      if (keyResult.rows.length === 0) {
        // Generate new key pair if none exists
        const keyPair = await this.generateKeyPair(tenantId);
        privateKey = keyPair.privateKey;

        await client.query(
          `INSERT INTO credential_signing_keys 
           (tenant_id, public_key, private_key, is_active, created_at)
           VALUES ($1, $2, $3, true, NOW())`,
          [tenantId, keyPair.publicKey, privateKey]
        );
      } else {
        privateKey = keyResult.rows[0].private_key;
      }

      // Create canonical JSON string for signing
      const canonicalData = JSON.stringify(credential, Object.keys(credential).sort());

      // Generate digital signature
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(canonicalData);
      sign.end();
      const signature = sign.sign(privateKey, 'base64');

      // Store credential
      await client.query(
        `INSERT INTO verifiable_credentials 
         (credential_id, student_id, tenant_id, credential_type, credential_data, 
          signature, issued_at, issued_by, issuer_name, is_revoked, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, false, NOW())`,
        [
          credentialId,
          studentId,
          tenantId,
          credentialType,
          JSON.stringify(credentialData),
          signature,
          issuedAt,
          issuedBy,
          issuerName
        ]
      );

      // Generate verification URL
      const verificationUrl = `${process.env.BASE_URL || 'https://eduos.example.com'}/api/v1/credentials/verify/${credentialId}`;

      // Generate QR code
      const qrCode = await QRCode.toDataURL(verificationUrl);

      await client.query('COMMIT');

      return {
        credentialId,
        credential,
        signature,
        verificationUrl,
        qrCode,
        issuedAt
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Verify a credential's digital signature
   * @param {string} credentialId - Credential identifier
   * @returns {Promise<Object>} Verification result
   */
  async verifyCredential(credentialId) {
    const client = await pool.connect();
    try {
      // Retrieve credential
      const credResult = await client.query(
        `SELECT credential_id, student_id, tenant_id, credential_type, credential_data,
                signature, issued_at, issued_by, issuer_name, is_revoked, revoked_at, revoked_by, revocation_reason
         FROM verifiable_credentials
         WHERE credential_id = $1`,
        [credentialId]
      );

      if (credResult.rows.length === 0) {
        return {
          valid: false,
          error: 'Credential not found',
          credentialId
        };
      }

      const credentialRecord = credResult.rows[0];

      // Check if revoked
      if (credentialRecord.is_revoked) {
        return {
          valid: false,
          error: 'Credential has been revoked',
          credentialId,
          revokedAt: credentialRecord.revoked_at,
          revokedBy: credentialRecord.revoked_by,
          revocationReason: credentialRecord.revocation_reason
        };
      }

      // Get tenant's public key
      const keyResult = await client.query(
        'SELECT public_key FROM credential_signing_keys WHERE tenant_id = $1 AND is_active = true',
        [credentialRecord.tenant_id]
      );

      if (keyResult.rows.length === 0) {
        return {
          valid: false,
          error: 'Public key not found for tenant',
          credentialId
        };
      }

      const publicKey = keyResult.rows[0].public_key;

      // Reconstruct credential object
      const credential = {
        id: credentialRecord.credential_id,
        type: credentialRecord.credential_type,
        studentId: credentialRecord.student_id,
        tenantId: credentialRecord.tenant_id,
        issuedAt: credentialRecord.issued_at.toISOString(),
        issuedBy: credentialRecord.issued_by,
        issuerName: credentialRecord.issuer_name,
        data: credentialRecord.credential_data
      };

      // Create canonical JSON string
      const canonicalData = JSON.stringify(credential, Object.keys(credential).sort());

      // Verify signature
      const verify = crypto.createVerify('RSA-SHA256');
      verify.update(canonicalData);
      verify.end();
      const isValid = verify.verify(publicKey, credentialRecord.signature, 'base64');

      // Log verification attempt
      await client.query(
        `INSERT INTO credential_verifications 
         (credential_id, verified_at, verification_result, verified_by_ip)
         VALUES ($1, NOW(), $2, $3)`,
        [credentialId, isValid, 'public_api']
      );

      return {
        valid: isValid,
        credentialId,
        credential,
        issuedAt: credentialRecord.issued_at,
        issuerName: credentialRecord.issuer_name,
        verifiedAt: new Date().toISOString()
      };
    } finally {
      client.release();
    }
  }

  /**
   * Revoke a credential
   * @param {string} credentialId - Credential identifier
   * @param {string} revokedBy - User who revoked the credential
   * @param {string} reason - Revocation reason
   * @param {string} tenantId - Tenant identifier
   * @returns {Promise<Object>} Revocation result
   */
  async revokeCredential(credentialId, revokedBy, reason, tenantId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check if credential exists and belongs to tenant
      const credResult = await client.query(
        'SELECT credential_id, is_revoked FROM verifiable_credentials WHERE credential_id = $1 AND tenant_id = $2',
        [credentialId, tenantId]
      );

      if (credResult.rows.length === 0) {
        throw new Error('Credential not found or access denied');
      }

      if (credResult.rows[0].is_revoked) {
        throw new Error('Credential already revoked');
      }

      // Revoke credential
      await client.query(
        `UPDATE verifiable_credentials 
         SET is_revoked = true, revoked_at = NOW(), revoked_by = $1, revocation_reason = $2
         WHERE credential_id = $3`,
        [revokedBy, reason, credentialId]
      );

      await client.query('COMMIT');

      return {
        success: true,
        credentialId,
        revokedAt: new Date().toISOString(),
        revokedBy,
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
   * Anchor credential to blockchain (Enterprise tier only)
   * @param {string} credentialId - Credential identifier
   * @param {string} tenantId - Tenant identifier
   * @returns {Promise<Object>} Blockchain anchoring result
   */
  async anchorToBlockchain(credentialId, tenantId) {
    const client = await pool.connect();
    try {
      // Check tenant tier
      const tierResult = await client.query(
        'SELECT tier FROM tenants WHERE tenant_id = $1',
        [tenantId]
      );

      if (tierResult.rows.length === 0 || tierResult.rows[0].tier !== 'enterprise') {
        throw new Error('Blockchain anchoring is only available for Enterprise tier');
      }

      // Get credential
      const credResult = await client.query(
        'SELECT credential_id, signature FROM verifiable_credentials WHERE credential_id = $1 AND tenant_id = $2',
        [credentialId, tenantId]
      );

      if (credResult.rows.length === 0) {
        throw new Error('Credential not found');
      }

      // Create blockchain hash (SHA-256 of signature)
      const blockchainHash = crypto.createHash('sha256')
        .update(credResult.rows[0].signature)
        .digest('hex');

      // In production, this would interact with actual blockchain
      // For now, we simulate blockchain anchoring
      const blockchainTxId = `0x${crypto.randomBytes(32).toString('hex')}`;
      const blockNumber = Math.floor(Math.random() * 1000000) + 1000000;

      // Store blockchain anchor
      await client.query(
        `INSERT INTO credential_blockchain_anchors 
         (credential_id, blockchain_hash, blockchain_tx_id, block_number, anchored_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [credentialId, blockchainHash, blockchainTxId, blockNumber]
      );

      return {
        success: true,
        credentialId,
        blockchainHash,
        blockchainTxId,
        blockNumber,
        anchoredAt: new Date().toISOString(),
        explorerUrl: `https://etherscan.io/tx/${blockchainTxId}` // Example
      };
    } finally {
      client.release();
    }
  }

  /**
   * Get credential history
   * @param {string} credentialId - Credential identifier
   * @returns {Promise<Object>} Credential history
   */
  async getCredentialHistory(credentialId) {
    const client = await pool.connect();
    try {
      // Get credential
      const credResult = await client.query(
        `SELECT credential_id, student_id, tenant_id, credential_type, credential_data,
                issued_at, issued_by, issuer_name, is_revoked, revoked_at, revoked_by, revocation_reason
         FROM verifiable_credentials
         WHERE credential_id = $1`,
        [credentialId]
      );

      if (credResult.rows.length === 0) {
        throw new Error('Credential not found');
      }

      const credential = credResult.rows[0];

      // Get verification history
      const verifications = await client.query(
        `SELECT verified_at, verification_result, verified_by_ip
         FROM credential_verifications
         WHERE credential_id = $1
         ORDER BY verified_at DESC
         LIMIT 100`,
        [credentialId]
      );

      // Get blockchain anchor if exists
      const blockchain = await client.query(
        `SELECT blockchain_hash, blockchain_tx_id, block_number, anchored_at
         FROM credential_blockchain_anchors
         WHERE credential_id = $1`,
        [credentialId]
      );

      return {
        credential: {
          id: credential.credential_id,
          type: credential.credential_type,
          studentId: credential.student_id,
          issuedAt: credential.issued_at,
          issuedBy: credential.issued_by,
          issuerName: credential.issuer_name,
          isRevoked: credential.is_revoked,
          revokedAt: credential.revoked_at,
          revokedBy: credential.revoked_by,
          revocationReason: credential.revocation_reason,
          data: credential.credential_data
        },
        verifications: verifications.rows.map(v => ({
          verifiedAt: v.verified_at,
          result: v.verification_result,
          verifiedBy: v.verified_by_ip
        })),
        blockchain: blockchain.rows.length > 0 ? {
          hash: blockchain.rows[0].blockchain_hash,
          txId: blockchain.rows[0].blockchain_tx_id,
          blockNumber: blockchain.rows[0].block_number,
          anchoredAt: blockchain.rows[0].anchored_at
        } : null
      };
    } finally {
      client.release();
    }
  }

  /**
   * Batch issue credentials
   * @param {Array<Object>} credentials - Array of credential parameters
   * @returns {Promise<Array<Object>>} Issued credentials
   */
  async batchIssueCredentials(credentials) {
    const results = [];
    const errors = [];

    for (const cred of credentials) {
      try {
        const result = await this.issueCredential(cred);
        results.push(result);
      } catch (error) {
        errors.push({
          studentId: cred.studentId,
          error: error.message
        });
      }
    }

    return {
      success: results.length,
      failed: errors.length,
      results,
      errors
    };
  }
}

module.exports = new CredentialVerificationService();
