const express = require('express');
const router = express.Router();
const retentionPolicyService = require('../services/retentionPolicyService');

/**
 * @route   POST /api/v1/policies/retention
 * @desc    Create a new retention policy
 * @access  Admin
 */
router.post('/', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const userId = req.user.id;

        const policy = await retentionPolicyService.createRetentionPolicy(
            tenantId,
            req.body,
            userId
        );

        res.status(201).json({
            success: true,
            data: policy
        });
    } catch (error) {
        console.error('Error creating retention policy:', error);
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention
 * @desc    Get all retention policies for tenant
 * @access  Admin
 */
router.get('/', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const filters = {
            dataType: req.query.dataType,
            isActive: req.query.isActive === 'true' ? true : req.query.isActive === 'false' ? false : undefined
        };

        const policies = await retentionPolicyService.getRetentionPolicies(tenantId, filters);

        res.json({
            success: true,
            data: policies,
            count: policies.length
        });
    } catch (error) {
        console.error('Error fetching retention policies:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention/:id
 * @desc    Get retention policy by ID
 * @access  Admin
 */
router.get('/:id', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const policyId = req.params.id;

        const policy = await retentionPolicyService.getRetentionPolicyById(tenantId, policyId);

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Retention policy not found'
            });
        }

        res.json({
            success: true,
            data: policy
        });
    } catch (error) {
        console.error('Error fetching retention policy:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention/data-type/:dataType
 * @desc    Get active policy for specific data type
 * @access  Admin
 */
router.get('/data-type/:dataType', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const dataType = req.params.dataType;

        const policy = await retentionPolicyService.getActivePolicyForDataType(tenantId, dataType);

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: `No active retention policy found for data type: ${dataType}`
            });
        }

        res.json({
            success: true,
            data: policy
        });
    } catch (error) {
        console.error('Error fetching active retention policy:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   PUT /api/v1/policies/retention/:id
 * @desc    Update retention policy
 * @access  Admin
 */
router.put('/:id', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const policyId = req.params.id;
        const userId = req.user.id;

        const policy = await retentionPolicyService.updateRetentionPolicy(
            tenantId,
            policyId,
            req.body,
            userId
        );

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Retention policy not found'
            });
        }

        res.json({
            success: true,
            data: policy
        });
    } catch (error) {
        console.error('Error updating retention policy:', error);
        res.status(400).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   DELETE /api/v1/policies/retention/:id
 * @desc    Delete retention policy
 * @access  Admin
 */
router.delete('/:id', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const policyId = req.params.id;

        const policy = await retentionPolicyService.deleteRetentionPolicy(tenantId, policyId);

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Retention policy not found'
            });
        }

        res.json({
            success: true,
            message: 'Retention policy deleted successfully',
            data: policy
        });
    } catch (error) {
        console.error('Error deleting retention policy:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   PATCH /api/v1/policies/retention/:id/toggle
 * @desc    Activate/deactivate retention policy
 * @access  Admin
 */
router.patch('/:id/toggle', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const policyId = req.params.id;
        const userId = req.user.id;
        const { isActive } = req.body;

        if (typeof isActive !== 'boolean') {
            return res.status(400).json({
                success: false,
                error: 'isActive must be a boolean value'
            });
        }

        const policy = await retentionPolicyService.toggleRetentionPolicy(
            tenantId,
            policyId,
            isActive,
            userId
        );

        if (!policy) {
            return res.status(404).json({
                success: false,
                error: 'Retention policy not found'
            });
        }

        res.json({
            success: true,
            data: policy,
            message: `Retention policy ${isActive ? 'activated' : 'deactivated'} successfully`
        });
    } catch (error) {
        console.error('Error toggling retention policy:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention/:id/audit
 * @desc    Get audit history for retention policy
 * @access  Admin
 */
router.get('/:id/audit', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const policyId = req.params.id;
        const limit = parseInt(req.query.limit) || 50;

        const auditHistory = await retentionPolicyService.getPolicyAuditHistory(
            tenantId,
            policyId,
            limit
        );

        res.json({
            success: true,
            data: auditHistory,
            count: auditHistory.length
        });
    } catch (error) {
        console.error('Error fetching policy audit history:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention/eligible/archive
 * @desc    Get records eligible for archival
 * @access  Admin
 */
router.get('/eligible/archive', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const dataType = req.query.dataType;

        if (!dataType) {
            return res.status(400).json({
                success: false,
                error: 'dataType query parameter is required'
            });
        }

        const result = await retentionPolicyService.getRecordsEligibleForArchival(
            tenantId,
            dataType
        );

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('Error fetching records eligible for archival:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * @route   GET /api/v1/policies/retention/eligible/deletion
 * @desc    Get records eligible for deletion
 * @access  Admin
 */
router.get('/eligible/deletion', async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const dataType = req.query.dataType;

        if (!dataType) {
            return res.status(400).json({
                success: false,
                error: 'dataType query parameter is required'
            });
        }

        const result = await retentionPolicyService.getRecordsEligibleForDeletion(
            tenantId,
            dataType
        );

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('Error fetching records eligible for deletion:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

module.exports = router;
