import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getConfig } from './config.js';
import { ensureAdminUser, initDatabase } from './db.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createVpnMiddleware } from './middleware/vpn.js';

function mapUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

export function createAdminApp(overrides = {}) {
  const config = { ...getConfig(), ...overrides };
  const db = initDatabase(config.dbPath);
  ensureAdminUser(db, config);

  const { authenticateToken, requireRole } = createAuthMiddleware(config.adminJwtSecret, db);
  const requireVpnAccess = createVpnMiddleware({
    allowedIps: config.adminAllowedIps,
    vpnKey: config.adminVpnKey,
  });

  const app = express();
  app.use(
    cors({
      origin: ['http://127.0.0.1:5175', 'http://localhost:5175'],
      credentials: true,
    }),
  );
  app.use(express.json());

  // Every endpoint on the hidden admin backend requires VPN verification
  app.use('/admin', requireVpnAccess);

  app.get('/admin/health', (_req, res) => {
    res.json({ status: 'ok', service: 'hidden-admin-backend' });
  });

  app.post('/admin/auth/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = db
      .prepare('SELECT id, full_name, email, password_hash, role, is_active, created_at FROM users WHERE email = ?')
      .get(email);

    if (!user || user.role !== 'admin') {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }
    if (!user.is_active) {
      return res.status(403).json({ error: 'Admin account is disabled.' });
    }

    const matches = await bcrypt.compare(password, user.password_hash);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid admin credentials.' });
    }

    const token = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
      },
      config.adminJwtSecret,
      { expiresIn: '12h' },
    );

    return res.json({ token, user: mapUser(user) });
  });

  // All routes below require a valid admin JWT
  app.use('/admin', authenticateToken, requireRole('admin'));

  app.get('/admin/auth/me', (req, res) => {
    const user = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(req.user.id);
    if (!user) return res.status(404).json({ error: 'Admin not found.' });
    return res.json({ user: mapUser(user) });
  });

  app.get('/admin/stats', (_req, res) => {
    const users = db.prepare(`
      SELECT
        COUNT(*) AS total_users,
        SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS students,
        SUM(CASE WHEN role = 'teacher' THEN 1 ELSE 0 END) AS teachers,
        SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END) AS suspended
      FROM users
    `).get();
    const assignments = db.prepare('SELECT COUNT(*) AS count FROM assignments').get();
    const submissions = db.prepare('SELECT COUNT(*) AS count FROM submissions').get();
    const forumPosts = db.prepare('SELECT COUNT(*) AS count FROM forum_posts').get();
    const forumReplies = db.prepare('SELECT COUNT(*) AS count FROM forum_replies').get();

    res.json({
      stats: {
        totalUsers: Number(users.total_users || 0),
        students: Number(users.students || 0),
        teachers: Number(users.teachers || 0),
        suspendedUsers: Number(users.suspended || 0),
        assignments: Number(assignments.count || 0),
        submissions: Number(submissions.count || 0),
        forumPosts: Number(forumPosts.count || 0),
        forumReplies: Number(forumReplies.count || 0),
      },
    });
  });

  // --- Account Management ---
  app.get('/admin/users', (_req, res) => {
    const rows = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users ORDER BY created_at DESC, id DESC')
      .all();
    res.json({ users: rows.map(mapUser) });
  });

  app.post('/admin/users', async (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const role = String(req.body?.role || 'student').trim();

    if (!fullName || !email || password.length < 6) {
      return res.status(400).json({ error: 'Full name, valid email, and password (min 6 chars) are required.' });
    }
    if (!['student', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be student, teacher, or admin.' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already exists.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const result = db
      .prepare('INSERT INTO users (full_name, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, 1)')
      .run(fullName, email, hash, role);

    const created = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);

    return res.status(201).json({ user: mapUser(created) });
  });

  app.patch('/admin/users/:id', async (req, res) => {
    const userId = Number(req.params.id);
    const existing = db
      .prepare('SELECT id, full_name, email, role, is_active FROM users WHERE id = ?')
      .get(userId);

    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const fullName = req.body?.fullName !== undefined ? String(req.body.fullName).trim() : existing.full_name;
    const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : existing.email;
    const role = req.body?.role !== undefined ? String(req.body.role).trim() : existing.role;
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : existing.is_active;
    const newPassword = req.body?.password ? String(req.body.password) : null;

    if (!fullName || !email) {
      return res.status(400).json({ error: 'Full name and email cannot be empty.' });
    }
    if (!['student', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    if (userId === req.user.id && (!isActive || role !== 'admin')) {
      return res.status(400).json({ error: 'You cannot suspend or demote your own admin account.' });
    }

    const conflict = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, userId);
    if (conflict) {
      return res.status(409).json({ error: 'Another user already uses that email.' });
    }

    if (newPassword) {
      if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters.' });
      }
      const hash = await bcrypt.hash(newPassword, 10);
      db.prepare('UPDATE users SET full_name = ?, email = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?')
        .run(fullName, email, role, isActive, hash, userId);
    } else {
      db.prepare('UPDATE users SET full_name = ?, email = ?, role = ?, is_active = ? WHERE id = ?')
        .run(fullName, email, role, isActive, userId);
    }

    const updated = db
      .prepare('SELECT id, full_name, email, role, is_active, created_at FROM users WHERE id = ?')
      .get(userId);

    return res.json({ user: mapUser(updated) });
  });

  app.delete('/admin/users/:id', (req, res) => {
    const userId = Number(req.params.id);
    if (userId === req.user.id) {
      return res.status(400).json({ error: 'You cannot delete your own admin account.' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
    return res.json({ deleted: true });
  });

  // --- Forum Moderation ---
  app.get('/admin/forums', (_req, res) => {
    const rows = db
      .prepare(`
        SELECT
          p.id,
          p.topic,
          p.subject,
          p.body,
          p.created_at,
          u.full_name AS author_name,
          u.email AS author_email,
          u.role AS author_role,
          COUNT(r.id) AS reply_count
        FROM forum_posts p
        JOIN users u ON u.id = p.author_id
        LEFT JOIN forum_replies r ON r.post_id = p.id
        GROUP BY p.id
        ORDER BY p.created_at DESC, p.id DESC
      `)
      .all();

    res.json({
      posts: rows.map((r) => ({
        id: r.id,
        topic: r.topic,
        subject: r.subject,
        body: r.body,
        createdAt: r.created_at,
        authorName: r.author_name,
        authorEmail: r.author_email,
        authorRole: r.author_role,
        replyCount: Number(r.reply_count || 0),
      })),
    });
  });

  app.get('/admin/forums/:id', (req, res) => {
    const postId = Number(req.params.id);
    const post = db
      .prepare(`
        SELECT p.*, u.full_name AS author_name, u.role AS author_role
        FROM forum_posts p JOIN users u ON u.id = p.author_id
        WHERE p.id = ?
      `)
      .get(postId);
    if (!post) return res.status(404).json({ error: 'Forum post not found.' });

    const replies = db
      .prepare(`
        SELECT r.*, u.full_name AS author_name, u.role AS author_role
        FROM forum_replies r JOIN users u ON u.id = r.author_id
        WHERE r.post_id = ?
        ORDER BY r.created_at ASC
      `)
      .all(postId);

    return res.json({
      post: {
        id: post.id,
        topic: post.topic,
        subject: post.subject,
        body: post.body,
        createdAt: post.created_at,
        authorName: post.author_name,
        authorRole: post.author_role,
      },
      replies: replies.map((r) => ({
        id: r.id,
        body: r.body,
        createdAt: r.created_at,
        authorName: r.author_name,
        authorRole: r.author_role,
      })),
    });
  });

  app.delete('/admin/forums/:id', (req, res) => {
    const postId = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM forum_posts WHERE id = ?').get(postId);
    if (!existing) return res.status(404).json({ error: 'Forum post not found.' });

    db.prepare('DELETE FROM forum_posts WHERE id = ?').run(postId);
    return res.json({ deleted: true });
  });

  app.delete('/admin/forums/replies/:replyId', (req, res) => {
    const replyId = Number(req.params.replyId);
    const existing = db.prepare('SELECT id FROM forum_replies WHERE id = ?').get(replyId);
    if (!existing) return res.status(404).json({ error: 'Reply not found.' });

    db.prepare('DELETE FROM forum_replies WHERE id = ?').run(replyId);
    return res.json({ deleted: true });
  });

  // --- Assignment Oversight ---
  app.get('/admin/assignments', (_req, res) => {
    const rows = db
      .prepare(`
        SELECT
          a.id,
          a.title,
          a.due_date,
          a.max_score,
          a.created_at,
          u.full_name AS teacher_name,
          COUNT(s.id) AS total_submissions
        FROM assignments a
        JOIN users u ON u.id = a.teacher_id
        LEFT JOIN submissions s ON s.assignment_id = a.id
        GROUP BY a.id
        ORDER BY a.created_at DESC
      `)
      .all();

    res.json({
      assignments: rows.map((r) => ({
        id: r.id,
        title: r.title,
        dueDate: r.due_date,
        maxScore: r.max_score,
        createdAt: r.created_at,
        teacherName: r.teacher_name,
        totalSubmissions: Number(r.total_submissions || 0),
      })),
    });
  });

  app.delete('/admin/assignments/:id', (req, res) => {
    const assignmentId = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM assignments WHERE id = ?').get(assignmentId);
    if (!existing) return res.status(404).json({ error: 'Assignment not found.' });

    const files = db
      .prepare('SELECT stored_name FROM submissions WHERE assignment_id = ?')
      .all(assignmentId);

    db.prepare('DELETE FROM assignments WHERE id = ?').run(assignmentId);

    for (const file of files) {
      const fullPath = path.join(config.uploadDir, file.stored_name);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }

    return res.json({ deleted: true });
  });

  return { app, db, config };
}
