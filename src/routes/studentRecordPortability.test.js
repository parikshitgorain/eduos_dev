const request = require('supertest');
const express = require('express');
const studentRecordPortabilityRouter = require('./studentRecordPortability');
const studentRecordPortabilityService = require('../services/studentRecordPortabilityService');

jest.mock('../services/studentRecordPortabilityService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
  req.user = {
    user_id: 'user-123',
    tenant_id: 'tenant-123',
    roles: ['admin']
  };
  next();
});

app.use('/api/v1/student-records', studentRecordPortabilityRouter);

describe('Student Record Portability API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/student-records/:studentId/export', () => {
    it('should export student record in JSON-LD format', async () => {
      const mockJSONLD = {
        '@context': 'https://schema.org/',
        '@type': 'Person',
        '@id': 'urn:uuid:student-456',
        givenName: 'John',
        familyName: 'Doe',
        birthDate: '2000-01-15'
      };

      studentRecordPortabilityService.exportToJSONLD.mockResolvedValue(mockJSONLD);

      const response = await request(app)
        .get('/api/v1/student-records/student-456/export')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockJSONLD);
      expect(studentRecordPortabilityService.exportToJSONLD).toHaveBeenCalledWith(
        'student-456',
        'tenant-123'
      );
    });

    it('should export for transfer with target institution', async () => {
      const mockTransferPackage = {
        format: 'JSON-LD',
        version: '1.0',
        export_id: 'export-123',
        student_record: {},
        signature: 'signature-base64'
      };

      studentRecordPortabilityService.exportForTransfer.mockResolvedValue(mockTransferPackage);

      const response = await request(app)
        .get('/api/v1/student-records/student-456/export')
        .query({ target_institution: 'target-inst-123' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockTransferPackage);
      expect(studentRecordPortabilityService.exportForTransfer).toHaveBeenCalledWith(
        'student-456',
        'tenant-123',
        'target-inst-123',
        'user-123'
      );
    });

    it('should return 404 if student not found', async () => {
      studentRecordPortabilityService.exportToJSONLD.mockRejectedValue(
        new Error('Student not found')
      );

      const response = await request(app)
        .get('/api/v1/student-records/nonexistent/export')
        .expect(404);

      expect(response.body.error).toBe('Not Found');
      expect(response.body.message).toBe('Student not found');
    });

    it('should return 403 if user is not admin', async () => {
      const appNonAdmin = express();
      appNonAdmin.use(express.json());
      appNonAdmin.use((req, res, next) => {
        req.user = {
          user_id: 'user-123',
          tenant_id: 'tenant-123',
          roles: ['teacher']
        };
        next();
      });
      appNonAdmin.use('/api/v1/student-records', studentRecordPortabilityRouter);

      const response = await request(appNonAdmin)
        .get('/api/v1/student-records/student-456/export')
        .expect(403);

      expect(response.body.error).toBe('Forbidden');
      expect(response.body.message).toBe('Only admins can export student records');
    });
  });

  describe('POST /api/v1/student-records/import', () => {
    it('should import student record from valid transfer package', async () => {
      const transferPackage = {
        format: 'JSON-LD',
        version: '1.0',
        export_id: 'export-123',
        student_record: {
          '@context': 'https://schema.org/',
          '@type': 'Person',
          '@id': 'urn:uuid:student-new',
          givenName: 'Jane',
          familyName: 'Smith',
          birthDate: '2001-05-20'
        },
        signature: 'signature-base64'
      };

      const mockResult = {
        success: true,
        student_id: 'student-new-123',
        imported_records: {
          enrollments: 1,
          assessments: 2,
          certificates: 1
        }
      };

      studentRecordPortabilityService.importFromJSONLD.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/student-records/import')
        .send(transferPackage)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Student record imported successfully');
      expect(response.body.data).toEqual(mockResult);
      expect(studentRecordPortabilityService.importFromJSONLD).toHaveBeenCalledWith(
        transferPackage,
        'tenant-123',
        'user-123'
      );
    });

    it('should return 400 for invalid transfer package', async () => {
      studentRecordPortabilityService.importFromJSONLD.mockRejectedValue(
        new Error('Invalid transfer package format')
      );

      const response = await request(app)
        .post('/api/v1/student-records/import')
        .send({ invalid: 'package' })
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toContain('Invalid transfer package');
    });

    it('should return 409 if student already exists', async () => {
      studentRecordPortabilityService.importFromJSONLD.mockRejectedValue(
        new Error('Student with same name and date of birth already exists in this institution')
      );

      const response = await request(app)
        .post('/api/v1/student-records/import')
        .send({ format: 'JSON-LD', student_record: {} })
        .expect(409);

      expect(response.body.error).toBe('Conflict');
      expect(response.body.message).toContain('already exists');
    });

    it('should return 403 if user is not admin', async () => {
      const appNonAdmin = express();
      appNonAdmin.use(express.json());
      appNonAdmin.use((req, res, next) => {
        req.user = {
          user_id: 'user-123',
          tenant_id: 'tenant-123',
          roles: ['student']
        };
        next();
      });
      appNonAdmin.use('/api/v1/student-records', studentRecordPortabilityRouter);

      const response = await request(appNonAdmin)
        .post('/api/v1/student-records/import')
        .send({})
        .expect(403);

      expect(response.body.error).toBe('Forbidden');
      expect(response.body.message).toBe('Only admins can import student records');
    });
  });

  describe('POST /api/v1/student-records/verify', () => {
    it('should verify valid transfer package', async () => {
      const transferPackage = {
        format: 'JSON-LD',
        version: '1.0',
        export_id: 'export-123',
        exported_at: '2024-01-01T00:00:00Z',
        source_institution: { id: 'source-123', name: 'Source Uni' },
        student_record: {
          '@context': 'https://schema.org/',
          '@type': 'Person',
          '@id': 'urn:uuid:student-456',
          givenName: 'John',
          familyName: 'Doe',
          birthDate: '2000-01-15'
        },
        signature: 'valid-signature'
      };

      studentRecordPortabilityService.validateTransferPackage.mockReturnValue(true);
      studentRecordPortabilityService.verifyTransferPackage.mockResolvedValue(true);

      const response = await request(app)
        .post('/api/v1/student-records/verify')
        .send(transferPackage)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.valid).toBe(true);
      expect(response.body.export_id).toBe('export-123');
      expect(response.body.source_institution).toEqual({ id: 'source-123', name: 'Source Uni' });
    });

    it('should return invalid for package with bad signature', async () => {
      const transferPackage = {
        format: 'JSON-LD',
        version: '1.0',
        export_id: 'export-123',
        exported_at: '2024-01-01T00:00:00Z',
        source_institution: { id: 'source-123', name: 'Source Uni' },
        student_record: {
          '@context': 'https://schema.org/',
          '@type': 'Person',
          '@id': 'urn:uuid:student-456',
          givenName: 'John',
          familyName: 'Doe',
          birthDate: '2000-01-15'
        },
        signature: 'invalid-signature'
      };

      studentRecordPortabilityService.validateTransferPackage.mockReturnValue(true);
      studentRecordPortabilityService.verifyTransferPackage.mockResolvedValue(false);

      const response = await request(app)
        .post('/api/v1/student-records/verify')
        .send(transferPackage)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.valid).toBe(false);
    });

    it('should return 400 for invalid package structure', async () => {
      studentRecordPortabilityService.validateTransferPackage.mockImplementation(() => {
        throw new Error('Invalid transfer package format');
      });

      const response = await request(app)
        .post('/api/v1/student-records/verify')
        .send({ invalid: 'package' })
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
    });
  });

  describe('GET /api/v1/student-records/public-key', () => {
    it('should return public key', async () => {
      const mockPublicKey = '-----BEGIN PUBLIC KEY-----\nMOCK_KEY\n-----END PUBLIC KEY-----';
      process.env.PUBLIC_KEY = mockPublicKey;

      const response = await request(app)
        .get('/api/v1/student-records/public-key')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.public_key).toBe(mockPublicKey);
      expect(response.body.algorithm).toBe('RSA-SHA256');

      delete process.env.PUBLIC_KEY;
    });

    it('should generate test public key if not in environment', async () => {
      delete process.env.PUBLIC_KEY;
      studentRecordPortabilityService.generateTestPublicKey.mockReturnValue('test-public-key');

      const response = await request(app)
        .get('/api/v1/student-records/public-key')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.public_key).toBe('test-public-key');
    });
  });
});
