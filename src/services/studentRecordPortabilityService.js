const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');

/**
 * Student Record Portability Service
 * Handles export and import of student records in JSON-LD format
 * for academic continuity and institutional transfers
 */
class StudentRecordPortabilityService {
  /**
   * Export student record to JSON-LD format
   * @param {string} studentId - Student UUID
   * @param {string} tenantId - Tenant UUID
   * @returns {Promise<Object>} JSON-LD formatted student record
   */
  async exportToJSONLD(studentId, tenantId) {
    // Fetch student data
    const student = await db.query(
      'SELECT * FROM students WHERE student_id = $1 AND tenant_id = $2',
      [studentId, tenantId]
    );

    if (student.rows.length === 0) {
      throw new Error('Student not found');
    }

    const studentData = student.rows[0];

    // Fetch enrollments
    const enrollments = await db.query(
      `SELECT e.*, b.name as batch_name, p.name as program_name
       FROM enrollments e
       LEFT JOIN batches b ON e.batch_id = b.batch_id
       LEFT JOIN programs p ON b.program_id = p.program_id
       WHERE e.student_id = $1 AND e.tenant_id = $2
       ORDER BY e.start_date DESC`,
      [studentId, tenantId]
    );

    // Fetch grades/assessments
    const assessments = await db.query(
      `SELECT ag.*, a.title, a.assessment_type, a.max_score
       FROM assessment_grades ag
       LEFT JOIN assessments a ON ag.assessment_id = a.assessment_id
       WHERE ag.student_id = $1 AND ag.tenant_id = $2
       ORDER BY ag.graded_at DESC`,
      [studentId, tenantId]
    );

    // Fetch attendance records
    const attendance = await db.query(
      `SELECT * FROM attendance
       WHERE student_id = $1 AND tenant_id = $2
       ORDER BY timestamp DESC`,
      [studentId, tenantId]
    );

    // Fetch certificates
    const certificates = await db.query(
      `SELECT * FROM certificates
       WHERE student_id = $1 AND tenant_id = $2
       ORDER BY issued_at DESC`,
      [studentId, tenantId]
    );

    // Build JSON-LD document
    const jsonLD = {
      '@context': 'https://schema.org/',
      '@type': 'Person',
      '@id': `urn:uuid:${studentId}`,
      identifier: studentId,
      givenName: studentData.first_name,
      familyName: studentData.last_name,
      birthDate: studentData.date_of_birth,
      email: studentData.email,
      telephone: studentData.phone,
      address: studentData.address,
      educationalCredential: [],
      hasCredential: [],
      attendanceRecord: []
    };

    // Add enrollments
    jsonLD.educationalCredential = enrollments.rows.map(e => ({
      '@type': 'EducationalOccupationalCredential',
      credentialCategory: 'enrollment',
      identifier: e.enrollment_id,
      dateCreated: e.start_date,
      dateModified: e.end_date,
      educationalLevel: e.program_name,
      educationalProgramMode: e.batch_name,
      credentialStatus: e.status
    }));

    // Add assessments/grades
    jsonLD.hasCredential = assessments.rows.map(a => ({
      '@type': 'EducationalOccupationalCredential',
      credentialCategory: 'assessment',
      identifier: a.grade_id,
      dateCreated: a.graded_at,
      name: a.title,
      assessmentType: a.assessment_type,
      scoreValue: a.score,
      maxScoreValue: a.max_score,
      gradedBy: a.graded_by
    }));

    // Add certificates
    certificates.rows.forEach(c => {
      jsonLD.hasCredential.push({
        '@type': 'EducationalOccupationalCredential',
        credentialCategory: c.certificate_type,
        identifier: c.certificate_id,
        dateCreated: c.issued_at,
        proof: {
          '@type': 'CryptographicSignature',
          signatureValue: c.signature,
          publicKeyUrl: c.public_key_url
        },
        metadata: c.metadata
      });
    });

    // Add attendance summary
    jsonLD.attendanceRecord = attendance.rows.map(a => ({
      '@type': 'Event',
      identifier: a.attendance_id,
      startDate: a.timestamp,
      attendanceMode: a.status,
      location: a.event_id
    }));

    return jsonLD;
  }

  /**
   * Export student record for institutional transfer
   * @param {string} studentId - Student UUID
   * @param {string} tenantId - Tenant UUID
   * @param {string} targetInstitution - Target institution identifier
   * @param {string} exportedBy - Admin user ID
   * @returns {Promise<Object>} Signed transfer package
   */
  async exportForTransfer(studentId, tenantId, targetInstitution, exportedBy) {
    const jsonLD = await this.exportToJSONLD(studentId, tenantId);

    // Get institution metadata
    const tenant = await db.query(
      'SELECT name, subdomain FROM tenants WHERE tenant_id = $1',
      [tenantId]
    );

    const transferPackage = {
      format: 'JSON-LD',
      version: '1.0',
      export_id: uuidv4(),
      exported_at: new Date().toISOString(),
      exported_by: exportedBy,
      source_institution: {
        id: tenantId,
        name: tenant.rows[0]?.name,
        subdomain: tenant.rows[0]?.subdomain
      },
      target_institution: targetInstitution,
      student_record: jsonLD,
      verification_url: `${process.env.BASE_URL || 'https://eduos.com'}/api/v1/student-records/verify/${studentId}`
    };

    // Sign the package with RSA-SHA256
    const dataToSign = JSON.stringify({
      export_id: transferPackage.export_id,
      student_id: studentId,
      exported_at: transferPackage.exported_at,
      source_institution: transferPackage.source_institution,
      target_institution: transferPackage.target_institution
    });

    const privateKey = process.env.PRIVATE_KEY || this.generateTestKey();
    const signature = crypto
      .createSign('RSA-SHA256')
      .update(dataToSign)
      .sign(privateKey, 'base64');

    transferPackage.signature = signature;
    transferPackage.public_key_url = `${process.env.BASE_URL || 'https://eduos.com'}/api/v1/public-key`;

    // Log export in audit trail
    await db.query(
      `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
      [
        require('uuid').v4(),
        tenantId,
        exportedBy,
        'student_record',
        'EXPORT_STUDENT_RECORD',
        'student',
        studentId,
        JSON.stringify({ export_id: transferPackage.export_id, target_institution: targetInstitution })
      ]
    );

    return transferPackage;
  }

  /**
   * Import student record from JSON-LD format
   * @param {Object} transferPackage - Transfer package with JSON-LD data
   * @param {string} tenantId - Target tenant UUID
   * @param {string} importedBy - Admin user ID
   * @returns {Promise<Object>} Import result with student ID
   */
  async importFromJSONLD(transferPackage, tenantId, importedBy) {
    // Validate transfer package structure
    this.validateTransferPackage(transferPackage);

    // Verify signature
    const isValid = await this.verifyTransferPackage(transferPackage);
    if (!isValid) {
      throw new Error('Invalid transfer package signature');
    }

    const jsonLD = transferPackage.student_record;

    // Check if student already exists
    const existingStudent = await db.query(
      `SELECT student_id FROM students 
       WHERE (first_name = $1 AND last_name = $2 AND date_of_birth = $3) 
       AND tenant_id = $4`,
      [jsonLD.givenName, jsonLD.familyName, jsonLD.birthDate, tenantId]
    );

    if (existingStudent.rows.length > 0) {
      throw new Error('Student with same name and date of birth already exists in this institution');
    }

    // Start transaction
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      // Create student record
      const studentId = uuidv4();
      await client.query(
        `INSERT INTO students (student_id, tenant_id, first_name, last_name, date_of_birth, email, phone, address, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
        [
          studentId,
          tenantId,
          jsonLD.givenName,
          jsonLD.familyName,
          jsonLD.birthDate,
          jsonLD.email,
          jsonLD.telephone,
          jsonLD.address
        ]
      );

      // Import enrollments (as historical records)
      if (jsonLD.educationalCredential && jsonLD.educationalCredential.length > 0) {
        for (const enrollment of jsonLD.educationalCredential) {
          if (enrollment.credentialCategory === 'enrollment') {
            await client.query(
              `INSERT INTO imported_enrollments (student_id, tenant_id, program_name, batch_name, start_date, end_date, status, source_institution, imported_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
              [
                studentId,
                tenantId,
                enrollment.educationalLevel,
                enrollment.educationalProgramMode,
                enrollment.dateCreated,
                enrollment.dateModified,
                enrollment.credentialStatus,
                transferPackage.source_institution.name
              ]
            );
          }
        }
      }

      // Import assessments/grades (as historical records)
      if (jsonLD.hasCredential && jsonLD.hasCredential.length > 0) {
        for (const credential of jsonLD.hasCredential) {
          if (credential.credentialCategory === 'assessment') {
            await client.query(
              `INSERT INTO imported_assessments (student_id, tenant_id, assessment_name, assessment_type, score, max_score, graded_at, source_institution, imported_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
              [
                studentId,
                tenantId,
                credential.name,
                credential.assessmentType,
                credential.scoreValue,
                credential.maxScoreValue,
                credential.dateCreated,
                transferPackage.source_institution.name
              ]
            );
          } else if (credential.credentialCategory !== 'assessment') {
            // Import certificates
            await client.query(
              `INSERT INTO imported_certificates (student_id, tenant_id, certificate_type, issued_at, signature, metadata, source_institution, imported_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())`,
              [
                studentId,
                tenantId,
                credential.credentialCategory,
                credential.dateCreated,
                credential.proof?.signatureValue,
                JSON.stringify(credential.metadata || {}),
                transferPackage.source_institution.name
              ]
            );
          }
        }
      }

      // Log import in audit trail
      await client.query(
        `INSERT INTO audit_logs (id, tenant_id, user_id, event_type, event_action, resource_type, resource_id, event_data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
        [
          require('uuid').v4(),
          tenantId,
          importedBy,
          'student_record',
          'IMPORT_STUDENT_RECORD',
          'student',
          studentId,
          JSON.stringify({
            export_id: transferPackage.export_id,
            source_institution: transferPackage.source_institution
          })
        ]
      );

      await client.query('COMMIT');

      return {
        success: true,
        student_id: studentId,
        imported_records: {
          enrollments: jsonLD.educationalCredential?.filter(c => c.credentialCategory === 'enrollment').length || 0,
          assessments: jsonLD.hasCredential?.filter(c => c.credentialCategory === 'assessment').length || 0,
          certificates: jsonLD.hasCredential?.filter(c => c.credentialCategory !== 'assessment').length || 0
        }
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Validate transfer package structure
   * @param {Object} transferPackage - Transfer package to validate
   * @throws {Error} If validation fails
   */
  validateTransferPackage(transferPackage) {
    if (!transferPackage.format || transferPackage.format !== 'JSON-LD') {
      throw new Error('Invalid transfer package format. Expected JSON-LD');
    }

    if (!transferPackage.version) {
      throw new Error('Transfer package version is required');
    }

    if (!transferPackage.student_record) {
      throw new Error('Student record is required in transfer package');
    }

    const jsonLD = transferPackage.student_record;

    if (!jsonLD['@context'] || !jsonLD['@type'] || !jsonLD['@id']) {
      throw new Error('Invalid JSON-LD structure. Missing required fields');
    }

    if (!jsonLD.givenName || !jsonLD.familyName || !jsonLD.birthDate) {
      throw new Error('Student record must include givenName, familyName, and birthDate');
    }

    if (!transferPackage.signature) {
      throw new Error('Transfer package must be cryptographically signed');
    }

    return true;
  }

  /**
   * Verify transfer package signature
   * @param {Object} transferPackage - Transfer package to verify
   * @returns {Promise<boolean>} True if signature is valid
   */
  async verifyTransferPackage(transferPackage) {
    try {
      const dataToVerify = JSON.stringify({
        export_id: transferPackage.export_id,
        student_id: transferPackage.student_record['@id'].replace('urn:uuid:', ''),
        exported_at: transferPackage.exported_at,
        source_institution: transferPackage.source_institution,
        target_institution: transferPackage.target_institution
      });

      // In production, fetch public key from source institution
      // For now, use environment variable or test key
      const publicKey = process.env.PUBLIC_KEY || this.generateTestPublicKey();

      const isValid = crypto
        .createVerify('RSA-SHA256')
        .update(dataToVerify)
        .verify(publicKey, transferPackage.signature, 'base64');

      return isValid;
    } catch (error) {
      console.error('Signature verification error:', error);
      return false;
    }
  }

  /**
   * Generate test RSA key pair for development
   * @returns {string} Private key in PEM format
   */
  generateTestKey() {
    const { privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    return privateKey;
  }

  /**
   * Generate test public key for development
   * @returns {string} Public key in PEM format
   */
  generateTestPublicKey() {
    const { publicKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });
    return publicKey;
  }
}

module.exports = new StudentRecordPortabilityService();
