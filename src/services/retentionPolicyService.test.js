const retentionPolicyService = require('./retentionPolicyService');
const pool = require('../config/database');

jest.mock('../config/database');

describe('RetentionPolicyService', () => {
    const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
    const mockUserId = '123e4567-e89b-12d3-a456-426614174001';
    const mockPolicyId = '123e4567-e89b-12d3-a456-426614174002';

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('createRetentionPolicy', () => {
        it('should create a retention policy successfully', async () => {
            const policyData = {
                name: 'Student Data Retention',
                description: 'Retention policy for student records',
                dataType: 'student',
                retentionPeriodDays: 2555, // 7 years
                archiveAfterDays: 1825, // 5 years
                policyRules: { exceptions: ['active_students'] },
                priority: 1
            };

            const mockPolicy = {
                id: mockPolicyId,
                tenant_id: mockTenantId,
                ...policyData,
                created_by: mockUserId,
                created_at: new Date()
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.createRetentionPolicy(
                mockTenantId,
                policyData,
                mockUserId
            );

            expect(result).toEqual(mockPolicy);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('INSERT INTO retention_policies'),
                expect.arrayContaining([mockTenantId, policyData.name, policyData.description])
            );
        });

        it('should throw error for invalid retention period', async () => {
            const policyData = {
                name: 'Invalid Policy',
                dataType: 'student',
                retentionPeriodDays: -1
            };

            await expect(
                retentionPolicyService.createRetentionPolicy(mockTenantId, policyData, mockUserId)
            ).rejects.toThrow('Retention period must be greater than 0 days');
        });

        it('should throw error for invalid archive period', async () => {
            const policyData = {
                name: 'Invalid Policy',
                dataType: 'student',
                retentionPeriodDays: 100,
                archiveAfterDays: 150
            };

            await expect(
                retentionPolicyService.createRetentionPolicy(mockTenantId, policyData, mockUserId)
            ).rejects.toThrow('Archive period must be between 0 and retention period');
        });
    });

    describe('getRetentionPolicyById', () => {
        it('should retrieve a policy by ID', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                tenant_id: mockTenantId,
                name: 'Test Policy',
                data_type: 'student'
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.getRetentionPolicyById(
                mockTenantId,
                mockPolicyId
            );

            expect(result).toEqual(mockPolicy);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('SELECT * FROM retention_policies'),
                [mockTenantId, mockPolicyId]
            );
        });

        it('should return undefined for non-existent policy', async () => {
            pool.query.mockResolvedValue({ rows: [] });

            const result = await retentionPolicyService.getRetentionPolicyById(
                mockTenantId,
                mockPolicyId
            );

            expect(result).toBeUndefined();
        });
    });

    describe('getRetentionPolicies', () => {
        it('should retrieve all policies for a tenant', async () => {
            const mockPolicies = [
                { id: '1', name: 'Policy 1', data_type: 'student' },
                { id: '2', name: 'Policy 2', data_type: 'financial' }
            ];

            pool.query.mockResolvedValue({ rows: mockPolicies });

            const result = await retentionPolicyService.getRetentionPolicies(mockTenantId);

            expect(result).toEqual(mockPolicies);
            expect(result.length).toBe(2);
        });

        it('should filter policies by data type', async () => {
            const mockPolicies = [
                { id: '1', name: 'Policy 1', data_type: 'student' }
            ];

            pool.query.mockResolvedValue({ rows: mockPolicies });

            const result = await retentionPolicyService.getRetentionPolicies(mockTenantId, {
                dataType: 'student'
            });

            expect(result).toEqual(mockPolicies);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('data_type = $2'),
                expect.arrayContaining([mockTenantId, 'student'])
            );
        });

        it('should filter policies by active status', async () => {
            const mockPolicies = [
                { id: '1', name: 'Active Policy', is_active: true }
            ];

            pool.query.mockResolvedValue({ rows: mockPolicies });

            const result = await retentionPolicyService.getRetentionPolicies(mockTenantId, {
                isActive: true
            });

            expect(result).toEqual(mockPolicies);
        });
    });

    describe('getActivePolicyForDataType', () => {
        it('should retrieve active policy for data type', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                data_type: 'student',
                is_active: true
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.getActivePolicyForDataType(
                mockTenantId,
                'student'
            );

            expect(result).toEqual(mockPolicy);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('get_active_retention_policy'),
                [mockTenantId, 'student']
            );
        });
    });

    describe('updateRetentionPolicy', () => {
        it('should update a retention policy', async () => {
            const updates = {
                name: 'Updated Policy',
                retentionPeriodDays: 3650
            };

            const mockUpdatedPolicy = {
                id: mockPolicyId,
                ...updates,
                updated_by: mockUserId
            };

            pool.query.mockResolvedValue({ rows: [mockUpdatedPolicy] });

            const result = await retentionPolicyService.updateRetentionPolicy(
                mockTenantId,
                mockPolicyId,
                updates,
                mockUserId
            );

            expect(result).toEqual(mockUpdatedPolicy);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('UPDATE retention_policies'),
                expect.arrayContaining([mockTenantId, mockPolicyId])
            );
        });

        it('should throw error when no valid fields to update', async () => {
            const updates = { invalidField: 'value' };

            await expect(
                retentionPolicyService.updateRetentionPolicy(
                    mockTenantId,
                    mockPolicyId,
                    updates,
                    mockUserId
                )
            ).rejects.toThrow('No valid fields to update');
        });
    });

    describe('deleteRetentionPolicy', () => {
        it('should delete a retention policy', async () => {
            const mockDeletedPolicy = {
                id: mockPolicyId,
                name: 'Deleted Policy'
            };

            pool.query.mockResolvedValue({ rows: [mockDeletedPolicy] });

            const result = await retentionPolicyService.deleteRetentionPolicy(
                mockTenantId,
                mockPolicyId
            );

            expect(result).toEqual(mockDeletedPolicy);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('DELETE FROM retention_policies'),
                [mockTenantId, mockPolicyId]
            );
        });
    });

    describe('toggleRetentionPolicy', () => {
        it('should activate a policy', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                is_active: true
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.toggleRetentionPolicy(
                mockTenantId,
                mockPolicyId,
                true,
                mockUserId
            );

            expect(result).toEqual(mockPolicy);
        });

        it('should deactivate a policy', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                is_active: false
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.toggleRetentionPolicy(
                mockTenantId,
                mockPolicyId,
                false,
                mockUserId
            );

            expect(result).toEqual(mockPolicy);
        });
    });

    describe('calculateRetentionDeadline', () => {
        it('should calculate retention deadline', async () => {
            const createdAt = new Date('2024-01-01');
            const retentionDays = 365;
            const expectedDeadline = new Date('2025-01-01');

            pool.query.mockResolvedValue({
                rows: [{ deadline: expectedDeadline }]
            });

            const result = await retentionPolicyService.calculateRetentionDeadline(
                createdAt,
                retentionDays
            );

            expect(result).toEqual(expectedDeadline);
            expect(pool.query).toHaveBeenCalledWith(
                expect.stringContaining('calculate_retention_deadline'),
                [createdAt, retentionDays]
            );
        });
    });

    describe('getPolicyAuditHistory', () => {
        it('should retrieve audit history for a policy', async () => {
            const mockAuditLogs = [
                {
                    id: '1',
                    policy_id: mockPolicyId,
                    action: 'created',
                    performed_at: new Date()
                },
                {
                    id: '2',
                    policy_id: mockPolicyId,
                    action: 'updated',
                    performed_at: new Date()
                }
            ];

            pool.query.mockResolvedValue({ rows: mockAuditLogs });

            const result = await retentionPolicyService.getPolicyAuditHistory(
                mockTenantId,
                mockPolicyId
            );

            expect(result).toEqual(mockAuditLogs);
            expect(result.length).toBe(2);
        });

        it('should respect limit parameter', async () => {
            pool.query.mockResolvedValue({ rows: [] });

            await retentionPolicyService.getPolicyAuditHistory(
                mockTenantId,
                mockPolicyId,
                10
            );

            expect(pool.query).toHaveBeenCalledWith(
                expect.any(String),
                [mockTenantId, mockPolicyId, 10]
            );
        });
    });

    describe('getRecordsEligibleForArchival', () => {
        it('should return policy and archive date', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                data_type: 'student',
                archive_after_days: 1825
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.getRecordsEligibleForArchival(
                mockTenantId,
                'student'
            );

            expect(result.policy).toEqual(mockPolicy);
            expect(result.archiveDate).toBeInstanceOf(Date);
        });

        it('should return empty array if no policy with archive period', async () => {
            pool.query.mockResolvedValue({ rows: [{ archive_after_days: null }] });

            const result = await retentionPolicyService.getRecordsEligibleForArchival(
                mockTenantId,
                'student'
            );

            expect(result).toEqual([]);
        });
    });

    describe('getRecordsEligibleForDeletion', () => {
        it('should return policy and delete date', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                data_type: 'student',
                retention_period_days: 2555
            };

            pool.query.mockResolvedValue({ rows: [mockPolicy] });

            const result = await retentionPolicyService.getRecordsEligibleForDeletion(
                mockTenantId,
                'student'
            );

            expect(result.policy).toEqual(mockPolicy);
            expect(result.deleteDate).toBeInstanceOf(Date);
        });

        it('should return empty array if no policy exists', async () => {
            pool.query.mockResolvedValue({ rows: [] });

            const result = await retentionPolicyService.getRecordsEligibleForDeletion(
                mockTenantId,
                'student'
            );

            expect(result).toEqual([]);
        });
    });
});
