const guardianService = require('./guardianService');
const db = require('../config/database');

// Mock database
jest.mock('../config/database', () => {
  const mockDb = jest.fn();
  mockDb.transaction = jest.fn();
  return mockDb;
});

describe('GuardianService', () => {
  const tenantId = 'test-tenant-id';
  const studentId = 'test-student-id';
  const guardianId = 'test-guardian-id';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createGuardian', () => {
    it('should create a new guardian', async () => {
      const guardianData = {
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane.doe@test.com',
        phone: '+1234567890'
      };

      const mockGuardian = {
        guardian_id: guardianId,
        tenant_id: tenantId,
        ...guardianData
      };

      db.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockGuardian])
        })
      });

      const guardian = await guardianService.createGuardian(tenantId, guardianData);

      expect(guardian).toBeDefined();
      expect(guardian.first_name).toBe('Jane');
      expect(db).toHaveBeenCalledWith('guardians');
    });
  });

  describe('getGuardianById', () => {
    it('should retrieve guardian by ID', async () => {
      const mockGuardian = {
        guardian_id: guardianId,
        tenant_id: tenantId,
        first_name: 'Jane',
        last_name: 'Doe',
        email: 'jane.doe@test.com'
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnValue({
          first: jest.fn().mockResolvedValue(mockGuardian)
        })
      });

      const guardian = await guardianService.getGuardianById(guardianId, tenantId);

      expect(guardian).toBeDefined();
      expect(guardian.guardian_id).toBe(guardianId);
      expect(db).toHaveBeenCalledWith('guardians');
    });
  });

  describe('linkStudentGuardian', () => {
    it('should link guardian to student', async () => {
      const relationshipData = {
        relationship_type: 'parent',
        is_primary: true,
        custody_status: 'full',
        effective_from: new Date()
      };

      const mockRelationship = {
        relationship_id: 'rel-id',
        student_id: studentId,
        guardian_id: guardianId,
        ...relationshipData
      };

      // Mock the update for existing primary guardians
      db.mockReturnValueOnce({
        where: jest.fn().mockReturnValue({
          update: jest.fn().mockResolvedValue([])
        })
      });

      // Mock the insert for new relationship
      db.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockRelationship])
        })
      });

      const relationship = await guardianService.linkStudentGuardian(
        studentId,
        guardianId,
        relationshipData
      );

      expect(relationship).toBeDefined();
      expect(relationship.student_id).toBe(studentId);
      expect(relationship.guardian_id).toBe(guardianId);
    });
  });

  describe('checkAccess', () => {
    it('should allow access when guardian has permission', async () => {
      const mockRelationship = {
        guardian_id: guardianId,
        student_id: studentId,
        custody_status: 'full',
        can_view_grades: true,
        relationship_type: 'parent',
        is_primary: true
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              first: jest.fn().mockResolvedValue(mockRelationship)
            })
          })
        })
      });

      const access = await guardianService.checkAccess(guardianId, studentId, 'grades');

      expect(access.allowed).toBe(true);
      expect(access.relationship_type).toBe('parent');
    });

    it('should deny access for restricted custody status', async () => {
      const mockRelationship = {
        guardian_id: guardianId,
        student_id: studentId,
        custody_status: 'restricted',
        legal_restrictions: 'Court order'
      };

      db.mockReturnValue({
        where: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              first: jest.fn().mockResolvedValue(mockRelationship)
            })
          })
        })
      });

      const access = await guardianService.checkAccess(guardianId, studentId, 'grades');

      expect(access.allowed).toBe(false);
      expect(access.reason).toContain('Custody status');
    });
  });

  describe('addEmergencyContact', () => {
    it('should add emergency contact', async () => {
      const contactData = {
        first_name: 'Emergency',
        last_name: 'Contact',
        relationship: 'family_friend',
        phone_primary: '+1987654321',
        priority_order: 1
      };

      const mockContact = {
        contact_id: 'contact-id',
        student_id: studentId,
        ...contactData
      };

      // Mock getEmergencyContacts
      db.mockReturnValueOnce({
        where: jest.fn().mockReturnValue({
          orderBy: jest.fn().mockReturnValue({
            select: jest.fn().mockResolvedValue([])
          })
        })
      });

      // Mock insert
      db.mockReturnValueOnce({
        insert: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([mockContact])
        })
      });

      const contact = await guardianService.addEmergencyContact(studentId, contactData);

      expect(contact).toBeDefined();
      expect(contact.student_id).toBe(studentId);
      expect(contact.priority_order).toBe(1);
    });

    it('should reject invalid priority order', async () => {
      const contactData = {
        first_name: 'Invalid',
        last_name: 'Contact',
        relationship: 'other',
        phone_primary: '+1222222222',
        priority_order: 0
      };

      // Mock getEmergencyContacts
      db.mockReturnValue({
        where: jest.fn().mockReturnValue({
          orderBy: jest.fn().mockReturnValue({
            select: jest.fn().mockResolvedValue([])
          })
        })
      });

      await expect(guardianService.addEmergencyContact(studentId, contactData))
        .rejects.toThrow('Priority order must be positive');
    });
  });

  describe('updateCustodyStatus', () => {
    it('should update custody status and create audit record', async () => {
      const relationshipId = 'rel-id';
      const userId = 'user-id';
      const mockRelationship = {
        relationship_id: relationshipId,
        student_id: studentId,
        guardian_id: guardianId,
        custody_status: 'full',
        legal_restrictions: null
      };

      // Mock get relationship
      db.mockReturnValueOnce({
        where: jest.fn().mockReturnValue({
          first: jest.fn().mockResolvedValue(mockRelationship)
        })
      });

      // Mock insert audit
      db.mockReturnValueOnce({
        insert: jest.fn().mockResolvedValue([])
      });

      // Mock update relationship
      db.mockReturnValueOnce({
        where: jest.fn().mockReturnValue({
          update: jest.fn().mockResolvedValue([])
        })
      });

      await guardianService.updateCustodyStatus(
        relationshipId,
        'joint',
        'Court order #12345',
        userId
      );

      expect(db).toHaveBeenCalledWith('student_guardians');
      expect(db).toHaveBeenCalledWith('custody_change_audit');
    });
  });
});
