/**
 * Authentication Middleware
 * Provides authentication and authorization for protected routes
 */

/**
 * Authenticate middleware - verifies user is authenticated
 * In production, this should verify JWT tokens or session cookies
 */
function authenticate(req, res, next) {
  // For now, assume authentication is handled by upstream middleware
  // In production, add proper JWT/session verification here
  if (!req.user || !req.user.tenant_id) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }
  next();
}

/**
 * Authorize middleware - verifies user has required permissions
 * @param {string|string[]} requiredPermissions - Permission(s) required
 */
function authorize(requiredPermissions) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    const permissions = Array.isArray(requiredPermissions) 
      ? requiredPermissions 
      : [requiredPermissions];

    // Check if user has required permissions
    const userPermissions = req.user.permissions || [];
    const hasPermission = permissions.some(perm => userPermissions.includes(perm));

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    next();
  };
}

module.exports = {
  authenticate,
  authorize
};
