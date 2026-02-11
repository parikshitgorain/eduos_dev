const db = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class GuardianService {
  // Guardian CRUD operations
  async createGuardian(tenantId, guardianData) {
    const guardian = await db('guardians').insert({
      guardian_id: uuidv4(),
      tenant_id: tenantId,
      first_name: guardianData.first_name,
      last_name: guardianData.last_name,
      email: guardianData.email,
      phone: guardianData.phone,
      address: guardianData.address ? JSON.stringify(guardianData.address) : null,
      created_at: new Date(),
      updated_at: new Date()
    }).returning('*');
    
    return guardian[0];
  }

  async getGuardianById(guardianId, tenantId) {
    const guardian = await db('guardians')
      .where({ guardian_id: guardianId, tenant_id: tenantId })
      .first();
    
    return guardian;
  }

  async updateGuardian(guardianId, tenantId, updates) {
    const guardian = await db('guardians')
      .where({ guardian_id: guardianId, tenant_id: tenantId })
      .update({
        ...updates,
        updated_at: new Date()
      })
      .returning('*');
    
    return guardian[0];
  }

  async deleteGuardian(guardianId, tenantId) {
    await db('guardians')
      .where({ guardian_id: guardianId, tenant_id: tenantId })
      .del();
  }

  // Student-Guardian relationship management
  async linkStudentGuardian(studentId, guardianId, relationshipData) {
    // Check if primary guardian already exists
    if (relationshipData.is_primary) {
      await db('student_guardians')
        .where({ student_id: studentId, is_primary: true })
        .update({ is_primary: false });
    }

    const relationship = await db('student_guardians').insert({
      relationship_id: uuidv4(),
      student_id: studentId,
      guardian_id: guardianId,
      relationship_type: relationshipData.relationship_type,
      is_primary: relationshipData.is_primary || false,
      custody_status: relationshipData.custody_status || 'full',
      can_pickup: relationshipData.can_pickup !== undefined ? relationshipData.can_pickup : true,
      can_view_grades: relationshipData.can_view_grades !== undefined ? relationshipData.can_view_grades : true,
      can_view_attendance: relationshipData.can_view_attendance !== undefined ? relationshipData.can_view_attendance : true,
      can_view_financial: relationshipData.can_view_financial !== undefined ? relationshipData.can_view_financial : true,
      can_authorize_medical: relationshipData.can_authorize_medical || false,
      legal_restrictions: relationshipData.legal_restrictions,
      effective_from: relationshipData.effective_from || new Date(),
      effective_until: relationshipData.effective_until,
      created_at: new Date(),
      updated_at: new Date()
    }).returning('*');
    
    return relationship[0];
  }

  async getStudentGuardians(studentId) {
    const guardians = await db('student_guardians')
      .join('guardians', 'student_guardians.guardian_id', 'guardians.guardian_id')
      .where({ 'student_guardians.student_id': studentId })
      .where('student_guardians.effective_from', '<=', new Date())
      .where(function() {
        this.whereNull('student_guardians.effective_until')
          .orWhere('student_guardians.effective_until', '>=', new Date());
      })
      .select(
        'guardians.*',
        'student_guardians.relationship_id',
        'student_guardians.relationship_type',
        'student_guardians.is_primary',
        'student_guardians.custody_status',
        'student_guardians.can_pickup',
        'student_guardians.can_view_grades',
        'student_guardians.can_view_attendance',
        'student_guardians.can_view_financial',
        'student_guardians.can_authorize_medical',
        'student_guardians.legal_restrictions',
        'student_guardians.effective_from',
        'student_guardians.effective_until'
      )
      .orderBy('student_guardians.is_primary', 'desc')
      .orderBy('guardians.last_name', 'asc');
    
    return guardians;
  }

  async getGuardianStudents(guardianId) {
    const students = await db('student_guardians')
      .join('students', 'student_guardians.student_id', 'students.student_id')
      .where({ 'student_guardians.guardian_id': guardianId })
      .where('student_guardians.effective_from', '<=', new Date())
      .where(function() {
        this.whereNull('student_guardians.effective_until')
          .orWhere('student_guardians.effective_until', '>=', new Date());
      })
      .whereIn('student_guardians.custody_status', ['full', 'joint'])
      .select(
        'students.*',
        'student_guardians.relationship_type',
        'student_guardians.is_primary',
        'student_guardians.can_view_grades',
        'student_guardians.can_view_attendance',
        'student_guardians.can_view_financial'
      );
    
    return students;
  }

  async updateRelationship(relationshipId, updates) {
    const relationship = await db('student_guardians')
      .where({ relationship_id: relationshipId })
      .update({
        ...updates,
        updated_at: new Date()
      })
      .returning('*');
    
    return relationship[0];
  }

  async unlinkStudentGuardian(relationshipId) {
    await db('student_guardians')
      .where({ relationship_id: relationshipId })
      .del();
  }

  // Access control
  async checkAccess(guardianId, studentId, resourceType) {
    const relationship = await db('student_guardians')
      .where({ 
        guardian_id: guardianId, 
        student_id: studentId 
      })
      .where('effective_from', '<=', new Date())
      .where(function() {
        this.whereNull('effective_until')
          .orWhere('effective_until', '>=', new Date());
      })
      .first();
    
    if (!relationship) {
      return { 
        allowed: false, 
        reason: 'No active guardian relationship found' 
      };
    }
    
    if (relationship.custody_status === 'none' || relationship.custody_status === 'restricted') {
      return { 
        allowed: false, 
        reason: `Custody status: ${relationship.custody_status}`,
        legal_restrictions: relationship.legal_restrictions
      };
    }
    
    const permissionMap = {
      'grades': relationship.can_view_grades,
      'attendance': relationship.can_view_attendance,
      'financial': relationship.can_view_financial,
      'medical': relationship.can_authorize_medical,
      'pickup': relationship.can_pickup
    };
    
    const hasPermission = permissionMap[resourceType];
    
    if (hasPermission === undefined) {
      return { 
        allowed: false, 
        reason: `Unknown resource type: ${resourceType}` 
      };
    }
    
    if (!hasPermission) {
      return { 
        allowed: false, 
        reason: `Guardian does not have permission to access ${resourceType}` 
      };
    }
    
    return { 
      allowed: true, 
      relationship_type: relationship.relationship_type,
      is_primary: relationship.is_primary
    };
  }

  async getAuthorizedGuardians(studentId, resourceType) {
    const guardians = await db('student_guardians')
      .join('guardians', 'student_guardians.guardian_id', 'guardians.guardian_id')
      .where({ 'student_guardians.student_id': studentId })
      .where('student_guardians.effective_from', '<=', new Date())
      .where(function() {
        this.whereNull('student_guardians.effective_until')
          .orWhere('student_guardians.effective_until', '>=', new Date());
      })
      .whereIn('student_guardians.custody_status', ['full', 'joint'])
      .select(
        'guardians.*',
        'student_guardians.relationship_type',
        'student_guardians.is_primary',
        'student_guardians.can_view_grades',
        'student_guardians.can_view_attendance',
        'student_guardians.can_view_financial',
        'student_guardians.can_authorize_medical',
        'student_guardians.can_pickup'
      );
    
    const permissionField = `can_view_${resourceType}`;
    return guardians.filter(g => g[permissionField] === true);
  }

  // Custody management
  async updateCustodyStatus(relationshipId, newStatus, legalRestrictions, updatedBy) {
    const relationship = await db('student_guardians')
      .where({ relationship_id: relationshipId })
      .first();
    
    if (!relationship) {
      throw new Error('Relationship not found');
    }

    await db('custody_change_audit').insert({
      audit_id: uuidv4(),
      relationship_id: relationshipId,
      student_id: relationship.student_id,
      guardian_id: relationship.guardian_id,
      old_custody_status: relationship.custody_status,
      new_custody_status: newStatus,
      old_legal_restrictions: relationship.legal_restrictions,
      new_legal_restrictions: legalRestrictions,
      changed_by: updatedBy,
      changed_at: new Date()
    });
    
    await db('student_guardians')
      .where({ relationship_id: relationshipId })
      .update({
        custody_status: newStatus,
        legal_restrictions: legalRestrictions,
        updated_at: new Date()
      });
  }

  // Emergency contacts
  async addEmergencyContact(studentId, contactData) {
    const existingContacts = await this.getEmergencyContacts(studentId);
    
    if (contactData.priority_order <= 0) {
      throw new Error('Priority order must be positive');
    }
    
    if (contactData.priority_order <= existingContacts.length) {
      await db('emergency_contacts')
        .where({ student_id: studentId })
        .where('priority_order', '>=', contactData.priority_order)
        .increment('priority_order', 1);
    }
    
    const contact = await db('emergency_contacts').insert({
      contact_id: uuidv4(),
      student_id: studentId,
      guardian_id: contactData.guardian_id,
      first_name: contactData.first_name,
      last_name: contactData.last_name,
      relationship: contactData.relationship,
      phone_primary: contactData.phone_primary,
      phone_secondary: contactData.phone_secondary,
      email: contactData.email,
      priority_order: contactData.priority_order,
      can_pickup: contactData.can_pickup || false,
      notes: contactData.notes,
      created_at: new Date(),
      updated_at: new Date()
    }).returning('*');
    
    return contact[0];
  }

  async getEmergencyContacts(studentId) {
    const contacts = await db('emergency_contacts')
      .where({ student_id: studentId })
      .orderBy('priority_order', 'asc')
      .select('*');
    
    return contacts;
  }

  async updateEmergencyContact(contactId, updates) {
    const contact = await db('emergency_contacts')
      .where({ contact_id: contactId })
      .update({
        ...updates,
        updated_at: new Date()
      })
      .returning('*');
    
    return contact[0];
  }

  async deleteEmergencyContact(contactId) {
    await db('emergency_contacts')
      .where({ contact_id: contactId })
      .del();
  }

  async reorderContacts(studentId, newOrder) {
    const trx = await db.transaction();
    
    try {
      for (let i = 0; i < newOrder.length; i++) {
        await trx('emergency_contacts')
          .where({ 
            contact_id: newOrder[i], 
            student_id: studentId 
          })
          .update({ 
            priority_order: i + 1,
            updated_at: new Date()
          });
      }
      
      await trx.commit();
    } catch (error) {
      await trx.rollback();
      throw error;
    }
  }

  async logEmergencyNotification(studentId, contactId, emergencyType, channel, phone, status, error = null) {
    await db('emergency_notifications').insert({
      notification_id: uuidv4(),
      student_id: studentId,
      contact_id: contactId,
      emergency_type: emergencyType,
      channel: channel,
      phone: phone,
      status: status,
      error: error,
      sent_at: new Date()
    });
  }
}

module.exports = new GuardianService();
