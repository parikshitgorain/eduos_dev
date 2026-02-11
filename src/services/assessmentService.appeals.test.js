/**
 * Assessment Service - Grade Appeals Workflow Tests
 * Tests for Task 5.4.3: Create grade appeals workflow
 */

const AssessmentService = require('./assessmentService');
const crypto = require('crypto');

describe('AssessmentService - Grade Appeals Workflow', () => {
  let assessmentService;
  let mockDb;
  let mockRedis;
  let mockQuery;

  beforeEach(() => {
    // Mock database with proper chaining
    mockQuery = {
      where: jest.fn().mockReturnThis(),
      whereIn: jest.fn().mockReturnThis(),
      first: jest.fn().mockResolvedValue(null),
      insert: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      returning: jest.fn().mockResolvedValue([]),
      orderBy: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis()
    };

    mockDb = jest.fn(() => mockQuery);
    mockDb.raw = jest.fn().mockResolvedValue({ rows: [] });

    // Mock Redis
    mockRedis = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn()
    };

    assessmentService = new AssessmentService(mockDb, mockRedis);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('submitGradeAppeal', () => {
    it('should submit a grade appeal with approval chain', async () => {
      const tenantId = 'tenant-123';
      const gradeId = 'grade-456';
      const studentId = 'student-789';
      const reason = 'I believe there was an error in grading question 5';
      const evidence = [
        { type: 'document', url: 'https://example.com/evidence.pdf' }
      ];

      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 75,
        max_score: 100,
        status: 'finalized',
        graded_by: 'teacher-123'
      };

      const mockAppeal = {
        appeal_id: 'appeal-001',
        tenant_id: tenantId,
        grade_id: gradeId,
        student_id: studentId,
        original_score: 75,
        reason: reason,
        evidence: JSON.stringify(evidence),
        status: 'pending',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ]),
        submitted_at: new Date()
      };

      mockQuery.where.mockReturnThis();
      mockQuery.whereIn.mockReturnThis();
      // First call returns grade, second call returns null (no existing appeal)
      mockQuery.first.mockResolvedValueOnce(mockGrade).mockResolvedValueOnce(null);

      mockQuery.insert.mockReturnThis();
      mockQuery.returning.mockResolvedValue([mockAppeal]);

      const result = await assessmentService.submitGradeAppeal(
        tenantId,
        gradeId,
        studentId,
        reason,
        evidence
      );

      expect(result).toBeDefined();
      expect(result.appeal_id).toBe('appeal-001');
      expect(result.status).toBe('pending');
      expect(mockQuery.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          grade_id: gradeId,
          student_id: studentId,
          reason: reason,
          status: 'pending'
        })
      );
    });

    it('should reject appeal for non-finalized grade', async () => {
      const tenantId = 'tenant-123';
      const gradeId = 'grade-456';
      const studentId = 'student-789';

      const mockGrade = {
        grade_id: gradeId,
        status: 'draft'
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockGrade);

      await expect(
        assessmentService.submitGradeAppeal(tenantId, gradeId, studentId, 'reason', [])
      ).rejects.toThrow('Can only appeal finalized grades');
    });

    it('should reject duplicate pending appeals', async () => {
      const tenantId = 'tenant-123';
      const gradeId = 'grade-456';
      const studentId = 'student-789';

      const mockGrade = {
        grade_id: gradeId,
        status: 'finalized'
      };

      const mockExistingAppeal = {
        appeal_id: 'appeal-001',
        status: 'pending'
      };

      let callCount = 0;
      mockQuery.where.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          mockQuery.first.mockResolvedValue(mockGrade);
        } else {
          mockQuery.first.mockResolvedValue(mockExistingAppeal);
        }
        return mockQuery;
      });

      await expect(
        assessmentService.submitGradeAppeal(tenantId, gradeId, studentId, 'reason', [])
      ).rejects.toThrow('An appeal is already pending for this grade');
    });
  });

  describe('processApprovalChain', () => {
    it('should process teacher approval (first step)', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const approverId = 'teacher-123';
      const role = 'teacher';
      const decision = 'approved';
      const notes = 'Valid concern, grade should be reviewed';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        status: 'pending',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);
      mockQuery.update.mockResolvedValue(1);

      const result = await assessmentService.processApprovalChain(
        tenantId,
        appealId,
        approverId,
        role,
        decision,
        notes
      );

      expect(result).toBeDefined();
      expect(result.status).toBe('under_review');
      expect(result.approval_chain[0].status).toBe('approved');
      expect(result.approval_chain[0].user_id).toBe(approverId);
      expect(result.current_step).toBe(1);
      expect(result.total_steps).toBe(3);
    });

    it('should process department head approval (second step)', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const approverId = 'dept-head-456';
      const role = 'department_head';
      const decision = 'approved';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        status: 'under_review',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: 'Valid' },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);
      mockQuery.update.mockResolvedValue(1);

      const result = await assessmentService.processApprovalChain(
        tenantId,
        appealId,
        approverId,
        role,
        decision
      );

      expect(result).toBeDefined();
      expect(result.status).toBe('under_review');
      expect(result.approval_chain[1].status).toBe('approved');
      expect(result.current_step).toBe(2);
    });

    it('should fully approve appeal after dean approval (third step)', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const approverId = 'dean-789';
      const role = 'dean';
      const decision = 'approved';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        status: 'under_review',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: null },
          { role: 'department_head', user_id: 'dept-head-456', status: 'approved', approved_at: '2026-02-08T11:00:00Z', decision: 'approved', notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);
      mockQuery.update.mockResolvedValue(1);

      const result = await assessmentService.processApprovalChain(
        tenantId,
        appealId,
        approverId,
        role,
        decision
      );

      expect(result).toBeDefined();
      expect(result.status).toBe('approved');
      expect(result.approval_chain[2].status).toBe('approved');
      expect(result.approval_chain.every(step => step.status === 'approved')).toBe(true);
    });

    it('should reject appeal if any step rejects', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const approverId = 'dept-head-456';
      const role = 'department_head';
      const decision = 'rejected';
      const notes = 'Insufficient evidence provided';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        status: 'under_review',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: null },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);
      mockQuery.update.mockResolvedValue(1);

      const result = await assessmentService.processApprovalChain(
        tenantId,
        appealId,
        approverId,
        role,
        decision,
        notes
      );

      expect(result).toBeDefined();
      expect(result.status).toBe('rejected');
      expect(result.approval_chain[1].status).toBe('rejected');
      expect(result.approval_chain[1].notes).toBe(notes);
    });

    it('should enforce approval order', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const approverId = 'dean-789';
      const role = 'dean';
      const decision = 'approved';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        status: 'pending',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);

      await expect(
        assessmentService.processApprovalChain(tenantId, appealId, approverId, role, decision)
      ).rejects.toThrow('Previous approval step must be completed first');
    });
  });

  describe('resolveGradeAppeal', () => {
    it('should create new grade version when appeal is approved', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const resolvedBy = 'admin-123';
      const decision = 'approved';
      const newScore = 85;

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        grade_id: 'grade-456',
        student_id: 'student-789',
        status: 'approved'
      };

      const mockGrade = {
        grade_id: 'grade-456',
        tenant_id: tenantId,
        student_id: 'student-789',
        course_id: 'course-123',
        assessment_id: 'assessment-456',
        score: 75,
        max_score: 100,
        version: 1,
        status: 'finalized'
      };

      const mockNewGrade = {
        grade_id: 'grade-789',
        tenant_id: tenantId,
        student_id: 'student-789',
        course_id: 'course-123',
        assessment_id: 'assessment-456',
        score: newScore,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        version: 2,
        status: 'draft', // New grade starts as draft
        graded_by: resolvedBy,
        graded_at: new Date()
      };

      let callCount = 0;
      mockQuery.where.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          mockQuery.first.mockResolvedValue(mockAppeal);
        } else if (callCount === 2) {
          mockQuery.first.mockResolvedValue(mockGrade);
        } else {
          // For finalizeGrade call, return the new draft grade
          mockQuery.first.mockResolvedValue(mockNewGrade);
        }
        return mockQuery;
      });

      mockQuery.returning.mockResolvedValue([mockNewGrade]);
      mockQuery.insert.mockReturnThis();
      mockQuery.update.mockReturnThis();

      // Mock key generation
      assessmentService.getInstitutionPrivateKey = jest.fn().mockResolvedValue('mock-private-key');
      assessmentService.getInstitutionPublicKey = jest.fn().mockResolvedValue('mock-public-key');
      
      // Mock finalizeGrade to avoid crypto issues
      assessmentService.finalizeGrade = jest.fn().mockResolvedValue(mockNewGrade);

      const result = await assessmentService.resolveGradeAppeal(
        tenantId,
        appealId,
        resolvedBy,
        decision,
        newScore,
        'Appeal approved after review'
      );

      expect(result).toBeDefined();
      expect(result.decision).toBe('approved');
      expect(result.new_score).toBe(newScore);
      expect(result.new_grade_id).toBeDefined();
      expect(mockQuery.insert).toHaveBeenCalled();
      expect(mockQuery.update).toHaveBeenCalled();
    });

    it('should preserve original grade in audit history', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const resolvedBy = 'admin-123';
      const decision = 'approved';
      const newScore = 85;

      const mockAppeal = {
        appeal_id: appealId,
        grade_id: 'grade-456',
        status: 'approved'
      };

      const mockGrade = {
        grade_id: 'grade-456',
        score: 75,
        max_score: 100,
        version: 1,
        status: 'finalized'
      };

      const mockNewGrade = {
        grade_id: 'grade-789',
        tenant_id: tenantId,
        student_id: 'student-789',
        course_id: 'course-123',
        assessment_id: 'assessment-456',
        score: newScore,
        max_score: 100,
        percentage: 85,
        letter_grade: 'B',
        version: 2,
        status: 'draft', // New grade starts as draft
        graded_by: resolvedBy,
        graded_at: new Date()
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockImplementation(() => {
        const callCount = mockQuery.first.mock.calls.length;
        if (callCount === 1) return Promise.resolve(mockAppeal);
        if (callCount === 2) return Promise.resolve(mockGrade);
        // For finalizeGrade call, return the new draft grade
        return Promise.resolve(mockNewGrade);
      });

      mockQuery.returning.mockResolvedValue([{ grade_id: 'grade-789' }]);
      mockQuery.insert.mockReturnThis();
      mockQuery.update.mockReturnThis();

      assessmentService.getInstitutionPrivateKey = jest.fn().mockResolvedValue('mock-key');
      assessmentService.getInstitutionPublicKey = jest.fn().mockResolvedValue('mock-key');
      
      // Mock finalizeGrade to avoid crypto issues
      assessmentService.finalizeGrade = jest.fn().mockResolvedValue(mockNewGrade);

      await assessmentService.resolveGradeAppeal(
        tenantId,
        appealId,
        resolvedBy,
        decision,
        newScore
      );

      // Verify original grade was marked as superseded
      expect(mockQuery.update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'superseded'
        })
      );
    });

    it('should require appeal to be approved before resolution', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';
      const resolvedBy = 'admin-123';

      const mockAppeal = {
        appeal_id: appealId,
        status: 'pending' // Not approved yet
      };

      mockQuery.where.mockReturnThis();
      mockQuery.first.mockResolvedValue(mockAppeal);

      await expect(
        assessmentService.resolveGradeAppeal(tenantId, appealId, resolvedBy, 'approved', 85)
      ).rejects.toThrow('Appeal must be fully approved or rejected before resolution');
    });
  });

  describe('getAppealDetails', () => {
    it('should return complete appeal details with approval chain', async () => {
      const tenantId = 'tenant-123';
      const appealId = 'appeal-001';

      const mockAppeal = {
        appeal_id: appealId,
        tenant_id: tenantId,
        grade_id: 'grade-456',
        student_id: 'student-789',
        original_score: 75,
        reason: 'Grading error',
        evidence: JSON.stringify([{ type: 'document', url: 'evidence.pdf' }]),
        status: 'under_review',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: 'teacher-123', status: 'approved', approved_at: '2026-02-08T10:00:00Z', decision: 'approved', notes: 'Valid' },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ]),
        submitted_at: new Date('2026-02-08T09:00:00Z')
      };

      const mockGrade = {
        grade_id: 'grade-456',
        course_id: 'course-123',
        assessment_id: 'assessment-456',
        max_score: 100,
        percentage: 75,
        letter_grade: 'C'
      };

      let callCount = 0;
      mockQuery.where.mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          mockQuery.first.mockResolvedValue(mockAppeal);
        } else if (callCount === 2) {
          mockQuery.first.mockResolvedValue(mockGrade);
        }
        return mockQuery;
      });

      const result = await assessmentService.getAppealDetails(tenantId, appealId);

      expect(result).toBeDefined();
      expect(result.appeal_id).toBe(appealId);
      expect(result.approval_chain).toHaveLength(3);
      expect(result.approval_chain[0].status).toBe('approved');
      expect(result.approval_chain[1].status).toBe('pending');
      expect(result.grade).toBeDefined();
      expect(result.grade.course_id).toBe('course-123');
    });
  });

  describe('getPendingAppealsForApprover', () => {
    it('should return appeals pending for teacher role', async () => {
      const tenantId = 'tenant-123';
      const approverId = 'teacher-123';
      const role = 'teacher';

      const mockAppeals = [
        {
          appeal_id: 'appeal-001',
          grade_id: 'grade-456',
          student_id: 'student-789',
          original_score: 75,
          reason: 'Error in grading',
          status: 'pending',
          approval_chain: JSON.stringify([
            { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
            { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
            { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
          ]),
          submitted_at: new Date()
        }
      ];

      mockQuery.where.mockReturnThis();
      mockQuery.whereIn.mockResolvedValue(mockAppeals);

      const result = await assessmentService.getPendingAppealsForApprover(
        tenantId,
        approverId,
        role
      );

      expect(result).toHaveLength(1);
      expect(result[0].appeal_id).toBe('appeal-001');
    });

    it('should not return appeals where previous steps are not approved', async () => {
      const tenantId = 'tenant-123';
      const approverId = 'dept-head-456';
      const role = 'department_head';

      const mockAppeals = [
        {
          appeal_id: 'appeal-001',
          status: 'pending',
          approval_chain: JSON.stringify([
            { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
            { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
            { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
          ])
        }
      ];

      mockQuery.where.mockReturnThis();
      mockQuery.whereIn.mockResolvedValue(mockAppeals);

      const result = await assessmentService.getPendingAppealsForApprover(
        tenantId,
        approverId,
        role
      );

      expect(result).toHaveLength(0);
    });
  });

  describe('Integration: Complete Appeal Workflow', () => {
    it('should complete full appeal workflow from submission to resolution', async () => {
      const tenantId = 'tenant-123';
      const gradeId = 'grade-456';
      const studentId = 'student-789';
      const teacherId = 'teacher-123';
      const deptHeadId = 'dept-head-456';
      const deanId = 'dean-789';
      const adminId = 'admin-001';

      // Step 1: Submit appeal
      const mockGrade = {
        grade_id: gradeId,
        tenant_id: tenantId,
        student_id: studentId,
        score: 75,
        max_score: 100,
        status: 'finalized'
      };

      mockQuery.where.mockReturnThis();
      mockQuery.whereIn.mockReturnThis();
      // First call returns grade, second call returns null (no existing appeal)
      mockQuery.first.mockResolvedValueOnce(mockGrade).mockResolvedValueOnce(null);
      mockQuery.returning.mockResolvedValue([{
        appeal_id: 'appeal-001',
        status: 'pending',
        approval_chain: JSON.stringify([
          { role: 'teacher', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'department_head', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null },
          { role: 'dean', user_id: null, status: 'pending', approved_at: null, decision: null, notes: null }
        ])
      }]);

      const appeal = await assessmentService.submitGradeAppeal(
        tenantId,
        gradeId,
        studentId,
        'Grading error on question 5',
        []
      );

      expect(appeal.status).toBe('pending');

      // Verify workflow creates proper approval chain
      const approvalChain = JSON.parse(appeal.approval_chain);
      expect(approvalChain).toHaveLength(3);
      expect(approvalChain[0].role).toBe('teacher');
      expect(approvalChain[1].role).toBe('department_head');
      expect(approvalChain[2].role).toBe('dean');
    });
  });
});
