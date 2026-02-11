const ltiService = require('./ltiService');
const pool = require('../config/database');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

jest.mock('../config/database');
jest.mock('axios');

// Mock Redis with proper methods
jest.mock('../config/redis', () => ({
  setex: jest.fn(),
  get: jest.fn(),
  del: jest.fn()
}));

const redis = require('../config/redis');

describe('LTI Service', () => {
  const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
  const mockPlatformId = '223e4567-e89b-12d3-a456-426614174000';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('registerPlatform', () => {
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
        ...platformData,
        created_at: new Date(),
        updated_at: new Date()
      };

      pool.query.mockResolvedValue({ rows: [mockPlatform] });

      const result = await ltiService.registerPlatform(mockTenantId, platformData);

      expect(result).toEqual(mockPlatform);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO lti_platforms'),
        expect.arrayContaining([mockTenantId, platformData.name, platformData.issuer])
      );
    });

    it('should handle registration errors', async () => {
      pool.query.mockRejectedValue(new Error('Database error'));

      await expect(
        ltiService.registerPlatform(mockTenantId, {})
      ).rejects.toThrow('Database error');
    });
  });

  describe('handleLoginInitiation', () => {
    it('should generate state and nonce for OIDC login', async () => {
      const loginData = {
        iss: 'https://canvas.instructure.com',
        login_hint: 'user123',
        target_link_uri: 'https://eduos.com/courses/1',
        lti_message_hint: 'hint123',
        client_id: 'client123'
      };

      const mockPlatform = {
        platform_id: mockPlatformId,
        issuer: loginData.iss,
        client_id: loginData.client_id,
        auth_endpoint: 'https://canvas.instructure.com/api/lti/authorize_redirect'
      };

      pool.query.mockResolvedValue({ rows: [mockPlatform] });
      redis.setex.mockResolvedValue('OK');

      const result = await ltiService.handleLoginInitiation(loginData);

      expect(result).toHaveProperty('authUrl');
      expect(result).toHaveProperty('state');
      expect(result).toHaveProperty('nonce');
      expect(result.authUrl).toContain(mockPlatform.auth_endpoint);
      expect(result.authUrl).toContain('response_type=id_token');
      expect(result.authUrl).toContain('scope=openid');
      expect(redis.setex).toHaveBeenCalledWith(
        expect.stringContaining('lti_state:'),
        600,
        expect.any(String)
      );
    });

    it('should throw error for unknown platform', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        ltiService.handleLoginInitiation({
          iss: 'unknown',
          client_id: 'unknown'
        })
      ).rejects.toThrow('Unknown platform');
    });
  });

  describe('handleLaunch', () => {
    it('should validate ID token and create session', async () => {
      const state = 'state123';
      const nonce = 'nonce123';
      const targetLinkUri = 'https://eduos.com/courses/1';

      const stateData = JSON.stringify({
        nonce,
        target_link_uri: targetLinkUri,
        platform_id: mockPlatformId
      });

      const mockPlatform = {
        platform_id: mockPlatformId,
        tenant_id: mockTenantId,
        issuer: 'https://canvas.instructure.com',
        client_id: 'client123',
        jwks_uri: 'https://canvas.instructure.com/api/lti/security/jwks'
      };

      // Generate a valid JWT for testing
      const privateKey = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048
      }).privateKey;

      const publicKey = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048
      }).publicKey;

      const idToken = jwt.sign({
        sub: 'user123',
        name: 'John Doe',
        email: 'john@example.com',
        nonce: nonce,
        'https://purl.imsglobal.org/spec/lti/claim/message_type': 'LtiResourceLinkRequest',
        'https://purl.imsglobal.org/spec/lti/claim/roles': ['Instructor'],
        'https://purl.imsglobal.org/spec/lti/claim/context': {
          id: 'context123',
          title: 'Test Course'
        },
        'https://purl.imsglobal.org/spec/lti/claim/resource_link': {
          id: 'link123'
        },
        'https://purl.imsglobal.org/spec/lti/claim/deployment_id': 'deploy123'
      }, privateKey, {
        algorithm: 'RS256',
        keyid: 'key123',
        audience: 'client123',
        issuer: 'https://canvas.instructure.com'
      });

      redis.get.mockResolvedValue(stateData);
      redis.del.mockResolvedValue(1);
      pool.query
        .mockResolvedValueOnce({ rows: [mockPlatform] }) // Platform query
        .mockResolvedValueOnce({ rows: [{ session_id: 'session123' }] }); // Session creation

      // Mock fetchJWKS to return the public key
      jest.spyOn(ltiService, 'fetchJWKS').mockResolvedValue(
        publicKey.export({ type: 'spki', format: 'pem' })
      );

      const result = await ltiService.handleLaunch(idToken, state);

      expect(result).toHaveProperty('sessionId');
      expect(result).toHaveProperty('targetLinkUri', targetLinkUri);
      expect(result).toHaveProperty('ltiContext');
      expect(result.ltiContext).toHaveProperty('user_id', 'user123');
      expect(redis.del).toHaveBeenCalledWith(`lti_state:${state}`);
    });

    it('should throw error for invalid state', async () => {
      redis.get.mockResolvedValue(null);

      await expect(
        ltiService.handleLaunch('token', 'invalid_state')
      ).rejects.toThrow('Invalid or expired state');
    });

    it('should throw error for invalid nonce', async () => {
      const state = 'state123';
      const stateData = JSON.stringify({
        nonce: 'nonce123',
        target_link_uri: 'https://eduos.com/courses/1',
        platform_id: mockPlatformId
      });

      const mockPlatform = {
        platform_id: mockPlatformId,
        tenant_id: mockTenantId,
        issuer: 'https://canvas.instructure.com',
        client_id: 'client123',
        jwks_uri: 'https://canvas.instructure.com/api/lti/security/jwks'
      };

      const privateKey = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048
      }).privateKey;

      const publicKey = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048
      }).publicKey;

      const idToken = jwt.sign({
        sub: 'user123',
        nonce: 'wrong_nonce',
        'https://purl.imsglobal.org/spec/lti/claim/message_type': 'LtiResourceLinkRequest'
      }, privateKey, {
        algorithm: 'RS256',
        keyid: 'key123',
        audience: 'client123',
        issuer: 'https://canvas.instructure.com'
      });

      redis.get.mockResolvedValue(stateData);
      pool.query.mockResolvedValue({ rows: [mockPlatform] });
      jest.spyOn(ltiService, 'fetchJWKS').mockResolvedValue(
        publicKey.export({ type: 'spki', format: 'pem' })
      );

      await expect(
        ltiService.handleLaunch(idToken, state)
      ).rejects.toThrow('Invalid nonce');
    });
  });

  describe('createLTISession', () => {
    it('should create a new LTI session', async () => {
      const ltiContext = {
        platform_id: mockPlatformId,
        tenant_id: mockTenantId,
        user_id: 'user123',
        user_name: 'John Doe',
        user_email: 'john@example.com',
        roles: ['Instructor'],
        context_id: 'context123',
        context_title: 'Test Course',
        resource_link_id: 'link123',
        deployment_id: 'deploy123'
      };

      const mockSessionId = 'session123';
      pool.query.mockResolvedValue({ rows: [{ session_id: mockSessionId }] });

      const result = await ltiService.createLTISession(ltiContext);

      expect(result).toBe(mockSessionId);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO lti_sessions'),
        expect.arrayContaining([
          expect.any(String),
          mockPlatformId,
          mockTenantId,
          'user123'
        ])
      );
    });
  });

  describe('submitGrade', () => {
    it('should submit grade via LTI AGS', async () => {
      const sessionId = 'session123';
      const lineItemId = 'line123';
      const gradeData = {
        userId: 'user123',
        scoreGiven: 85,
        scoreMaximum: 100,
        comment: 'Good work'
      };

      const mockSession = {
        session_id: sessionId,
        tenant_id: mockTenantId,
        platform_id: mockPlatformId
      };

      const mockGrade = {
        grade_id: 'grade123',
        ...gradeData,
        created_at: new Date()
      };

      pool.query
        .mockResolvedValueOnce({ rows: [mockSession] }) // Session query
        .mockResolvedValueOnce({ rows: [mockGrade] }); // Grade insert

      const result = await ltiService.submitGrade(sessionId, lineItemId, gradeData);

      expect(result).toEqual(mockGrade);
      expect(pool.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO lti_grades'),
        expect.arrayContaining([
          expect.any(String),
          mockTenantId,
          mockPlatformId,
          sessionId,
          lineItemId,
          'user123',
          85,
          100,
          'Good work',
          'lti_passback'
        ])
      );
    });

    it('should throw error for invalid session', async () => {
      pool.query.mockResolvedValue({ rows: [] });

      await expect(
        ltiService.submitGrade('invalid_session', 'line123', {})
      ).rejects.toThrow('Invalid session');
    });
  });

  describe('syncRoster', () => {
    it('should sync roster from LMS via NRPS', async () => {
      const axios = require('axios');
      const platformId = mockPlatformId;
      const contextId = 'context123';
      const accessToken = 'token123';

      const mockPlatform = {
        platform_id: platformId,
        tenant_id: mockTenantId,
        token_endpoint: 'https://canvas.instructure.com/login/oauth2/token'
      };

      const mockMembers = [
        {
          user_id: 'user1',
          name: 'John Doe',
          email: 'john@example.com',
          roles: ['Instructor'],
          status: 'Active'
        },
        {
          user_id: 'user2',
          name: 'Jane Smith',
          email: 'jane@example.com',
          roles: ['Learner'],
          status: 'Active'
        }
      ];

      pool.query
        .mockResolvedValueOnce({ rows: [mockPlatform] }) // Platform query
        .mockResolvedValue({ rows: [] }); // Roster inserts

      axios.get.mockResolvedValue({
        data: { members: mockMembers }
      });

      const result = await ltiService.syncRoster(platformId, contextId, accessToken);

      expect(result).toEqual({ synced: 2 });
      expect(axios.get).toHaveBeenCalledWith(
        expect.stringContaining('/memberships'),
        expect.objectContaining({
          headers: expect.objectContaining({
            'Authorization': `Bearer ${accessToken}`
          })
        })
      );
      expect(pool.query).toHaveBeenCalledTimes(3); // 1 platform + 2 roster inserts
    });
  });
});
