const express = require('express');
const router = express.Router();
const ltiService = require('../services/ltiService');
const { authenticate } = require('../middleware/auth');

/**
 * LTI 1.3 Routes
 * Implements Learning Tools Interoperability 1.3 standard
 */

/**
 * Register a new LTI platform
 * POST /api/v1/lti/platforms
 */
router.post('/platforms', authenticate, async (req, res) => {
  try {
    const { tenant_id } = req.user;
    const platformData = req.body;

    const platform = await ltiService.registerPlatform(tenant_id, platformData);

    res.status(201).json({
      success: true,
      data: platform
    });
  } catch (error) {
    console.error('Error registering LTI platform:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * OIDC Login Initiation (Step 1 of LTI launch)
 * POST /api/v1/lti/login
 */
router.post('/login', async (req, res) => {
  try {
    const loginData = req.body;

    const { authUrl } = await ltiService.handleLoginInitiation(loginData);

    // Redirect to platform's authorization endpoint
    res.redirect(authUrl);
  } catch (error) {
    console.error('Error in LTI login:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * LTI Launch (Step 2 - ID token validation)
 * POST /api/v1/lti/launch
 */
router.post('/launch', async (req, res) => {
  try {
    const { id_token, state } = req.body;

    const launchData = await ltiService.handleLaunch(id_token, state);

    // Handle deep linking vs resource link
    if (launchData.messageType === 'LtiDeepLinkingRequest') {
      // Redirect to deep linking selector
      res.redirect(`/lti/deep-link/select?session=${launchData.sessionId}`);
    } else {
      // Redirect to target resource
      res.redirect(`${launchData.targetLinkUri}?session=${launchData.sessionId}`);
    }
  } catch (error) {
    console.error('Error in LTI launch:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Deep Linking - Get available resources
 * GET /api/v1/lti/deep-link/resources
 */
router.get('/deep-link/resources', authenticate, async (req, res) => {
  try {
    const { tenant_id } = req.user;

    // Return available resources for deep linking
    // This would typically query your content/course database
    const resources = [
      {
        id: '1',
        title: 'Sample Course',
        url: `${process.env.BASE_URL}/courses/1`,
        description: 'A sample course for LTI integration',
        custom_parameters: {
          course_id: '1'
        }
      }
    ];

    res.json({
      success: true,
      data: resources
    });
  } catch (error) {
    console.error('Error fetching deep link resources:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Deep Linking Response
 * POST /api/v1/lti/deep-link/response
 */
router.post('/deep-link/response', async (req, res) => {
  try {
    const { platform_id, selected_resources, return_url } = req.body;

    const response = await ltiService.createDeepLinkingResponse(
      platform_id,
      selected_resources,
      return_url
    );

    // Return HTML form that auto-submits to LMS
    res.send(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Returning to LMS...</title>
      </head>
      <body>
        <form id="lti-return-form" method="POST" action="${response.returnUrl}">
          <input type="hidden" name="JWT" value="${response.jwt}" />
        </form>
        <script>
          document.getElementById('lti-return-form').submit();
        </script>
      </body>
      </html>
    `);
  } catch (error) {
    console.error('Error in deep linking response:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Grade Passback (Assignment and Grade Service)
 * POST /api/v1/lti/grades/:lineItemId
 */
router.post('/grades/:lineItemId', authenticate, async (req, res) => {
  try {
    const { lineItemId } = req.params;
    const { session_id, user_id, score_given, score_maximum, comment } = req.body;

    const grade = await ltiService.submitGrade(session_id, lineItemId, {
      userId: user_id,
      scoreGiven: score_given,
      scoreMaximum: score_maximum,
      comment
    });

    res.json({
      success: true,
      data: grade
    });
  } catch (error) {
    console.error('Error submitting grade:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Sync Roster (Names and Role Provisioning Service)
 * POST /api/v1/lti/roster/sync
 */
router.post('/roster/sync', authenticate, async (req, res) => {
  try {
    const { platform_id, context_id, access_token } = req.body;

    const result = await ltiService.syncRoster(platform_id, context_id, access_token);

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error syncing roster:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get LTI platforms for tenant
 * GET /api/v1/lti/platforms
 */
router.get('/platforms', authenticate, async (req, res) => {
  try {
    const { tenant_id } = req.user;

    const pool = require('../config/database');
    const query = `
      SELECT platform_id, name, issuer, client_id, deployment_id, created_at
      FROM lti_platforms
      WHERE tenant_id = $1
      ORDER BY created_at DESC
    `;

    const result = await pool.query(query, [tenant_id]);

    res.json({
      success: true,
      data: result.rows
    });
  } catch (error) {
    console.error('Error fetching LTI platforms:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
