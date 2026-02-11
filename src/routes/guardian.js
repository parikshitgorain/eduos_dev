const express = require('express');
const router = express.Router();
const guardianService = require('../services/guardianService');

// Note: Authentication middleware should be added when available
// For now, routes assume req.user is set by upstream middleware

// Guardian CRUD
router.post('/', async (req, res) => {
  try {
    // Authorization check
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const guardian = await guardianService.createGuardian(req.user.tenant_id, req.body);
    res.status(201).json(guardian);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/:guardianId', async (req, res) => {
  try {
    const guardian = await guardianService.getGuardianById(req.params.guardianId, req.user.tenant_id);
    if (!guardian) {
      return res.status(404).json({ error: 'Guardian not found' });
    }
    res.json(guardian);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:guardianId', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const guardian = await guardianService.updateGuardian(req.params.guardianId, req.user.tenant_id, req.body);
    if (!guardian) {
      return res.status(404).json({ error: 'Guardian not found' });
    }
    res.json(guardian);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/:guardianId', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    await guardianService.deleteGuardian(req.params.guardianId, req.user.tenant_id);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Student-Guardian relationships
router.post('/relationships', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const { student_id, guardian_id, ...relationshipData } = req.body;
    const relationship = await guardianService.linkStudentGuardian(student_id, guardian_id, relationshipData);
    res.status(201).json(relationship);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/students/:studentId/guardians', async (req, res) => {
  try {
    const guardians = await guardianService.getStudentGuardians(req.params.studentId);
    res.json(guardians);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:guardianId/students', async (req, res) => {
  try {
    const students = await guardianService.getGuardianStudents(req.params.guardianId);
    res.json(students);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/relationships/:relationshipId', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const relationship = await guardianService.updateRelationship(req.params.relationshipId, req.body);
    if (!relationship) {
      return res.status(404).json({ error: 'Relationship not found' });
    }
    res.json(relationship);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/relationships/:relationshipId', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    await guardianService.unlinkStudentGuardian(req.params.relationshipId);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Access control
router.get('/:guardianId/access/:studentId/:resourceType', async (req, res) => {
  try {
    const { guardianId, studentId, resourceType } = req.params;
    const access = await guardianService.checkAccess(guardianId, studentId, resourceType);
    res.json(access);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/students/:studentId/authorized/:resourceType', async (req, res) => {
  try {
    const guardians = await guardianService.getAuthorizedGuardians(req.params.studentId, req.params.resourceType);
    res.json(guardians);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Custody management
router.put('/relationships/:relationshipId/custody', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const { custody_status, legal_restrictions } = req.body;
    await guardianService.updateCustodyStatus(
      req.params.relationshipId,
      custody_status,
      legal_restrictions,
      req.user.user_id
    );
    res.json({ message: 'Custody status updated successfully' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Emergency contacts
router.post('/students/:studentId/emergency-contacts', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const contact = await guardianService.addEmergencyContact(req.params.studentId, req.body);
    res.status(201).json(contact);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/students/:studentId/emergency-contacts', async (req, res) => {
  try {
    const contacts = await guardianService.getEmergencyContacts(req.params.studentId);
    res.json(contacts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/emergency-contacts/:contactId', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const contact = await guardianService.updateEmergencyContact(req.params.contactId, req.body);
    if (!contact) {
      return res.status(404).json({ error: 'Emergency contact not found' });
    }
    res.json(contact);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.delete('/emergency-contacts/:contactId', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    await guardianService.deleteEmergencyContact(req.params.contactId);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/students/:studentId/emergency-contacts/reorder', async (req, res) => {
  try {
    if (!['admin', 'staff'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    
    const { contact_ids } = req.body;
    await guardianService.reorderContacts(req.params.studentId, contact_ids);
    res.json({ message: 'Emergency contacts reordered successfully' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
