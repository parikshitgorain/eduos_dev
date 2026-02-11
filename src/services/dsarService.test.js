const dsarService = require('./dsarService');
const pool = require('../config/database');

// Mock database
jest.mock('../config/database');

describe('DSAR Service', () => {
  let mockClient;
  
  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect = jest.fn().mockResolvedValue(mockClient);
    pool.query = jest.fn();
  });
  
  afterEach(() => {
    jest.clearAllMocks();
  });
  
  describe('createDSARRequest', () => {
    it('should create a new DSAR request', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        requested_by: 'user-123',
        status: 'pending',
        expires_at: new Date(),
        tenant_id: 'tenant-123'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockRequest] }) // INSERT
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dsarService.createDSARRequest(
        'user-123',
        'user-123',
        'tenant-123',
        { reason: 'GDPR request' }
      );
      
      expect(result).toEqual(mockRequest);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should rollback on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockRejectedValueOnce(new Error('Database error'));
      
      await expect(
        dsarService.createDSARRequest('user-123', 'user-123', 'tenant-123')
      ).rejects.toThrow('Database error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('processDSARRequest', () => {
    it('should process a DSAR request and generate export', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        tenant_id: 'tenant-123'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockRequest] }) // SELECT request
        .mockResolvedValueOnce({}) // UPDATE status to processing
        .mockResolvedValueOnce({ rows: [{ student_id: 'user-123' }] }) // profile
        .mockResolvedValueOnce({ rows: [] }) // enrollments
        .mockResolvedValueOnce({ rows: [] }) // attendance
        .mockResolvedValueOnce({ rows: [] }) // grades
        .mockResolvedValueOnce({ rows: [] }) // payments
        .mockResolvedValueOnce({ rows: [] }) // consents
        .mockResolvedValueOnce({ rows: [] }) // audit_logs
        .mockResolvedValueOnce({}) // INSERT export
        .mockResolvedValueOnce({}) // UPDATE request to completed
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dsarService.processDSARRequest('request-123', 'tenant-123');
      
      expect(result).toHaveProperty('export_id');
      expect(result).toHaveProperty('download_token');
      expect(result).toHaveProperty('download_url');
      expect(result).toHaveProperty('expires_at');
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
    
    it('should throw error if request not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [] }); // SELECT request (not found)
      
      await expect(
        dsarService.processDSARRequest('invalid-id', 'tenant-123')
      ).rejects.toThrow('DSAR request not found or already processed');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
    
    it('should mark request as failed on error', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        tenant_id: 'tenant-123'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [mockRequest] }) // SELECT request
        .mockResolvedValueOnce({}) // UPDATE status to processing
        .mockRejectedValueOnce(new Error('Collection error')) // profile query fails
        .mockResolvedValueOnce({}); // UPDATE to failed
      
      await expect(
        dsarService.processDSARRequest('request-123', 'tenant-123')
      ).rejects.toThrow('Collection error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });
  
  describe('getDSARRequest', () => {
    it('should get DSAR request by ID', async () => {
      const mockRequest = {
        request_id: 'request-123',
        user_id: 'user-123',
        status: 'pending'
      };
      
      pool.query.mockResolvedValue({ rows: [mockRequest] });
      
      const result = await dsarService.getDSARRequest('request-123', 'tenant-123');
      
      expect(result).toEqual(mockRequest);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT * FROM dsar_requests'),
        ['request-123', 'tenant-123']
      );
    });
    
    it('should throw error if request not found', async () => {
      pool.query.mockResolvedValue({ rows: [] });
      
      await expect(
        dsarService.getDSARRequest('invalid-id', 'tenant-123')
      ).rejects.toThrow('DSAR request not found');
    });
  });
  
  describe('getUserDSARRequests', () => {
    it('should get all DSAR requests for a user', async () => {
      const mockRequests = [
        { request_id: 'req-1', user_id: 'user-123', status: 'completed' },
        { request_id: 'req-2', user_id: 'user-123', status: 'pending' }
      ];
      
      pool.query.mockResolvedValue({ rows: mockRequests });
      
      const result = await dsarService.getUserDSARRequests('user-123', 'tenant-123');
      
      expect(result).toEqual(mockRequests);
      expect(result).toHaveLength(2);
    });
    
    it('should return empty array if no requests found', async () => {
      pool.query.mockResolvedValue({ rows: [] });
      
      const result = await dsarService.getUserDSARRequests('user-123', 'tenant-123');
      
      expect(result).toEqual([]);
    });
  });
  
  describe('getExportByToken', () => {
    it('should get export data by token', async () => {
      const mockExport = {
        export_id: 'export-123',
        download_token: 'token-123',
        data: { user_id: 'user-123' }
      };
      
      pool.query
        .mockResolvedValueOnce({ rows: [mockExport] }) // SELECT
        .mockResolvedValueOnce({}); // UPDATE last_downloaded_at
      
      const result = await dsarService.getExportByToken('export-123', 'token-123', 'tenant-123');
      
      expect(result).toEqual(mockExport);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE dsar_exports'),
        ['export-123']
      );
    });
    
    it('should throw error if export not found or expired', async () => {
      pool.query.mockResolvedValue({ rows: [] });
      
      await expect(
        dsarService.getExportByToken('invalid-id', 'invalid-token', 'tenant-123')
      ).rejects.toThrow('Export not found or expired');
    });
  });
  
  describe('getPendingRequests', () => {
    it('should get all pending requests', async () => {
      const mockRequests = [
        { request_id: 'req-1', status: 'pending' },
        { request_id: 'req-2', status: 'pending' }
      ];
      
      pool.query.mockResolvedValue({ rows: mockRequests });
      
      const result = await dsarService.getPendingRequests();
      
      expect(result).toEqual(mockRequests);
      expect(result).toHaveLength(2);
    });
    
    it('should filter by tenant if provided', async () => {
      const mockRequests = [
        { request_id: 'req-1', status: 'pending', tenant_id: 'tenant-123' }
      ];
      
      pool.query.mockResolvedValue({ rows: mockRequests });
      
      const result = await dsarService.getPendingRequests('tenant-123');
      
      expect(result).toEqual(mockRequests);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id = $1'),
        ['tenant-123']
      );
    });
  });
});
