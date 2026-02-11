const minorsProtectionService = require('./minorsProtectionService');
const consentService = require('./consentService');
const pool = require('../config/database');

// Mock the database pool
jest.mock('../config/database');

describe('Minors Protection Service', () => {
  let mockClient;
  
  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn(() => Promise.resolve(mockClient));
    jest.clearAllMocks();
  });
  
  describe('calculateAge', () => {
    it('should calculate age correctly', () => {
      const dob = new Date('2010-01-15');
      const age = minorsProtectionService.calculateAge(dob);
      
      // Age should be around 16 (as of Feb 2026)
      expect(age).toBeGreaterThanOrEqual(15);
      expect(age).toBeLessThanOrEqual(17);
    });
    
    it('should handle birthday not yet occurred this year', () => {
      const dob = new Date('2010-12-31');
      const age = minorsProtectionService.calculateAge(dob);
      
      expect(age).toBeGreaterThanOrEqual(15);
      expect(age).toBeLessThanOrEqual(16);
    });
    
    it('should return 0 for birth this year', () => {
      const dob = new Date('2026-01-01');
      const age = minorsProtectionService.calculateAge(dob);
      
      expect(age).toBe(0);
    });
  });
  
  describe('checkIfMinor', () => {
    it('should identify a minor correctly', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      const dob = new Date('2010-01-15');
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: dob }] }); // SELECT
      
      const result = await minorsProtectionService.checkIfMinor(userId, tenantId);
      
      expect(result.isMinor).toBe(true);
      expect(result.age).toBeLessThan(18);
      expect(result.dateOfBirth).toEqual(dob);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should identify an adult correctly', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      const dob = new Date('2000-01-15');
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: dob }] }); // SELECT
      
      const result = await minorsProtectionService.checkIfMinor(userId, tenantId);
      
      expect(result.isMinor).toBe(false);
      expect(result.age).toBeGreaterThanOrEqual(18);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if user not found', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }); // SELECT - no user
      
      await expect(
        minorsProtectionService.checkIfMinor(userId, tenantId)
      ).rejects.toThrow('User not found');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if date of birth not set', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: null }] }); // SELECT
      
      await expect(
        minorsProtectionService.checkIfMinor(userId, tenantId)
      ).rejects.toThrow('Date of birth not set for user');
      
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('requestParentalConsent', () => {
    it('should create parental consent request for minor', async () => {
      const studentId = 'student-123';
      const guardianId = 'guardian-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      const requestId = 'request-123';
      const expiresAt = new Date(Date.now() + 30 * 86400000);
      
      // Mock checkIfMinor
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // set_config for checkIfMinor
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // checkIfMinor SELECT
        .mockResolvedValueOnce({ rows: [{ guardian_id: guardianId }] }) // guardian check
        .mockResolvedValueOnce({ 
          rows: [{ 
            request_id: requestId,
            student_id: studentId,
            guardian_id: guardianId,
            purpose,
            status: 'pending',
            expires_at: expiresAt
          }] 
        }) // INSERT request
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
      const result = await minorsProtectionService.requestParentalConsent(
        studentId,
        guardianId,
        purpose,
        tenantId
      );
      
      expect(result.request_id).toBe(requestId);
      expect(result.status).toBe('pending');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if user is not a minor', async () => {
      const studentId = 'student-123';
      const guardianId = 'guardian-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // set_config for checkIfMinor
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2000-01-15') }] }) // adult
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      await expect(
        minorsProtectionService.requestParentalConsent(
          studentId,
          guardianId,
          purpose,
          tenantId
        )
      ).rejects.toThrow('User is not a minor');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if guardian not found', async () => {
      const studentId = 'student-123';
      const guardianId = 'guardian-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // set_config for checkIfMinor
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // minor
        .mockResolvedValueOnce({ rows: [] }) // guardian not found
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      await expect(
        minorsProtectionService.requestParentalConsent(
          studentId,
          guardianId,
          purpose,
          tenantId
        )
      ).rejects.toThrow('Guardian not found or not linked to student');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('approveParentalConsent', () => {
    it('should approve pending consent request', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      const studentId = 'student-123';
      
      const request = {
        request_id: requestId,
        student_id: studentId,
        guardian_id: guardianId,
        purpose: 'data_processing',
        status: 'pending',
        expires_at: new Date(Date.now() + 10 * 86400000) // 10 days from now
      };
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [request] }) // SELECT request
        .mockResolvedValueOnce({ rows: [] }) // UPDATE request
        .mockResolvedValueOnce({ rows: [] }) // INSERT consent
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
      const result = await minorsProtectionService.approveParentalConsent(
        requestId,
        guardianId,
        tenantId
      );
      
      expect(result.status).toBe('approved');
      expect(result.consent_id).toBeDefined();
      expect(result.next_review_date).toBeDefined();
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if request not found', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [] }) // SELECT - not found
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      await expect(
        minorsProtectionService.approveParentalConsent(
          requestId,
          guardianId,
          tenantId
        )
      ).rejects.toThrow('Consent request not found or guardian mismatch');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if request already approved', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      const request = {
        request_id: requestId,
        status: 'approved',
        expires_at: new Date(Date.now() + 10 * 86400000)
      };
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [request] }) // SELECT request
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      await expect(
        minorsProtectionService.approveParentalConsent(
          requestId,
          guardianId,
          tenantId
        )
      ).rejects.toThrow('Consent request already approved');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should throw error if request expired', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      const request = {
        request_id: requestId,
        status: 'pending',
        expires_at: new Date(Date.now() - 86400000) // 1 day ago
      };
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [request] }) // SELECT request
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      await expect(
        minorsProtectionService.approveParentalConsent(
          requestId,
          guardianId,
          tenantId
        )
      ).rejects.toThrow('Consent request has expired');
      
      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('denyParentalConsent', () => {
    it('should deny pending consent request', async () => {
      const requestId = 'request-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      const reason = 'Privacy concerns';
      
      const request = {
        request_id: requestId,
        student_id: 'student-123',
        guardian_id: guardianId,
        purpose: 'marketing',
        status: 'pending'
      };
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [request] }) // SELECT request
        .mockResolvedValueOnce({ rows: [] }) // UPDATE request
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
      const result = await minorsProtectionService.denyParentalConsent(
        requestId,
        guardianId,
        tenantId,
        reason
      );
      
      expect(result.status).toBe('denied');
      expect(result.reason).toBe(reason);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getPendingConsentRequests', () => {
    it('should return pending requests for guardian', async () => {
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      const requests = [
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
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: requests }); // SELECT
      
      const result = await minorsProtectionService.getPendingConsentRequests(
        guardianId,
        tenantId
      );
      
      expect(result).toHaveLength(2);
      expect(result[0].request_id).toBe('req-1');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getMinorProtectionStatus', () => {
    it('should return protection status for minor', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      
      // Mock checkIfMinor
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // minor
        .mockResolvedValueOnce({ rows: [] }) // set_config for getUserConsents
        .mockResolvedValueOnce({ rows: [] }); // getUserConsents
      
      const result = await minorsProtectionService.getMinorProtectionStatus(
        userId,
        tenantId
      );
      
      expect(result.isMinor).toBe(true);
      expect(result.enhancedProtections).toBe(true);
      expect(result.restrictions).toContain('marketing_communications_restricted');
      expect(result.restrictions).toContain('third_party_sharing_prohibited');
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return no protections for adult', async () => {
      const userId = 'user-123';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2000-01-15') }] }); // adult
      
      const result = await minorsProtectionService.getMinorProtectionStatus(
        userId,
        tenantId
      );
      
      expect(result.isMinor).toBe(false);
      expect(result.enhancedProtections).toBe(false);
      expect(result.restrictions).toEqual([]);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('checkMinorConsent', () => {
    it('should check consent for minor with parental consent', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      // Mock checkIfMinor
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // minor
        .mockResolvedValueOnce({ rows: [] }) // set_config for getConsent
        .mockResolvedValueOnce({ 
          rows: [{ 
            consent_id: 'consent-123',
            guardian_id: 'guardian-123',
            status: 'granted'
          }] 
        }); // getConsent
      
      const result = await minorsProtectionService.checkMinorConsent(
        userId,
        purpose,
        tenantId
      );
      
      expect(result.hasConsent).toBe(true);
      expect(result.requiresParentalConsent).toBe(true);
      expect(result.isMinor).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return false for minor without parental consent', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // minor
        .mockResolvedValueOnce({ rows: [] }) // set_config for getConsent
        .mockResolvedValueOnce({ rows: [] }); // no consent
      
      const result = await minorsProtectionService.checkMinorConsent(
        userId,
        purpose,
        tenantId
      );
      
      expect(result.hasConsent).toBe(false);
      expect(result.requiresParentalConsent).toBe(true);
      expect(result.isMinor).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should check regular consent for adult', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      // Mock adult user
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2000-01-15') }] }) // adult
        .mockResolvedValueOnce({ rows: [] }) // set_config for hasConsent
        .mockResolvedValueOnce({ rows: [{ status: 'granted' }] }); // hasConsent
      
      const result = await minorsProtectionService.checkMinorConsent(
        userId,
        purpose,
        tenantId
      );
      
      expect(result.hasConsent).toBe(true);
      expect(result.requiresParentalConsent).toBe(false);
      expect(result.isMinor).toBe(false);
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should return false for minor with consent but no guardian_id', async () => {
      const userId = 'user-123';
      const purpose = 'data_processing';
      const tenantId = 'tenant-123';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [{ date_of_birth: new Date('2010-01-15') }] }) // minor
        .mockResolvedValueOnce({ rows: [] }) // set_config for getConsent
        .mockResolvedValueOnce({ 
          rows: [{ 
            consent_id: 'consent-123',
            guardian_id: null, // No guardian
            status: 'granted'
          }] 
        }); // getConsent
      
      const result = await minorsProtectionService.checkMinorConsent(
        userId,
        purpose,
        tenantId
      );
      
      expect(result.hasConsent).toBe(false);
      expect(result.requiresParentalConsent).toBe(true);
      expect(result.isMinor).toBe(true);
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('getConsentsRequiringReview', () => {
    it('should return consents needing review', async () => {
      const tenantId = 'tenant-123';
      
      const consents = [
        {
          consent_id: 'consent-1',
          user_id: 'user-1',
          purpose: 'data_processing',
          next_review_date: new Date('2026-01-01'),
          first_name: 'John',
          last_name: 'Doe'
        }
      ];
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: consents }); // SELECT
      
      const result = await minorsProtectionService.getConsentsRequiringReview(tenantId);
      
      expect(result).toHaveLength(1);
      expect(result[0].consent_id).toBe('consent-1');
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
  
  describe('reverifyConsent', () => {
    it('should extend consent when approved', async () => {
      const consentId = 'consent-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      const consent = {
        consent_id: consentId,
        user_id: 'user-123',
        guardian_id: guardianId,
        purpose: 'data_processing',
        status: 'granted'
      };
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [consent] }) // SELECT consent
        .mockResolvedValueOnce({ rows: [] }) // UPDATE consent
        .mockResolvedValueOnce({ rows: [] }) // INSERT audit
        .mockResolvedValueOnce({ rows: [] }); // COMMIT
      
      const result = await minorsProtectionService.reverifyConsent(
        consentId,
        guardianId,
        tenantId,
        true
      );
      
      expect(result.status).toBe('reverified');
      expect(result.next_review_date).toBeDefined();
      expect(mockClient.release).toHaveBeenCalled();
    });
    
    it('should withdraw consent when not approved', async () => {
      const consentId = 'consent-123';
      const guardianId = 'guardian-123';
      const tenantId = 'tenant-123';
      
      const consent = {
        consent_id: consentId,
        user_id: 'user-123',
        guardian_id: guardianId,
        purpose: 'data_processing',
        status: 'granted'
      };
      
      // Mock consentService.withdrawConsent
      jest.spyOn(consentService, 'withdrawConsent').mockResolvedValue({
        consent_id: consentId,
        status: 'withdrawn'
      });
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // set_config
        .mockResolvedValueOnce({ rows: [consent] }) // SELECT consent
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK
      
      const result = await minorsProtectionService.reverifyConsent(
        consentId,
        guardianId,
        tenantId,
        false
      );
      
      expect(result.status).toBe('withdrawn');
      expect(consentService.withdrawConsent).toHaveBeenCalledWith(
        consent.user_id,
        consent.purpose,
        tenantId,
        { reason: 'Parental consent not renewed during annual review' }
      );
      expect(mockClient.release).toHaveBeenCalled();
    });
  });
});
