import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Navbar } from '../components/Navbar.jsx';

export function ForumPostPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [post, setPost] = useState(null);
  const [replies, setReplies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadThread() {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/forums/${id}`);
      setPost(data.post);
      setReplies(data.replies);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadThread();
  }, [id]);

  async function handleReply(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest(`/api/forums/${id}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: replyBody }),
      });
      setReplyBody('');
      await loadThread();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeletePost() {
    if (!window.confirm('Delete this discussion?')) return;
    try {
      await apiRequest(`/api/forums/${id}`, { method: 'DELETE' });
      navigate('/forum');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteReply(replyId) {
    try {
      await apiRequest(`/api/forums/replies/${replyId}`, { method: 'DELETE' });
      await loadThread();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page-shell">
      <Navbar />
      <main className="main-content">
        <div className="breadcrumb">
          <Link to="/forum">&larr; Back to Forum</Link>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="card">Loading thread...</div>
        ) : !post ? (
          <div className="card empty-state">Discussion not found.</div>
        ) : (
          <>
            <article className="card thread-post">
              <div className="assignment-top">
                <div>
                  <span className="topic-badge">{post.topic}</span>
                  <h1 className="thread-title">{post.subject}</h1>
                  <p className="meta">
                    Asked by <strong>{post.authorName}</strong>{' '}
                    <span className={`role-tag role-${post.authorRole}`}>{post.authorRole}</span> &bull;{' '}
                    {post.createdAt}
                  </p>
                </div>
                {user?.id === post.authorId && (
                  <button type="button" className="btn btn-secondary" onClick={handleDeletePost}>
                    Delete Post
                  </button>
                )}
              </div>
              <p className="thread-body">{post.body}</p>
            </article>

            <section className="replies-section">
              <h2>Answers &amp; Replies ({replies.length})</h2>
              {replies.length === 0 ? (
                <div className="card empty-state">No replies yet. Be the first to respond!</div>
              ) : (
                <div className="assignment-list">
                  {replies.map((reply) => (
                    <article key={reply.id} className="card reply-card">
                      <div className="assignment-top">
                        <p className="meta">
                          <strong>{reply.authorName}</strong>{' '}
                          <span className={`role-tag role-${reply.authorRole}`}>{reply.authorRole}</span> &bull;{' '}
                          {reply.createdAt}
                        </p>
                        {user?.id === reply.authorId && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => handleDeleteReply(reply.id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                      <p className="description">{reply.body}</p>
                    </article>
                  ))}
                </div>
              )}

              <form className="card reply-form" onSubmit={handleReply}>
                <label>
                  <span>Write an Answer</span>
                  <textarea
                    rows={3}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Share your answer or clarification..."
                    required
                  />
                </label>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    {submitting ? 'Posting...' : 'Post Reply'}
                  </button>
                </div>
              </form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
