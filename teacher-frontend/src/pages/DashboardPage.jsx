import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { Navbar } from '../components/Navbar.jsx';

export function DashboardPage() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxScore, setMaxScore] = useState(100);
  const [creating, setCreating] = useState(false);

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

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setMessage('');

    try {
      await apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          dueDate: dueDate || null,
          maxScore: Number(maxScore),
        }),
      });
      setTitle('');
      setDescription('');
      setDueDate('');
      setMaxScore(100);
      setShowCreate(false);
      setMessage('Assignment created.');
      await loadAssignments();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(assignmentId) {
    if (!window.confirm('Delete this assignment and all its student submissions?')) {
      return;
    }
    setError('');
    setMessage('');
    try {
      await apiRequest(`/api/assignments/${assignmentId}`, { method: 'DELETE' });
      setMessage('Assignment deleted.');
      await loadAssignments();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page-shell">
      <Navbar />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1>Assignments</h1>
            <p className="subtitle">Create assignments and grade student submissions.</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate((prev) => !prev)}
          >
            {showCreate ? 'Close Form' : '+ New Assignment'}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {showCreate && (
          <form className="card create-form" onSubmit={handleCreate}>
            <h2>Create New Assignment</h2>
            <div className="form-grid">
              <label>
                <span>Title</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Homework 1: Data Structures"
                  required
                />
              </label>
              <label>
                <span>Due Date (optional)</span>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </label>
              <label>
                <span>Max Score</span>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={maxScore}
                  onChange={(e) => setMaxScore(e.target.value)}
                  required
                />
              </label>
            </div>
            <label>
              <span>Instructions / Description</span>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what students should upload..."
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={creating}>
                {creating ? 'Creating...' : 'Publish Assignment'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="card">Loading assignments...</div>
        ) : assignments.length === 0 ? (
          <div className="card empty-state">
            No assignments yet. Click &ldquo;+ New Assignment&rdquo; to create your first one.
          </div>
        ) : (
          <div className="assignment-list">
            {assignments.map((assignment) => (
              <article key={assignment.id} className="card assignment-card">
                <div className="assignment-top">
                  <div>
                    <h2>{assignment.title}</h2>
                    <p className="meta">
                      Max Score: {assignment.maxScore}
                      {assignment.dueDate ? ` • Due: ${assignment.dueDate}` : ''}
                    </p>
                  </div>
                  <div className="card-actions">
                    <Link
                      to={`/assignments/${assignment.id}`}
                      className="btn btn-primary"
                    >
                      Grade Submissions ({assignment.gradedCount}/{assignment.totalSubmissions})
                    </Link>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleDelete(assignment.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {assignment.description && (
                  <p className="description">{assignment.description}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
