import { useEffect, useState } from 'react';
import {
  adminRequest,
  getAdminToken,
  getVpnKey,
  setAdminToken,
  setVpnKey,
} from './api/client.js';

export function App() {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [vpnKeyInput, setVpnKeyInput] = useState(getVpnKey());
  const [authError, setAuthError] = useState('');

  const [tab, setTab] = useState('users');
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [posts, setPosts] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [editingUser, setEditingUser] = useState(null);
  const [newUser, setNewUser] = useState({ fullName: '', email: '', password: '', role: 'student' });

  useEffect(() => {
    async function restore() {
      if (!getAdminToken() || !getVpnKey()) {
        setLoading(false);
        return;
      }
      try {
        const data = await adminRequest('/admin/auth/me');
        setAdmin(data.user);
      } catch {
        setAdminToken(null);
      } finally {
        setLoading(false);
      }
    }
    restore();
  }, []);

  async function loadAll() {
    setError('');
    try {
      const [statsRes, usersRes, forumsRes, assignRes] = await Promise.all([
        adminRequest('/admin/stats'),
        adminRequest('/admin/users'),
        adminRequest('/admin/forums'),
        adminRequest('/admin/assignments'),
      ]);
      setStats(statsRes.stats);
      setUsers(usersRes.users);
      setPosts(forumsRes.posts);
      setAssignments(assignRes.assignments);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (admin) loadAll();
  }, [admin]);

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    try {
      const data = await adminRequest('/admin/auth/login', {
        method: 'POST',
        vpnKey: vpnKeyInput,
        body: JSON.stringify({ email, password }),
      });
      setVpnKey(vpnKeyInput);
      setAdminToken(data.token);
      setAdmin(data.user);
    } catch (err) {
      setAuthError(err.message);
    }
  }

  function handleLogout() {
    setAdminToken(null);
    setVpnKey(null);
    setAdmin(null);
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await adminRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ fullName: '', email: '', password: '', role: 'student' });
      setMessage('Account created.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSaveUser(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const payload = {
        fullName: editingUser.fullName,
        email: editingUser.email,
        role: editingUser.role,
        isActive: editingUser.isActive,
      };
      if (editingUser.newPassword) payload.password = editingUser.newPassword;

      await adminRequest(`/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingUser(null);
      setMessage('Account updated.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(id) {
    if (!window.confirm('Permanently delete this user and all their data?')) return;
    setError('');
    setMessage('');
    try {
      await adminRequest(`/admin/users/${id}`, { method: 'DELETE' });
      setMessage('User deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeletePost(id) {
    if (!window.confirm('Delete this forum discussion and all replies?')) return;
    setError('');
    setMessage('');
    try {
      await adminRequest(`/admin/forums/${id}`, { method: 'DELETE' });
      setMessage('Forum post deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteAssignment(id) {
    if (!window.confirm('Delete this assignment and all student submissions?')) return;
    setError('');
    setMessage('');
    try {
      await adminRequest(`/admin/assignments/${id}`, { method: 'DELETE' });
      setMessage('Assignment deleted.');
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) {
    return <div className="loading">Verifying VPN Admin Session...</div>;
  }

  if (!admin) {
    return (
      <div className="auth-container">
        <div className="auth-card">
          <span className="vpn-badge">VPN-PROTECTED HIDDEN BACKEND</span>
          <h1>Admin Console</h1>
          <p className="muted">Requires active VPN/loopback tunnel and valid X-VPN-Tunnel-Key.</p>
          {authError && <div className="alert alert-error">{authError}</div>}
          <form onSubmit={handleLogin} className="form-stack">
            <label>
              <span>VPN Tunnel Key</span>
              <input
                type="password"
                value={vpnKeyInput}
                onChange={(e) => setVpnKeyInput(e.target.value)}
                placeholder="Enter VPN tunnel key"
                required
              />
            </label>
            <label>
              <span>Admin Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter admin email"
                required
              />
            </label>
            <label>
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </label>
            <button type="submit" className="btn btn-primary">
              Authenticate over VPN
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <header className="navbar">
        <div className="navbar-inner">
          <div className="brand">
            <span className="vpn-badge">HIDDEN ADMIN</span>
            <strong>System Control Plane</strong>
          </div>
          <div className="navbar-right">
            <span className="muted">{admin.email}</span>
            <button type="button" className="btn btn-secondary" onClick={handleLogout}>
              Disconnect
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        {stats && (
          <div className="stats-grid">
            <div className="stat-box"><span>Users</span><strong>{stats.totalUsers}</strong></div>
            <div className="stat-box"><span>Students</span><strong>{stats.students}</strong></div>
            <div className="stat-box"><span>Teachers</span><strong>{stats.teachers}</strong></div>
            <div className="stat-box"><span>Suspended</span><strong>{stats.suspendedUsers}</strong></div>
            <div className="stat-box"><span>Assignments</span><strong>{stats.assignments}</strong></div>
            <div className="stat-box"><span>Forum Posts</span><strong>{stats.forumPosts}</strong></div>
          </div>
        )}

        <div className="tabs">
          <button type="button" className={tab === 'users' ? 'tab active' : 'tab'} onClick={() => setTab('users')}>
            Accounts ({users.length})
          </button>
          <button type="button" className={tab === 'forums' ? 'tab active' : 'tab'} onClick={() => setTab('forums')}>
            Forums ({posts.length})
          </button>
          <button type="button" className={tab === 'assignments' ? 'tab active' : 'tab'} onClick={() => setTab('assignments')}>
            Assignments ({assignments.length})
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {message && <div className="alert alert-success">{message}</div>}

        {tab === 'users' && (
          <div className="stack">
            <form className="card form-inline" onSubmit={handleCreateUser}>
              <h3>Create Account</h3>
              <div className="grid-4">
                <input
                  placeholder="Full Name"
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  required
                />
                <input
                  type="email"
                  placeholder="Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  required
                />
                <input
                  type="password"
                  placeholder="Password (min 6)"
                  minLength={6}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  required
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                >
                  <option value="student">student</option>
                  <option value="teacher">teacher</option>
                  <option value="admin">admin</option>
                </select>
              </div>
              <button type="submit" className="btn btn-primary">Create User</button>
            </form>

            {editingUser && (
              <form className="card form-inline" onSubmit={handleSaveUser}>
                <h3>Edit Account #{editingUser.id}</h3>
                <div className="grid-4">
                  <input
                    value={editingUser.fullName}
                    onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                    required
                  />
                  <input
                    type="email"
                    value={editingUser.email}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    required
                  />
                  <select
                    value={editingUser.role}
                    onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                  >
                    <option value="student">student</option>
                    <option value="teacher">teacher</option>
                    <option value="admin">admin</option>
                  </select>
                  <select
                    value={editingUser.isActive ? 'active' : 'suspended'}
                    onChange={(e) => setEditingUser({ ...editingUser, isActive: e.target.value === 'active' })}
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
                <input
                  type="password"
                  placeholder="New password (leave blank to keep current)"
                  value={editingUser.newPassword || ''}
                  onChange={(e) => setEditingUser({ ...editingUser, newPassword: e.target.value })}
                />
                <div className="row-actions">
                  <button type="submit" className="btn btn-primary">Save Changes</button>
                  <button type="button" className="btn btn-secondary" onClick={() => setEditingUser(null)}>Cancel</button>
                </div>
              </form>
            )}

            <div className="card">
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>{u.fullName}</td>
                      <td>{u.email}</td>
                      <td><span className={`pill pill-${u.role}`}>{u.role}</span></td>
                      <td>{u.isActive ? 'Active' : 'Suspended'}</td>
                      <td className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setEditingUser({ ...u, newPassword: '' })}
                        >
                          Edit
                        </button>
                        {u.id !== admin.id && (
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => handleDeleteUser(u.id)}
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'forums' && (
          <div className="stack">
            {posts.length === 0 ? (
              <div className="card muted">No forum posts found.</div>
            ) : (
              posts.map((p) => (
                <div key={p.id} className="card row-between">
                  <div>
                    <div className="row-actions">
                      <span className="pill">{p.topic}</span>
                      <strong>{p.subject}</strong>
                    </div>
                    <p className="muted">
                      {p.authorName} ({p.authorRole}) &bull; {p.replyCount} replies &bull; {p.createdAt}
                    </p>
                    <p>{p.body}</p>
                  </div>
                  <button type="button" className="btn btn-danger" onClick={() => handleDeletePost(p.id)}>
                    Delete Forum
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'assignments' && (
          <div className="stack">
            {assignments.length === 0 ? (
              <div className="card muted">No assignments found.</div>
            ) : (
              assignments.map((a) => (
                <div key={a.id} className="card row-between">
                  <div>
                    <strong>{a.title}</strong>
                    <p className="muted">
                      Teacher: {a.teacherName} &bull; Max Score: {a.maxScore} &bull; Submissions: {a.totalSubmissions}
                    </p>
                  </div>
                  <button type="button" className="btn btn-danger" onClick={() => handleDeleteAssignment(a.id)}>
                    Delete Assignment
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
