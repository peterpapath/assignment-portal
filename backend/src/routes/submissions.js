import express from 'express';
import fs from 'node:fs';
import path from 'node:path';

export function createSubmissionsRouter({ db, config, authenticateToken, requireRole, upload }) {
  const router = express.Router();

  router.post(
    '/',
    authenticateToken,
    requireRole('student'),
    upload.single('file'),
    (req, res) => {
      const assignmentId = Number(req.body?.assignmentId);
      const notes = String(req.body?.notes || '').trim();

      if (!req.file) {
        return res.status(400).json({ error: 'Please select a file to upload.' });
      }
      if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'Valid assignmentId is required.' });
      }

      const assignment = db.prepare('SELECT id FROM assignments WHERE id = ?').get(assignmentId);
      if (!assignment) {
        fs.unlinkSync(req.file.path);
        return res.status(404).json({ error: 'Assignment not found.' });
      }

      const existing = db
        .prepare('SELECT id, stored_name, status FROM submissions WHERE assignment_id = ? AND student_id = ?')
        .get(assignmentId, req.user.id);

      if (existing && existing.status === 'graded') {
        fs.unlinkSync(req.file.path);
        return res.status(409).json({ error: 'This assignment has already been graded and cannot be resubmitted.' });
      }

      if (existing) {
        db.prepare(`
          UPDATE submissions
          SET file_name = ?, stored_name = ?, mime_type = ?, file_size = ?, notes = ?, submitted_at = datetime('now')
          WHERE id = ?
        `).run(
          req.file.originalname,
          req.file.filename,
          req.file.mimetype || 'application/octet-stream',
          req.file.size,
          notes,
          existing.id,
        );

        const oldPath = path.join(config.uploadDir, existing.stored_name);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }

        const updated = db.prepare('SELECT * FROM submissions WHERE id = ?').get(existing.id);
        return res.json({ submission: mapSubmission(updated) });
      }

      const result = db.prepare(`
        INSERT INTO submissions (assignment_id, student_id, file_name, stored_name, mime_type, file_size, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        assignmentId,
        req.user.id,
        req.file.originalname,
        req.file.filename,
        req.file.mimetype || 'application/octet-stream',
        req.file.size,
        notes,
      );

      const created = db.prepare('SELECT * FROM submissions WHERE id = ?').get(result.lastInsertRowid);
      return res.status(201).json({ submission: mapSubmission(created) });
    },
  );

  router.get('/assignment/:assignmentId', authenticateToken, requireRole('teacher'), (req, res) => {
    const assignmentId = Number(req.params.assignmentId);
    const assignment = db
      .prepare('SELECT id, teacher_id, title, description, due_date, max_score FROM assignments WHERE id = ?')
      .get(assignmentId);

    if (!assignment) {
      return res.status(404).json({ error: 'Assignment not found.' });
    }
    if (assignment.teacher_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only view submissions for your own assignments.' });
    }

    const rows = db
      .prepare(`
        SELECT
          s.*,
          u.full_name AS student_name,
          u.email AS student_email
        FROM submissions s
        JOIN users u ON u.id = s.student_id
        WHERE s.assignment_id = ?
        ORDER BY s.submitted_at DESC
      `)
      .all(assignmentId);

    return res.json({
      assignment: {
        id: assignment.id,
        title: assignment.title,
        description: assignment.description,
        dueDate: assignment.due_date,
        maxScore: assignment.max_score,
      },
      submissions: rows.map((r) => ({
        ...mapSubmission(r),
        studentName: r.student_name,
        studentEmail: r.student_email,
      })),
    });
  });

  router.get('/:id/download', authenticateToken, (req, res) => {
    const submissionId = Number(req.params.id);
    const row = db
      .prepare(`
        SELECT s.*, a.teacher_id
        FROM submissions s
        JOIN assignments a ON a.id = s.assignment_id
        WHERE s.id = ?
      `)
      .get(submissionId);

    if (!row) {
      return res.status(404).json({ error: 'Submission not found.' });
    }

    const isOwningStudent = req.user.role === 'student' && row.student_id === req.user.id;
    const isOwningTeacher = req.user.role === 'teacher' && row.teacher_id === req.user.id;

    if (!isOwningStudent && !isOwningTeacher) {
      return res.status(403).json({ error: 'Access denied.' });
    }

    const filePath = path.join(config.uploadDir, row.stored_name);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Uploaded file not found on server.' });
    }

    return res.download(filePath, row.file_name);
  });

  router.patch('/:id/grade', authenticateToken, requireRole('teacher'), (req, res) => {
    const submissionId = Number(req.params.id);
    const score = Number(req.body?.score);
    const feedback = String(req.body?.feedback || '').trim();

    const row = db
      .prepare(`
        SELECT s.id, a.teacher_id, a.max_score
        FROM submissions s
        JOIN assignments a ON a.id = s.assignment_id
        WHERE s.id = ?
      `)
      .get(submissionId);

    if (!row) {
      return res.status(404).json({ error: 'Submission not found.' });
    }
    if (row.teacher_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only grade submissions for your own assignments.' });
    }
    if (!Number.isFinite(score) || score < 0 || score > row.max_score) {
      return res.status(400).json({ error: `Score must be between 0 and ${row.max_score}.` });
    }

    db.prepare(`
      UPDATE submissions
      SET score = ?, feedback = ?, status = 'graded', graded_at = datetime('now'), graded_by = ?
      WHERE id = ?
    `).run(Math.round(score), feedback, req.user.id, submissionId);

    const updated = db
      .prepare(`
        SELECT s.*, u.full_name AS student_name, u.email AS student_email
        FROM submissions s
        JOIN users u ON u.id = s.student_id
        WHERE s.id = ?
      `)
      .get(submissionId);

    return res.json({
      submission: {
        ...mapSubmission(updated),
        studentName: updated.student_name,
        studentEmail: updated.student_email,
      },
    });
  });

  return router;
}

function mapSubmission(row) {
  return {
    id: row.id,
    assignmentId: row.assignment_id,
    studentId: row.student_id,
    fileName: row.file_name,
    mimeType: row.mime_type,
    fileSize: row.file_size,
    notes: row.notes,
    status: row.status,
    score: row.score,
    feedback: row.feedback,
    submittedAt: row.submitted_at,
    gradedAt: row.graded_at,
  };
}
