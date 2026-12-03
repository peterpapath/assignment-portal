import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client.js';
import { Navbar } from '../components/Navbar.jsx';

const TOPICS = ['All', 'General', 'Homework Help', 'Lecture Questions', 'Exam Prep', 'Projects', 'Announcements'];

export function ForumPage() {
  const [posts, setPosts] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [topic, setTopic] = useState('Announcements');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [creating, setCreating] = useState(false);

  async function loadPosts(topicFilter = selectedTopic, searchTerm = search) {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (topicFilter && topicFilter !== 'All') params.set('topic', topicFilter);
      if (searchTerm.trim()) params.set('search', searchTerm.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await apiRequest(`/api/forums${query}`);
      setPosts(data.posts);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPosts(selectedTopic, search);
  }, [selectedTopic]);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      await apiRequest('/api/forums', {
        method: 'POST',
        body: JSON.stringify({ topic, subject, body }),
      });
      setSubject('');
      setBody('');
      setTopic('Announcements');
      setShowCreate(false);
      await loadPosts(selectedTopic, search);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="page-shell">
      <Navbar />
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1>Community Forum</h1>
            <p className="subtitle">Answer student questions and post announcements.</p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate((prev) => !prev)}
          >
            {showCreate ? 'Cancel' : '+ New Discussion'}
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {showCreate && (
          <form className="card create-form" onSubmit={handleCreate}>
            <h2>Start a Discussion</h2>
            <div className="form-grid">
              <label>
                <span>Topic</span>
                <select value={topic} onChange={(e) => setTopic(e.target.value)}>
                  {TOPICS.filter((t) => t !== 'All').map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Subject</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Office hours or assignment clarification..."
                  required
                />
              </label>
            </div>
            <label>
              <span>Body</span>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your announcement or message..."
                required
              />
            </label>
            <div>
              <button type="submit" className="btn btn-primary" disabled={creating}>
                {creating ? 'Posting...' : 'Post to Forum'}
              </button>
            </div>
          </form>
        )}

        <div className="forum-toolbar">
          <div className="topic-pills">
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                className={`topic-pill ${selectedTopic === t ? 'active' : ''}`}
                onClick={() => setSelectedTopic(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <form
            className="search-form"
            onSubmit={(e) => {
              e.preventDefault();
              loadPosts(selectedTopic, search);
            }}
          >
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subjects or body..."
            />
            <button type="submit" className="btn btn-secondary">
              Search
            </button>
          </form>
        </div>

        {loading ? (
          <div className="card">Loading forum posts...</div>
        ) : posts.length === 0 ? (
          <div className="card empty-state">No discussions match this filter yet.</div>
        ) : (
          <div className="assignment-list">
            {posts.map((post) => (
              <article key={post.id} className="card">
                <div className="assignment-top">
                  <div>
                    <div className="title-row">
                      <span className="topic-badge">{post.topic}</span>
                      <h2>
                        <Link to={`/forum/${post.id}`}>{post.subject}</Link>
                      </h2>
                    </div>
                    <p className="meta">
                      Posted by <strong>{post.authorName}</strong>{' '}
                      <span className={`role-tag role-${post.authorRole}`}>{post.authorRole}</span> &bull;{' '}
                      {post.createdAt} &bull; {post.replyCount} {post.replyCount === 1 ? 'reply' : 'replies'}
                    </p>
                  </div>
                  <Link to={`/forum/${post.id}`} className="btn btn-secondary">
                    Open Thread
                  </Link>
                </div>
                <p className="description">{post.body}</p>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
