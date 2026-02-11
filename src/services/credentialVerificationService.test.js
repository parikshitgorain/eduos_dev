/**
 * Tests for Credential Verification Service
 * Task 5.6.3: Create cryptographic credential verification
 */

const credentialService = require('./credentialVerificationService');
const pool = require('../config/database');
const crypto = require('crypto');

// Mock database
jest.mock('../config/database');

describe('Credential Verification Service', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn(() => Promise.resolve(mockClient));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateKeyPair', () => {
    it('should generate RSA-2048 key pair', async () => {
      const result = await credentialService.generateKeyPair('tenant_123');

      expect(result).toHaveProperty('publicKey');
      expect(result).toHaveProperty('privateKey');
      expect(result.publicKey).toContain('BEGIN PUBLIC KEY');
      expect(result.privateKey).toContain('BEGIN PRIVATE KEY');
    });

    it('should generate different keys for each call', async () => {
      const result1 = await credentialService.generateKeyPair('tenant_123');
      const result2 = await credentialService.generateKeyPair('tenant_123');

      expect(result1.publicKey).not.toBe(result2.publicKey);
      expect(result1.privateKey).not.toBe(result2.privateKey);
    });
  });

  describe('issueCredential', () => {
    it('should issue a credential with digital signature', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // No existing key
        .mockResolvedValueOnce({ rows: [] }) // Insert key
        .mockResolvedValueOnce({ rows: [] }); // Insert credential

      const params = {
        studentId: 'student_001',
        tenantId: 'tenant_123',
        credentialType: 'graduation',
        credentialData: {
          degree: 'Bachelor of Science',
          major: 'Computer Science',
          gpa: 3.8,
          graduationDate: '2026-05-15'
        },
        issuedBy: 'admin_001',
        issuerName: 'University of Example'
      };

      const result = await credentialService.issueCredential(params);

      expect(result).toHaveProperty('credentialId');
      expect(result).toHaveProperty('credential');
      expect(result).toHaveProperty('signature');
      expect(result).toHaveProperty('verificationUrl');
      expect(result).toHaveProperty('qrCode');
      expect(result.credential.studentId).toBe('student_001');
      expect(result.credential.type).toBe('graduation');
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should use existing key pair if available', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      mockClient.query
        .mockResolvedValueOnce({ rows: [{ private_key: keyPair.privateKey }] }) // Existing key
        .mockResolvedValueOnce({ rows: [] }); // Insert credential

      const params = {
        studentId: 'student_001',
        tenantId: 'tenant_123',
        credentialType: 'certificate',
        credentialData: { course: 'Advanced JavaScript' },
        issuedBy: 'admin_001',
        issuerName: 'Tech Academy'
      };

      const result = await credentialService.issueCredential(params);

      expect(result).toHaveProperty('credentialId');
      expect(result).toHaveProperty('signature');
      // Should not insert new key
      expect(mockClient.query).not.toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO credential_signing_keys')
      );
    });

    it('should rollback on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // No existing key
        .mockRejectedValueOnce(new Error('Database error'));

      const params = {
        studentId: 'student_001',
        tenantId: 'tenant_123',
        credentialType: 'graduation',
        credentialData: { degree: 'BS' },
        issuedBy: 'admin_001',
        issuerName: 'University'
      };

      await expect(credentialService.issueCredential(params)).rejects.toThrow('Database error');
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should generate valid QR code data URL', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      mockClient.query
        .mockResolvedValueOnce({ rows: [{ private_key: keyPair.privateKey }] })
        .mockResolvedValueOnce({ rows: [] });

      const params = {
        studentId: 'student_001',
        tenantId: 'tenant_123',
        credentialType: 'certificate',
        credentialData: { course: 'Test Course' },
        issuedBy: 'admin_001',
        issuerName: 'Test Academy'
      };

      const result = await credentialService.issueCredential(params);

      expect(result.qrCode).toMatch(/^data:image\/png;base64,/);
    });
  });

  describe('verifyCredential', () => {
    it('should verify a valid credential', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      // Create a test credential
      const credential = {
        id: 'cred_123',
        type: 'graduation',
        studentId: 'student_001',
        tenantId: 'tenant_123',
        issuedAt: '2026-02-10T10:00:00.000Z',
        issuedBy: 'admin_001',
        issuerName: 'University',
        data: { degree: 'BS' }
      };

      const canonicalData = JSON.stringify(credential, Object.keys(credential).sort());
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(canonicalData);
      sign.end();
      const signature = sign.sign(keyPair.privateKey, 'base64');

      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            credential_id: 'cred_123',
            student_id: 'student_001',
            tenant_id: 'tenant_123',
            credential_type: 'graduation',
            credential_data: { degree: 'BS' },
            signature: signature,
            issued_at: new Date('2026-02-10T10:00:00.000Z'),
            issued_by: 'admin_001',
            issuer_name: 'University',
            is_revoked: false,
            revoked_at: null,
            revoked_by: null,
            revocation_reason: null
          }]
        })
        .mockResolvedValueOnce({ rows: [{ public_key: keyPair.publicKey }] })
        .mockResolvedValueOnce({ rows: [] }); // Log verification

      const result = await credentialService.verifyCredential('cred_123');

      expect(result.valid).toBe(true);
      expect(result.credentialId).toBe('cred_123');
      expect(result.credential).toBeDefined();
      expect(result.verifiedAt).toBeDefined();
    });

    it('should reject invalid signature', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');
      const wrongKeyPair = await credentialService.generateKeyPair('tenant_456');

      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            credential_id: 'cred_123',
            student_id: 'student_001',
            tenant_id: 'tenant_123',
            credential_type: 'graduation',
            credential_data: { degree: 'BS' },
            signature: 'invalid_signature',
            issued_at: new Date('2026-02-10T10:00:00.000Z'),
            issued_by: 'admin_001',
            issuer_name: 'University',
            is_revoked: false
          }]
        })
        .mockResolvedValueOnce({ rows: [{ public_key: keyPair.publicKey }] })
        .mockResolvedValueOnce({ rows: [] });

      const result = await credentialService.verifyCredential('cred_123');

      expect(result.valid).toBe(false);
    });

    it('should return error for non-existent credential', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      const result = await credentialService.verifyCredential('nonexistent');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Credential not found');
    });

    it('should return error for revoked credential', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{
          credential_id: 'cred_123',
          is_revoked: true,
          revoked_at: new Date('2026-02-11T10:00:00.000Z'),
          revoked_by: 'admin_001',
          revocation_reason: 'Fraudulent'
        }]
      });

      const result = await credentialService.verifyCredential('cred_123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Credential has been revoked');
      expect(result.revokedAt).toBeDefined();
      expect(result.revocationReason).toBe('Fraudulent');
    });

    it('should return error when public key not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            credential_id: 'cred_123',
            tenant_id: 'tenant_123',
            is_revoked: false
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // No public key

      const result = await credentialService.verifyCredential('cred_123');

      expect(result.valid).toBe(false);
      expect(result.error).toBe('Public key not found for tenant');
    });
  });

  describe('revokeCredential', () => {
    it('should revoke a credential', async () => {
      mockClient.query
        .mockImplementation((query) => {
          if (query === 'BEGIN') return Promise.resolve();
          if (query === 'COMMIT') return Promise.resolve();
          if (query.includes('SELECT')) {
            return Promise.resolve({ rows: [{ credential_id: 'cred_123', is_revoked: false }] });
          }
          return Promise.resolve({ rows: [] });
        });

      const result = await credentialService.revokeCredential(
        'cred_123',
        'admin_001',
        'Issued in error',
        'tenant_123'
      );

      expect(result.success).toBe(true);
      expect(result.credentialId).toBe('cred_123');
      expect(result.revokedBy).toBe('admin_001');
      expect(result.reason).toBe('Issued in error');
    });

    it('should throw error if credential not found', async () => {
      mockClient.query
        .mockImplementation((query) => {
          if (query === 'BEGIN') return Promise.resolve();
          if (query === 'ROLLBACK') return Promise.resolve();
          return Promise.resolve({ rows: [] });
        });

      await expect(
        credentialService.revokeCredential('nonexistent', 'admin_001', 'Test', 'tenant_123')
      ).rejects.toThrow('Credential not found or access denied');
    });

    it('should throw error if already revoked', async () => {
      mockClient.query
        .mockImplementation((query) => {
          if (query === 'BEGIN') return Promise.resolve();
          if (query === 'ROLLBACK') return Promise.resolve();
          if (query.includes('SELECT')) {
            return Promise.resolve({ rows: [{ credential_id: 'cred_123', is_revoked: true }] });
          }
          return Promise.resolve({ rows: [] });
        });

      await expect(
        credentialService.revokeCredential('cred_123', 'admin_001', 'Test', 'tenant_123')
      ).rejects.toThrow('Credential already revoked');
    });

    it('should rollback on error', async () => {
      mockClient.query
        .mockImplementation((query) => {
          if (query === 'BEGIN') return Promise.resolve();
          if (query === 'ROLLBACK') return Promise.resolve();
          if (query.includes('SELECT')) {
            return Promise.resolve({ rows: [{ credential_id: 'cred_123', is_revoked: false }] });
          }
          return Promise.reject(new Error('Database error'));
        });

      await expect(
        credentialService.revokeCredential('cred_123', 'admin_001', 'Test', 'tenant_123')
      ).rejects.toThrow('Database error');
    });
  });

  describe('anchorToBlockchain', () => {
    it('should anchor credential to blockchain for Enterprise tier', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ tier: 'enterprise' }] })
        .mockResolvedValueOnce({ rows: [{ credential_id: 'cred_123', signature: 'test_sig' }] })
        .mockResolvedValueOnce({ rows: [] });

      const result = await credentialService.anchorToBlockchain('cred_123', 'tenant_123');

      expect(result.success).toBe(true);
      expect(result.credentialId).toBe('cred_123');
      expect(result.blockchainHash).toBeDefined();
      expect(result.blockchainTxId).toMatch(/^0x[0-9a-f]{64}$/);
      expect(result.blockNumber).toBeGreaterThan(1000000);
      expect(result.explorerUrl).toContain('etherscan.io');
    });

    it('should throw error for non-Enterprise tier', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [{ tier: 'basic' }] });

      await expect(
        credentialService.anchorToBlockchain('cred_123', 'tenant_123')
      ).rejects.toThrow('Blockchain anchoring is only available for Enterprise tier');
    });

    it('should throw error if credential not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ tier: 'enterprise' }] })
        .mockResolvedValueOnce({ rows: [] });

      await expect(
        credentialService.anchorToBlockchain('nonexistent', 'tenant_123')
      ).rejects.toThrow('Credential not found');
    });
  });

  describe('getCredentialHistory', () => {
    it('should return complete credential history', async () => {
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            credential_id: 'cred_123',
            student_id: 'student_001',
            tenant_id: 'tenant_123',
            credential_type: 'graduation',
            credential_data: { degree: 'BS' },
            issued_at: new Date('2026-02-10T10:00:00.000Z'),
            issued_by: 'admin_001',
            issuer_name: 'University',
            is_revoked: false,
            revoked_at: null,
            revoked_by: null,
            revocation_reason: null
          }]
        })
        .mockResolvedValueOnce({
          rows: [
            {
              verified_at: new Date('2026-02-11T10:00:00.000Z'),
              verification_result: true,
              verified_by_ip: '192.168.1.1'
            },
            {
              verified_at: new Date('2026-02-12T10:00:00.000Z'),
              verification_result: true,
              verified_by_ip: '192.168.1.2'
            }
          ]
        })
        .mockResolvedValueOnce({
          rows: [{
            blockchain_hash: 'abc123',
            blockchain_tx_id: '0x123',
            block_number: 1234567,
            anchored_at: new Date('2026-02-10T11:00:00.000Z')
          }]
        });

      const result = await credentialService.getCredentialHistory('cred_123');

      expect(result.credential).toBeDefined();
      expect(result.credential.id).toBe('cred_123');
      expect(result.verifications).toHaveLength(2);
      expect(result.blockchain).toBeDefined();
      expect(result.blockchain.hash).toBe('abc123');
    });

    it('should return history without blockchain anchor', async () => {
      mockClient.query
        .mockResolvedValueOnce({
          rows: [{
            credential_id: 'cred_123',
            student_id: 'student_001',
            tenant_id: 'tenant_123',
            credential_type: 'certificate',
            credential_data: { course: 'Test' },
            issued_at: new Date(),
            issued_by: 'admin_001',
            issuer_name: 'Academy',
            is_revoked: false
          }]
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }); // No blockchain anchor

      const result = await credentialService.getCredentialHistory('cred_123');

      expect(result.credential).toBeDefined();
      expect(result.verifications).toHaveLength(0);
      expect(result.blockchain).toBeNull();
    });

    it('should throw error if credential not found', async () => {
      mockClient.query.mockResolvedValueOnce({ rows: [] });

      await expect(
        credentialService.getCredentialHistory('nonexistent')
      ).rejects.toThrow('Credential not found');
    });
  });

  describe('batchIssueCredentials', () => {
    it('should issue multiple credentials', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      mockClient.query
        .mockResolvedValue({ rows: [{ private_key: keyPair.privateKey }] });

      const credentials = [
        {
          studentId: 'student_001',
          tenantId: 'tenant_123',
          credentialType: 'certificate',
          credentialData: { course: 'Course 1' },
          issuedBy: 'admin_001',
          issuerName: 'Academy'
        },
        {
          studentId: 'student_002',
          tenantId: 'tenant_123',
          credentialType: 'certificate',
          credentialData: { course: 'Course 2' },
          issuedBy: 'admin_001',
          issuerName: 'Academy'
        }
      ];

      const result = await credentialService.batchIssueCredentials(credentials);

      expect(result.success).toBe(2);
      expect(result.failed).toBe(0);
      expect(result.results).toHaveLength(2);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle partial failures', async () => {
      const keyPair = await credentialService.generateKeyPair('tenant_123');

      let issueCount = 0;
      mockClient.query.mockImplementation((query) => {
        if (query === 'BEGIN') return Promise.resolve();
        if (query === 'COMMIT') {
          issueCount++;
          if (issueCount === 2) {
            return Promise.reject(new Error('Database error'));
          }
          return Promise.resolve();
        }
        if (query === 'ROLLBACK') return Promise.resolve();
        if (query.includes('SELECT')) {
          return Promise.resolve({ rows: [{ private_key: keyPair.privateKey }] });
        }
        return Promise.resolve({ rows: [] });
      });

      const credentials = [
        {
          studentId: 'student_001',
          tenantId: 'tenant_123',
          credentialType: 'certificate',
          credentialData: { course: 'Course 1' },
          issuedBy: 'admin_001',
          issuerName: 'Academy'
        },
        {
          studentId: 'student_002',
          tenantId: 'tenant_123',
          credentialType: 'certificate',
          credentialData: { course: 'Course 2' },
          issuedBy: 'admin_001',
          issuerName: 'Academy'
        }
      ];

      const result = await credentialService.batchIssueCredentials(credentials);

      expect(result.success).toBe(1);
      expect(result.failed).toBe(1);
      expect(result.results).toHaveLength(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].studentId).toBe('student_002');
    });
  });

  describe('Singleton Pattern', () => {
    it('should return same instance', () => {
      const instance1 = require('./credentialVerificationService');
      const instance2 = require('./credentialVerificationService');

      expect(instance1).toBe(instance2);
    });
  });
});
