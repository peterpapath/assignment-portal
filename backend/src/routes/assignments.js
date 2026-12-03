import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

export function createAssignmentsRouter({ db, config, authenticateToken, requireRole }) {
  const router = express.Router();

  router.get('/', authenticateToken, (req, res) => {
    if (req.user.role === 'teacher') {
      const rows = db
        .prepare(`
          SELECT
            a.id,
            a.title,
            a.description,
            a.due_date,
            a.max_score,
            a.created_at,
            COUNT(s.id) AS total_submissions,
            SUM(CASE WHEN s.status = 'graded' THEN 1 ELSE 0 END) AS graded_count
          FROM assignments a
          LEFT JOIN submissions s ON s.assignment_id = a.id
          WHERE a.teacher_id = ?
          GROUP BY a.id
          ORDER BY a.created_at DESC, a.id DESC
        `)
        .all(req.user.id);

      return res.json({
        assignments: rows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          dueDate: r.due_date,
          maxScore: r.max_score,
          createdAt: r.created_at,
          totalSubmissions: Number(r.total_submissions || 0),
          gradedCount: Number(r.graded_count || 0),
        })),
      });
    }

    const rows = db
      .prepare(`
        SELECT
          a.id,
          a.title,
          a.description,
          a.due_date,
          a.max_score,
          a.created_at,
          u.full_name AS teacher_name,
          s.id AS submission_id,
          s.file_name,
          s.file_size,
          s.notes,
          s.status AS submission_status,
          s.score,
          s.feedback,
          s.submitted_at,
          s.graded_at
        FROM assignments a
        JOIN users u ON u.id = a.teacher_id
        LEFT JOIN submissions s ON s.assignment_id = a.id AND s.student_id = ?
        ORDER BY a.created_at DESC, a.id DESC
      `)
      .all(req.user.id);

    return res.json({
      assignments: rows.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        dueDate: r.due_date,
        maxScore: r.max_score,
        createdAt: r.created_at,
        teacherName: r.teacher_name,
        submission: r.submission_id
          ? {
              id: r.submission_id,
              fileName: r.file_name,
              fileSize: r.file_size,
              notes: r.notes,
              status: r.submission_status,
              score: r.score,
              feedback: r.feedback,
              submittedAt: r.submitted_at,
              gradedAt: r.graded_at,
            }
          : null,
      })),
    });
  });

  router.post('/', authenticateToken, requireRole('teacher'), (req, res) => {
    const title = String(req.body?.title || '').trim();
    const description = String(req.body?.description || '').trim();
    const dueDate = req.body?.dueDate ? String(req.body.dueDate).trim() : null;
    const maxScore = req.body?.maxScore !== undefined ? Number(req.body.maxScore) : 100;

    if (!title) {
      return res.status(400).json({ error: 'Assignment title is required.' });
    }
    if (!Number.isInteger(maxScore) || maxScore <= 0 || maxScore > 10000) {
      return res.status(400).json({ error: 'Max score must be a positive integer.' });
    }

    const result = db
      .prepare('INSERT INTO assignments (teacher_id, title, description, due_date, max_score) VALUES (?, ?, ?, ?, ?)')
      .run(req.user.id, title, description, dueDate, maxScore);

    const created = db
      .prepare('SELECT id, title, description, due_date, max_score, created_at FROM assignments WHERE id = ?')
      .get(result.lastInsertRowid);

    return res.status(201).json({
      assignment: {
        id: created.id,
        title: created.title,
        description: created.description,
        dueDate: created.due_date,
        maxScore: created.max_score,
        createdAt: created.created_at,
        totalSubmissions: 0,
        gradedCount: 0,
      },
    });
  });

  router.delete('/:id', authenticateToken, requireRole('teacher'), (req, res) => {
    const assignmentId = Number(req.params.id);
    const assignment = db
      .prepare('SELECT id, teacher_id FROM assignments WHERE id = ?')
      .get(assignmentId);

    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    if (assignment.teacher_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own assignments.' });
    }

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

  return router;
}
