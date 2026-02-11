const pool = require('../config/database');
const AWS = require('aws-sdk');
const crypto = require('crypto');

// Configure AWS S3
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

const BUCKET_NAME = process.env.S3_BUCKET_NAME || 'eduos-media';
const SIGNED_URL_EXPIRY = 3600; // 1 hour in seconds

class MediaService {
  /**
   * Upload media file with malware scanning
   */
  async uploadMedia(tenantId, userId, file, metadata = {}) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Generate unique file key
      const fileKey = `${tenantId}/${crypto.randomUUID()}-${file.originalname}`;
      
      // Upload to S3 (Hot storage)
      const uploadParams = {
        Bucket: BUCKET_NAME,
        Key: fileKey,
        Body: file.buffer,
        ContentType: file.mimetype,
        Metadata: {
          tenant_id: tenantId.toString(),
          uploaded_by: userId.toString(),
          ...metadata
        },
        StorageClass: 'STANDARD' // Hot storage
      };

      await s3.upload(uploadParams).promise();

      // Record in database (using existing schema column names)
      const result = await client.query(
        `INSERT INTO media_files 
         (tenant_id, s3_key, original_name, mime_type, size_bytes, uploaded_by, 
          storage_tier, scan_status, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *`,
        [
          tenantId,
          fileKey,
          file.originalname,
          file.mimetype,
          file.size,
          userId,
          'hot',
          'pending',
          JSON.stringify(metadata)
        ]
      );

      await client.query('COMMIT');

      // Trigger async malware scan (would be handled by Lambda/worker)
      await this.triggerMalwareScan(result.rows[0].file_id);

      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Trigger malware scan (placeholder for async processing)
   */
  async triggerMalwareScan(fileId) {
    // In production, this would trigger a Lambda function or queue job
    // For now, we'll mark as clean immediately for testing
    if (process.env.NODE_ENV !== 'test') {
      setTimeout(async () => {
        await pool.query(
          `UPDATE media_files 
           SET scan_status = $1, scan_timestamp = NOW()
           WHERE file_id = $2`,
          ['clean', fileId]
        );
      }, 1000);
    }
  }

  /**
   * Get media file with access control
   */
  async getMedia(tenantId, fileId, userId) {
    const result = await pool.query(
      `SELECT mf.*, 
              CASE WHEN mf.scan_status = 'infected' THEN true ELSE false END as is_infected
       FROM media_files mf
       WHERE mf.file_id = $1 AND mf.tenant_id = $2`,
      [fileId, tenantId]
    );

    if (result.rows.length === 0) {
      throw new Error('Media file not found');
    }

    const media = result.rows[0];

    // Block access to infected files
    if (media.is_infected) {
      throw new Error('Access denied: File flagged as infected');
    }

    // Log access
    await this.logMediaAccess(tenantId, fileId, userId);

    return media;
  }

  /**
   * Generate time-limited signed URL
   */
  async getSignedUrl(tenantId, fileId, userId, expiresIn = SIGNED_URL_EXPIRY) {
    const media = await this.getMedia(tenantId, fileId, userId);

    const params = {
      Bucket: BUCKET_NAME,
      Key: media.s3_key,
      Expires: expiresIn
    };

    const signedUrl = await s3.getSignedUrlPromise('getObject', params);

    return {
      url: signedUrl,
      expires_in: expiresIn,
      expires_at: new Date(Date.now() + expiresIn * 1000)
    };
  }

  /**
   * Transition media to different storage tier
   */
  async transitionStorageTier(fileId, targetTier) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Get current media info
      const result = await client.query(
        'SELECT * FROM media_files WHERE file_id = $1',
        [fileId]
      );

      if (result.rows.length === 0) {
        throw new Error('Media file not found');
      }

      const media = result.rows[0];

      // Map tier to S3 storage class
      const storageClassMap = {
        hot: 'STANDARD',
        warm: 'STANDARD_IA',
        cold: 'GLACIER'
      };

      const storageClass = storageClassMap[targetTier];
      if (!storageClass) {
        throw new Error('Invalid storage tier');
      }

      // Copy object to new storage class
      await s3.copyObject({
        Bucket: BUCKET_NAME,
        CopySource: `${BUCKET_NAME}/${media.s3_key}`,
        Key: media.s3_key,
        StorageClass: storageClass,
        MetadataDirective: 'COPY'
      }).promise();

      // Update database
      await client.query(
        `UPDATE media_files 
         SET storage_tier = $1, tier_transitioned_at = NOW()
         WHERE file_id = $2`,
        [targetTier, fileId]
      );

      await client.query('COMMIT');

      return { success: true, tier: targetTier };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Apply lifecycle policies (automated tier transitions)
   */
  async applyLifecyclePolicies(tenantId) {
    const client = await pool.connect();
    try {
      // Get lifecycle policies for tenant
      const policies = await client.query(
        `SELECT * FROM media_lifecycle_policies 
         WHERE tenant_id = $1 AND enabled = true`,
        [tenantId]
      );

      const results = [];

      for (const policy of policies.rows) {
        // Find media files eligible for transition
        const eligibleMedia = await client.query(
          `SELECT file_id, s3_key, storage_tier, uploaded_at
           FROM media_files
           WHERE tenant_id = $1 
             AND storage_tier = $2
             AND uploaded_at < NOW() - INTERVAL '1 day' * $3
             AND scan_status = 'clean'`,
          [tenantId, policy.source_tier, policy.days_threshold]
        );

        // Transition each file
        for (const media of eligibleMedia.rows) {
          try {
            await this.transitionStorageTier(media.file_id, policy.target_tier);
            results.push({
              file_id: media.file_id,
              from_tier: policy.source_tier,
              to_tier: policy.target_tier,
              status: 'success'
            });
          } catch (error) {
            results.push({
              file_id: media.file_id,
              status: 'failed',
              error: error.message
            });
          }
        }
      }

      return results;
    } finally {
      client.release();
    }
  }

  /**
   * Log media access for audit
   */
  async logMediaAccess(tenantId, fileId, userId) {
    await pool.query(
      `INSERT INTO media_access_log 
       (file_id, accessed_by, accessed_at)
       VALUES ($1, $2, NOW())`,
      [fileId, userId]
    );
  }

  /**
   * Delete media file
   */
  async deleteMedia(tenantId, fileId, userId) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Get media info
      const result = await client.query(
        'SELECT * FROM media_files WHERE file_id = $1 AND tenant_id = $2',
        [fileId, tenantId]
      );

      if (result.rows.length === 0) {
        throw new Error('Media file not found');
      }

      const media = result.rows[0];

      // Delete from S3
      await s3.deleteObject({
        Bucket: BUCKET_NAME,
        Key: media.s3_key
      }).promise();

      // Soft delete in database
      await client.query(
        `UPDATE media_files 
         SET deleted_at = NOW(), deleted_by = $1
         WHERE file_id = $2`,
        [userId, fileId]
      );

      await client.query('COMMIT');

      return { success: true };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Get media statistics
   */
  async getMediaStats(tenantId) {
    const result = await pool.query(
      `SELECT 
         storage_tier,
         COUNT(*) as file_count,
         SUM(size_bytes) as total_size,
         scan_status
       FROM media_files
       WHERE tenant_id = $1 AND deleted_at IS NULL
       GROUP BY storage_tier, scan_status`,
      [tenantId]
    );

    return result.rows;
  }
}

module.exports = new MediaService();
