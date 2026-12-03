import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-left">
          <Link to="/" className="brand">
            <span className="brand-badge">TEACHER</span>
            <span className="brand-title">Grading &amp; Assignment Portal</span>
          </Link>
          {user && (
            <nav className="nav-links">
              <Link
                to="/"
                className={
                  location.pathname === '/' || location.pathname.startsWith('/assignments')
                    ? 'nav-link active'
                    : 'nav-link'
                }
              >
                Assignments
              </Link>
              <Link
                to="/forum"
                className={location.pathname.startsWith('/forum') ? 'nav-link active' : 'nav-link'}
              >
                Forum
              </Link>
            </nav>
          )}
        </div>
        {user && (
          <div className="navbar-user">
            <span className="user-name">{user.fullName}</span>
            <span className="user-email">{user.email}</span>
            <button type="button" className="btn btn-secondary" onClick={logout}>
              Log out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
