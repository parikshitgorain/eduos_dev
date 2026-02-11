/**
 * EduOS Platform - Authentication Routes Tests
 * 
 * Unit tests for OAuth2/OIDC authentication endpoints
 */

// Mock dependencies before requiring
jest.mock('../config/database');
jest.mock('../services/authService');
jest.mock('../services/rbacService');

const request = require('supertest');
const express = require('express');
const authRoutes = require('./auth');
const { query } = require('../config/database');
const authService = require('../services/authService');
const rbacService = require('../services/rbacService');
const { v4: uuidv4 } = require('uuid');

// Create a minimal Express app for testing
const app = express();
app.use(express.json());
app.use('/auth', authRoutes);

describe('Authentication Routes', () => {
  let testTenantId;
  let testUserId;
  let testAccessToken;
  let testRefreshToken;

  beforeAll(() => {
    testTenantId = uuidv4();
    testUserId = uuidv4();
    testAccessToken = 'test.access.token';
    testRefreshToken = 'test.refresh.token';

    // Set test environment variables
    process.env.JWT_SECRET = 'test-secret-key-for-testing-only';
    process.env.JWT_EXPIRES_IN = '1h';
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
    process.env.JWT_ISSUER = 'eduos-test';
    process.env.JWT_AUDIENCE = 'eduos-api-test';
    process.env.BASE_URL = 'http://localhost:3000';
  });

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock authService methods
    authService.getDiscoveryDocument = jest.fn().mockReturnValue({
      issuer: 'eduos-test',
      authorization_endpoint: 'http://localhost:3000/auth/google/login',
      token_endpoint: 'http://localhost:3000/auth/token',
      userinfo_endpoint: 'http://localhost:3000/auth/userinfo',
      jwks_uri: 'http://localhost:3000/auth/.well-known/jwks.json',
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: ['openid', 'email', 'profile'],
      claims_supported: ['sub', 'email', 'name']
    });
    
    authService.getJWKS = jest.fn().mockReturnValue({
      keys: []
    });
  });

  afterAll(() => {
    // No cleanup needed for mocked tests
  });

  describe('GET /.well-known/openid-configuration', () => {
    test('should return OIDC discovery document', async () => {
      const response = await request(app)
        .get('/auth/.well-known/openid-configuration')
        .expect(200);

      expect(response.body).toHaveProperty('issuer');
      expect(response.body).toHaveProperty('authorization_endpoint');
      expect(response.body).toHaveProperty('token_endpoint');
      expect(response.body).toHaveProperty('userinfo_endpoint');
      expect(response.body).toHaveProperty('jwks_uri');
      expect(response.body).toHaveProperty('response_types_supported');
      expect(response.body.response_types_supported).toContain('code');
      expect(response.body).toHaveProperty('code_challenge_methods_supported');
      expect(response.body.code_challenge_methods_supported).toContain('S256');
    });
  });

  describe('GET /.well-known/jwks.json', () => {
    test('should return JWKS document', async () => {
      const response = await request(app)
        .get('/auth/.well-known/jwks.json')
        .expect(200);

      expect(response.body).toHaveProperty('keys');
      expect(Array.isArray(response.body.keys)).toBe(true);
    });
  });

  describe('GET /auth/:provider/login', () => {
    test('should reject request without tenant_id', async () => {
      const response = await request(app)
        .get('/auth/google/login')
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toContain('tenant_id');
    });

    test('should reject invalid provider', async () => {
      const response = await request(app)
        .get('/auth/invalid/login')
        .query({ tenant_id: testTenantId })
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toContain('Invalid provider');
    });

    test('should reject non-existent tenant', async () => {
      query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const response = await request(app)
        .get('/auth/google/login')
        .query({ tenant_id: '00000000-0000-0000-0000-000000000000' })
        .expect(404);

      expect(response.body.error).toBe('Not Found');
      expect(response.body.message).toContain('Tenant not found');
    });

    test('should generate authorization URL for google', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          status: 'active'
        }],
        rowCount: 1
      });

      authService.getAuthorizationUrl.mockReturnValueOnce({
        url: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=test',
        state: 'test-state-123'
      });

      const response = await request(app)
        .get('/auth/google/login')
        .query({ tenant_id: testTenantId })
        .expect(200);

      expect(response.body).toHaveProperty('authorization_url');
      expect(response.body).toHaveProperty('state');
      expect(response.body.provider).toBe('google');
    });
  });

  describe('POST /auth/token/refresh', () => {
    test('should refresh access token with valid refresh token', async () => {
      authService.refreshAccessToken.mockResolvedValueOnce({
        accessToken: 'new.access.token',
        refreshToken: 'new.refresh.token',
        expiresIn: 3600
      });

      const response = await request(app)
        .post('/auth/token/refresh')
        .send({ refresh_token: testRefreshToken })
        .expect(200);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
      expect(response.body).toHaveProperty('token_type');
      expect(response.body).toHaveProperty('expires_in');
      expect(response.body.token_type).toBe('Bearer');
      expect(response.body.expires_in).toBe(3600);
    });

    test('should reject request without refresh token', async () => {
      const response = await request(app)
        .post('/auth/token/refresh')
        .send({})
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toContain('refresh_token is required');
    });

    test('should reject invalid refresh token', async () => {
      authService.refreshAccessToken.mockRejectedValueOnce(
        new Error('Invalid refresh token')
      );

      const response = await request(app)
        .post('/auth/token/refresh')
        .send({ refresh_token: 'invalid.token.here' })
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });
  });

  describe('POST /auth/token/verify', () => {
    test('should verify valid token', async () => {
      authService.verifyToken.mockReturnValueOnce({
        sub: testUserId,
        tenant_id: testTenantId,
        email: 'test@example.com',
        roles: ['user']
      });

      const response = await request(app)
        .post('/auth/token/verify')
        .send({ token: testAccessToken })
        .expect(200);

      expect(response.body.valid).toBe(true);
      expect(response.body).toHaveProperty('payload');
      expect(response.body.payload.sub).toBe(testUserId);
      expect(response.body.payload.tenant_id).toBe(testTenantId);
    });

    test('should reject request without token', async () => {
      const response = await request(app)
        .post('/auth/token/verify')
        .send({})
        .expect(400);

      expect(response.body.error).toBe('Bad Request');
      expect(response.body.message).toContain('token is required');
    });

    test('should reject invalid token', async () => {
      authService.verifyToken.mockImplementationOnce(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .post('/auth/token/verify')
        .send({ token: 'invalid.token.here' })
        .expect(401);

      expect(response.body.valid).toBe(false);
    });
  });

  describe('GET /auth/userinfo', () => {
    test('should return user info with valid token', async () => {
      authService.verifyToken.mockReturnValueOnce({
        sub: testUserId,
        tenant_id: testTenantId,
        email: 'test@example.com'
      });

      query.mockResolvedValueOnce({
        rows: [{
          user_id: testUserId,
          email: 'test@example.com',
          first_name: 'Test',
          last_name: 'User',
          tenant_id: testTenantId,
          roles: ['user']
        }]
      });

      const response = await request(app)
        .get('/auth/userinfo')
        .set('Authorization', `Bearer ${testAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('sub');
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('name');
      expect(response.body).toHaveProperty('tenant_id');
      expect(response.body).toHaveProperty('roles');
      expect(response.body.sub).toBe(testUserId);
      expect(response.body.email).toBe('test@example.com');
      expect(response.body.tenant_id).toBe(testTenantId);
    });

    test('should reject request without authorization header', async () => {
      const response = await request(app)
        .get('/auth/userinfo')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
      expect(response.body.message).toContain('Authorization header');
    });

    test('should reject request with invalid token', async () => {
      authService.verifyToken.mockImplementationOnce(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .get('/auth/userinfo')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });

    test('should reject request with malformed authorization header', async () => {
      const response = await request(app)
        .get('/auth/userinfo')
        .set('Authorization', 'InvalidFormat')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });
  });

  describe('POST /auth/logout', () => {
    test('should logout successfully with valid token', async () => {
      authService.verifyToken.mockReturnValueOnce({
        sub: testUserId,
        tenant_id: testTenantId
      });

      query.mockResolvedValueOnce({ rows: [] }); // INSERT audit log

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', `Bearer ${testAccessToken}`)
        .expect(200);

      expect(response.body.message).toContain('Logged out successfully');
    });

    test('should logout successfully without token', async () => {
      const response = await request(app)
        .post('/auth/logout')
        .expect(200);

      expect(response.body.message).toContain('Logged out successfully');
    });
  });

  describe('GET /auth/permissions', () => {
    test('should return user permissions with valid token', async () => {
      authService.verifyToken.mockReturnValueOnce({
        sub: testUserId,
        tenant_id: testTenantId
      });

      rbacService.getUserPermissions.mockResolvedValueOnce({
        roles: ['teacher'],
        permissions: ['read:students', 'write:grades'],
        hierarchy: {
          description: 'SuperAdmin > InstituteAdmin > CenterAdmin > Teacher > Student',
          levels: {
            '0': 'SuperAdmin',
            '1': 'InstituteAdmin',
            '2': 'CenterAdmin',
            '3': 'Teacher',
            '4': 'Student'
          }
        }
      });

      rbacService.getUserRoles.mockResolvedValueOnce(['teacher']);

      const response = await request(app)
        .get('/auth/permissions')
        .set('Authorization', `Bearer ${testAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user_id');
      expect(response.body).toHaveProperty('tenant_id');
      expect(response.body).toHaveProperty('permissions');
      expect(response.body).toHaveProperty('roles');
      expect(response.body.user_id).toBe(testUserId);
      expect(response.body.tenant_id).toBe(testTenantId);
      // The route returns roles and permissions at the top level
      expect(Array.isArray(response.body.roles)).toBe(true);
      expect(typeof response.body.permissions).toBe('object');
    });

    test('should reject request without authorization header', async () => {
      const response = await request(app)
        .get('/auth/permissions')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
      expect(response.body.message).toContain('Authorization header');
    });

    test('should reject request with invalid token', async () => {
      authService.verifyToken.mockImplementationOnce(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .get('/auth/permissions')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });
  });

  describe('GET /auth/permissions/fields/:resourceType', () => {
    test('should return field-level permissions for a resource type', async () => {
      authService.verifyToken.mockReturnValueOnce({
        sub: testUserId,
        tenant_id: testTenantId
      });

      rbacService.getUserFieldPermissions.mockResolvedValueOnce({
        first_name: { read: true, write: true },
        email: { read: true, write: false },
        grade: { read: true, write: true }
      });

      const response = await request(app)
        .get('/auth/permissions/fields/student')
        .set('Authorization', `Bearer ${testAccessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('user_id');
      expect(response.body).toHaveProperty('tenant_id');
      expect(response.body).toHaveProperty('resource_type');
      expect(response.body).toHaveProperty('field_permissions');
      expect(response.body.resource_type).toBe('student');
      // field_permissions is an object, not an array
      expect(typeof response.body.field_permissions).toBe('object');
      expect(response.body.field_permissions).toHaveProperty('first_name');
    });

    test('should reject request without authorization header', async () => {
      const response = await request(app)
        .get('/auth/permissions/fields/student')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });

    test('should reject request with invalid token', async () => {
      authService.verifyToken.mockImplementationOnce(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .get('/auth/permissions/fields/student')
        .set('Authorization', 'Bearer invalid.token.here')
        .expect(401);

      expect(response.body.error).toBe('Unauthorized');
    });
  });

  describe('GET /auth/:provider/callback', () => {
    test('should handle OAuth error in callback', async () => {
      const response = await request(app)
        .get('/auth/google/callback')
        .query({
          error: 'access_denied',
          error_description: 'User denied access'
        })
        .expect(400);

      expect(response.body.error).toBe('OAuth2 Error');
      expect(response.body.message).toBe('User denied access');
    });

    test('should reject callback without code', async () => {
      const response = await request(app)
        .get('/auth/google/callback')
        .query({
          state: 'test-state'
        })
        .expect(400);

      expect(response.body.message).toBe('Missing code or state parameter');
    });

    test('should reject callback without state', async () => {
      const response = await request(app)
        .get('/auth/google/callback')
        .query({
          code: 'test-code'
        })
        .expect(400);

      expect(response.body.message).toBe('Missing code or state parameter');
    });

    test('should create new user on first login', async () => {
      const newUserId = uuidv4();

      authService.handleCallback.mockResolvedValueOnce({
        email: 'newuser@example.com',
        tenantId: testTenantId,
        name: 'New User',
        givenName: 'New',
        familyName: 'User',
        providerId: 'google-123456'
      });

      query
        .mockResolvedValueOnce({ rows: [], rowCount: 0 }) // SELECT user (not found)
        .mockResolvedValueOnce({ // INSERT new user
          rows: [{
            user_id: newUserId,
            email: 'newuser@example.com',
            tenant_id: testTenantId,
            roles: ['user']
          }],
          rowCount: 1
        })
        .mockResolvedValueOnce({ rows: [], rowCount: 1 }); // INSERT audit log

      authService.generateAccessToken.mockReturnValueOnce('new.access.token');
      authService.generateRefreshToken.mockReturnValueOnce('new.refresh.token');

      const response = await request(app)
        .get('/auth/google/callback')
        .query({
          code: 'test-code',
          state: 'test-state'
        })
        .expect(200);

      expect(response.body).toHaveProperty('access_token');
      expect(response.body).toHaveProperty('refresh_token');
      expect(response.body.user.email).toBe('newuser@example.com');
      expect(response.body.user.roles).toContain('user');
    });

    test('should reject login for inactive user', async () => {
      authService.handleCallback.mockResolvedValueOnce({
        email: 'inactive@example.com',
        tenantId: testTenantId,
        name: 'Inactive User',
        providerId: 'google-inactive'
      });

      query.mockResolvedValueOnce({
        rows: [{
          user_id: uuidv4(),
          email: 'inactive@example.com',
          status: 'suspended'
        }],
        rowCount: 1
      });

      const response = await request(app)
        .get('/auth/google/callback')
        .query({
          code: 'test-code',
          state: 'test-state'
        })
        .expect(403);

      expect(response.body.message).toBe('User account is not active');
    });
  });

  describe('OIDC Standard Compliance', () => {
    test('should expose required OIDC endpoints', async () => {
      const discovery = await request(app)
        .get('/auth/.well-known/openid-configuration')
        .expect(200);

      expect(discovery.body).toHaveProperty('authorization_endpoint');
      expect(discovery.body).toHaveProperty('token_endpoint');
      expect(discovery.body).toHaveProperty('userinfo_endpoint');
      expect(discovery.body).toHaveProperty('jwks_uri');
    });

    test('should support required OIDC scopes', async () => {
      const discovery = await request(app)
        .get('/auth/.well-known/openid-configuration')
        .expect(200);

      expect(discovery.body.scopes_supported).toContain('openid');
      expect(discovery.body.scopes_supported).toContain('email');
      expect(discovery.body.scopes_supported).toContain('profile');
    });

    test('should support required OIDC claims', async () => {
      const discovery = await request(app)
        .get('/auth/.well-known/openid-configuration')
        .expect(200);

      expect(discovery.body.claims_supported).toContain('sub');
      expect(discovery.body.claims_supported).toContain('email');
      expect(discovery.body.claims_supported).toContain('name');
    });
  });
});
