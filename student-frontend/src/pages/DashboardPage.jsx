import { useEffect, useState } from 'react';
import { apiRequest, downloadSubmissionFile } from '../api/client.js';
import { Navbar } from '../components/Navbar.jsx';

export function DashboardPage() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeUploadId, setActiveUploadId] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  async function loadAssignments() {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/assignments');
      setAssignments(data.assignments);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAssignments();
  }, []);

  async function handleUpload(e, assignmentId) {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a file before submitting.');
      return;
    }

    setUploading(true);
    setError('');
    setMessage('');

    try {
      const formData = new FormData();
      formData.append('assignmentId', String(assignmentId));
      formData.append('notes', notes);
      formData.append('file', selectedFile);

      await apiRequest('/api/submissions', {
        method: 'POST',
        body: formData,
      });

      setMessage('Assignment submitted successfully!');
      setActiveUploadId(null);
      setSelectedFile(null);
      setNotes('');
      await loadAssignments();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  const submittedCount = assignments.filter((a) => a.submission).length;
  const gradedCount = assignments.filter((a) => a.submission?.status === 'graded').length;

  return (
    <div className="page-shell">
      <Navbar />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1>My Assignments</h1>
            <p className="subtitle">Upload your work and review teacher grades and feedback.</p>
          </div>
          <div className="stats-row">
            <div className="stat-card">
              <span className="stat-value">{assignments.length}</span>
              <span className="stat-label">Assignments</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{submittedCount}</span>
              <span className="stat-label">Submitted</span>
            </div>
            <div className="stat-card">
              <span className="stat-value">{gradedCount}</span>
              <span className="stat-label">Graded</span>
            </div>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {loading ? (
          <div className="card">Loading assignments...</div>
        ) : assignments.length === 0 ? (
          <div className="card empty-state">
            No assignments have been posted by teachers yet.
          </div>
        ) : (
          <div className="assignment-list">
            {assignments.map((assignment) => {
              const sub = assignment.submission;
              const isGraded = sub?.status === 'graded';
              const isFormOpen = activeUploadId === assignment.id;

              return (
                <article key={assignment.id} className="card assignment-card">
                  <div className="assignment-top">
                    <div>
                      <div className="title-row">
                        <h2>{assignment.title}</h2>
                        <span
                          className={`badge ${
                            isGraded
                              ? 'badge-graded'
                              : sub
                                ? 'badge-submitted'
                                : 'badge-pending'
                          }`}
                        >
                          {isGraded ? 'Graded' : sub ? 'Submitted' : 'Not Submitted'}
                        </span>
                      </div>
                      <p className="meta">
                        Teacher: {assignment.teacherName} &bull; Max Score: {assignment.maxScore}
                        {assignment.dueDate ? ` • Due: ${assignment.dueDate}` : ''}
                      </p>
                    </div>

                    {!isGraded && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setActiveUploadId(isFormOpen ? null : assignment.id);
                          setSelectedFile(null);
                          setNotes(sub?.notes || '');
                          setError('');
                        }}
                      >
                        {isFormOpen ? 'Cancel' : sub ? 'Resubmit File' : 'Upload Assignment'}
                      </button>
                    )}
                  </div>

                  {assignment.description && (
                    <p className="description">{assignment.description}</p>
                  )}

                  {sub && (
                    <div className="submission-box">
                      <div className="submission-row">
                        <div>
                          <strong>Uploaded File:</strong> {sub.fileName}{' '}
                          <span className="muted">
                            ({Math.max(1, Math.round(sub.fileSize / 1024))} KB)
                          </span>
                          {sub.notes && (
                            <p className="notes-preview">
                              <strong>Your notes:</strong> {sub.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => downloadSubmissionFile(sub.id, sub.fileName)}
                        >
                          Download My File
                        </button>
                      </div>

                      {isGraded && (
                        <div className="grade-banner">
                          <div className="grade-score">
                            Score: <strong>{sub.score}</strong> / {assignment.maxScore}
                          </div>
                          {sub.feedback && (
                            <div className="grade-feedback">
                              <strong>Teacher Feedback:</strong> {sub.feedback}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {isFormOpen && (
                    <form
                      className="upload-form"
                      onSubmit={(e) => handleUpload(e, assignment.id)}
                    >
                      <label>
                        <span>Select File (PDF, DOCX, ZIP, Code, Image — max 15MB)</span>
                        <input
                          type="file"
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                          required
                        />
                      </label>
                      <label>
                        <span>Notes for Teacher (optional)</span>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Add any comments about your submission..."
                        />
                      </label>
                      <div className="form-actions">
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={uploading}
                        >
                          {uploading ? 'Uploading...' : 'Submit Assignment'}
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
