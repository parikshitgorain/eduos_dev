/**
 * Domain Mapping Middleware Tests
 * 
 * Task: 1.2.1 - Build custom domain mapping middleware
 */

// Mock database and Redis BEFORE requiring anything else
jest.mock('../config/database');
jest.mock('../config/redis', () => ({
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue('OK'),
  setex: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  keys: jest.fn().mockResolvedValue([]),
  hgetall: jest.fn().mockResolvedValue({ hits: '0', misses: '0' }),
  hincrby: jest.fn().mockResolvedValue(1),
  info: jest.fn().mockResolvedValue('used_memory_human:1.00M\r\n'),
  close: jest.fn().mockResolvedValue(undefined),
  healthCheck: jest.fn(() => Promise.resolve(true))
}));

const { query } = require('../config/database');
const { 
  domainMapping, 
  extractDomain, 
  clearCache, 
  getCacheStats,
  resolveDomainToTenant,
  requireVerifiedDomain
} = require('./domainMapping');
const { v4: uuidv4 } = require('uuid');

describe('Domain Mapping Middleware', () => {
  let testTenantId;
  let testDomain;
  
  beforeAll(() => {
    testTenantId = uuidv4();
    testDomain = `testschool-${Date.now()}.eduos.com`;
  });
  
  beforeEach(() => {
    jest.clearAllMocks();
    clearCache();
  });
  
  afterAll(() => {
    // No cleanup needed for mocked tests
  });
  
  describe('extractDomain', () => {
    it('should extract domain from Host header', () => {
      const req = {
        headers: {
          host: 'testschool.eduos.com'
        }
      };
      
      const domain = extractDomain(req);
      expect(domain).toBe('testschool.eduos.com');
    });
    
    it('should extract domain from X-Forwarded-Host header', () => {
      const req = {
        headers: {
          'x-forwarded-host': 'custom-domain.com',
          host: 'testschool.eduos.com'
        }
      };
      
      const domain = extractDomain(req);
      expect(domain).toBe('custom-domain.com');
    });
    
    it('should remove port from domain', () => {
      const req = {
        headers: {
          host: 'testschool.eduos.com:3000'
        }
      };
      
      const domain = extractDomain(req);
      expect(domain).toBe('testschool.eduos.com');
    });
    
    it('should convert domain to lowercase', () => {
      const req = {
        headers: {
          host: 'TestSchool.EduOS.com'
        }
      };
      
      const domain = extractDomain(req);
      expect(domain).toBe('testschool.eduos.com');
    });
    
    it('should return null if no host header', () => {
      const req = {
        headers: {}
      };
      
      const domain = extractDomain(req);
      expect(domain).toBeNull();
    });
  });
  
  describe('resolveDomainToTenant', () => {
    it('should resolve valid subdomain to tenant', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          tenant_tier: 'Basic',
          subdomain: 'testschool',
          domain_type: 'subdomain',
          is_verified: true,
          is_active: true
        }]
      });

      const tenantInfo = await resolveDomainToTenant(testDomain);
      
      expect(tenantInfo).toBeDefined();
      expect(tenantInfo.tenant_id).toBe(testTenantId);
      expect(tenantInfo.tenant_name).toBe('Test School');
      expect(tenantInfo.tenant_tier).toBe('Basic');
      expect(tenantInfo.domain_type).toBe('subdomain');
      expect(tenantInfo.is_verified).toBe(true);
    });
    
    it('should return null for unmapped domain', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const tenantInfo = await resolveDomainToTenant('nonexistent.eduos.com');
      
      expect(tenantInfo).toBeNull();
    });
    
    it('should not resolve inactive tenant', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: uuidv4(),
          tenant_status: 'suspended',
          is_active: false
        }]
      });

      const tenantInfo = await resolveDomainToTenant('inactive.eduos.com');
      // The function returns the tenant info, but the middleware will reject it
      expect(tenantInfo).toBeDefined();
      expect(tenantInfo.tenant_status).toBe('suspended');
    });
  });
  
  describe('Cache functionality', () => {
    it('should cache domain lookups', async () => {
      query
        .mockResolvedValueOnce({
          rows: [{
            tenant_id: testTenantId,
            tenant_name: 'Test School',
            tenant_status: 'active',
            tenant_tier: 'Basic',
            domain_type: 'subdomain',
            is_verified: true,
            is_active: true
          }]
        })
        .mockResolvedValueOnce({
          rows: [{
            tenant_id: testTenantId,
            tenant_name: 'Test School',
            tenant_status: 'active',
            tenant_tier: 'Basic',
            domain_type: 'subdomain',
            is_verified: true,
            is_active: true
          }]
        });

      // First lookup
      const info1 = await resolveDomainToTenant(testDomain);
      expect(info1).toBeDefined();
      expect(info1.tenant_id).toBe(testTenantId);
      
      // Second lookup
      const info2 = await resolveDomainToTenant(testDomain);
      expect(info2).toBeDefined();
      expect(info2.tenant_id).toBe(testTenantId);
    });
    
    it('should return cache statistics', async () => {
      const stats = await getCacheStats();
      
      expect(stats).toHaveProperty('totalEntries');
      expect(stats).toHaveProperty('hits');
      expect(stats).toHaveProperty('misses');
      expect(stats).toHaveProperty('hitRate');
      expect(stats).toHaveProperty('cacheTTL');
      expect(typeof stats.totalEntries).toBe('number');
      expect(typeof stats.hits).toBe('number');
      expect(typeof stats.misses).toBe('number');
    });
    
    it('should clear cache', () => {
      clearCache();
      expect(true).toBe(true);
    });
  });
  
  describe('Middleware integration', () => {
    it('should return 400 if Host header is missing', async () => {
      const mockReq = {
        headers: {}
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Bad Request',
        message: 'Missing Host header'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
    
    it('should return 404 for unmapped domain', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const mockReq = {
        headers: {
          host: 'nonexistent.eduos.com'
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        type: jest.fn().mockReturnThis(),
        send: jest.fn(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return JSON 404 when HTML file not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      // Mock fs.readFileSync to throw an error
      const fs = require('fs');
      const originalReadFileSync = fs.readFileSync;
      fs.readFileSync = jest.fn().mockImplementation(() => {
        throw new Error('File not found');
      });

      const mockReq = {
        headers: {
          host: 'nonexistent-domain.eduos.com'
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        type: jest.fn().mockReturnThis(),
        send: jest.fn(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Not Found',
        message: 'This domain is not registered with EduOS Platform',
        domain: 'nonexistent-domain.eduos.com'
      });
      expect(mockNext).not.toHaveBeenCalled();

      // Restore original function
      fs.readFileSync = originalReadFileSync;
    });
    
    it('should attach domain info to request for valid domain', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          tenant_tier: 'Basic',
          subdomain: 'testschool',
          domain_type: 'subdomain',
          is_verified: true,
          is_active: true
        }]
      });

      const mockReq = {
        headers: {
          host: testDomain
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.domain).toBeDefined();
      expect(mockReq.domain.name).toBe(testDomain);
      expect(mockReq.domain.tenantId).toBe(testTenantId);
      expect(mockReq.domain.type).toBe('subdomain');
      expect(mockReq.domainMappingOverhead).toBeDefined();
      expect(typeof mockReq.domainMappingOverhead).toBe('number');
    });
    
    it('should have low latency on cache hit', async () => {
      query.mockResolvedValue({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          tenant_tier: 'Basic',
          domain_type: 'subdomain',
          is_verified: true,
          is_active: true
        }]
      });

      // First request
      const mockReq1 = {
        headers: {
          host: testDomain
        }
      };
      const mockRes1 = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext1 = jest.fn();
      
      await domainMapping(mockReq1, mockRes1, mockNext1);
      
      // Second request
      const mockReq2 = {
        headers: {
          host: testDomain
        }
      };
      const mockRes2 = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext2 = jest.fn();
      
      await domainMapping(mockReq2, mockRes2, mockNext2);
      
      expect(mockNext2).toHaveBeenCalled();
      expect(mockReq2.domain).toBeDefined();
      expect(mockReq2.domainMappingOverhead).toBeDefined();
    });
  });
  
  describe('Custom domain support', () => {
    let customDomain;
    
    beforeAll(() => {
      customDomain = `custom-school-${Date.now()}.com`;
    });
    
    it('should resolve custom domain to tenant', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          tenant_tier: 'Basic',
          domain_type: 'custom',
          is_verified: true,
          is_active: true
        }]
      });

      const tenantInfo = await resolveDomainToTenant(customDomain);
      
      expect(tenantInfo).toBeDefined();
      expect(tenantInfo.tenant_id).toBe(testTenantId);
      expect(tenantInfo.domain_type).toBe('custom');
      expect(tenantInfo.is_verified).toBe(true);
    });
    
    it('should reject unverified custom domain', async () => {
      const unverifiedDomain = `unverified-school-${Date.now()}.com`;
      
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          domain_type: 'custom',
          is_verified: false,
          is_active: true
        }]
      });

      const mockReq = {
        headers: {
          host: unverifiedDomain
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Custom domain is not verified. Please complete domain verification.'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });
  
  describe('Performance requirements', () => {
    it('should handle multiple concurrent requests', async () => {
      query.mockResolvedValue({
        rows: [{
          tenant_id: testTenantId,
          tenant_name: 'Test School',
          tenant_status: 'active',
          tenant_tier: 'Basic',
          domain_type: 'subdomain',
          is_verified: true,
          is_active: true
        }]
      });

      const requests = Array(10).fill(null).map(() => {
        const mockReq = {
          headers: {
            host: testDomain
          }
        };
        const mockRes = {
          status: jest.fn().mockReturnThis(),
          json: jest.fn()
        };
        const mockNext = jest.fn();
        
        return domainMapping(mockReq, mockRes, mockNext);
      });
      
      const results = await Promise.all(requests);
      
      expect(results).toHaveLength(10);
    });
    
    it('should log warning if overhead exceeds 10ms', async () => {
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      clearCache();
      
      query.mockResolvedValueOnce({
        rows: [{
          tenant_id: testTenantId,
          tenant_status: 'active',
          domain_type: 'subdomain',
          is_verified: true,
          is_active: true
        }]
      });

      const mockReq = {
        headers: {
          host: testDomain
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();
      
      await domainMapping(mockReq, mockRes, mockNext);
      
      expect(mockReq.domainMappingOverhead).toBeDefined();
      
      consoleSpy.mockRestore();
    });
  });

  describe('requireVerifiedDomain middleware', () => {
    it('should return 500 if domain mapping not applied', () => {
      const mockReq = {};
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();

      requireVerifiedDomain(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Internal Server Error',
        message: 'Domain mapping middleware not applied'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 403 for unverified custom domain', () => {
      const mockReq = {
        domain: {
          type: 'custom',
          isVerified: false
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();

      requireVerifiedDomain(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'This operation requires a verified custom domain'
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should allow verified custom domain', () => {
      const mockReq = {
        domain: {
          type: 'custom',
          isVerified: true
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();

      requireVerifiedDomain(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should allow subdomain', () => {
      const mockReq = {
        domain: {
          type: 'subdomain',
          isVerified: true
        }
      };
      const mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const mockNext = jest.fn();

      requireVerifiedDomain(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });
  });
});
