const request = require('supertest');
const express = require('express');
const retentionPolicyRouter = require('./retentionPolicy');
const retentionPolicyService = require('../services/retentionPolicyService');

jest.mock('../services/retentionPolicyService');

const app = express();
app.use(express.json());

// Mock authentication middleware
app.use((req, res, next) => {
    req.user = {
        id: '123e4567-e89b-12d3-a456-426614174001',
        tenantId: '123e4567-e89b-12d3-a456-426614174000'
    };
    next();
});

app.use('/api/v1/policies/retention', retentionPolicyRouter);

describe('Retention Policy Routes', () => {
    const mockTenantId = '123e4567-e89b-12d3-a456-426614174000';
    const mockUserId = '123e4567-e89b-12d3-a456-426614174001';
    const mockPolicyId = '123e4567-e89b-12d3-a456-426614174002';

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('POST /api/v1/policies/retention', () => {
        it('should create a new retention policy', async () => {
            const policyData = {
                name: 'Student Data Retention',
                description: 'Retention policy for student records',
                dataType: 'student',
                retentionPeriodDays: 2555,
                archiveAfterDays: 1825
            };

            const mockPolicy = {
                id: mockPolicyId,
                ...policyData,
                tenant_id: mockTenantId
            };

            retentionPolicyService.createRetentionPolicy.mockResolvedValue(mockPolicy);

            const response = await request(app)
                .post('/api/v1/policies/retention')
                .send(policyData);

            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockPolicy);
            expect(retentionPolicyService.createRetentionPolicy).toHaveBeenCalledWith(
                mockTenantId,
                policyData,
                mockUserId
            );
        });

        it('should return 400 for invalid data', async () => {
            retentionPolicyService.createRetentionPolicy.mockRejectedValue(
                new Error('Invalid retention period')
            );

            const response = await request(app)
                .post('/api/v1/policies/retention')
                .send({ name: 'Invalid' });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });

    describe('GET /api/v1/policies/retention', () => {
        it('should retrieve all retention policies', async () => {
            const mockPolicies = [
                { id: '1', name: 'Policy 1' },
                { id: '2', name: 'Policy 2' }
            ];

            retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

            const response = await request(app)
                .get('/api/v1/policies/retention');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockPolicies);
            expect(response.body.count).toBe(2);
        });

        it('should filter by data type', async () => {
            const mockPolicies = [{ id: '1', data_type: 'student' }];

            retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

            const response = await request(app)
                .get('/api/v1/policies/retention?dataType=student');

            expect(response.status).toBe(200);
            expect(retentionPolicyService.getRetentionPolicies).toHaveBeenCalledWith(
                mockTenantId,
                expect.objectContaining({ dataType: 'student' })
            );
        });

        it('should filter by active status', async () => {
            const mockPolicies = [{ id: '1', is_active: true }];

            retentionPolicyService.getRetentionPolicies.mockResolvedValue(mockPolicies);

            const response = await request(app)
                .get('/api/v1/policies/retention?isActive=true');

            expect(response.status).toBe(200);
            expect(retentionPolicyService.getRetentionPolicies).toHaveBeenCalledWith(
                mockTenantId,
                expect.objectContaining({ isActive: true })
            );
        });
    });

    describe('GET /api/v1/policies/retention/:id', () => {
        it('should retrieve a policy by ID', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                name: 'Test Policy'
            };

            retentionPolicyService.getRetentionPolicyById.mockResolvedValue(mockPolicy);

            const response = await request(app)
                .get(`/api/v1/policies/retention/${mockPolicyId}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockPolicy);
        });

        it('should return 404 for non-existent policy', async () => {
            retentionPolicyService.getRetentionPolicyById.mockResolvedValue(null);

            const response = await request(app)
                .get(`/api/v1/policies/retention/${mockPolicyId}`);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
        });
    });

    describe('GET /api/v1/policies/retention/data-type/:dataType', () => {
        it('should retrieve active policy for data type', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                data_type: 'student'
            };

            retentionPolicyService.getActivePolicyForDataType.mockResolvedValue(mockPolicy);

            const response = await request(app)
                .get('/api/v1/policies/retention/data-type/student');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockPolicy);
        });

        it('should return 404 if no active policy found', async () => {
            retentionPolicyService.getActivePolicyForDataType.mockResolvedValue(null);

            const response = await request(app)
                .get('/api/v1/policies/retention/data-type/student');

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
        });
    });

    describe('PUT /api/v1/policies/retention/:id', () => {
        it('should update a retention policy', async () => {
            const updates = { name: 'Updated Policy' };
            const mockUpdatedPolicy = {
                id: mockPolicyId,
                ...updates
            };

            retentionPolicyService.updateRetentionPolicy.mockResolvedValue(mockUpdatedPolicy);

            const response = await request(app)
                .put(`/api/v1/policies/retention/${mockPolicyId}`)
                .send(updates);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockUpdatedPolicy);
        });

        it('should return 404 for non-existent policy', async () => {
            retentionPolicyService.updateRetentionPolicy.mockResolvedValue(null);

            const response = await request(app)
                .put(`/api/v1/policies/retention/${mockPolicyId}`)
                .send({ name: 'Updated' });

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
        });
    });

    describe('DELETE /api/v1/policies/retention/:id', () => {
        it('should delete a retention policy', async () => {
            const mockDeletedPolicy = {
                id: mockPolicyId,
                name: 'Deleted Policy'
            };

            retentionPolicyService.deleteRetentionPolicy.mockResolvedValue(mockDeletedPolicy);

            const response = await request(app)
                .delete(`/api/v1/policies/retention/${mockPolicyId}`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockDeletedPolicy);
        });

        it('should return 404 for non-existent policy', async () => {
            retentionPolicyService.deleteRetentionPolicy.mockResolvedValue(null);

            const response = await request(app)
                .delete(`/api/v1/policies/retention/${mockPolicyId}`);

            expect(response.status).toBe(404);
            expect(response.body.success).toBe(false);
        });
    });

    describe('PATCH /api/v1/policies/retention/:id/toggle', () => {
        it('should activate a policy', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                is_active: true
            };

            retentionPolicyService.toggleRetentionPolicy.mockResolvedValue(mockPolicy);

            const response = await request(app)
                .patch(`/api/v1/policies/retention/${mockPolicyId}/toggle`)
                .send({ isActive: true });

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.is_active).toBe(true);
        });

        it('should deactivate a policy', async () => {
            const mockPolicy = {
                id: mockPolicyId,
                is_active: false
            };

            retentionPolicyService.toggleRetentionPolicy.mockResolvedValue(mockPolicy);

            const response = await request(app)
                .patch(`/api/v1/policies/retention/${mockPolicyId}/toggle`)
                .send({ isActive: false });

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
        });

        it('should return 400 for invalid isActive value', async () => {
            const response = await request(app)
                .patch(`/api/v1/policies/retention/${mockPolicyId}/toggle`)
                .send({ isActive: 'invalid' });

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });

    describe('GET /api/v1/policies/retention/:id/audit', () => {
        it('should retrieve audit history', async () => {
            const mockAuditLogs = [
                { id: '1', action: 'created' },
                { id: '2', action: 'updated' }
            ];

            retentionPolicyService.getPolicyAuditHistory.mockResolvedValue(mockAuditLogs);

            const response = await request(app)
                .get(`/api/v1/policies/retention/${mockPolicyId}/audit`);

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toEqual(mockAuditLogs);
            expect(response.body.count).toBe(2);
        });

        it('should respect limit parameter', async () => {
            retentionPolicyService.getPolicyAuditHistory.mockResolvedValue([]);

            const response = await request(app)
                .get(`/api/v1/policies/retention/${mockPolicyId}/audit?limit=10`);

            expect(response.status).toBe(200);
            expect(retentionPolicyService.getPolicyAuditHistory).toHaveBeenCalledWith(
                mockTenantId,
                mockPolicyId,
                10
            );
        });
    });

    describe('GET /api/v1/policies/retention/eligible/archive', () => {
        it('should retrieve records eligible for archival', async () => {
            const mockDate = new Date();
            const mockResult = {
                policy: { id: mockPolicyId },
                archiveDate: mockDate
            };

            retentionPolicyService.getRecordsEligibleForArchival.mockResolvedValue(mockResult);

            const response = await request(app)
                .get('/api/v1/policies/retention/eligible/archive?dataType=student');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.policy).toEqual(mockResult.policy);
            expect(response.body.data.archiveDate).toBe(mockDate.toISOString());
        });

        it('should return 400 if dataType is missing', async () => {
            const response = await request(app)
                .get('/api/v1/policies/retention/eligible/archive');

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });

    describe('GET /api/v1/policies/retention/eligible/deletion', () => {
        it('should retrieve records eligible for deletion', async () => {
            const mockDate = new Date();
            const mockResult = {
                policy: { id: mockPolicyId },
                deleteDate: mockDate
            };

            retentionPolicyService.getRecordsEligibleForDeletion.mockResolvedValue(mockResult);

            const response = await request(app)
                .get('/api/v1/policies/retention/eligible/deletion?dataType=student');

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data.policy).toEqual(mockResult.policy);
            expect(response.body.data.deleteDate).toBe(mockDate.toISOString());
        });

        it('should return 400 if dataType is missing', async () => {
            const response = await request(app)
                .get('/api/v1/policies/retention/eligible/deletion');

            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });
});
