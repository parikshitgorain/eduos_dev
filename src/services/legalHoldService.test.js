const legalHoldService = require('./legalHoldService');
const pool = require('../config/database');
const auditService = require('./auditService');

jest.mock('../config/database');
jest.mock('./auditService');

describe('Legal Hold Service', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn(() => Promise.resolve(mockClient));
    auditService.createAuditLog = jest.fn(() => Promise.resolve({}));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createLegalHold', () => {
    it('should create a legal hold successfully', async () => {
      const holdData = {
        tenantId: 'tenant-123',
        caseId: 'case-2026-001',
        caseDescription: 'Investigation into enrollment fraud',
        scopeEntityTypes: ['students', 'enrollments'],
        scopeDateStart: '2025-01-01',
        scopeDateEnd: '2025-12-31',
        scopeUserIds: null,
        appliedBy: 'user-123'
      };

      const mockHold = {
        hold_id: 'hold-123',
        tenant_id: 'tenant-123',
        case_id: 'case-2026-001',
        status: 'active'
      };

      const mockAffectedCounts = {
        students: 100,
        enrollments: 150,
        payments: 0,
        attendance: 0,
        total: 250
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [mockHold] }) // INSERT hold
        .mockResolvedValueOnce({ rows: [{ affected: mockAffectedCounts }] }) // apply_legal_hold
        .mockResolvedValueOnce({}); // COMMIT

      const result = await legalHoldService.createLegalHold(holdData);

      expect(result).toEqual({
        ...mockHold,
        affected_counts: mockAffectedCounts
      });
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if required fields are missing', async () => {
      const invalidData = {
        tenantId: 'tenant-123',
        caseId: 'case-2026-001'
        // Missing scopeEntityTypes and appliedBy
      };

      await expect(legalHoldService.createLegalHold(invalidData))
        .rejects.toThrow('Missing required fields');
    });

    it('should rollback on error', async () => {
      const holdData = {
        tenantId: 'tenant-123',
        caseId: 'case-2026-001',
        caseDescription: 'Test',
        scopeEntityTypes: ['students'],
        appliedBy: 'user-123'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant
        .mockRejectedValueOnce(new Error('Database error')); // INSERT fails

      await expect(legalHoldService.createLegalHold(holdData))
        .rejects.toThrow('Database error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('getLegalHolds', () => {
    it('should get all legal holds for a tenant', async () => {
      const mockHolds = [
        { hold_id: 'hold-1', case_id: 'case-001', status: 'active' },
        { hold_id: 'hold-2', case_id: 'case-002', status: 'released' }
      ];

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: mockHolds }); // SELECT

      const result = await legalHoldService.getLegalHolds('tenant-123');

      expect(result).toEqual(mockHolds);
      expect(mockClient.query).toHaveBeenCalledWith(
        'SET app.current_tenant = $1',
        ['tenant-123']
      );
    });

    it('should filter by status', async () => {
      const mockHolds = [
        { hold_id: 'hold-1', case_id: 'case-001', status: 'active' }
      ];

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: mockHolds }); // SELECT with filter

      const result = await legalHoldService.getLegalHolds('tenant-123', { status: 'active' });

      expect(result).toEqual(mockHolds);
    });
  });

  describe('getLegalHoldById', () => {
    it('should get a specific legal hold', async () => {
      const mockHold = {
        hold_id: 'hold-123',
        case_id: 'case-001',
        status: 'active'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [mockHold] }); // SELECT

      const result = await legalHoldService.getLegalHoldById('tenant-123', 'hold-123');

      expect(result).toEqual(mockHold);
    });

    it('should throw error if hold not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [] }); // SELECT returns empty

      await expect(legalHoldService.getLegalHoldById('tenant-123', 'hold-999'))
        .rejects.toThrow('Legal hold not found');
    });
  });

  describe('releaseLegalHold', () => {
    it('should release a legal hold successfully', async () => {
      const mockHold = {
        hold_id: 'hold-123',
        case_id: 'case-2026-001',
        status: 'active'
      };

      const mockAffectedCounts = {
        students: 100,
        enrollments: 150,
        payments: 0,
        attendance: 0,
        total: 250
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [mockHold] }) // Check hold exists
        .mockResolvedValueOnce({ rows: [{ affected: mockAffectedCounts }] }) // release_legal_hold
        .mockResolvedValueOnce({}); // COMMIT

      const result = await legalHoldService.releaseLegalHold(
        'tenant-123',
        'case-2026-001',
        'user-123',
        'Case resolved'
      );

      expect(result.status).toBe('released');
      expect(result.affected_counts).toEqual(mockAffectedCounts);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if no active hold found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [] }); // Check hold - not found

      await expect(legalHoldService.releaseLegalHold(
        'tenant-123',
        'case-999',
        'user-123',
        'Test'
      )).rejects.toThrow('No active legal hold found');
    });
  });

  describe('checkLegalHoldStatus', () => {
    it('should return true if entity has active hold', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ has_hold: true }]
      });

      const result = await legalHoldService.checkLegalHoldStatus('student', 'student-123');

      expect(result).toBe(true);
    });

    it('should return false if entity has no active hold', async () => {
      mockClient.query.mockResolvedValueOnce({
        rows: [{ has_hold: false }]
      });

      const result = await legalHoldService.checkLegalHoldStatus('student', 'student-123');

      expect(result).toBe(false);
    });

    it('should throw error if required fields missing', async () => {
      await expect(legalHoldService.checkLegalHoldStatus(null, 'student-123'))
        .rejects.toThrow('Missing required fields');
    });
  });

  describe('getAffectedRecordsCount', () => {
    it('should calculate affected records count', async () => {
      const holdData = {
        tenantId: 'tenant-123',
        scopeEntityTypes: ['students', 'enrollments'],
        scopeDateStart: '2025-01-01',
        scopeDateEnd: '2025-12-31',
        scopeUserIds: null
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [{ count: '100' }] }) // students count
        .mockResolvedValueOnce({ rows: [{ count: '150' }] }); // enrollments count

      const result = await legalHoldService.getAffectedRecordsCount(holdData);

      expect(result).toEqual({
        students: 100,
        enrollments: 150,
        total: 250
      });
    });

    it('should handle user-specific scope', async () => {
      const holdData = {
        tenantId: 'tenant-123',
        scopeEntityTypes: ['students'],
        scopeUserIds: ['user-1', 'user-2']
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant
        .mockResolvedValueOnce({ rows: [{ count: '2' }] }); // students count

      const result = await legalHoldService.getAffectedRecordsCount(holdData);

      expect(result.students).toBe(2);
      expect(result.total).toBe(2);
    });
  });
});
