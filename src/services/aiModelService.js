const { v4: uuidv4 } = require('uuid');
const db = require('../config/database');

class AIModelService {
  /**
   * Register a new AI model version
   */
  async registerModel(tenantId, modelData, userId) {
    const {
      modelName,
      version,
      description,
      trainingDataRange,
      trainingMetrics,
      featureList,
      modelArtifactUrl
    } = modelData;

    // Validate semantic versioning format
    const versionRegex = /^v\d+\.\d+(\.\d+)?$/;
    if (!versionRegex.test(version)) {
      throw new Error('Invalid version format. Use semantic versioning (e.g., v2.1 or v2.1.0)');
    }

    const modelId = uuidv4();

    await db.transaction(async (trx) => {
      // Insert model into registry
      await trx('ai_model_registry').insert({
        model_id: modelId,
        tenant_id: tenantId,
        model_name: modelName,
        version: version,
        description: description,
        training_data_range: JSON.stringify(trainingDataRange),
        training_metrics: JSON.stringify(trainingMetrics),
        feature_list: JSON.stringify(featureList),
        model_artifact_url: modelArtifactUrl,
        status: 'staging',
        created_by: userId,
        created_at: new Date()
      });

      // Log the creation in changelog
      await trx('ai_model_changelog').insert({
        changelog_id: uuidv4(),
        model_id: modelId,
        change_type: 'created',
        previous_status: null,
        new_status: 'staging',
        change_details: JSON.stringify({
          model_name: modelName,
          version: version,
          description: description
        }),
        changed_by: userId,
        changed_at: new Date()
      });
    });

    return this.getModelById(tenantId, modelId);
  }

  /**
   * Get all models for a tenant
   */
  async getAllModels(tenantId, filters = {}) {
    let query = db('ai_model_registry')
      .where({ tenant_id: tenantId });

    if (filters.status) {
      query = query.where({ status: filters.status });
    }

    if (filters.modelName) {
      query = query.where({ model_name: filters.modelName });
    }

    query = query.orderBy('created_at', 'desc');

    const models = await query;

    return models.map(model => ({
      modelId: model.model_id,
      modelName: model.model_name,
      version: model.version,
      description: model.description,
      trainingDataRange: model.training_data_range,
      trainingMetrics: model.training_metrics,
      featureList: model.feature_list,
      modelArtifactUrl: model.model_artifact_url,
      status: model.status,
      createdBy: model.created_by,
      createdAt: model.created_at,
      promotedAt: model.promoted_at,
      deprecatedAt: model.deprecated_at
    }));
  }

  /**
   * Get a specific model by ID
   */
  async getModelById(tenantId, modelId) {
    const model = await db('ai_model_registry')
      .where({
        model_id: modelId,
        tenant_id: tenantId
      })
      .first();

    if (!model) {
      throw new Error('Model not found');
    }

    return {
      modelId: model.model_id,
      modelName: model.model_name,
      version: model.version,
      description: model.description,
      trainingDataRange: model.training_data_range,
      trainingMetrics: model.training_metrics,
      featureList: model.feature_list,
      modelArtifactUrl: model.model_artifact_url,
      status: model.status,
      createdBy: model.created_by,
      createdAt: model.created_at,
      promotedAt: model.promoted_at,
      deprecatedAt: model.deprecated_at
    };
  }

  /**
   * Get model changelog
   */
  async getModelChangelog(tenantId, modelId) {
    // Verify model belongs to tenant
    await this.getModelById(tenantId, modelId);

    const changelog = await db('ai_model_changelog')
      .where({ model_id: modelId })
      .orderBy('changed_at', 'desc');

    return changelog.map(entry => ({
      changelogId: entry.changelog_id,
      modelId: entry.model_id,
      changeType: entry.change_type,
      previousStatus: entry.previous_status,
      newStatus: entry.new_status,
      changeDetails: entry.change_details,
      changedBy: entry.changed_by,
      changedAt: entry.changed_at
    }));
  }

  /**
   * Update model status
   */
  async updateModelStatus(tenantId, modelId, newStatus, userId, details = {}) {
    const validStatuses = ['staging', 'production', 'deprecated', 'archived'];
    if (!validStatuses.includes(newStatus)) {
      throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const model = await this.getModelById(tenantId, modelId);

    await db.transaction(async (trx) => {
      // Update model status
      const updateData = { status: newStatus };
      
      if (newStatus === 'production') {
        updateData.promoted_at = new Date();
      } else if (newStatus === 'deprecated') {
        updateData.deprecated_at = new Date();
      }

      await trx('ai_model_registry')
        .where({ model_id: modelId, tenant_id: tenantId })
        .update(updateData);

      // Log the status change
      await trx('ai_model_changelog').insert({
        changelog_id: uuidv4(),
        model_id: modelId,
        change_type: newStatus === 'production' ? 'promoted' : 'deprecated',
        previous_status: model.status,
        new_status: newStatus,
        change_details: JSON.stringify(details),
        changed_by: userId,
        changed_at: new Date()
      });
    });

    return this.getModelById(tenantId, modelId);
  }

  /**
   * Get model versions for a specific model name
   */
  async getModelVersions(tenantId, modelName) {
    const versions = await db('ai_model_registry')
      .where({
        tenant_id: tenantId,
        model_name: modelName
      })
      .orderBy('created_at', 'desc');

    return versions.map(model => ({
      modelId: model.model_id,
      version: model.version,
      status: model.status,
      trainingMetrics: model.training_metrics,
      createdAt: model.created_at,
      promotedAt: model.promoted_at
    }));
  }

  /**
   * Get current production model for a model name
   */
  async getProductionModel(tenantId, modelName) {
      const model = await db('ai_model_registry')
        .where({
          tenant_id: tenantId,
          model_name: modelName,
          status: 'production'
        })
        .orderBy('promoted_at', 'desc')
        .first();

      if (!model) {
        return null;
      }

      return {
        modelId: model.model_id,
        modelName: model.model_name,
        version: model.version,
        trainingMetrics: model.training_metrics,
        featureList: model.feature_list,
        modelArtifactUrl: model.model_artifact_url,
        promotedAt: model.promoted_at
      };
    }

    /**
     * Validate model with holdout dataset
     */
    async validateModel(tenantId, modelId, validationData, userId) {
      const {
        holdoutDatasetId,
        validationMetrics,
        thresholds
      } = validationData;

      // Verify model exists and belongs to tenant
      const model = await this.getModelById(tenantId, modelId);

      // Validate that model is in staging status
      if (model.status !== 'staging') {
        throw new Error('Only staging models can be validated');
      }

      // Validate required metrics
      const requiredMetrics = ['accuracy', 'precision', 'recall', 'f1_score'];
      for (const metric of requiredMetrics) {
        if (validationMetrics[metric] === undefined) {
          throw new Error(`Missing required metric: ${metric}`);
        }
      }

      // Check if metrics meet thresholds
      const meetsThresholds = this._checkThresholds(validationMetrics, thresholds);

      const validationId = uuidv4();

      await db.transaction(async (trx) => {
        // Insert validation record
        await trx('ai_model_validations').insert({
          validation_id: validationId,
          model_id: modelId,
          tenant_id: tenantId,
          holdout_dataset_id: holdoutDatasetId,
          validation_metrics: JSON.stringify(validationMetrics),
          thresholds: JSON.stringify(thresholds),
          meets_thresholds: meetsThresholds,
          validated_by: userId,
          validated_at: new Date()
        });

        // Log validation in changelog
        await trx('ai_model_changelog').insert({
          changelog_id: uuidv4(),
          model_id: modelId,
          change_type: 'validated',
          previous_status: model.status,
          new_status: model.status,
          change_details: JSON.stringify({
            validation_id: validationId,
            meets_thresholds: meetsThresholds,
            metrics: validationMetrics
          }),
          changed_by: userId,
          changed_at: new Date()
        });
      });

      return {
        validationId,
        modelId,
        meetsThresholds,
        validationMetrics,
        thresholds,
        validatedAt: new Date()
      };
    }

    /**
     * Check if validation metrics meet thresholds
     */
    _checkThresholds(metrics, thresholds) {
      if (!thresholds) {
        return true; // No thresholds defined, pass by default
      }

      for (const [metric, threshold] of Object.entries(thresholds)) {
        if (metrics[metric] !== undefined && metrics[metric] < threshold) {
          return false;
        }
      }

      return true;
    }

    /**
     * Get validation history for a model
     */
    async getModelValidations(tenantId, modelId) {
      // Verify model belongs to tenant
      await this.getModelById(tenantId, modelId);

      const validations = await db('ai_model_validations')
        .where({ model_id: modelId, tenant_id: tenantId })
        .orderBy('validated_at', 'desc');

      return validations.map(validation => ({
        validationId: validation.validation_id,
        modelId: validation.model_id,
        holdoutDatasetId: validation.holdout_dataset_id,
        validationMetrics: validation.validation_metrics,
        thresholds: validation.thresholds,
        meetsThresholds: validation.meets_thresholds,
        validatedBy: validation.validated_by,
        validatedAt: validation.validated_at,
        approvedBy: validation.approved_by,
        approvedAt: validation.approved_at,
        approvalStatus: validation.approval_status
      }));
    }

    /**
     * Approve model validation for promotion
     */
    async approveValidation(tenantId, validationId, userId, comments = '') {
      const validation = await db('ai_model_validations')
        .where({ validation_id: validationId, tenant_id: tenantId })
        .first();

      if (!validation) {
        throw new Error('Validation not found');
      }

      if (validation.approval_status === 'approved') {
        throw new Error('Validation already approved');
      }

      if (!validation.meets_thresholds) {
        throw new Error('Cannot approve validation that does not meet thresholds');
      }

      await db.transaction(async (trx) => {
        // Update validation with approval
        await trx('ai_model_validations')
          .where({ validation_id: validationId })
          .update({
            approval_status: 'approved',
            approved_by: userId,
            approved_at: new Date(),
            approval_comments: comments
          });

        // Log approval in changelog
        await trx('ai_model_changelog').insert({
          changelog_id: uuidv4(),
          model_id: validation.model_id,
          change_type: 'validation_approved',
          previous_status: null,
          new_status: null,
          change_details: JSON.stringify({
            validation_id: validationId,
            comments: comments
          }),
          changed_by: userId,
          changed_at: new Date()
        });
      });

      return this.getModelValidations(tenantId, validation.model_id);
    }

    /**
     * Reject model validation
     */
    async rejectValidation(tenantId, validationId, userId, reason) {
      const validation = await db('ai_model_validations')
        .where({ validation_id: validationId, tenant_id: tenantId })
        .first();

      if (!validation) {
        throw new Error('Validation not found');
      }

      if (validation.approval_status === 'approved') {
        throw new Error('Cannot reject an approved validation');
      }

      await db.transaction(async (trx) => {
        // Update validation with rejection
        await trx('ai_model_validations')
          .where({ validation_id: validationId })
          .update({
            approval_status: 'rejected',
            approved_by: userId,
            approved_at: new Date(),
            approval_comments: reason
          });

        // Log rejection in changelog
        await trx('ai_model_changelog').insert({
          changelog_id: uuidv4(),
          model_id: validation.model_id,
          change_type: 'validation_rejected',
          previous_status: null,
          new_status: null,
          change_details: JSON.stringify({
            validation_id: validationId,
            reason: reason
          }),
          changed_by: userId,
          changed_at: new Date()
        });
      });

      return this.getModelValidations(tenantId, validation.model_id);
    }
    /**
     * Rollback to previous model version
     */
    async rollbackModel(tenantId, modelId, userId, reason, isAutomatic = false) {
      const currentModel = await this.getModelById(tenantId, modelId);

      // Only production models can be rolled back
      if (currentModel.status !== 'production') {
        throw new Error('Only production models can be rolled back');
      }

      // Find the previous production model for this model name
      const previousModel = await db('ai_model_registry')
        .where({
          tenant_id: tenantId,
          model_name: currentModel.modelName,
          status: 'deprecated'
        })
        .whereNotNull('promoted_at')
        .orderBy('promoted_at', 'desc')
        .first();

      if (!previousModel) {
        throw new Error('No previous model version available for rollback');
      }

      await db.transaction(async (trx) => {
        // Demote current model to deprecated
        await trx('ai_model_registry')
          .where({ model_id: modelId })
          .update({
            status: 'deprecated',
            deprecated_at: new Date()
          });

        // Promote previous model back to production
        await trx('ai_model_registry')
          .where({ model_id: previousModel.model_id })
          .update({
            status: 'production',
            promoted_at: new Date()
          });

        // Log rollback in changelog for current model
        await trx('ai_model_changelog').insert({
          changelog_id: uuidv4(),
          model_id: modelId,
          change_type: 'rolled_back',
          previous_status: 'production',
          new_status: 'deprecated',
          change_details: JSON.stringify({
            reason: reason,
            rolled_back_to: previousModel.model_id,
            rolled_back_to_version: previousModel.version,
            automatic: isAutomatic
          }),
          changed_by: userId,
          changed_at: new Date()
        });

        // Log promotion in changelog for previous model
        await trx('ai_model_changelog').insert({
          changelog_id: uuidv4(),
          model_id: previousModel.model_id,
          change_type: 'promoted',
          previous_status: 'deprecated',
          new_status: 'production',
          change_details: JSON.stringify({
            reason: 'Rollback from ' + currentModel.version,
            rolled_back_from: modelId,
            automatic: isAutomatic
          }),
          changed_by: userId,
          changed_at: new Date()
        });
      });

      return {
        rolledBackFrom: {
          modelId: currentModel.modelId,
          version: currentModel.version
        },
        rolledBackTo: {
          modelId: previousModel.model_id,
          version: previousModel.version
        },
        reason: reason,
        automatic: isAutomatic,
        rolledBackAt: new Date()
      };
    }

    /**
     * Monitor model performance and trigger automatic rollback if needed
     */
    async monitorModelPerformance(tenantId, modelId, currentMetrics, userId) {
      const model = await this.getModelById(tenantId, modelId);

      if (model.status !== 'production') {
        throw new Error('Only production models can be monitored');
      }

      // Get the latest approved validation for this model
      const latestValidation = await db('ai_model_validations')
        .where({
          model_id: modelId,
          tenant_id: tenantId,
          approval_status: 'approved'
        })
        .orderBy('validated_at', 'desc')
        .first();

      if (!latestValidation) {
        throw new Error('No approved validation found for this model');
      }

      const thresholds = JSON.parse(latestValidation.thresholds || '{}');
      const degradationDetected = this._detectPerformanceDegradation(
        currentMetrics,
        thresholds
      );

      // Record performance monitoring
      const monitoringId = uuidv4();
      await db('ai_model_performance_monitoring').insert({
        monitoring_id: monitoringId,
        model_id: modelId,
        tenant_id: tenantId,
        current_metrics: JSON.stringify(currentMetrics),
        baseline_thresholds: JSON.stringify(thresholds),
        degradation_detected: degradationDetected,
        monitored_at: new Date(),
        monitored_by: userId
      });

      // Trigger automatic rollback if degradation detected
      if (degradationDetected) {
        const rollbackResult = await this.rollbackModel(
          tenantId,
          modelId,
          userId,
          'Automatic rollback due to performance degradation',
          true
        );

        return {
          monitoringId,
          degradationDetected: true,
          rollbackTriggered: true,
          rollbackResult,
          currentMetrics,
          thresholds
        };
      }

      return {
        monitoringId,
        degradationDetected: false,
        rollbackTriggered: false,
        currentMetrics,
        thresholds
      };
    }

    /**
     * Detect if current metrics show performance degradation
     */
    _detectPerformanceDegradation(currentMetrics, thresholds) {
      if (!thresholds || Object.keys(thresholds).length === 0) {
        return false;
      }

      for (const [metric, threshold] of Object.entries(thresholds)) {
        if (currentMetrics[metric] !== undefined && currentMetrics[metric] < threshold) {
          return true;
        }
      }

      return false;
    }

    /**
     * Get rollback history for a model
     */
    async getRollbackHistory(tenantId, modelName) {
      const rollbacks = await db('ai_model_changelog')
        .join('ai_model_registry', 'ai_model_changelog.model_id', 'ai_model_registry.model_id')
        .where({
          'ai_model_registry.tenant_id': tenantId,
          'ai_model_registry.model_name': modelName,
          'ai_model_changelog.change_type': 'rolled_back'
        })
        .select(
          'ai_model_changelog.*',
          'ai_model_registry.version',
          'ai_model_registry.model_name'
        )
        .orderBy('ai_model_changelog.changed_at', 'desc');

      return rollbacks.map(rollback => ({
        changelogId: rollback.changelog_id,
        modelId: rollback.model_id,
        modelName: rollback.model_name,
        version: rollback.version,
        changeDetails: rollback.change_details,
        changedBy: rollback.changed_by,
        changedAt: rollback.changed_at
      }));
    }

    /**
     * Get performance monitoring history
     */
    async getPerformanceMonitoring(tenantId, modelId, limit = 50) {
      await this.getModelById(tenantId, modelId);

      const monitoring = await db('ai_model_performance_monitoring')
        .where({ model_id: modelId, tenant_id: tenantId })
        .orderBy('monitored_at', 'desc')
        .limit(limit);

      return monitoring.map(record => ({
        monitoringId: record.monitoring_id,
        modelId: record.model_id,
        currentMetrics: record.current_metrics,
        baselineThresholds: record.baseline_thresholds,
        degradationDetected: record.degradation_detected,
        monitoredAt: record.monitored_at,
        monitoredBy: record.monitored_by
      }));
    }
}

module.exports = new AIModelService();
