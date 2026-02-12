const request = require('supertest');
const express = require('express');
const ltiRoutes = require('./lti');
const ltiService = require('../services/ltiService');

jest.mock('../services/ltiService');
jest.mock('../middleware/auth');
jest.mock('../config/database');

const app = express();
app.use(express.json());
app.use('/api/v1/lti', ltiRoutes);

describe('LTI Routes', () => {
  const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const mockPlatformId = '223e4567-e89b-12d3-a456-426614174000';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock authentication middleware
    const { authenticate } = require('../middleware/auth');
    authenticate.mockImplementation((req, res, next) => {
      req.user = { tenant_id: mockTenantId, user_id: 'user123' };
      next();
    });
  });

  describe('POST /api/v1/lti/platforms', () => {
    it('should register a new LTI platform', async () => {
      const platformData = {
        name: 'Canvas LMS',
        issuer: 'https://canvas.instructure.com',
        clientId: 'client123',
        authEndpoint: 'https://canvas.instructure.com/api/lti/authorize_redirect',
        tokenEndpoint: 'https://canvas.instructure.com/login/oauth2/token',
        jwksUri: 'https://canvas.instructure.com/api/lti/security/jwks',
        deploymentId: 'deploy123'
      };

      const mockPlatform = {
        platform_id: mockPlatformId,
        tenant_id: mockTenantId,
        ...platformData
      };

      ltiService.registerPlatform.mockResolvedValue(mockPlatform);

      const response = await request(app)
        .post('/api/v1/lti/platforms')
        .send(platformData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockPlatform);
      expect(ltiService.registerPlatform).toHaveBeenCalledWith(mockTenantId, platformData);
    });

    it('should handle registration errors', async () => {
      ltiService.registerPlatform.mockRejectedValue(new Error('Registration failed'));

      const response = await request(app)
        .post('/api/v1/lti/platforms')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Registration failed');
    });
  });

  describe('POST /api/v1/lti/login', () => {
    it('should redirect to platform authorization endpoint', async () => {
      const loginData = {
        iss: 'https://canvas.instructure.com',
        login_hint: 'user123',
        target_link_uri: 'https://eduos.com/courses/1',
        client_id: 'client123'
      };

      const authUrl = 'https://canvas.instructure.com/api/lti/authorize_redirect?response_type=id_token&scope=openid';

      ltiService.handleLoginInitiation.mockResolvedValue({ authUrl });

      const response = await request(app)
        .post('/api/v1/lti/login')
        .send(loginData);

      expect(response.status).toBe(302);
      expect(response.headers.location).toBe(authUrl);
      expect(ltiService.handleLoginInitiation).toHaveBeenCalledWith(loginData);
    });

    it('should handle login errors', async () => {
      ltiService.handleLoginInitiation.mockRejectedValue(new Error('Unknown platform'));

      const response = await request(app)
        .post('/api/v1/lti/login')
        .send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Unknown platform');
    });
  });

  describe('POST /api/v1/lti/launch', () => {
    it('should handle LTI resource link launch', async () => {
      const launchData = {
        sessionId: 'session123',
        targetLinkUri: 'https://eduos.com/courses/1',
        messageType: 'LtiResourceLinkRequest',
        ltiContext: {
          user_id: 'user123',
          user_name: 'John Doe'
        }
      };

      ltiService.handleLaunch.mockResolvedValue(launchData);

      const response = await request(app)
        .post('/api/v1/lti/launch')
        .send({ id_token: 'token123', state: 'state123' });

      expect(response.status).toBe(302);
      expect(response.headers.location).toContain(launchData.targetLinkUri);
      expect(response.headers.location).toContain('session=session123');
    });

    it('should handle LTI deep linking launch', async () => {
      const launchData = {
        sessionId: 'session123',
        targetLinkUri: 'https://eduos.com/courses/1',
        messageType: 'LtiDeepLinkingRequest',
        ltiContext: {
          user_id: 'user123'
        }
      };

      ltiService.handleLaunch.mockResolvedValue(launchData);

      const response = await request(app)
        .post('/api/v1/lti/launch')
        .send({ id_token: 'token123', state: 'state123' });

      expect(response.status).toBe(302);
      expect(response.headers.location).toContain('/lti/deep-link/select');
      expect(response.headers.location).toContain('session=session123');
    });

    it('should handle launch errors', async () => {
      ltiService.handleLaunch.mockRejectedValue(new Error('Invalid state'));

      const response = await request(app)
        .post('/api/v1/lti/launch')
        .send({ id_token: 'token123', state: 'invalid' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid state');
    });
  });

  describe('GET /api/v1/lti/deep-link/resources', () => {
    it('should return available resources for deep linking', async () => {
      const response = await request(app)
        .get('/api/v1/lti/deep-link/resources');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBeGreaterThan(0);
      expect(response.body.data[0]).toHaveProperty('id');
      expect(response.body.data[0]).toHaveProperty('title');
      expect(response.body.data[0]).toHaveProperty('url');
    });
  });

  describe('POST /api/v1/lti/deep-link/response', () => {
    it('should create deep linking response', async () => {
      const requestData = {
        platform_id: mockPlatformId,
        selected_resources: [
          {
            title: 'Course 1',
            url: 'https://eduos.com/courses/1',
            custom_parameters: { course_id: '1' }
          }
        ],
        return_url: 'https://canvas.instructure.com/courses/1/deep_linking_response'
      };

      const mockResponse = {
        returnUrl: requestData.return_url,
        jwt: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...'
      };

      ltiService.createDeepLinkingResponse.mockResolvedValue(mockResponse);

      const response = await request(app)
        .post('/api/v1/lti/deep-link/response')
        .send(requestData);

      expect(response.status).toBe(200);
      expect(response.text).toContain(mockResponse.returnUrl);
      expect(response.text).toContain(mockResponse.jwt);
      expect(response.text).toContain('<form');
      expect(ltiService.createDeepLinkingResponse).toHaveBeenCalledWith(
        mockPlatformId,
        requestData.selected_resources,
        requestData.return_url
      );
    });
  });

  describe('POST /api/v1/lti/grades/:lineItemId', () => {
    it('should submit grade via LTI AGS', async () => {
      const lineItemId = 'line123';
      const gradeData = {
        session_id: 'session123',
        user_id: 'user123',
        score_given: 85,
        score_maximum: 100,
        comment: 'Good work'
      };

      const mockGrade = {
        grade_id: 'grade123',
        ...gradeData,
        created_at: new Date()
      };

      ltiService.submitGrade.mockResolvedValue(mockGrade);

      const response = await request(app)
        .post(`/api/v1/lti/grades/${lineItemId}`)
        .send(gradeData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        grade_id: 'grade123',
        session_id: 'session123',
        user_id: 'user123',
        score_given: 85,
        score_maximum: 100,
        comment: 'Good work'
      });
      expect(response.body.data.created_at).toBeDefined();
      expect(ltiService.submitGrade).toHaveBeenCalledWith(
        'session123',
        lineItemId,
        {
          userId: 'user123',
          scoreGiven: 85,
          scoreMaximum: 100,
          comment: 'Good work'
        }
      );
    });

    it('should handle grade submission errors', async () => {
      ltiService.submitGrade.mockRejectedValue(new Error('Invalid session'));

      const response = await request(app)
        .post('/api/v1/lti/grades/line123')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Invalid session');
    });
  });

  describe('POST /api/v1/lti/roster/sync', () => {
    it('should sync roster from LMS', async () => {
      const syncData = {
        platform_id: mockPlatformId,
        context_id: 'context123',
        access_token: 'token123'
      };

      const mockResult = { synced: 25 };

      ltiService.syncRoster.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/api/v1/lti/roster/sync')
        .send(syncData);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual(mockResult);
      expect(ltiService.syncRoster).toHaveBeenCalledWith(
        mockPlatformId,
        'context123',
        'token123'
      );
    });

    it('should handle roster sync errors', async () => {
      ltiService.syncRoster.mockRejectedValue(new Error('Sync failed'));

      const response = await request(app)
        .post('/api/v1/lti/roster/sync')
        .send({});

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Sync failed');
    });
  });

  describe('GET /api/v1/lti/platforms', () => {
    it('should return list of LTI platforms for tenant', async () => {
      const mockPlatforms = [
        {
          platform_id: mockPlatformId,
          name: 'Canvas LMS',
          issuer: 'https://canvas.instructure.com',
          client_id: 'client123',
          deployment_id: 'deploy123',
          created_at: new Date()
        }
      ];

      const pool = require('../config/database');
      pool.query.mockResolvedValue({ rows: mockPlatforms });

      const response = await request(app)
        .get('/api/v1/lti/platforms');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject([{
        platform_id: mockPlatformId,
        name: 'Canvas LMS',
        issuer: 'https://canvas.instructure.com',
        client_id: 'client123',
        deployment_id: 'deploy123'
      }]);
      expect(response.body.data[0].created_at).toBeDefined();
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT platform_id'),
        [mockTenantId]
      );
    });

    it('should handle database errors', async () => {
      const pool = require('../config/database');
      pool.query.mockRejectedValue(new Error('Database error'));

      const response = await request(app)
        .get('/api/v1/lti/platforms');

      expect(response.status).toBe(500);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Database error');
    });
  });
});
