const request = require('supertest');
const express = require('express');
const legalHoldRouter = require('./legalHold');
const legalHoldService = require('../services/legalHoldService');

jest.mock('../services/legalHoldService');

const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.user = {
    userId: 'user-123',
    tenantId: 'tenant-123',
    roles: ['SuperAdmin']
  };
  next();
});
app.use('/api/v1/legal-holds', legalHoldRouter);

describe('Legal Hold Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/legal-holds', () => {
    it('should create a legal hold', async () => {
      const holdData = {
        caseId: 'case-2026-001',
        caseDescription: 'Investigation',
        scopeEntityTypes: ['students'],
        scopeDateStart: '2025-01-01',
        scopeDateEnd: '2025-12-31'
      };

      const mockHold = {
        hold_id: 'hold-123',
        case_id: 'case-2026-001',
        status: 'active',
        affected_counts: { students: 100, total: 100 }
      };

      legalHoldService.createLegalHold.mockResolvedValue(mockHold);

      const response = await request(app)
        .post('/api/v1/legal-holds')
        .send(holdData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHold);
      expect(legalHoldService.createLegalHold).toHaveBeenCalledWith({
        tenantId: 'tenant-123',
        appliedBy: 'user-123',
        ...holdData
      });
    });

    it('should return 400 on error', async () => {
      legalHoldService.createLegalHold.mockRejectedValue(
        new Error('Missing required fields')
      );

      const response = await request(app)
        .post('/api/v1/legal-holds')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/v1/legal-holds', () => {
    it('should get all legal holds', async () => {
      const mockHolds = [
        { hold_id: 'hold-1', case_id: 'case-001', status: 'active' },
        { hold_id: 'hold-2', case_id: 'case-002', status: 'released' }
      ];

      legalHoldService.getLegalHolds.mockResolvedValue(mockHolds);

      const response = await request(app)
        .get('/api/v1/legal-holds');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHolds);
      expect(response.body.count).toBe(2);
    });

    it('should filter by status', async () => {
      const mockHolds = [
        { hold_id: 'hold-1', case_id: 'case-001', status: 'active' }
      ];

      legalHoldService.getLegalHolds.mockResolvedValue(mockHolds);

      const response = await request(app)
        .get('/api/v1/legal-holds?status=active');

      expect(response.status).toBe(200);
      expect(legalHoldService.getLegalHolds).toHaveBeenCalledWith(
        'tenant-123',
        { status: 'active', caseId: undefined }
      );
    });
  });

  describe('GET /api/v1/legal-holds/:holdId', () => {
    it('should get a specific legal hold', async () => {
      const mockHold = {
        hold_id: 'hold-123',
        case_id: 'case-001',
        status: 'active'
      };

      legalHoldService.getLegalHoldById.mockResolvedValue(mockHold);

      const response = await request(app)
        .get('/api/v1/legal-holds/hold-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockHold);
    });

    it('should return 404 if hold not found', async () => {
      legalHoldService.getLegalHoldById.mockRejectedValue(
        new Error('Legal hold not found')
      );

      const response = await request(app)
        .get('/api/v1/legal-holds/hold-999');

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/legal-holds/:caseId/release', () => {
    it('should release a legal hold', async () => {
      const mockResult = {
        case_id: 'case-2026-001',
        status: 'released',
        affected_counts: { students: 100, total: 100 }
      };

      legalHoldService.releaseLegalHold.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/legal-holds/case-2026-001/release')
        .send({ releaseReason: 'Case resolved' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
      expect(legalHoldService.releaseLegalHold).toHaveBeenCalledWith(
        'tenant-123',
        'case-2026-001',
        'user-123',
        'Case resolved'
      );
    });

    it('should return 400 if release reason missing', async () => {
      const response = await request(app)
        .post('/api/v1/legal-holds/case-2026-001/release')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Release reason is required');
    });
  });

  describe('GET /api/v1/legal-holds/check/:entityType/:entityId', () => {
    it('should check legal hold status', async () => {
      legalHoldService.checkLegalHoldStatus.mockResolvedValue(true);

      const response = await request(app)
        .get('/api/v1/legal-holds/check/student/student-123');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.has_active_hold).toBe(true);
    });

    it('should return false if no hold', async () => {
      legalHoldService.checkLegalHoldStatus.mockResolvedValue(false);

      const response = await request(app)
        .get('/api/v1/legal-holds/check/student/student-123');

      expect(response.status).toBe(200);
      expect(response.body.data.has_active_hold).toBe(false);
    });
  });

  describe('POST /api/v1/legal-holds/impact-assessment', () => {
    it('should calculate impact assessment', async () => {
      const mockCounts = {
        students: 100,
        enrollments: 150,
        total: 250
      };

      legalHoldService.getAffectedRecordsCount.mockResolvedValue(mockCounts);

      const response = await request(app)
        .post('/api/v1/legal-holds/impact-assessment')
        .send({
          scopeEntityTypes: ['students', 'enrollments'],
          scopeDateStart: '2025-01-01',
          scopeDateEnd: '2025-12-31'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockCounts);
    });

    it('should handle errors', async () => {
      legalHoldService.getAffectedRecordsCount.mockRejectedValue(
        new Error('Database error')
      );

      const response = await request(app)
        .post('/api/v1/legal-holds/impact-assessment')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
    });
  });
});
