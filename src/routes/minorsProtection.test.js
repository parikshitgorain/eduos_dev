const request = require('supertest');
const express = require('express');
const minorsProtectionRouter = require('./minorsProtection');
const minorsProtectionService = require('../services/minorsProtectionService');

// Mock the service
jest.mock('../services/minorsProtectionService');

const app = express();
app.use(express.json());

// Mock tenant middleware
app.use((req, res, next) => {
  req.tenantId = 'test-tenant-123';
  next();
});

app.use('/api/v1/minors', minorsProtectionRouter);

describe('Minors Protection Routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });
  
  describe('GET /api/v1/minors/:userId/check', () => {
    it('should check if user is a minor', async () => {
      const userId = 'user-123';
      const mockResult = {
        isMinor: true,
        age: 15,
        dateOfBirth: new Date('2010-01-15')
      };
      
      minorsProtectionService.checkIfMinor.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .get(`/api/v1/minors/${userId}/check`)
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.isMinor).toBe(true);
      expect(response.body.data.age).toBe(15);
      expect(minorsProtectionService.checkIfMinor).toHaveBeenCalledWith(
        userId,
        'test-tenant-123'
      );
    });
    
    it('should handle errors', async () => {
      const userId = 'user-123';
      minorsProtectionService.checkIfMinor.mockRejectedValue(
        new Error('User not found')
      );
      
      const response = await request(app)
        .get(`/api/v1/minors/${userId}/check`)
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('User not found');
    });
  });
  
  describe('GET /api/v1/minors/:userId/protection-status', () => {
    it('should get protection status for minor', async () => {
      const userId = 'user-123';
      const mockResult = {
        isMinor: true,
        age: 15,
        enhancedProtections: true,
        restrictions: ['marketing_communications_restricted'],
        requiresAnnualReview: true
      };
      
      minorsProtectionService.getMinorProtectionStatus.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .get(`/api/v1/minors/${userId}/protection-status`)
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.enhancedProtections).toBe(true);
      expect(response.body.data.restrictions).toContain('marketing_communications_restricted');
    });
  });
  
  describe('POST /api/v1/minors/consent/request', () => {
    it('should create parental consent request', async () => {
      const requestData = {
        studentId: 'student-123',
        guardianId: 'guardian-123',
        purpose: 'data_processing',
        metadata: { note: 'test' }
      };
      
      const mockResult = {
        request_id: 'request-123',
        student_id: 'student-123',
        guardian_id: 'guardian-123',
        purpose: 'data_processing',
        status: 'pending'
      };
      
      minorsProtectionService.requestParentalConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post('/api/v1/minors/consent/request')
        .send(requestData)
        .expect(201);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.request_id).toBe('request-123');
      expect(response.body.message).toContain('successfully');
      expect(minorsProtectionService.requestParentalConsent).toHaveBeenCalledWith(
        'student-123',
        'guardian-123',
        'data_processing',
        'test-tenant-123',
        { note: 'test' }
      );
    });
    
    it('should return 400 if missing required fields', async () => {
      const response = await request(app)
        .post('/api/v1/minors/consent/request')
        .send({ studentId: 'student-123' }) // missing guardianId and purpose
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required fields');
    });
    
    it('should handle service errors', async () => {
      const requestData = {
        studentId: 'student-123',
        guardianId: 'guardian-123',
        purpose: 'data_processing'
      };
      
      minorsProtectionService.requestParentalConsent.mockRejectedValue(
        new Error('User is not a minor')
      );
      
      const response = await request(app)
        .post('/api/v1/minors/consent/request')
        .send(requestData)
        .expect(500);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('User is not a minor');
    });
  });
  
  describe('POST /api/v1/minors/consent/:requestId/approve', () => {
    it('should approve parental consent request', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      
      const mockResult = {
        request_id: requestId,
        consent_id: 'consent-123',
        status: 'approved',
        next_review_date: new Date()
      };
      
      minorsProtectionService.approveParentalConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${requestId}/approve`)
        .send({ guardianId })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('approved');
      expect(response.body.message).toContain('approved successfully');
    });
    
    it('should return 400 if missing guardianId', async () => {
      const requestId = 'request-123';
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${requestId}/approve`)
        .send({})
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required field');
    });
  });
  
  describe('POST /api/v1/minors/consent/:requestId/deny', () => {
    it('should deny parental consent request', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const reason = 'Privacy concerns';
      
      const mockResult = {
        request_id: requestId,
        status: 'denied',
        reason
      };
      
      minorsProtectionService.denyParentalConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${requestId}/deny`)
        .send({ guardianId, reason })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('denied');
      expect(response.body.message).toContain('denied');
    });
  });
  
  describe('GET /api/v1/minors/consent/pending/:guardianId', () => {
    it('should get pending consent requests for guardian', async () => {
      const guardianId = 'guardian-123';
      
      const mockRequests = [
        {
          request_id: 'req-1',
          student_id: 'student-1',
          purpose: 'data_processing',
          status: 'pending',
          first_name: 'John',
          last_name: 'Doe'
        },
        {
          request_id: 'req-2',
          student_id: 'student-2',
          purpose: 'marketing',
          status: 'pending',
          first_name: 'Jane',
          last_name: 'Doe'
        }
      ];
      
      minorsProtectionService.getPendingConsentRequests.mockResolvedValue(mockRequests);
      
      const response = await request(app)
        .get(`/api/v1/minors/consent/pending/${guardianId}`)
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.count).toBe(2);
    });
  });
  
  describe('GET /api/v1/minors/consent/review', () => {
    it('should get consents requiring annual review', async () => {
      const mockConsents = [
        {
          consent_id: 'consent-1',
          user_id: 'user-1',
          purpose: 'data_processing',
          next_review_date: new Date('2026-01-01')
        }
      ];
      
      minorsProtectionService.getConsentsRequiringReview.mockResolvedValue(mockConsents);
      
      const response = await request(app)
        .get('/api/v1/minors/consent/review')
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.count).toBe(1);
    });
  });
  
  describe('POST /api/v1/minors/consent/:consentId/reverify', () => {
    it('should reverify consent when approved', async () => {
      const consentId = 'consent-123';
      const guardianId = 'guardian-123';
      
      const mockResult = {
        consent_id: consentId,
        status: 'reverified',
        next_review_date: new Date()
      };
      
      minorsProtectionService.reverifyConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${consentId}/reverify`)
        .send({ guardianId, approved: true })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('reverified');
      expect(response.body.message).toContain('reverified successfully');
    });
    
    it('should withdraw consent when not approved', async () => {
      const consentId = 'consent-123';
      const guardianId = 'guardian-123';
      
      const mockResult = {
        consent_id: consentId,
        status: 'withdrawn'
      };
      
      minorsProtectionService.reverifyConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${consentId}/reverify`)
        .send({ guardianId, approved: false })
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('withdrawn');
    });
    
    it('should return 400 if missing required fields', async () => {
      const consentId = 'consent-123';
      
      const response = await request(app)
        .post(`/api/v1/minors/consent/${consentId}/reverify`)
        .send({ guardianId: 'guardian-123' }) // missing approved
        .expect(400);
      
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('Missing required fields');
    });
  });
  
  describe('GET /api/v1/minors/:userId/consent/:purpose', () => {
    it('should check if minor has required parental consent', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      
      const mockResult = {
        hasConsent: true,
        requiresParentalConsent: true,
        isMinor: true,
        consent: {
          consent_id: 'consent-123',
          guardian_id: 'guardian-123'
        }
      };
      
      minorsProtectionService.checkMinorConsent.mockResolvedValue(mockResult);
      
      const response = await request(app)
        .get(`/api/v1/minors/${userId}/consent/${purpose}`)
        .expect(200);
      
      expect(response.body.success).toBe(true);
      expect(response.body.data.hasConsent).toBe(true);
      expect(response.body.data.requiresParentalConsent).toBe(true);
    });
  });
});
