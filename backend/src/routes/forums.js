import express from 'express';

export const FORUM_TOPICS = [
  'General',
  'Homework Help',
  'Lecture Questions',
  'Exam Prep',
  'Projects',
  'Announcements',
];

export function createForumsRouter({ db, authenticateToken }) {
  const router = express.Router();

  router.get('/topics', authenticateToken, (_req, res) => {
    res.json({ topics: FORUM_TOPICS });
  });

  router.get('/', authenticateToken, (req, res) => {
    const topic = String(req.query?.topic || '').trim();
    const search = String(req.query?.search || '').trim();

    const conditions = [];
    const params = [];

    if (topic && topic !== 'All') {
      conditions.push('p.topic = ?');
      params.push(topic);
    }
    if (search) {
      conditions.push('(p.subject LIKE ? OR p.body LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = db
      .prepare(`
        SELECT
          p.id,
          p.author_id,
          p.topic,
          p.subject,
          p.body,
          p.created_at,
          u.full_name AS author_name,
          u.role AS author_role,
          COUNT(r.id) AS reply_count
        FROM forum_posts p
        JOIN users u ON u.id = p.author_id
        LEFT JOIN forum_replies r ON r.post_id = p.id
        ${whereClause}
        GROUP BY p.id
        ORDER BY p.created_at DESC, p.id DESC
      `)
      .all(...params);

    res.json({
      posts: rows.map((row) => ({
        id: row.id,
        authorId: row.author_id,
        authorName: row.author_name,
        authorRole: row.author_role,
        topic: row.topic,
        subject: row.subject,
        body: row.body,
        createdAt: row.created_at,
        replyCount: Number(row.reply_count || 0),
      })),
    });
  });

  router.get('/:id', authenticateToken, (req, res) => {
    const postId = Number(req.params.id);
    const post = db
      .prepare(`
        SELECT
          p.id,
          p.author_id,
          p.topic,
          p.subject,
          p.body,
          p.created_at,
          u.full_name AS author_name,
          u.role AS author_role
        FROM forum_posts p
        JOIN users u ON u.id = p.author_id
        WHERE p.id = ?
      `)
      .get(postId);

    if (!post) {
      return res.status(404).json({ error: 'Forum post not found.' });
    }

    const replies = db
      .prepare(`
        SELECT
          r.id,
          r.post_id,
          r.author_id,
          r.body,
          r.created_at,
          u.full_name AS author_name,
          u.role AS author_role
        FROM forum_replies r
        JOIN users u ON u.id = r.author_id
        WHERE r.post_id = ?
        ORDER BY r.created_at ASC, r.id ASC
      `)
      .all(postId);

    return res.json({
      post: {
        id: post.id,
        authorId: post.author_id,
        authorName: post.author_name,
        authorRole: post.author_role,
        topic: post.topic,
        subject: post.subject,
        body: post.body,
        createdAt: post.created_at,
      },
      replies: replies.map((r) => ({
        id: r.id,
        postId: r.post_id,
        authorId: r.author_id,
        authorName: r.author_name,
        authorRole: r.author_role,
        body: r.body,
        createdAt: r.created_at,
      })),
    });
  });

  router.post('/', authenticateToken, (req, res) => {
    const topic = String(req.body?.topic || 'General').trim();
    const subject = String(req.body?.subject || '').trim();
    const body = String(req.body?.body || '').trim();

    if (!subject) {
      return res.status(400).json({ error: 'Subject is required.' });
    }
    if (!body) {
      return res.status(400).json({ error: 'Body is required.' });
    }
    if (!FORUM_TOPICS.includes(topic)) {
      return res.status(400).json({ error: `Topic must be one of: ${FORUM_TOPICS.join(', ')}` });
    }

    const result = db
      .prepare('INSERT INTO forum_posts (author_id, topic, subject, body) VALUES (?, ?, ?, ?)')
      .run(req.user.id, topic, subject, body);

    const created = db
      .prepare(`
        SELECT
          p.id,
          p.author_id,
          p.topic,
          p.subject,
          p.body,
          p.created_at,
          u.full_name AS author_name,
          u.role AS author_role
        FROM forum_posts p
        JOIN users u ON u.id = p.author_id
        WHERE p.id = ?
      `)
      .get(result.lastInsertRowid);

    return res.status(201).json({
      post: {
        id: created.id,
        authorId: created.author_id,
        authorName: created.author_name,
        authorRole: created.author_role,
        topic: created.topic,
        subject: created.subject,
        body: created.body,
        createdAt: created.created_at,
        replyCount: 0,
      },
    });
  });

  router.post('/:id/replies', authenticateToken, (req, res) => {
    const postId = Number(req.params.id);
    const body = String(req.body?.body || '').trim();

    if (!body) {
      return res.status(400).json({ error: 'Reply body is required.' });
    }

    const post = db.prepare('SELECT id FROM forum_posts WHERE id = ?').get(postId);
    if (!post) {
      return res.status(404).json({ error: 'Forum post not found.' });
    }

    const result = db
      .prepare('INSERT INTO forum_replies (post_id, author_id, body) VALUES (?, ?, ?)')
      .run(postId, req.user.id, body);

    const created = db
      .prepare(`
        SELECT
          r.id,
          r.post_id,
          r.author_id,
          r.body,
          r.created_at,
          u.full_name AS author_name,
          u.role AS author_role
        FROM forum_replies r
        JOIN users u ON u.id = r.author_id
        WHERE r.id = ?
      `)
      .get(result.lastInsertRowid);

    return res.status(201).json({
      reply: {
        id: created.id,
        postId: created.post_id,
        authorId: created.author_id,
        authorName: created.author_name,
        authorRole: created.author_role,
        body: created.body,
        createdAt: created.created_at,
      },
    });
  });

  router.delete('/:id', authenticateToken, (req, res) => {
    const postId = Number(req.params.id);
    const post = db.prepare('SELECT id, author_id FROM forum_posts WHERE id = ?').get(postId);
    if (!post) {
      return res.status(404).json({ error: 'Forum post not found.' });
    }
    if (post.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own forum posts.' });
    }

    db.prepare('DELETE FROM forum_posts WHERE id = ?').run(postId);
    return res.json({ deleted: true });
  });

  router.delete('/replies/:replyId', authenticateToken, (req, res) => {
    const replyId = Number(req.params.replyId);
    const reply = db.prepare('SELECT id, author_id FROM forum_replies WHERE id = ?').get(replyId);
    if (!reply) {
      return res.status(404).json({ error: 'Reply not found.' });
    }
    if (reply.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own replies.' });
    }

    db.prepare('DELETE FROM forum_replies WHERE id = ?').run(replyId);
    return res.json({ deleted: true });
  });

  return router;
}
