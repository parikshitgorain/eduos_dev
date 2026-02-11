/**
 * Consent Routes Tests
 * 
 * Task: 5.9.1 - Build granular consent management
 */

const request = require('supertest');
const express = require('express');
const consentRoutes = require('./consent');

// Mock the service with all methods
jest.mock('../services/consentService', () => ({
  recordConsent: jest.fn(),
  getConsentStatus: jest.fn(),
  getConsentHistory: jest.fn(),
  hasConsent: jest.fn(),
  updateConsent: jest.fn(),
  getConsentSummary: jest.fn(),
  bulkUpdateConsents: jest.fn(),
  getConsentStatistics: jest.fn(),
  getUsersWithoutConsent: jest.fn(),
  exportConsentData: jest.fn(),
  getConsentTypes: jest.fn(),
  CONSENT_TYPES: ['marketing', 'analytics', 'functional', 'necessary'],
  CONSENT_PURPOSES: {
    marketing: ['email_marketing', 'sms_marketing', 'push_notifications'],
    analytics: ['usage_analytics', 'performance_analytics'],
    functional: ['preferences', 'authentication'],
    necessary: ['security', 'legal_compliance']
  }
}));

const consentService = require('../services/consentService');

const app = express();
app.use(express.json());
app.use('/api/v1/consent', consentRoutes);

describe('Consent Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  describe('POST /api/v1/consent', () => {
    it('should record consent successfully', async () => {
      const mockConsent = {
        id: 'consent-123',
        user_id: 'user-123',
        tenant_id: 'tenant-123',
        consent_type: 'marketing',
        purpose: 'email_marketing',
        granted: true,
        version: 1
      };
      
      consentService.recordConsent.mockResolvedValue(mockConsent);
      
      const response = await request(app)
        .post('/api/v1/consent')
        .send({
          userId: 'user-123',
          tenantId: 'tenant-123',
          consentType: 'marketing',
          purpose: 'email_marketing',
          granted: true,
          metadata: { ipAddress: '192.168.1.1' }
        });
      
      expect(response.status).toBe(201);
      expect(response.body.message).toBe('Consent recorded successfully');
      expect(response.body.consent).toEqual(mockConsent);
    });
    
    it('should return 400 for missing fields', async () => {
      const response = await request(app)
        .post('/api/v1/consent')
        .send({
          userId: 'user-123'
          // Missing required fields
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required fields');
    });
    
    it('should handle service errors', async () => {
      consentService.recordConsent.mockRejectedValue(new Error('Database error'));
      
      const response = await request(app)
        .post('/api/v1/consent')
        .send({
          userId: 'user-123',
          tenantId: 'tenant-123',
          consentType: 'marketing',
          purpose: 'email_marketing',
          granted: true
        });
      
      expect(response.status).toBe(500);
      expect(response.body.error).toBe('Failed to record consent');
    });
  });
  
  describe('GET /api/v1/consent/:userId/:tenantId', () => {
    it('should get consent status', async () => {
      const mockConsents = [
        { consent_type: 'marketing', purpose: 'email_marketing', granted: true }
      ];
      
      consentService.getConsentStatus.mockResolvedValue(mockConsents);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123');
      
      expect(response.status).toBe(200);
      expect(response.body.consents).toEqual(mockConsents);
    });
    
    it('should filter by consent type', async () => {
      consentService.getConsentStatus.mockResolvedValue([]);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123?consentType=marketing');
      
      expect(response.status).toBe(200);
      expect(consentService.getConsentStatus).toHaveBeenCalledWith(
        'user-123',
        'tenant-123',
        'marketing',
        undefined
      );
    });
  });
  
  describe('GET /api/v1/consent/:userId/:tenantId/history', () => {
    it('should get consent history', async () => {
      const mockHistory = [
        { version: 2, granted: false },
        { version: 1, granted: true }
      ];
      
      consentService.getConsentHistory.mockResolvedValue(mockHistory);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123/history');
      
      expect(response.status).toBe(200);
      expect(response.body.history).toEqual(mockHistory);
    });
  });
  
  describe('GET /api/v1/consent/:userId/:tenantId/check', () => {
    it('should check if user has consent', async () => {
      consentService.hasConsent.mockResolvedValue(true);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123/check')
        .query({ consentType: 'marketing', purpose: 'email_marketing' });
      
      expect(response.status).toBe(200);
      expect(response.body.hasConsent).toBe(true);
    });
    
    it('should return 400 for missing query parameters', async () => {
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123/check');
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('Missing required query parameters');
    });
  });
  
  describe('PUT /api/v1/consent/:userId/:tenantId', () => {
    it('should update consent', async () => {
      const mockConsent = {
        id: 'consent-123',
        granted: false,
        version: 2
      };
      
      consentService.updateConsent.mockResolvedValue(mockConsent);
      
      const response = await request(app)
        .put('/api/v1/consent/user-123/tenant-123')
        .send({
          consentType: 'marketing',
          purpose: 'email_marketing',
          granted: false
        });
      
      expect(response.status).toBe(200);
      expect(response.body.message).toBe('Consent updated successfully');
      expect(response.body.consent).toEqual(mockConsent);
    });
    
    it('should return 400 for missing fields', async () => {
      const response = await request(app)
        .put('/api/v1/consent/user-123/tenant-123')
        .send({
          consentType: 'marketing'
          // Missing purpose and granted
        });
      
      expect(response.status).toBe(400);
    });
  });
  
  describe('GET /api/v1/consent/:userId/:tenantId/summary', () => {
    it('should get consent summary', async () => {
      const mockSummary = {
        marketing: [
          { purpose: 'email_marketing', granted: true }
        ],
        analytics: [
          { purpose: 'usage_analytics', granted: false }
        ]
      };
      
      consentService.getConsentSummary.mockResolvedValue(mockSummary);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123/summary');
      
      expect(response.status).toBe(200);
      expect(response.body.summary).toEqual(mockSummary);
    });
  });
  
  describe('POST /api/v1/consent/:userId/:tenantId/bulk', () => {
    it('should bulk update consents', async () => {
      const consents = [
        { consentType: 'marketing', purpose: 'email_marketing', granted: true },
        { consentType: 'analytics', purpose: 'usage_analytics', granted: false }
      ];
      
      consentService.bulkUpdateConsents.mockResolvedValue([{}, {}]);
      
      const response = await request(app)
        .post('/api/v1/consent/user-123/tenant-123/bulk')
        .send({ consents });
      
      expect(response.status).toBe(200);
      expect(response.body.count).toBe(2);
    });
    
    it('should return 400 for empty consents array', async () => {
      const response = await request(app)
        .post('/api/v1/consent/user-123/tenant-123/bulk')
        .send({ consents: [] });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('non-empty array');
    });
    
    it('should validate each consent object', async () => {
      const response = await request(app)
        .post('/api/v1/consent/user-123/tenant-123/bulk')
        .send({
          consents: [
            { consentType: 'marketing' } // Missing purpose and granted
          ]
        });
      
      expect(response.status).toBe(400);
      expect(response.body.error).toContain('consentType, purpose, and granted');
    });
  });
  
  describe('GET /api/v1/consent/statistics/:tenantId', () => {
    it('should get consent statistics', async () => {
      const mockStats = [
        {
          consent_type: 'marketing',
          purpose: 'email_marketing',
          total_users: 100,
          granted_count: 75,
          grant_rate: 75.00
        }
      ];
      
      consentService.getConsentStatistics.mockResolvedValue(mockStats);
      
      const response = await request(app)
        .get('/api/v1/consent/statistics/tenant-123');
      
      expect(response.status).toBe(200);
      expect(response.body.statistics).toEqual(mockStats);
    });
  });
  
  describe('GET /api/v1/consent/without/:tenantId', () => {
    it('should get users without consent', async () => {
      const mockUsers = [
        { id: 'user-1', email: 'user1@example.com' }
      ];
      
      consentService.getUsersWithoutConsent.mockResolvedValue(mockUsers);
      
      const response = await request(app)
        .get('/api/v1/consent/without/tenant-123')
        .query({ consentType: 'marketing', purpose: 'email_marketing' });
      
      expect(response.status).toBe(200);
      expect(response.body.users).toEqual(mockUsers);
      expect(response.body.count).toBe(1);
    });
    
    it('should return 400 for missing query parameters', async () => {
      const response = await request(app)
        .get('/api/v1/consent/without/tenant-123');
      
      expect(response.status).toBe(400);
    });
  });
  
  describe('GET /api/v1/consent/:userId/:tenantId/export', () => {
    it('should export consent data', async () => {
      const mockExport = {
        userId: 'user-123',
        tenantId: 'tenant-123',
        exportDate: new Date().toISOString(),
        consents: []
      };
      
      consentService.exportConsentData.mockResolvedValue(mockExport);
      
      const response = await request(app)
        .get('/api/v1/consent/user-123/tenant-123/export');
      
      expect(response.status).toBe(200);
      expect(response.body).toEqual(mockExport);
    });
  });
  
  describe('GET /api/v1/consent/types', () => {
    it('should get available consent types and purposes', async () => {
      const response = await request(app)
        .get('/api/v1/consent/types');
      
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('consentTypes');
      expect(response.body).toHaveProperty('consentPurposes');
    });
  });
});
