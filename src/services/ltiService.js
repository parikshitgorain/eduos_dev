const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const pool = require('../config/database');
const redis = require('../config/redis');
const axios = require('axios');

/**
 * LTI 1.3 Service
 * Implements Learning Tools Interoperability 1.3 standard
 * Supports: OIDC launch, deep linking, grade passback (AGS)
 */

class LTIService {
  /**
   * Register a new LTI platform (LMS)
   */
  async registerPlatform(tenantId, platformData) {
    const {
      name,
      issuer,
      clientId,
      authEndpoint,
      tokenEndpoint,
      jwksUri,
      deploymentId
    } = platformData;

    const platformId = uuidv4();

    const query = `
      INSERT INTO lti_platforms (
        platform_id, tenant_id, name, issuer, client_id,
        auth_endpoint, token_endpoint, jwks_uri, deployment_id,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
      RETURNING *
    `;

    const result = await pool.query(query, [
      platformId, tenantId, name, issuer, clientId,
      authEndpoint, tokenEndpoint, jwksUri, deploymentId
    ]);

    return result.rows[0];
  }

  /**
   * Handle OIDC login initiation (Step 1 of LTI launch)
   */
  async handleLoginInitiation(loginData) {
    const {
      iss,
      login_hint,
      target_link_uri,
      lti_message_hint,
      client_id
    } = loginData;

    // Validate platform
    const query = `
      SELECT * FROM lti_platforms
      WHERE issuer = $1 AND client_id = $2
    `;
    const result = await pool.query(query, [iss, client_id]);

    if (result.rows.length === 0) {
      throw new Error('Unknown platform');
    }

    const platform = result.rows[0];

    // Generate state and nonce
    const state = crypto.randomBytes(16).toString('hex');
    const nonce = crypto.randomBytes(16).toString('hex');

    // Store state in Redis (10 min expiry)
    await redis.setex(
      `lti_state:${state}`,
      600,
      JSON.stringify({
        nonce,
        target_link_uri,
        platform_id: platform.platform_id
      })
    );

    // Build authorization URL
    const authUrl = new URL(platform.auth_endpoint);
    authUrl.searchParams.set('response_type', 'id_token');
    authUrl.searchParams.set('scope', 'openid');
    authUrl.searchParams.set('client_id', client_id);
    authUrl.searchParams.set('redirect_uri', `${process.env.BASE_URL}/api/v1/lti/launch`);
    authUrl.searchParams.set('login_hint', login_hint);
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('nonce', nonce);
    authUrl.searchParams.set('prompt', 'none');
    if (lti_message_hint) {
      authUrl.searchParams.set('lti_message_hint', lti_message_hint);
    }

    return {
      authUrl: authUrl.toString(),
      state,
      nonce
    };
  }

  /**
   * Fetch JWKS (JSON Web Key Set) from platform
   */
  async fetchJWKS(jwksUri, kid) {
    const response = await axios.get(jwksUri);
    const jwks = response.data;

    const key = jwks.keys.find(k => k.kid === kid);
    if (!key) {
      throw new Error('Key not found in JWKS');
    }

    // Convert JWK to PEM format
    return this.jwkToPem(key);
  }

  /**
   * Convert JWK to PEM format
   */
  jwkToPem(jwk) {
    const { n, e } = jwk;
    const modulus = Buffer.from(n, 'base64');
    const exponent = Buffer.from(e, 'base64');

    const publicKey = crypto.createPublicKey({
      key: {
        kty: 'RSA',
        n: modulus.toString('base64url'),
        e: exponent.toString('base64url')
      },
      format: 'jwk'
    });

    return publicKey.export({ type: 'spki', format: 'pem' });
  }

  /**
   * Handle LTI launch (Step 2 - ID token validation)
   */
  async handleLaunch(idToken, state) {
    // Validate state
    const stateData = await redis.get(`lti_state:${state}`);
    if (!stateData) {
      throw new Error('Invalid or expired state');
    }

    const { nonce, target_link_uri, platform_id } = JSON.parse(stateData);

    // Decode token
    const decoded = jwt.decode(idToken, { complete: true });
    if (!decoded) {
      throw new Error('Invalid token');
    }

    // Fetch platform
    const platformQuery = 'SELECT * FROM lti_platforms WHERE platform_id = $1';
    const platformResult = await pool.query(platformQuery, [platform_id]);
    const platform = platformResult.rows[0];

    // Fetch and verify with public key
    const publicKey = await this.fetchJWKS(platform.jwks_uri, decoded.header.kid);

    const verified = jwt.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      audience: platform.client_id,
      issuer: platform.issuer
    });

    // Validate nonce
    if (verified.nonce !== nonce) {
      throw new Error('Invalid nonce');
    }

    // Validate LTI message type
    const messageType = verified['https://purl.imsglobal.org/spec/lti/claim/message_type'];
    if (messageType !== 'LtiResourceLinkRequest' && messageType !== 'LtiDeepLinkingRequest') {
      throw new Error('Invalid message type');
    }

    // Extract LTI context
    const ltiContext = {
      user_id: verified.sub,
      user_name: verified.name,
      user_email: verified.email,
      roles: verified['https://purl.imsglobal.org/spec/lti/claim/roles'] || [],
      context_id: verified['https://purl.imsglobal.org/spec/lti/claim/context']?.id,
      context_title: verified['https://purl.imsglobal.org/spec/lti/claim/context']?.title,
      resource_link_id: verified['https://purl.imsglobal.org/spec/lti/claim/resource_link']?.id,
      deployment_id: verified['https://purl.imsglobal.org/spec/lti/claim/deployment_id'],
      platform_id: platform.platform_id,
      tenant_id: platform.tenant_id
    };

    // Create session
    const sessionId = await this.createLTISession(ltiContext);

    // Clean up state
    await redis.del(`lti_state:${state}`);

    return {
      sessionId,
      targetLinkUri: target_link_uri,
      ltiContext,
      messageType
    };
  }

  /**
   * Create LTI session
   */
  async createLTISession(ltiContext) {
    const sessionId = uuidv4();

    const query = `
      INSERT INTO lti_sessions (
        session_id, platform_id, tenant_id, user_id, user_name, user_email,
        roles, context_id, context_title, resource_link_id, deployment_id,
        created_at, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW() + INTERVAL '24 hours')
      RETURNING session_id
    `;

    const result = await pool.query(query, [
      sessionId,
      ltiContext.platform_id,
      ltiContext.tenant_id,
      ltiContext.user_id,
      ltiContext.user_name,
      ltiContext.user_email,
      JSON.stringify(ltiContext.roles),
      ltiContext.context_id,
      ltiContext.context_title,
      ltiContext.resource_link_id,
      ltiContext.deployment_id
    ]);

    return result.rows[0].session_id;
  }

  /**
   * Handle deep linking request
   */
  async handleDeepLinkingRequest(idToken, platformId) {
    // Get platform details for verification
    const platformQuery = 'SELECT * FROM lti_platforms WHERE platform_id = $1';
    const platformResult = await pool.query(platformQuery, [platformId]);
    
    if (platformResult.rows.length === 0) {
      throw new Error('Platform not found');
    }
    
    const platform = platformResult.rows[0];
    
    // Decode token to get kid
    const decoded = jwt.decode(idToken, { complete: true });
    if (!decoded) {
      throw new Error('Invalid token');
    }
    
    // Fetch and verify with public key
    const publicKey = await this.fetchJWKS(platform.jwks_uri, decoded.header.kid);
    
    const verified = jwt.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      audience: platform.client_id,
      issuer: platform.issuer
    });

    const deepLinkClaim = verified['https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings'];

    if (!deepLinkClaim) {
      throw new Error('Not a deep linking request');
    }

    return {
      returnUrl: deepLinkClaim.deep_link_return_url,
      acceptTypes: deepLinkClaim.accept_types,
      acceptPresentationDocumentTargets: deepLinkClaim.accept_presentation_document_targets,
      acceptMediaTypes: deepLinkClaim.accept_media_types
    };
  }

  /**
   * Create deep linking response
   */
  async createDeepLinkingResponse(platformId, selectedResources, returnUrl) {
    const platformQuery = 'SELECT * FROM lti_platforms WHERE platform_id = $1';
    const platformResult = await pool.query(platformQuery, [platformId]);
    const platform = platformResult.rows[0];

    // Load private key for signing
    const privateKey = platform.private_key;

    const responseToken = jwt.sign({
      iss: process.env.BASE_URL,
      aud: platform.client_id,
      exp: Math.floor(Date.now() / 1000) + 600,
      iat: Math.floor(Date.now() / 1000),
      nonce: crypto.randomBytes(16).toString('hex'),
      'https://purl.imsglobal.org/spec/lti/claim/message_type': 'LtiDeepLinkingResponse',
      'https://purl.imsglobal.org/spec/lti/claim/version': '1.3.0',
      'https://purl.imsglobal.org/spec/lti-dl/claim/content_items': selectedResources.map(r => ({
        type: 'ltiResourceLink',
        title: r.title,
        url: r.url,
        custom: r.custom_parameters || {}
      }))
    }, privateKey, { algorithm: 'RS256' });

    return {
      returnUrl,
      jwt: responseToken
    };
  }

  /**
   * Submit grade via LTI Assignment and Grade Services (AGS)
   */
  async submitGrade(sessionId, lineItemId, gradeData) {
    const { userId, scoreGiven, scoreMaximum, comment } = gradeData;

    // Validate session
    const sessionQuery = 'SELECT * FROM lti_sessions WHERE session_id = $1';
    const sessionResult = await pool.query(sessionQuery, [sessionId]);
    
    if (sessionResult.rows.length === 0) {
      throw new Error('Invalid session');
    }

    const session = sessionResult.rows[0];

    // Store grade
    const gradeId = uuidv4();
    const query = `
      INSERT INTO lti_grades (
        grade_id, tenant_id, platform_id, session_id, line_item_id,
        user_id, score_given, score_maximum, comment, source,
        created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      RETURNING *
    `;

    const result = await pool.query(query, [
      gradeId,
      session.tenant_id,
      session.platform_id,
      sessionId,
      lineItemId,
      userId,
      scoreGiven,
      scoreMaximum,
      comment,
      'lti_passback'
    ]);

    return result.rows[0];
  }

  /**
   * Sync roster from LMS via LTI Names and Role Provisioning Services (NRPS)
   */
  async syncRoster(platformId, contextId, accessToken) {
    const platformQuery = 'SELECT * FROM lti_platforms WHERE platform_id = $1';
    const platformResult = await pool.query(platformQuery, [platformId]);
    const platform = platformResult.rows[0];

    // Fetch roster from LMS
    const nrpsEndpoint = `${platform.token_endpoint}/context/${contextId}/memberships`;
    const response = await axios.get(nrpsEndpoint, {
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/vnd.ims.lti-nrps.v2.membershipcontainer+json'
      }
    });

    const members = response.data.members;

    // Store roster
    for (const member of members) {
      const rosterId = uuidv4();
      const query = `
        INSERT INTO lti_roster (
          roster_id, tenant_id, platform_id, context_id,
          user_id, name, email, roles, status,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
        ON CONFLICT (platform_id, context_id, user_id)
        DO UPDATE SET
          name = EXCLUDED.name,
          email = EXCLUDED.email,
          roles = EXCLUDED.roles,
          status = EXCLUDED.status,
          updated_at = NOW()
      `;

      await pool.query(query, [
        rosterId,
        platform.tenant_id,
        platformId,
        contextId,
        member.user_id,
        member.name,
        member.email,
        JSON.stringify(member.roles),
        member.status
      ]);
    }

    return { synced: members.length };
  }
}

module.exports = new LTIService();
