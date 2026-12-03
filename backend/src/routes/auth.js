import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

function toUserDto(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

function signToken(user, jwtSecret) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    },
    jwtSecret,
    { expiresIn: '7d' },
  );
}

export function createAuthRouter({ db, config, authenticateToken }) {
  const router = express.Router();

  router.post('/register', async (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || '').trim();
    const inviteCode = String(req.body?.inviteCode || '').trim();

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (role !== 'student' && role !== 'teacher') {
      return res.status(400).json({ error: 'Role must be either student or teacher.' });
    }
    if (role === 'teacher' && inviteCode !== config.teacherInviteCode) {
      return res.status(403).json({ error: 'Invalid teacher invite code.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run(fullName, email, passwordHash, role);

    const createdUser = db
      .prepare('SELECT id, full_name, email, role, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);

    const token = signToken(createdUser, config.jwtSecret);
    return res.status(201).json({ token, user: toUserDto(createdUser) });
  });

  router.post('/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const portalRole = req.body?.portalRole ? String(req.body.portalRole).trim() : null;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db
      .prepare('SELECT id, full_name, email, password_hash, role, is_active, created_at FROM users WHERE email = ?')
      .get(email);

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.role === 'admin') {
      return res.status(403).json({ error: 'Admin accounts must authenticate via the hidden VPN admin backend.' });
    }

    if (portalRole && user.role !== portalRole) {
      return res.status(403).json({
        error: `This account belongs to the ${user.role} workspace. Please use the ${user.role} portal to log in.`,
      });
    }

    const token = signToken(user, config.jwtSecret);
    return res.json({ token, user: toUserDto(user) });
  });

  router.get('/me', authenticateToken, (req, res) => {
    const user = db
      .prepare('SELECT id, full_name, email, role, created_at FROM users WHERE id = ?')
      .get(req.user.id);

    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ user: toUserDto(user) });
  });

  return router;
}
