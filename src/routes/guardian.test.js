const request = require('supertest');
const express = require('express');
const guardianRouter = require('./guardian');
const guardianService = require('../services/guardianService');

// Mock the guardian service
jest.mock('../services/guardianService');

const app = express();
app.use(express.json());

// Mock authentication middleware inline
app.use((req, res, next) => {
  req.user = {
    user_id: 'test-user-id',
    tenant_id: 'test-tenant-id',
    role: req.headers['x-user-role'] || 'admin'
  };
  next();
});

app.use('/api/guardians', guardianRouter);

describe('Guardian Routes', () => {
  const tenantId = 'test-tenant-id';
  const studentId = 'test-student-id';
  const guardianId = 'test-guardian-id';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/guardians', () => {
    it('should create a new guardian', async () => {
      const guardianData = {
        first_name: 'Test',
        last_name: 'Guardian',
        email: 'test.guardian@test.com',
        phone: '+1234567890'
      };

      const mockGuardian = {
        guardian_id: guardianId,
        ...guardianData
      };

      guardianService.createGuardian.mockResolvedValue(mockGuardian);

      const response = await request(app)
        .post('/api/guardians')
        .send(guardianData);

      expect(response.status).toBe(201);
      expect(response.body.first_name).toBe('Test');
      expect(guardianService.createGuardian).toHaveBeenCalled();
    });

    it('should return 403 for non-admin/staff users', async () => {
      const response = await request(app)
        .post('/api/guardians')
        .set('x-user-role', 'student')
        .send({
          first_name: 'Another',
          last_name: 'Guardian',
          email: 'another@test.com'
        });

      expect(response.status).toBe(403);
    });
  });

  describe('GET /api/guardians/:guardianId', () => {
    it('should retrieve guardian by ID', async () => {
      const mockGuardian = {
        guardian_id: guardianId,
        first_name: 'Test',
        last_name: 'Guardian',
        email: 'test.guardian@test.com'
      };

      guardianService.getGuardianById.mockResolvedValue(mockGuardian);

      const response = await request(app)
        .get(`/api/guardians/${guardianId}`);

      expect(response.status).toBe(200);
      expect(response.body.guardian_id).toBe(guardianId);
    });

    it('should return 404 for non-existent guardian', async () => {
      guardianService.getGuardianById.mockResolvedValue(null);

      const response = await request(app)
        .get(`/api/guardians/${guardianId}`);

      expect(response.status).toBe(404);
    });
  });

  describe('PUT /api/guardians/:guardianId', () => {
    it('should update guardian', async () => {
      const mockGuardian = {
        guardian_id: guardianId,
        phone: '+9876543210'
      };

      guardianService.updateGuardian.mockResolvedValue(mockGuardian);

      const response = await request(app)
        .put(`/api/guardians/${guardianId}`)
        .send({ phone: '+9876543210' });

      expect(response.status).toBe(200);
      expect(response.body.phone).toBe('+9876543210');
    });
  });

  describe('POST /api/guardians/relationships', () => {
    it('should link guardian to student', async () => {
      const relationshipData = {
        student_id: studentId,
        guardian_id: guardianId,
        relationship_type: 'parent',
        is_primary: true
      };

      const mockRelationship = {
        relationship_id: 'rel-id',
        ...relationshipData
      };

      guardianService.linkStudentGuardian.mockResolvedValue(mockRelationship);

      const response = await request(app)
        .post('/api/guardians/relationships')
        .send(relationshipData);

      expect(response.status).toBe(201);
      expect(response.body.student_id).toBe(studentId);
    });
  });

  describe('GET /api/guardians/students/:studentId/guardians', () => {
    it('should retrieve all guardians for a student', async () => {
      const mockGuardians = [
        { guardian_id: guardianId, first_name: 'Test', last_name: 'Guardian' }
      ];

      guardianService.getStudentGuardians.mockResolvedValue(mockGuardians);

      const response = await request(app)
        .get(`/api/guardians/students/${studentId}/guardians`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(1);
    });
  });

  describe('GET /api/guardians/:guardianId/students', () => {
    it('should retrieve all students for a guardian', async () => {
      const mockStudents = [
        { student_id: studentId, first_name: 'Test', last_name: 'Student' }
      ];

      guardianService.getGuardianStudents.mockResolvedValue(mockStudents);

      const response = await request(app)
        .get(`/api/guardians/${guardianId}/students`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('GET /api/guardians/:guardianId/access/:studentId/:resourceType', () => {
    it('should check guardian access to student resource', async () => {
      const mockAccess = {
        allowed: true,
        relationship_type: 'parent'
      };

      guardianService.checkAccess.mockResolvedValue(mockAccess);

      const response = await request(app)
        .get(`/api/guardians/${guardianId}/access/${studentId}/grades`);

      expect(response.status).toBe(200);
      expect(response.body.allowed).toBe(true);
    });
  });

  describe('POST /api/guardians/students/:studentId/emergency-contacts', () => {
    it('should add emergency contact', async () => {
      const contactData = {
        first_name: 'Emergency',
        last_name: 'Contact',
        relationship: 'family_friend',
        phone_primary: '+1111111111',
        priority_order: 1
      };

      const mockContact = {
        contact_id: 'contact-id',
        student_id: studentId,
        ...contactData
      };

      guardianService.addEmergencyContact.mockResolvedValue(mockContact);

      const response = await request(app)
        .post(`/api/guardians/students/${studentId}/emergency-contacts`)
        .send(contactData);

      expect(response.status).toBe(201);
      expect(response.body.student_id).toBe(studentId);
    });
  });

  describe('GET /api/guardians/students/:studentId/emergency-contacts', () => {
    it('should retrieve emergency contacts', async () => {
      const mockContacts = [
        { contact_id: 'contact-id', first_name: 'Emergency', priority_order: 1 }
      ];

      guardianService.getEmergencyContacts.mockResolvedValue(mockContacts);

      const response = await request(app)
        .get(`/api/guardians/students/${studentId}/emergency-contacts`);

      expect(response.status).toBe(200);
      expect(Array.isArray(response.body)).toBe(true);
    });
  });

  describe('PUT /api/guardians/relationships/:relationshipId/custody', () => {
    it('should update custody status', async () => {
      guardianService.updateCustodyStatus.mockResolvedValue();

      const response = await request(app)
        .put('/api/guardians/relationships/rel-id/custody')
        .send({
          custody_status: 'joint',
          legal_restrictions: 'Test restriction'
        });

      expect(response.status).toBe(200);
      expect(response.body.message).toContain('updated');
    });
  });

  describe('DELETE /api/guardians/:guardianId', () => {
    it('should delete guardian', async () => {
      guardianService.deleteGuardian.mockResolvedValue();

      const response = await request(app)
        .delete(`/api/guardians/${guardianId}`);

      expect(response.status).toBe(204);
    });

    it('should return 403 for non-admin users', async () => {
      const response = await request(app)
        .delete(`/api/guardians/${guardianId}`)
        .set('x-user-role', 'staff');

      expect(response.status).toBe(403);
    });
  });
});
