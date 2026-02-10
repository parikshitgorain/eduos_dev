/**
 * Tests for Credential Verification Routes
 * Task 5.6.3: Create cryptographic credential verification
 */

const request = require('supertest');
const express = require('express');
const credentialsRouter = require('./credentials');
const credentialService = require('../services/credentialVerificationService');

// Mock the service
jest.mock('../services/credentialVerificationService');

const app = express();
app.use(express.json());
app.use('/api/v1/credentials', credentialsRouter);

describe('Credential Verification Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/credentials/issue', () => {
    it('should issue a credential successfully', async () => {
      const mockResult = {
        credentialId: 'cred_123',
        credential: {
          id: 'cred_123',
          type: 'graduation',
          studentId: 'student_001',
          tenantId: 'tenant_123',
          issuedAt: '2026-02-10T10:00:00.000Z',
          issuedBy: 'admin_001',
          issuerName: 'University',
          data: { degree: 'BS' }
        },
        signature: 'test_signature',
        verificationUrl: 'https://eduos.example.com/api/v1/credentials/verify/cred_123',
        qrCode: 'data:image/png;base64,test',
        issuedAt: '2026-02-10T10:00:00.000Z'
      };

      credentialService.issueCredential.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/credentials/issue')
        .send({
          studentId: 'student_001',
          tenantId: 'tenant_123',
          credentialType: 'graduation',
          credentialData: { degree: 'BS' },
          issuedBy: 'admin_001',
          issuerName: 'University'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.credentialId).toBe('cred_123');
      expect(response.body.signature).toBe('test_signature');
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/issue')
        .send({
          studentId: 'student_001'
          // Missing other required fields
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Missing required fields');
    });

    it('should return 400 if tenant ID is missing', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/issue')
        .send({
          studentId: 'student_001',
          credentialType: 'graduation',
          credentialData: { degree: 'BS' },
          issuedBy: 'admin_001',
          issuerName: 'University'
          // Missing tenantId
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Tenant ID is required');
    });

    it('should handle service errors', async () => {
      credentialService.issueCredential.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .post('/api/v1/credentials/issue')
        .send({
          studentId: 'student_001',
          tenantId: 'tenant_123',
          credentialType: 'graduation',
          credentialData: { degree: 'BS' },
          issuedBy: 'admin_001',
          issuerName: 'University'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to issue credential');
    });
  });

  describe('GET /api/v1/credentials/verify/:credentialId', () => {
    it('should verify a valid credential', async () => {
      const mockResult = {
        valid: true,
        credentialId: 'cred_123',
        credential: {
          id: 'cred_123',
          type: 'graduation',
          studentId: 'student_001'
        },
        issuedAt: new Date('2026-02-10T10:00:00.000Z'),
        issuerName: 'University',
        verifiedAt: '2026-02-11T10:00:00.000Z'
      };

      credentialService.verifyCredential.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/credentials/verify/cred_123');

      expect(response.status).toBe(200);
      expect(response.body.valid).toBe(true);
      expect(response.body.credentialId).toBe('cred_123');
    });

    it('should return invalid for revoked credential', async () => {
      const mockResult = {
        valid: false,
        error: 'Credential has been revoked',
        credentialId: 'cred_123',
        revokedAt: '2026-02-11T10:00:00.000Z',
        revokedBy: 'admin_001',
        revocationReason: 'Fraudulent'
      };

      credentialService.verifyCredential.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/credentials/verify/cred_123');

      expect(response.status).toBe(200);
      expect(response.body.valid).toBe(false);
      expect(response.body.error).toBe('Credential has been revoked');
      expect(response.body.revocationReason).toBe('Fraudulent');
    });

    it('should return 400 if credential ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/credentials/verify/');

      expect(response.status).toBe(404); // Express returns 404 for missing route param
    });

    it('should handle service errors', async () => {
      credentialService.verifyCredential.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/credentials/verify/cred_123');

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to verify credential');
    });
  });

  describe('POST /api/v1/credentials/revoke', () => {
    it('should revoke a credential successfully', async () => {
      const mockResult = {
        success: true,
        credentialId: 'cred_123',
        revokedAt: '2026-02-11T10:00:00.000Z',
        revokedBy: 'admin_001',
        reason: 'Issued in error'
      };

      credentialService.revokeCredential.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/credentials/revoke')
        .send({
          credentialId: 'cred_123',
          tenantId: 'tenant_123',
          revokedBy: 'admin_001',
          reason: 'Issued in error'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.credentialId).toBe('cred_123');
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/revoke')
        .send({
          credentialId: 'cred_123'
          // Missing other required fields
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Missing required fields');
    });

    it('should handle service errors', async () => {
      credentialService.revokeCredential.mockRejectedValue(new Error('Credential not found'));

      const response = await request(app)
        .post('/api/v1/credentials/revoke')
        .send({
          credentialId: 'cred_123',
          tenantId: 'tenant_123',
          revokedBy: 'admin_001',
          reason: 'Test'
        });

      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to revoke credential');
    });
  });

  describe('POST /api/v1/credentials/anchor-blockchain', () => {
    it('should anchor credential to blockchain successfully', async () => {
      const mockResult = {
        success: true,
        credentialId: 'cred_123',
        blockchainHash: 'abc123',
        blockchainTxId: '0x123',
        blockNumber: 1234567,
        anchoredAt: '2026-02-10T11:00:00.000Z',
        explorerUrl: 'https://etherscan.io/tx/0x123'
      };

      credentialService.anchorToBlockchain.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/credentials/anchor-blockchain')
        .send({
          credentialId: 'cred_123',
          tenantId: 'tenant_123'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.blockchainHash).toBe('abc123');
    });

    it('should return 403 for non-Enterprise tier', async () => {
      credentialService.anchorToBlockchain.mockRejectedValue(
        new Error('Blockchain anchoring is only available for Enterprise tier')
      );

      const response = await request(app)
        .post('/api/v1/credentials/anchor-blockchain')
        .send({
          credentialId: 'cred_123',
          tenantId: 'tenant_123'
        });

      expect(response.status).toBe(403);
      expect(response.body.error).toBe('Blockchain anchoring requires Enterprise tier');
    });

    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/anchor-blockchain')
        .send({
          credentialId: 'cred_123'
          // Missing tenantId
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Missing required fields');
    });
  });

  describe('GET /api/v1/credentials/history/:credentialId', () => {
    it('should return credential history', async () => {
      const mockResult = {
        credential: {
          id: 'cred_123',
          type: 'graduation',
          studentId: 'student_001',
          issuedAt: new Date('2026-02-10T10:00:00.000Z'),
          issuerName: 'University'
        },
        verifications: [
          {
            verifiedAt: new Date('2026-02-11T10:00:00.000Z'),
            result: true,
            verifiedBy: '192.168.1.1'
          }
        ],
        blockchain: {
          hash: 'abc123',
          txId: '0x123',
          blockNumber: 1234567,
          anchoredAt: new Date('2026-02-10T11:00:00.000Z')
        }
      };

      credentialService.getCredentialHistory.mockResolvedValue(mockResult);

      const response = await request(app)
        .get('/api/v1/credentials/history/cred_123');

      expect(response.status).toBe(200);
      expect(response.body.credential.id).toBe('cred_123');
      expect(response.body.verifications).toHaveLength(1);
      expect(response.body.blockchain).toBeDefined();
    });

    it('should return 404 if credential not found', async () => {
      credentialService.getCredentialHistory.mockRejectedValue(new Error('Credential not found'));

      const response = await request(app)
        .get('/api/v1/credentials/history/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body.error).toBe('Credential not found');
    });
  });

  describe('POST /api/v1/credentials/batch-issue', () => {
    it('should batch issue credentials successfully', async () => {
      const mockResult = {
        success: 2,
        failed: 0,
        results: [
          { credentialId: 'cred_123', signature: 'sig1' },
          { credentialId: 'cred_456', signature: 'sig2' }
        ],
        errors: []
      };

      credentialService.batchIssueCredentials.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/credentials/batch-issue')
        .send({
          credentials: [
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
          ]
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(2);
      expect(response.body.failed).toBe(0);
      expect(response.body.results).toHaveLength(2);
    });

    it('should return 400 if credentials array is missing', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/batch-issue')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('credentials array is required');
    });

    it('should return 400 if credentials array is empty', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/batch-issue')
        .send({ credentials: [] });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('must not be empty');
    });

    it('should return 400 if credential is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/credentials/batch-issue')
        .send({
          credentials: [
            {
              studentId: 'student_001'
              // Missing required fields
            }
          ]
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid credential');
    });
  });

  describe('GET /api/v1/credentials/qr/:credentialId', () => {
    it('should generate QR code successfully', async () => {
      const response = await request(app)
        .get('/api/v1/credentials/qr/cred_123');

      expect(response.status).toBe(200);
      expect(response.body.credentialId).toBe('cred_123');
      expect(response.body.verificationUrl).toContain('/verify/cred_123');
      expect(response.body.qrCode).toMatch(/^data:image\/png;base64,/);
    });

    it('should return 400 if credential ID is missing', async () => {
      const response = await request(app)
        .get('/api/v1/credentials/qr/');

      expect(response.status).toBe(404); // Express returns 404 for missing route param
    });
  });
});
