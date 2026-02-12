/**
 * Tenant Context Middleware Unit Tests
 * Tests middleware logic without full server setup
 */

const { tenantContext } = require('./tenantContext');
const jwt = require('jsonwebtoken');

// Mock database
const mockClient = {
  query: jest.fn(),
  release: jest.fn()
};

jest.mock('../config/database', () => ({
  getClient: jest.fn(() => Promise.resolve(mockClient)),
  query: jest.fn()
}));

jest.mock('jsonwebtoken');

const { getClient } = require('../config/database');

describe('Tenant Context Middleware (Unit Tests)', () => {
  let req, res, next;

  beforeEach(() => {
    jest.clearAllMocks();
    
    req = {
      headers: {},
      user: null,
      tenantId: null,
      path: '/test'
    };
    
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      on: jest.fn()
    };
    
    next = jest.fn();
  });

  describe('Tenant ID extraction', () => {
    it('should extract tenant ID from authenticated JWT token', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      const userId = '22222222-2222-4222-8222-222222222222';
      
      req.headers.authorization = 'Bearer valid-token';
      
      jwt.verify.mockReturnValue({
        tenant_id: tenantId,
        user_id: userId,
        roles: ['admin']
      });

      mockClient.query.mockResolvedValueOnce({});

      await tenantContext(req, res, next);

      expect(req.tenant.id).toBe(tenantId);
      expect(req.tenant.user_id).toBe(userId);
      expect(next).toHaveBeenCalled();
    });

    it('should return 401 if no authorization header', async () => {
      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Unauthorized',
          message: 'Missing Authorization header'
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 if authorization header format is invalid', async () => {
      req.headers.authorization = 'InvalidFormat token';

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Unauthorized',
          message: expect.stringContaining('Invalid Authorization header format')
        })
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Tenant validation', () => {
    it('should return 403 if token does not contain tenant_id', async () => {
      req.headers.authorization = 'Bearer valid-token';
      
      jwt.verify.mockReturnValue({
        user_id: '22222222-2222-4222-8222-222222222222'
        // Missing tenant_id
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Forbidden',
          message: 'Token does not contain tenant_id'
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 if tenant_id format is invalid', async () => {
      req.headers.authorization = 'Bearer valid-token';
      
      jwt.verify.mockReturnValue({
        tenant_id: 'invalid-uuid-format',
        user_id: '22222222-2222-4222-8222-222222222222'
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Forbidden',
          message: 'Invalid tenant_id format'
        })
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Error handling', () => {
    it('should handle JWT token expiration', async () => {
      req.headers.authorization = 'Bearer expired-token';
      
      const error = new Error('Token expired');
      error.name = 'TokenExpiredError';
      jwt.verify.mockImplementation(() => {
        throw error;
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Unauthorized',
          message: 'Token has expired'
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should handle invalid JWT token', async () => {
      req.headers.authorization = 'Bearer invalid-token';
      
      const error = new Error('Invalid token');
      error.name = 'JsonWebTokenError';
      jwt.verify.mockImplementation(() => {
        throw error;
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Unauthorized',
          message: 'Invalid token'
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should handle database errors gracefully', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      req.headers.authorization = 'Bearer valid-token';
      
      jwt.verify.mockReturnValue({
        tenant_id: tenantId,
        user_id: '22222222-2222-4222-8222-222222222222'
      });

      mockClient.query.mockRejectedValueOnce(new Error('Database connection failed'));

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'Internal Server Error'
        })
      );
      expect(next).not.toHaveBeenCalled();
      expect(mockClient.release).toHaveBeenCalled();
    });
  });

  describe('Tenant isolation', () => {
    it('should set tenant context for database queries', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      req.headers.authorization = 'Bearer valid-token';
      
      jwt.verify.mockReturnValue({
        tenant_id: tenantId,
        user_id: '22222222-2222-4222-8222-222222222222',
        roles: ['admin']
      });

      mockClient.query.mockResolvedValueOnce({});

      await tenantContext(req, res, next);

      expect(req.tenant.id).toBe(tenantId);
      expect(mockClient.query).toHaveBeenCalledWith(
        'SET LOCAL app.current_tenant_id = $1',
        [tenantId]
      );
      expect(next).toHaveBeenCalled();
    });
  });
});
