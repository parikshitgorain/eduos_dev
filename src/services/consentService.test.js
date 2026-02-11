/**
 * Consent Service Tests
 * 
 * Task: 5.9.1 - Build granular consent management
 */

const consentService = require('./consentService');
const pool = require('../config/database');

// Mock database
jest.mock('../config/database');

describe('ConsentService', () => {
  let mockClient;
  
  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    
    pool.connect = jest.fn(() => Promise.resolve(mockClient));
    pool.query = jest.fn();
  });
  
  afterEach(() => {
    jest.clearAllMocks();
  });
  
  describe('recordConsent', () => {
    it('should record consent successfully', async () => {
      const mockConsent = {
        id: 'consent-123',
        user_id: 'user-123',
        tenant_id: 'tenant-123',
        consent_type: 'marketing',
        purpose: 'email_marketing',
        granted: true,
        version: 1,
        created_at: new Date()
      };
      
      mockClient.query
        .mockReturnValueOnce(Promise.resolve({ rows: [] })) // BEGIN
        .mockReturnValueOnce(Promise.resolve({ rows: [{ next_version: 1 }] })) // Get version
        .mockReturnValueOnce(Promise.resolve({ rows: [mockConsent] })) // INSERT
        .mockReturnValueOnce(Promise.resolve({ rows: [] })); // COMMIT
      
      const result = await consentService.recordConsent(
        'user-123',
        'tenant-123',
        'marketing',
        'email_marketing',
        true,
        { ipAddress: '192.168.1.1' }
      );
      
      expect(result).toEqual(mockConsent);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });
    
    it('should reject invalid consent type', async () => {
      mockClient.query.mockReturnValueOnce(Promise.resolve({ rows: [] })); // BEGIN
      
      await expect(
        consentService.recordConsent(
          'user-123',
          'tenant-123',
          'invalid_type',
          'email_marketing',
          true
        )
      ).rejects.toThrow('Invalid consent type');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
    
    it('should reject invalid consent purpose', async () => {
      mockClient.query.mockReturnValueOnce(Promise.resolve({ rows: [] })); // BEGIN
      
      await expect(
        consentService.recordConsent(
          'user-123',
          'tenant-123',
          'marketing',
          'invalid_purpose',
          true
        )
      ).rejects.toThrow('Invalid consent purpose');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });
  
  describe('getConsentStatus', () => {
    it('should get current consent status for all types', async () => {
      const mockConsents = [
        {
          consent_type: 'marketing',
          purpose: 'email_marketing',
          granted: true,
          version: 2
        }
      ];
      
      pool.query.mockReturnValueOnce(Promise.resolve({ rows: mockConsents }));
      
      const result = await consentService.getConsentStatus('user-123', 'tenant-123');
      
      expect(result).toEqual(mockConsents);
    });
  });
  
  describe('hasConsent', () => {
    it('should return true when consent is granted', async () => {
      pool.query.mockReturnValueOnce(Promise.resolve({
        rows: [{ granted: true }]
      }));
      
      const result = await consentService.hasConsent(
        'user-123',
        'tenant-123',
        'marketing',
        'email_marketing'
      );
      
      expect(result).toBe(true);
    });
    
    it('should return false when no consent record exists', async () => {
      pool.query.mockReturnValueOnce(Promise.resolve({ rows: [] }));
      
      const result = await consentService.hasConsent(
        'user-123',
        'tenant-123',
        'marketing',
        'email_marketing'
      );
      
      expect(result).toBe(false);
    });
  });
  
  describe('getConsentSummary', () => {
    it('should group consents by type', async () => {
      const mockConsents = [
        {
          consent_type: 'marketing',
          purpose: 'email_marketing',
          granted: true,
          version: 1,
          created_at: new Date()
        },
        {
          consent_type: 'analytics',
          purpose: 'usage_analytics',
          granted: true,
          version: 1,
          created_at: new Date()
        }
      ];
      
      pool.query.mockReturnValueOnce(Promise.resolve({ rows: mockConsents }));
      
      const result = await consentService.getConsentSummary('user-123', 'tenant-123');
      
      expect(result).toHaveProperty('marketing');
      expect(result).toHaveProperty('analytics');
    });
  });
  
  describe('exportConsentData', () => {
    it('should export all consent data for a user', async () => {
      const mockConsents = [
        { id: '1', consent_type: 'marketing', granted: true }
      ];
      
      pool.query.mockReturnValueOnce(Promise.resolve({ rows: mockConsents }));
      
      const result = await consentService.exportConsentData('user-123', 'tenant-123');
      
      expect(result).toHaveProperty('userId', 'user-123');
      expect(result).toHaveProperty('tenantId', 'tenant-123');
      expect(result).toHaveProperty('exportDate');
      expect(result).toHaveProperty('consents');
      expect(result.consents).toEqual(mockConsents);
    });
  });
});
