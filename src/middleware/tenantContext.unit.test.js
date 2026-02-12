/**
 * Tenant Context Middleware Unit Tests
 * Tests middleware logic without full server setup
 */

const tenantContext = require('./tenantContext');

// Mock database
const mockClient = {
  query: jest.fn(),
  release: jest.fn()
};

jest.mock('../config/database', () => ({
  getClient: jest.fn(() => Promise.resolve(mockClient)),
  query: jest.fn()
}));

const { getClient } = require('../config/database');

describe('Tenant Context Middleware (Unit Tests)', () => {
  let req, res, next;

  beforeEach(() => {
    jest.clearAllMocks();
    
    req = {
      headers: {},
      user: null,
      tenantId: null
    };
    
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    
    next = jest.fn();
  });

  describe('Tenant ID extraction', () => {
    it('should extract tenant ID from authenticated user', async () => {
      req.user = {
        tenant_id: '11111111-1111-4111-8111-111111111111',
        user_id: '22222222-2222-4222-8222-222222222222'
      };

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          tenant_id: req.user.tenant_id,
          name: 'Test Tenant',
          status: 'active'
        }]
      });

      await tenantContext(req, res, next);

      expect(req.tenantId).toBe(req.user.tenant_id);
      expect(next).toHaveBeenCalled();
    });

    it('should extract tenant ID from custom header', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      req.headers['x-tenant-id'] = tenantId;

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          tenant_id: tenantId,
          name: 'Test Tenant',
          status: 'active'
        }]
      });

      await tenantContext(req, res, next);

      expect(req.tenantId).toBe(tenantId);
      expect(next).toHaveBeenCalled();
    });

    it('should extract tenant ID from subdomain', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      req.headers.host = 'tenant-a.eduos.com';

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          tenant_id: tenantId,
          subdomain: 'tenant-a',
          status: 'active'
        }]
      });

      await tenantContext(req, res, next);

      expect(req.tenantId).toBe(tenantId);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Tenant validation', () => {
    it('should reject inactive tenant', async () => {
      req.user = {
        tenant_id: '11111111-1111-4111-8111-111111111111'
      };

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          tenant_id: req.user.tenant_id,
          status: 'suspended'
        }]
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.stringContaining('suspended')
        })
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('should reject non-existent tenant', async () => {
      req.user = {
        tenant_id: '99999999-9999-4999-8999-999999999999'
      };

      mockClient.query.mockResolvedValueOnce({
        rows: []
      });

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Error handling', () => {
    it('should handle database errors gracefully', async () => {
      req.user = {
        tenant_id: '11111111-1111-4111-8111-111111111111'
      };

      mockClient.query.mockRejectedValueOnce(new Error('Database connection failed'));

      await tenantContext(req, res, next);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.any(String)
        })
      );
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Tenant isolation', () => {
    it('should set tenant context for database queries', async () => {
      const tenantId = '11111111-1111-4111-8111-111111111111';
      req.user = { tenant_id: tenantId };

      mockClient.query.mockResolvedValueOnce({
        rows: [{
          tenant_id: tenantId,
          status: 'active'
        }]
      });

      await tenantContext(req, res, next);

      expect(req.tenantId).toBe(tenantId);
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('tenant_id'),
        expect.arrayContaining([tenantId])
      );
    });
  });
});
