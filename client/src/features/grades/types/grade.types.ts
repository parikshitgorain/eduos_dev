/**
 * Grade Types
 * 
 * Type definitions for the grades module including grade records,
 * history, grading scales, and filters.
 */

/**
 * Grade record interface
 */
export interface Grade {
  id: string;
  studentId: string;
  studentName?: string;
  examId: string;
  examName?: string;
  score: number;
  maxScore: number;
  percentage: number;
  letterGrade?: string;
  gradePoints?: number;
  remarks?: string;
  isFinalized: boolean;
  finalizedAt?: string;
  finalizedBy?: string;
  signature?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}

/**
 * Grade history entry interface
 */
export interface GradeHistory {
  id: string;
  gradeId: string;
  oldScore: number;
  newScore: number;
  oldLetterGrade?: string;
  newLetterGrade?: string;
  reason?: string;
  changedBy: string;
  changedByName?: string;
  changedAt: string;
}

/**
 * Grading scale interface
 */
export interface GradingScale {
  id: string;
  name: string;
  description?: string;
  minScore: number;
  maxScore: number;
  grades: GradeLevel[];
  isDefault: boolean;
  tenantId: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Grade level within a grading scale
 */
export interface GradeLevel {
  letter: string;
  minPercentage: number;
  maxPercentage: number;
  gradePoints: number;
  description?: string;
}

/**
 * Grade filters for querying
 */
export interface GradeFilters {
  examId?: string;
  studentId?: string;
  classId?: string;
  batchId?: string;
  isFinalized?: boolean;
  minScore?: number;
  maxScore?: number;
  letterGrade?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
  sortBy?: 'score' | 'studentName' | 'createdAt' | 'updatedAt';
  sortOrder?: 'asc' | 'desc';
}

/**
 * Grade form data for creating/updating grades
 */
export interface GradeFormData {
  studentId: string;
  examId: string;
  score: number;
  maxScore: number;
  remarks?: string;
}

/**
 * Grade statistics for an exam
 */
export interface GradeStatistics {
  examId: string;
  examName: string;
  totalStudents: number;
  gradedStudents: number;
  averageScore: number;
  medianScore: number;
  highestScore: number;
  lowestScore: number;
  standardDeviation: number;
  distribution: GradeDistribution[];
}

/**
 * Grade distribution by letter grade
 */
export interface GradeDistribution {
  letterGrade: string;
  count: number;
  percentage: number;
}

/**
 * Grade appeal interface
 */
export interface GradeAppeal {
  id: string;
  gradeId: string;
  studentId: string;
  studentName?: string;
  examId: string;
  examName?: string;
  currentScore: number;
  reason: string;
  supportingDocuments?: string[];
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Grade appeal form data
 */
export interface GradeAppealFormData {
  gradeId: string;
  reason: string;
  supportingDocuments?: File[];
}

/**
 * Bulk grade entry data
 */
export interface BulkGradeEntry {
  studentId: string;
  score: number;
  remarks?: string;
}

/**
 * Grade verification result
 */
export interface GradeVerification {
  gradeId: string;
  isValid: boolean;
  signature: string;
  verifiedAt: string;
  message?: string;
}
