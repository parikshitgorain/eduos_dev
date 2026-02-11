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
}

module.exports = new AIModelService();
