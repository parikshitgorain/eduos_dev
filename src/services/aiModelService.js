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
}

module.exports = new AIModelService();
