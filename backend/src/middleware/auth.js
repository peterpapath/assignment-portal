import jwt from 'jsonwebtoken';

/**
 * Verifies JWT from the Authorization header (Bearer <token>).
 */
export function createAuthMiddleware(jwtSecret, db = null) {
  function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    try {
      const payload = jwt.verify(token, jwtSecret);
      if (db) {
        const row = db.prepare('SELECT is_active FROM users WHERE id = ?').get(payload.sub);
        if (!row || !row.is_active) {
          return res.status(403).json({ error: 'Account is suspended or no longer exists.' });
        }
      }
      req.user = {
        id: payload.sub,
        email: payload.email,
        fullName: payload.fullName,
        role: payload.role,
      };
      return next();
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token.' });
    }
  }

  function requireRole(role) {
    return (req, res, next) => {
      if (!req.user || req.user.role !== role) {
        return res.status(403).json({ error: `Access denied. ${role} role required.` });
      }
      return next();
    };
  }

  return { authenticateToken, requireRole };
}
