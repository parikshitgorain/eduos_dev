const request = require('supertest');
const express = require('express');
const consentRoutes = require('./consents');
const consentService = require('../services/consentService');

// Mock the consent service
jest.mock('../services/consentService');

const app = express();
app.use(express.json());

// Mock tenant middleware
app.use((req, res, next) => {
  req.tenantId = 'tenant-123';
  next();
});

app.use('/api/v1/consents', consentRoutes);

describe('Consent Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  describe('POST /api/v1/consents', () => {
    it('should record consent successfully', async () => {
      const mockConsent = {
        consent_id: 'consent-123',
        user_id: 'user-123',
        purpose: 'data_processing',
        status: 'granted',
        version: '1.0'
      };
      
      consentService.recordConsent.mockResolvedValue(mockConsent);
      
      const response = await request(app)
        .post('/api/v1/consents')
        .send({
          userId: 'user-123',
          purpose: 'data_processing',
          granted: true,
          version: '1.0'
        });
      
      expect(response.status).toBe(201);
      expect(response.body.message).toBe('Consent recorded successfully');
      expect(response.body.consent).toEqual(mockConsent);
      expect(consentService.recordConsent).toHaveBeenCalledWith(
        'user-123',
        'data_processing',
        true,
        'tenant-123',
        '1.0',
        {}
      );
    });
    
    it('should return 400 if required fields are missing', async () => {
      const response = await request(app)
        .post('/api/v1/consents')
        .send({
          userId: 'user-123'
          // missing purpose and granted
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });
    
    it('should return 400 if purpose is invalid', async () => {
      const response = await request(app)
        .post('/api/v1/consents')
        .send({
          userId: 'user-123',
          purpose: 'invalid_purpose',
          granted: true
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
    
    it('should handle service errors', async () => {
      consentService.recordConsent.mockRejectedValue(new Error('Database error'));
      
      const response = await request(app)
        .post('/api/v1/consents')
        .send({
          userId: 'user-123',
          purpose: 'marketing',
          granted: false
        });
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to record consent');
    });
  });
  
  describe('POST /api/v1/consents/bulk', () => {
    it('should record bulk consents successfully', async () => {
      const mockConsents = [
        { consent_id: 'consent-1', purpose: 'data_processing', status: 'granted' },
        { consent_id: 'consent-2', purpose: 'marketing', status: 'denied' }
      ];
      
      consentService.recordBulkConsents.mockResolvedValue(mockConsents);
      
      const response = await request(app)
        .post('/api/v1/consents/bulk')
        .send({
          userId: 'user-123',
          consents: [
            { purpose: 'data_processing', granted: true },
            { purpose: 'marketing', granted: false }
          ],
          version: '1.0'
        });
      
      expect(response.status).toBe(201);
      expect(response.body.message).toBe('Consents recorded successfully');
      expect(response.body.consents).toEqual(mockConsents);
      expect(response.body.count).toBe(2);
    });
    
    it('should return 400 if consents array is empty', async () => {
      const response = await request(app)
        .post('/api/v1/consents/bulk')
        .send({
          userId: 'user-123',
          consents: []
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });
    
    it('should return 400 if consent has invalid purpose', async () => {
      const response = await request(app)
        .post('/api/v1/consents/bulk')
        .send({
          userId: 'user-123',
          consents: [
            { purpose: 'invalid_purpose', granted: true }
          ]
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
    
    it('should return 400 if consent is missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/consents/bulk')
        .send({
          userId: 'user-123',
          consents: [
            { purpose: 'data_processing' } // missing granted field
          ]
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Each consent must have purpose and granted fields');
    });
    
    it('should handle service errors', async () => {
      consentService.recordBulkConsents.mockRejectedValue(new Error('Database error'));
      
      const response = await request(app)
        .post('/api/v1/consents/bulk')
        .send({
          userId: 'user-123',
          consents: [
            { purpose: 'analytics', granted: true }
          ]
        });
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to record consents');
    });
  });
  
  describe('GET /api/v1/consents/:userId', () => {
    it('should get all consents for a user', async () => {
      const mockConsents = [
        { purpose: 'data_processing', status: 'granted' },
        { purpose: 'marketing', status: 'denied' }
      ];
      
      consentService.getUserConsents.mockResolvedValue(mockConsents);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123');
      
      expect(response.status).toBe(200);
      expect(response.body.userId).toBe('user-123');
      expect(response.body.consents).toEqual(mockConsents);
      expect(response.body.count).toBe(2);
    });
    
    it('should handle service errors', async () => {
      consentService.getUserConsents.mockRejectedValue(new Error('Database error'));
      
      const response = await request(app)
        .get('/api/v1/consents/user-123');
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to fetch consents');
    });
  });
  
  describe('GET /api/v1/consents/:userId/:purpose', () => {
    it('should get consent for user and purpose', async () => {
      const mockConsent = {
        consent_id: 'consent-123',
        purpose: 'analytics',
        status: 'granted'
      };
      
      consentService.getConsent.mockResolvedValue(mockConsent);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123/analytics');
      
      expect(response.status).toBe(200);
      expect(response.body.consent).toEqual(mockConsent);
    });
    
    it('should return 404 if consent not found', async () => {
      consentService.getConsent.mockResolvedValue(null);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123/marketing');
      
      expect(response.status).toBe(404);
      expect(response.body.error).toContain('No consent found');
    });
    
    it('should return 400 for invalid purpose', async () => {
      const response = await request(app)
        .get('/api/v1/consents/user-123/invalid_purpose');
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
  });
  
  describe('GET /api/v1/consents/:userId/:purpose/history', () => {
    it('should get consent history', async () => {
      const mockHistory = [
        { status: 'granted', granted_at: '2026-02-11' },
        { status: 'withdrawn', granted_at: '2026-01-15' }
      ];
      
      consentService.getConsentHistory.mockResolvedValue(mockHistory);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123/marketing/history');
      
      expect(response.status).toBe(200);
      expect(response.body.userId).toBe('user-123');
      expect(response.body.purpose).toBe('marketing');
      expect(response.body.history).toEqual(mockHistory);
      expect(response.body.count).toBe(2);
    });
    
    it('should return 400 for invalid purpose', async () => {
      const response = await request(app)
        .get('/api/v1/consents/user-123/invalid_purpose/history');
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
  });
  
  describe('POST /api/v1/consents/:userId/:purpose/withdraw', () => {
    it('should withdraw consent successfully', async () => {
      const mockWithdrawal = {
        consent_id: 'consent-456',
        status: 'withdrawn',
        withdrawn_at: '2026-02-11T07:08:18.071Z'
      };
      
      consentService.withdrawConsent.mockResolvedValue(mockWithdrawal);
      
      const response = await request(app)
        .post('/api/v1/consents/user-123/marketing/withdraw')
        .send({
          metadata: { reason: 'User request' }
        });
      
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Consent withdrawn successfully');
      expect(response.body.withdrawal).toEqual(mockWithdrawal);
    });
    
    it('should return 400 if no consent found to withdraw', async () => {
      consentService.withdrawConsent.mockRejectedValue(
        new Error('No consent found to withdraw')
      );
      
      const response = await request(app)
        .post('/api/v1/consents/user-123/analytics/withdraw')
        .send({});
      
      expect(response.status).toBe(400);
      expect(response.body.error).toBe('No consent found to withdraw');
    });
    
    it('should return 400 if consent already withdrawn', async () => {
      consentService.withdrawConsent.mockRejectedValue(
        new Error('Consent already withdrawn')
      );
      
      const response = await request(app)
        .post('/api/v1/consents/user-123/profiling/withdraw')
        .send({});
      
      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Consent already withdrawn');
    });
    
    it('should return 400 for invalid purpose', async () => {
      const response = await request(app)
        .post('/api/v1/consents/user-123/invalid_purpose/withdraw')
        .send({});
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
  });
  
  describe('GET /api/v1/consents/:userId/:purpose/check', () => {
    it('should return true if user has consent', async () => {
      consentService.hasConsent.mockResolvedValue(true);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123/analytics/check');
      
      expect(response.status).toBe(200);
      expect(response.body.userId).toBe('user-123');
      expect(response.body.purpose).toBe('analytics');
      expect(response.body.hasConsent).toBe(true);
    });
    
    it('should return false if user does not have consent', async () => {
      consentService.hasConsent.mockResolvedValue(false);
      
      const response = await request(app)
        .get('/api/v1/consents/user-123/marketing/check');
      
      expect(response.status).toBe(200);
      expect(response.body.hasConsent).toBe(false);
    });
    
    it('should return 400 for invalid purpose', async () => {
      const response = await request(app)
        .get('/api/v1/consents/user-123/invalid_purpose/check');
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Invalid consent purpose');
    });
  });
  
  describe('GET /api/v1/consents/statistics', () => {
    it('should get consent statistics', async () => {
      const mockStats = [
        {
          purpose: 'data_processing',
          granted_count: '100',
          denied_count: '10',
          withdrawn_count: '5',
          total_users: '115'
        }
      ];
      
      consentService.getConsentStatistics.mockResolvedValue(mockStats);
      
      const response = await request(app)
        .get('/api/v1/consents/statistics');
      
      expect(response.status).toBe(200);
      expect(response.body.tenantId).toBe('tenant-123');
      expect(response.body.statistics).toEqual(mockStats);
    });
    
    it('should handle service errors', async () => {
      consentService.getConsentStatistics.mockRejectedValue(
        new Error('Database error')
      );
      
      const response = await request(app)
        .get('/api/v1/consents/statistics');
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to fetch statistics');
    });
  });
});
