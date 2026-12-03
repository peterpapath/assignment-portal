import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiRequest, downloadSubmissionFile } from '../api/client.js';
import { Navbar } from '../components/Navbar.jsx';

export function AssignmentSubmissionsPage() {
  const { id } = useParams();
  const [assignment, setAssignment] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [gradingId, setGradingId] = useState(null);
  const [score, setScore] = useState('');
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadSubmissions() {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/submissions/assignment/${id}`);
      setAssignment(data.assignment);
      setSubmissions(data.submissions);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSubmissions();
  }, [id]);

  function openGradeForm(sub) {
    setGradingId(sub.id);
    setScore(sub.score !== null && sub.score !== undefined ? String(sub.score) : '');
    setFeedback(sub.feedback || '');
    setError('');
    setMessage('');
  }

  async function handleSaveGrade(e, submissionId) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');

    try {
      await apiRequest(`/api/submissions/${submissionId}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({
          score: Number(score),
          feedback,
        }),
      });
      setMessage('Grade saved.');
      setGradingId(null);
      await loadSubmissions();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-shell">
      <Navbar />
      <main className="main-content">
        <div className="breadcrumb">
          <Link to="/">&larr; Back to Assignments</Link>
        </div>

        {assignment && (
          <div className="page-header">
            <div>
              <h1>{assignment.title}</h1>
              <p className="subtitle">
                Max Score: {assignment.maxScore}
                {assignment.dueDate ? ` • Due: ${assignment.dueDate}` : ''}
              </p>
            </div>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {loading ? (
          <div className="card">Loading submissions...</div>
        ) : submissions.length === 0 ? (
          <div className="card empty-state">
            No students have submitted this assignment yet.
          </div>
        ) : (
          <div className="assignment-list">
            {submissions.map((sub) => {
              const isGrading = gradingId === sub.id;
              return (
                <article key={sub.id} className="card">
                  <div className="assignment-top">
                    <div>
                      <div className="title-row">
                        <h2>{sub.studentName}</h2>
                        <span
                          className={`badge ${
                            sub.status === 'graded' ? 'badge-graded' : 'badge-submitted'
                          }`}
                        >
                          {sub.status === 'graded'
                            ? `Graded: ${sub.score}/${assignment.maxScore}`
                            : 'Needs Grading'}
                        </span>
                      </div>
                      <p className="meta">
                        {sub.studentEmail} &bull; File: <strong>{sub.fileName}</strong> (
                        {Math.max(1, Math.round(sub.fileSize / 1024))} KB)
                      </p>
                      {sub.notes && (
                        <p className="notes-preview">
                          <strong>Student notes:</strong> {sub.notes}
                        </p>
                      )}
                      {sub.feedback && (
                        <p className="notes-preview">
                          <strong>Feedback:</strong> {sub.feedback}
                        </p>
                      )}
                    </div>

                    <div className="card-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => downloadSubmissionFile(sub.id, sub.fileName)}
                      >
                        Download File
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => (isGrading ? setGradingId(null) : openGradeForm(sub))}
                      >
                        {isGrading ? 'Cancel' : sub.status === 'graded' ? 'Update Grade' : 'Grade'}
                      </button>
                    </div>
                  </div>

                  {isGrading && (
                    <form
                      className="grade-form"
                      onSubmit={(e) => handleSaveGrade(e, sub.id)}
                    >
                      <div className="form-grid">
                        <label>
                          <span>Score (0 - {assignment.maxScore})</span>
                          <input
                            type="number"
                            min={0}
                            max={assignment.maxScore}
                            value={score}
                            onChange={(e) => setScore(e.target.value)}
                            required
                          />
                        </label>
                      </div>
                      <label>
                        <span>Feedback for Student</span>
                        <textarea
                          rows={3}
                          value={feedback}
                          onChange={(e) => setFeedback(e.target.value)}
                          placeholder="Write constructive feedback..."
                        />
                      </label>
                      <div className="form-actions">
                        <button type="submit" className="btn btn-primary" disabled={saving}>
                          {saving ? 'Saving...' : 'Save Grade'}
                        </button>
                      </div>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
