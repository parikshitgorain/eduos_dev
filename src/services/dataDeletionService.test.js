const dataDeletionService = require('./dataDeletionService');
const pool = require('../config/database');

// Mock the database
jest.mock('../config/database');

describe('Data Deletion Service', () => {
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
  
  describe('scheduleDeletion', () => {
    it('should schedule data deletion for 72 hours from now', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      const metadata = { reason: 'User requested' };
      
      const mockJob = {
        job_id: 'job-123',
        user_id: userId,
        purpose,
        status: 'pending',
        scheduled_for: new Date(Date.now() + 72 * 60 * 60 * 1000),
        tenant_id: tenantId
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockJob] }) // INSERT
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.scheduleDeletion(
        userId, purpose, tenantId, metadata
      );
      
      expect(result).toEqual(mockJob);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should rollback on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockRejectedValueOnce(new Error('Database error')); // INSERT fails
      
      await expect(
        dataDeletionService.scheduleDeletion('user-123', 'marketing', 'tenant-123')
      ).rejects.toThrow('Database error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getPendingDeletions', () => {
    it('should get pending deletions for a tenant', async () => {
      const tenantId = 'tenant-123';
      const mockJobs = [
        { job_id: 'job-1', status: 'pending', scheduled_for: new Date() },
        { job_id: 'job-2', status: 'pending', scheduled_for: new Date() }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: mockJobs }); // SELECT
      
      const result = await dataDeletionService.getPendingDeletions(tenantId);
      
      expect(result).toEqual(mockJobs);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should get pending deletions for all tenants when tenantId is null', async () => {
      const mockJobs = [
        { job_id: 'job-1', status: 'pending' },
        { job_id: 'job-2', status: 'pending' }
      ];
      
      mockClient.query.mockResolvedValueOnce({ rows: mockJobs });
      
      const result = await dataDeletionService.getPendingDeletions(null);
      
      expect(result).toEqual(mockJobs);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('processDeletion', () => {
    it('should process a data_processing deletion job', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        user_id: 'user-123',
        purpose: 'data_processing',
        status: 'pending'
      };
      
      const mockCompletedJob = {
        ...mockJob,
        status: 'completed',
        completed_at: new Date()
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [mockJob] }) // SELECT job
        .mockResolvedValueOnce({ rowCount: 5 }) // DELETE student_field_values
        .mockResolvedValueOnce({ rows: [mockCompletedJob] }) // UPDATE to completed
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.processDeletion(jobId, tenantId);
      
      expect(result).toEqual(mockCompletedJob);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should process a marketing deletion job', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        user_id: 'user-123',
        purpose: 'marketing',
        status: 'pending'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [mockJob] }) // SELECT job
        .mockResolvedValueOnce({ rowCount: 3 }) // DELETE marketing_preferences
        .mockResolvedValueOnce({ rows: [mockJob] }) // UPDATE to completed
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.processDeletion(jobId, tenantId);
      
      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
    
    it('should process an analytics deletion job (anonymization)', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        user_id: 'user-123',
        purpose: 'analytics',
        status: 'pending'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [mockJob] }) // SELECT job
        .mockResolvedValueOnce({ rowCount: 10 }) // UPDATE analytics_events
        .mockResolvedValueOnce({ rows: [mockJob] }) // UPDATE to completed
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.processDeletion(jobId, tenantId);
      
      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
    
    it('should handle unknown purpose gracefully', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        user_id: 'user-123',
        purpose: 'unknown_purpose',
        status: 'pending'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [mockJob] }) // SELECT job
        .mockResolvedValueOnce({ rows: [mockJob] }) // UPDATE to completed
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.processDeletion(jobId, tenantId);
      
      expect(result).toBeDefined();
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
    
    it('should throw error if job not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [] }); // SELECT job - not found
      
      await expect(
        dataDeletionService.processDeletion('job-123', 'tenant-123')
      ).rejects.toThrow('Deletion job not found');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
    
    it('should mark job as failed on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // UPDATE to processing
        .mockResolvedValueOnce({ rows: [{ job_id: 'job-123', purpose: 'data_processing' }] }) // SELECT job
        .mockRejectedValueOnce(new Error('Deletion failed')); // DELETE fails
      
      mockClient.query.mockResolvedValueOnce({}); // UPDATE to failed
      
      await expect(
        dataDeletionService.processDeletion('job-123', 'tenant-123')
      ).rejects.toThrow('Deletion failed');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });
  
  describe('getDeletionStatus', () => {
    it('should get deletion job status', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        status: 'pending',
        scheduled_for: new Date()
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockJob] }); // SELECT
      
      const result = await dataDeletionService.getDeletionStatus(jobId, tenantId);
      
      expect(result).toEqual(mockJob);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return null if job not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT - not found
      
      const result = await dataDeletionService.getDeletionStatus('job-123', 'tenant-123');
      
      expect(result).toBeNull();
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getUserDeletions', () => {
    it('should get all deletion jobs for a user', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      
      const mockJobs = [
        { job_id: 'job-1', user_id: userId, status: 'completed' },
        { job_id: 'job-2', user_id: userId, status: 'pending' }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: mockJobs }); // SELECT
      
      const result = await dataDeletionService.getUserDeletions(userId, tenantId);
      
      expect(result).toEqual(mockJobs);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('cancelDeletion', () => {
    it('should cancel a pending deletion job', async () => {
      const jobId = 'job-123';
      const tenantId = 'tenant-123';
      
      const mockJob = {
        job_id: jobId,
        status: 'cancelled',
        completed_at: new Date()
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockJob], rowCount: 1 }) // UPDATE
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await dataDeletionService.cancelDeletion(jobId, tenantId);
      
      expect(result).toEqual(mockJob);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if job cannot be cancelled', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }); // UPDATE - no rows affected
      
      await expect(
        dataDeletionService.cancelDeletion('job-123', 'tenant-123')
      ).rejects.toThrow('Deletion job not found or cannot be cancelled');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('DELETION_STATUS constants', () => {
    it('should export deletion status constants', () => {
      expect(dataDeletionService.DELETION_STATUS).toEqual({
        PENDING: 'pending',
        PROCESSING: 'processing',
        COMPLETED: 'completed',
        FAILED: 'failed'
      });
    });
  });
});
