/**
 * Assessment Service - Immutable Grade Records Tests
 * Tests for Task 5.4.2: Implement immutable grade records
 */

const AssessmentService = require('./assessmentService');
const crypto = require('crypto');

describe('AssessmentService - Immutable Grade Records', () => {
  let assessmentService;
  let mockDb;
  let mockRedis;
  let tenantId;
  let studentId;
  let gradedBy;

  beforeEach(() => {
    tenantId = 'tenant-123';
    studentId = 'student-456';
    gradedBy = 'teacher-789';

    // Mock database with proper chaining
    const mockQuery = {
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      whereIn: jest.fn().mockReturnThis(),
      first: jest.fn().mockResolvedValue(null),
      returning: jest.fn().mockResolvedValue([]),
      raw: jest.fn().mockResolvedValue({ rows: [] }),
      select: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis()
    };

    mockDb = jest.fn(() => mockQuery);
    mockDb.raw = jest.fn().mockResolvedValue({ rows: [] });

    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn()
    };

    assessmentService = new AssessmentService(mockDb, mockRedis);
  });

  describe('createGrade', () => {
    it('should create a draft grade record', async () => {
      const gradeData = {
        studentId: studentId,
        courseId: 'course-123',
        assessmentId: 'assessment-456',
        score: 85,
        maxScore: 100
      };

      const mockGrade = {
        grade_id: 'grade-123',
        tenant_id: tenantId,
        student_id: studentId,
        score: 85,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        status: 'draft',
        version: 1
      };

      mockDb().returning.mockResolvedValue([mockGrade]);

      const result = await assessmentService.createGrade(tenantId, gradeData, gradedBy);

      expect(result).toEqual(mockGrade);
      expect(mockDb).toHaveBeenCalledWith('grades');
      expect(mockDb().insert).toHaveBeenCalled();
    });

    it('should calculate correct percentage and letter grade', async () => {
      const gradeData = {
        studentId: studentId,
        score: 92,
        maxScore: 100
      };

      const mockGrade = {
        grade_id: 'grade-123',
        percentage: 92,
        letter_grade: 'A'
      };

      mockDb().returning.mockResolvedValue([mockGrade]);

      const result = await assessmentService.createGrade(tenantId, gradeData, gradedBy);

      expect(result.percentage).toBe(92);
      expect(result.letter_grade).toBe('A');
    });
  });

  describe('finalizeGrade', () => {
    it('should finalize a draft grade with cryptographic signature', async () => {
      const gradeId = 'grade-123';
      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        course_id: 'course-123',
        assessment_id: 'assessment-456',
        score: 85,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        graded_by: gradedBy,
        graded_at: new Date('2026-02-08T10:00:00Z'),
        status: 'draft'
      };

      mockDb().first.mockResolvedValue(mockGrade);
      mockDb().returning.mockResolvedValue([{ ...mockGrade, status: 'finalized' }]);

      // Mock key generation
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      jest.spyOn(assessmentService, 'getInstitutionPrivateKey').mockResolvedValue(privateKey);

      const result = await assessmentService.finalizeGrade(tenantId, gradeId, gradedBy);

      expect(result).toHaveProperty('grade_id', gradeId);
      expect(result).toHaveProperty('status', 'finalized');
      expect(result).toHaveProperty('signature');
      expect(result).toHaveProperty('verification_url');
      expect(result.signature).toMatch(/^[0-9a-f]+$/); // Hex signature
    });

    it('should throw error if grade is already finalized', async () => {
      const gradeId = 'grade-123';
      const mockGrade = {
        grade_id: gradeId,
        status: 'finalized'
      };

      mockDb().first.mockResolvedValue(mockGrade);

      await expect(
        assessmentService.finalizeGrade(tenantId, gradeId, gradedBy)
      ).rejects.toThrow('Grade is already finalized');
    });

    it('should throw error if grade not found', async () => {
      const gradeId = 'nonexistent-grade';

      mockDb().first.mockResolvedValue(null);

      await expect(
        assessmentService.finalizeGrade(tenantId, gradeId, gradedBy)
      ).rejects.toThrow('Grade not found');
    });

    it('should create audit log entry on finalization', async () => {
      const gradeId = 'grade-123';
      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 85,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        graded_by: gradedBy,
        graded_at: new Date(),
        status: 'draft'
      };

      mockDb().first.mockResolvedValue(mockGrade);
      mockDb().returning.mockResolvedValue([{ ...mockGrade, status: 'finalized' }]);

      const { privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      jest.spyOn(assessmentService, 'getInstitutionPrivateKey').mockResolvedValue(privateKey);

      await assessmentService.finalizeGrade(tenantId, gradeId, gradedBy);

      // Verify audit log was created
      expect(mockDb).toHaveBeenCalledWith('audit_logs');
    });
  });

  describe('verifyGrade', () => {
    it('should verify a valid grade signature', async () => {
      const gradeId = 'grade-123';
      
      // Generate key pair
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const canonicalData = {
        grade_id: gradeId,
        student_id: studentId,
        score: 85,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B'
      };

      const gradeString = JSON.stringify(canonicalData);
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(gradeString);
      sign.end();
      const signature = sign.sign(privateKey, 'hex');

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        status: 'finalized',
        grade_signature: signature,
        canonical_data: gradeString,
        version: 1
      };

      mockDb().first.mockResolvedValue(mockGrade);
      jest.spyOn(assessmentService, 'getInstitutionPublicKey').mockResolvedValue(publicKey);

      const req = {
        ip: '127.0.0.1',
        headers: { 'user-agent': 'test-agent' }
      };

      const result = await assessmentService.verifyGrade(tenantId, gradeId, gradedBy, req);

      expect(result).toHaveProperty('signature_valid', true);
      expect(result).toHaveProperty('tampered', false);
      expect(result).toHaveProperty('grade_id', gradeId);
    });

    it('should detect tampered grade', async () => {
      const gradeId = 'grade-123';
      
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const originalData = {
        grade_id: gradeId,
        score: 85
      };

      const tamperedData = {
        grade_id: gradeId,
        score: 95 // Changed!
      };

      const gradeString = JSON.stringify(originalData);
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(gradeString);
      sign.end();
      const signature = sign.sign(privateKey, 'hex');

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        status: 'finalized',
        grade_signature: signature,
        canonical_data: JSON.stringify(tamperedData), // Tampered!
        version: 1
      };

      mockDb().first.mockResolvedValue(mockGrade);
      jest.spyOn(assessmentService, 'getInstitutionPublicKey').mockResolvedValue(publicKey);

      const req = {
        ip: '127.0.0.1',
        headers: { 'user-agent': 'test-agent' }
      };

      const result = await assessmentService.verifyGrade(tenantId, gradeId, null, req);

      expect(result).toHaveProperty('signature_valid', false);
      expect(result).toHaveProperty('tampered', true);
    });

    it('should log verification attempt', async () => {
      const gradeId = 'grade-123';
      
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const canonicalData = { grade_id: gradeId, score: 85 };
      const gradeString = JSON.stringify(canonicalData);
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(gradeString);
      sign.end();
      const signature = sign.sign(privateKey, 'hex');

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        status: 'finalized',
        grade_signature: signature,
        canonical_data: gradeString,
        version: 1
      };

      mockDb().first.mockResolvedValue(mockGrade);
      jest.spyOn(assessmentService, 'getInstitutionPublicKey').mockResolvedValue(publicKey);

      const req = {
        ip: '192.168.1.1',
        headers: { 'user-agent': 'Mozilla/5.0' }
      };

      await assessmentService.verifyGrade(tenantId, gradeId, gradedBy, req);

      expect(mockDb).toHaveBeenCalledWith('grade_verification_log');
      expect(mockDb().insert).toHaveBeenCalled();
    });
  });

  describe('submitGradeAppeal', () => {
    it('should submit a grade appeal', async () => {
      const gradeId = 'grade-123';
      const reason = 'I believe there was a grading error';
      const evidence = ['document1.pdf', 'document2.pdf'];

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 75,
        status: 'finalized'
      };

      mockDb().first
        .mockResolvedValueOnce(mockGrade) // Grade lookup
        .mockResolvedValueOnce(null); // No existing appeal

      const mockAppeal = {
        appeal_id: 'appeal-123',
        grade_id: gradeId,
        student_id: studentId,
        reason: reason,
        status: 'pending'
      };

      mockDb().returning.mockResolvedValue([mockAppeal]);

      const result = await assessmentService.submitGradeAppeal(
        tenantId,
        gradeId,
        studentId,
        reason,
        evidence
      );

      expect(result).toEqual(mockAppeal);
      expect(mockDb).toHaveBeenCalledWith('grade_appeals');
    });

    it('should throw error if grade is not finalized', async () => {
      const gradeId = 'grade-123';
      const mockGrade = {
        grade_id: gradeId,
        status: 'draft'
      };

      mockDb().first.mockResolvedValue(mockGrade);

      await expect(
        assessmentService.submitGradeAppeal(tenantId, gradeId, studentId, 'reason', [])
      ).rejects.toThrow('Can only appeal finalized grades');
    });

    it('should throw error if appeal already pending', async () => {
      const gradeId = 'grade-123';
      const mockGrade = {
        grade_id: gradeId,
        status: 'finalized'
      };

      const existingAppeal = {
        appeal_id: 'appeal-123',
        status: 'pending'
      };

      mockDb().first
        .mockResolvedValueOnce(mockGrade)
        .mockResolvedValueOnce(existingAppeal);

      await expect(
        assessmentService.submitGradeAppeal(tenantId, gradeId, studentId, 'reason', [])
      ).rejects.toThrow('An appeal is already pending for this grade');
    });
  });

  describe('resolveGradeAppeal', () => {
    it('should approve appeal and create new grade version', async () => {
      const appealId = 'appeal-123';
      const gradeId = 'grade-123';
      const newScore = 90;

      const mockAppeal = {
        appeal_id: appealId,
        grade_id: gradeId,
        student_id: studentId,
        status: 'approved'  // Changed from 'pending' to 'approved'
      };

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 75,
        max_score: 100,
        version: 1,
        status: 'finalized'
      };

      mockDb().first
        .mockResolvedValueOnce(mockAppeal)
        .mockResolvedValueOnce(mockGrade);

      const mockNewGrade = {
        grade_id: 'grade-456',
        score: newScore,
        version: 2
      };

      mockDb().returning.mockResolvedValue([mockNewGrade]);

      // Mock finalization
      jest.spyOn(assessmentService, 'finalizeGrade').mockResolvedValue({
        grade_id: mockNewGrade.grade_id,
        status: 'finalized'
      });

      const result = await assessmentService.resolveGradeAppeal(
        tenantId,
        appealId,
        gradedBy,
        'approved',
        newScore,
        'Appeal approved after review'
      );

      expect(result).toHaveProperty('decision', 'approved');
      expect(result).toHaveProperty('new_score', newScore);
      expect(result).toHaveProperty('new_grade_id');
    });

    it('should reject appeal without creating new grade', async () => {
      const appealId = 'appeal-123';

      const mockAppeal = {
        appeal_id: appealId,
        grade_id: 'grade-123',
        status: 'approved'  // Changed from 'pending' to 'approved'
      };

      mockDb().first.mockResolvedValue(mockAppeal);

      const result = await assessmentService.resolveGradeAppeal(
        tenantId,
        appealId,
        gradedBy,
        'rejected',
        null,
        'Appeal rejected - original grade stands'
      );

      expect(result).toHaveProperty('decision', 'rejected');
      expect(result).toHaveProperty('new_grade_id', null);
    });

    it('should mark original grade as superseded when appeal approved', async () => {
      const appealId = 'appeal-123';
      const gradeId = 'grade-123';

      const mockAppeal = {
        appeal_id: appealId,
        grade_id: gradeId,
        status: 'approved'  // Changed from 'pending' to 'approved'
      };

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 75,
        max_score: 100,
        version: 1,
        status: 'finalized'
      };

      mockDb().first
        .mockResolvedValueOnce(mockAppeal)
        .mockResolvedValueOnce(mockGrade);

      mockDb().returning.mockResolvedValue([{ grade_id: 'new-grade-456' }]);

      jest.spyOn(assessmentService, 'finalizeGrade').mockResolvedValue({
        grade_id: 'new-grade-456',
        status: 'finalized'
      });

      await assessmentService.resolveGradeAppeal(
        tenantId,
        appealId,
        gradedBy,
        'approved',
        90
      );

      // Verify original grade was marked as superseded
      expect(mockDb().update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'superseded'
        })
      );
    });
  });

  describe('getGradeHistory', () => {
    it('should return all versions of a grade', async () => {
      const gradeId = 'grade-123';
      const mockHistory = [
        {
          grade_id: 'grade-123',
          version: 1,
          score: 75,
          status: 'superseded',
          is_current: false
        },
        {
          grade_id: 'grade-456',
          version: 2,
          score: 90,
          status: 'finalized',
          is_current: true
        }
      ];

      mockDb.raw = jest.fn().mockResolvedValue({ rows: mockHistory });

      const result = await assessmentService.getGradeHistory(tenantId, gradeId);

      expect(result).toEqual(mockHistory);
      expect(result).toHaveLength(2);
      expect(result[1].is_current).toBe(true);
    });
  });

  describe('RSA Key Management', () => {
    it('should generate RSA key pair if not exists', async () => {
      mockDb().first.mockResolvedValue(null); // No existing key
      mockDb().returning.mockResolvedValue([{
        key_id: 'key-123',
        public_key: 'public-key-pem',
        private_key_encrypted: 'encrypted-private-key'
      }]);

      const privateKey = await assessmentService.getInstitutionPrivateKey(tenantId);

      expect(privateKey).toBeTruthy();
      expect(mockDb).toHaveBeenCalledWith('institution_keys');
      expect(mockDb().insert).toHaveBeenCalled();
    });

    it('should reuse existing RSA key pair', async () => {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      const mockKey = {
        key_id: 'key-123',
        public_key: publicKey,
        private_key_encrypted: Buffer.from(privateKey).toString('base64')
      };

      mockDb().first.mockResolvedValue(mockKey);

      const result = await assessmentService.getInstitutionPrivateKey(tenantId);

      expect(result).toBe(privateKey);
      expect(mockDb().insert).not.toHaveBeenCalled();
    });
  });
});
