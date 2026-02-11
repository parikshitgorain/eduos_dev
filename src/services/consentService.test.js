const consentService = require('./consentService');
const pool = require('../config/database');

// Mock the database pool
jest.mock('../config/database', () => ({
  connect: jest.fn()
}));

describe('Consent Service', () => {
  let mockClient;
  
  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup mock client
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect.mockResolvedValue(mockClient);
  });
  
  describe('CONSENT_PURPOSES', () => {
    it('should have all required consent purposes', () => {
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('DATA_PROCESSING');
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('MARKETING');
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('ANALYTICS');
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('THIRD_PARTY_SHARING');
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('PROFILING');
      expect(consentService.CONSENT_PURPOSES).toHaveProperty('AUTOMATED_DECISION_MAKING');
    });
  });
  
  describe('CONSENT_STATUS', () => {
    it('should have all required consent statuses', () => {
      expect(consentService.CONSENT_STATUS).toHaveProperty('GRANTED');
      expect(consentService.CONSENT_STATUS).toHaveProperty('DENIED');
      expect(consentService.CONSENT_STATUS).toHaveProperty('WITHDRAWN');
      expect(consentService.CONSENT_STATUS).toHaveProperty('EXPIRED');
    });
  });
  
  describe('recordConsent', () => {
    it('should record granted consent successfully', async () => {
      const mockConsent = {
        consent_id: 'consent-123',
        user_id: 'user-123',
        purpose: 'data_processing',
        status: 'granted',
        version: '1.0',
        granted_at: new Date(),
        tenant_id: 'tenant-123'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }) // INSERT
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await consentService.recordConsent(
        'user-123',
        'data_processing',
        true,
        'tenant-123',
        '1.0',
        {}
      );
      
      expect(result).toEqual(mockConsent);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should record denied consent successfully', async () => {
      const mockConsent = {
        consent_id: 'consent-123',
        user_id: 'user-123',
        purpose: 'marketing',
        status: 'denied',
        version: '1.0',
        granted_at: new Date(),
        tenant_id: 'tenant-123'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }) // INSERT
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await consentService.recordConsent(
        'user-123',
        'marketing',
        false,
        'tenant-123'
      );
      
      expect(result.status).toBe('denied');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should rollback on error', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockRejectedValueOnce(new Error('Database error')) // INSERT fails
        .mockResolvedValueOnce({}); // ROLLBACK
      
      await expect(
        consentService.recordConsent('user-123', 'analytics', true, 'tenant-123')
      ).rejects.toThrow('Database error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getConsent', () => {
    it('should get current consent for user and purpose', async () => {
      const mockConsent = {
        consent_id: 'consent-123',
        user_id: 'user-123',
        purpose: 'data_processing',
        status: 'granted',
        granted_at: new Date()
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }); // SELECT
      
      const result = await consentService.getConsent(
        'user-123',
        'data_processing',
        'tenant-123'
      );
      
      expect(result).toEqual(mockConsent);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return null if no consent found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT
      
      const result = await consentService.getConsent(
        'user-123',
        'marketing',
        'tenant-123'
      );
      
      expect(result).toBeNull();
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getUserConsents', () => {
    it('should get all current consents for a user', async () => {
      const mockConsents = [
        { purpose: 'data_processing', status: 'granted' },
        { purpose: 'marketing', status: 'denied' },
        { purpose: 'analytics', status: 'granted' }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: mockConsents }); // SELECT
      
      const result = await consentService.getUserConsents('user-123', 'tenant-123');
      
      expect(result).toEqual(mockConsents);
      expect(result).toHaveLength(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return empty array if no consents found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT
      
      const result = await consentService.getUserConsents('user-123', 'tenant-123');
      
      expect(result).toEqual([]);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getConsentHistory', () => {
    it('should get consent history for user and purpose', async () => {
      const mockHistory = [
        { status: 'granted', granted_at: new Date('2026-02-11') },
        { status: 'withdrawn', granted_at: new Date('2026-01-15') },
        { status: 'granted', granted_at: new Date('2026-01-01') }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: mockHistory }); // SELECT
      
      const result = await consentService.getConsentHistory(
        'user-123',
        'marketing',
        'tenant-123'
      );
      
      expect(result).toEqual(mockHistory);
      expect(result).toHaveLength(3);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('withdrawConsent', () => {
    it('should withdraw consent successfully', async () => {
      const currentConsent = {
        consent_id: 'consent-123',
        status: 'granted',
        version: '1.0',
        granted_at: new Date('2026-01-01')
      };
      
      const withdrawalRecord = {
        consent_id: 'consent-456',
        status: 'withdrawn',
        withdrawn_at: new Date()
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // set_config (for getConsent)
        .mockResolvedValueOnce({ rows: [currentConsent] }) // SELECT (getConsent)
        .mockResolvedValueOnce({ rows: [withdrawalRecord] }) // INSERT withdrawal
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }) // SELECT deletion job
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await consentService.withdrawConsent(
        'user-123',
        'marketing',
        'tenant-123',
        { reason: 'User request' }
      );
      
      expect(result.status).toBe('withdrawn');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if no consent found to withdraw', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // set_config (for getConsent)
        .mockResolvedValueOnce({ rows: [] }) // SELECT (getConsent) - no consent
        .mockResolvedValueOnce({}); // ROLLBACK
      
      await expect(
        consentService.withdrawConsent('user-123', 'marketing', 'tenant-123')
      ).rejects.toThrow('No consent found to withdraw');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if consent already withdrawn', async () => {
      const currentConsent = {
        consent_id: 'consent-123',
        status: 'withdrawn',
        version: '1.0'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({}) // set_config (for getConsent)
        .mockResolvedValueOnce({ rows: [currentConsent] }) // SELECT (getConsent)
        .mockResolvedValueOnce({}); // ROLLBACK
      
      await expect(
        consentService.withdrawConsent('user-123', 'marketing', 'tenant-123')
      ).rejects.toThrow('Consent already withdrawn');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('hasConsent', () => {
    it('should return true if user has granted consent', async () => {
      const mockConsent = {
        status: 'granted'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }); // SELECT
      
      const result = await consentService.hasConsent(
        'user-123',
        'analytics',
        'tenant-123'
      );
      
      expect(result).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return false if consent is denied', async () => {
      const mockConsent = {
        status: 'denied'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }); // SELECT
      
      const result = await consentService.hasConsent(
        'user-123',
        'marketing',
        'tenant-123'
      );
      
      expect(result).toBe(false);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return false if consent is withdrawn', async () => {
      const mockConsent = {
        status: 'withdrawn'
      };
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockConsent] }); // SELECT
      
      const result = await consentService.hasConsent(
        'user-123',
        'profiling',
        'tenant-123'
      );
      
      expect(result).toBe(false);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return false if no consent found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT
      
      const result = await consentService.hasConsent(
        'user-123',
        'third_party_sharing',
        'tenant-123'
      );
      
      expect(result).toBe(false);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('recordBulkConsents', () => {
    it('should record multiple consents successfully', async () => {
      const consents = [
        { purpose: 'data_processing', granted: true },
        { purpose: 'marketing', granted: false },
        { purpose: 'analytics', granted: true }
      ];
      
      const mockResults = consents.map((c, i) => ({
        consent_id: `consent-${i}`,
        purpose: c.purpose,
        status: c.granted ? 'granted' : 'denied'
      }));
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [mockResults[0]] }) // INSERT 1
        .mockResolvedValueOnce({ rows: [mockResults[1]] }) // INSERT 2
        .mockResolvedValueOnce({ rows: [mockResults[2]] }) // INSERT 3
        .mockResolvedValueOnce({}); // COMMIT
      
      const result = await consentService.recordBulkConsents(
        'user-123',
        consents,
        'tenant-123',
        '1.0'
      );
      
      expect(result).toHaveLength(3);
      expect(result[0].status).toBe('granted');
      expect(result[1].status).toBe('denied');
      expect(result[2].status).toBe('granted');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should rollback all consents on error', async () => {
      const consents = [
        { purpose: 'data_processing', granted: true },
        { purpose: 'marketing', granted: false }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [{}] }) // INSERT 1 succeeds
        .mockRejectedValueOnce(new Error('Database error')) // INSERT 2 fails
        .mockResolvedValueOnce({}); // ROLLBACK
      
      await expect(
        consentService.recordBulkConsents('user-123', consents, 'tenant-123')
      ).rejects.toThrow('Database error');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getConsentStatistics', () => {
    it('should get consent statistics for tenant', async () => {
      const mockStats = [
        {
          purpose: 'data_processing',
          granted_count: '100',
          denied_count: '10',
          withdrawn_count: '5',
          total_users: '115'
        },
        {
          purpose: 'marketing',
          granted_count: '50',
          denied_count: '60',
          withdrawn_count: '5',
          total_users: '115'
        }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: mockStats }); // SELECT
      
      const result = await consentService.getConsentStatistics('tenant-123');
      
      expect(result).toEqual(mockStats);
      expect(result).toHaveLength(2);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return empty array if no statistics found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT
      
      const result = await consentService.getConsentStatistics('tenant-123');
      
      expect(result).toEqual([]);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});
