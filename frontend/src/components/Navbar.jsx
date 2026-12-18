import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { FiBookOpen, FiChevronDown, FiLogOut, FiMenu, FiUser, FiX } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { isLibrarianSession } from '../services/auth.js';

const navClass = ({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`;

export default function Navbar() {
  const { user, logout } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const signOut = () => {
    logout();
    setMenuOpen(false);
    setProfileOpen(false);
    notify('You have been signed out.');
    navigate('/login', { replace: true });
  };

  const closeMenu = () => setMenuOpen(false);
  const initials = user?.fullName?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  const staffAccess = isLibrarianSession(user);
  const profilePath = '/dashboard/profile';

  const switchToLibrarian = () => {
    logout();
    setProfileOpen(false);
    navigate('/librarian/login', { replace: true });
  };

  return <header className="site-header">
    <div className="nav-shell">
      <Link className="brand" to="/" onClick={closeMenu} aria-label="Fiction Library home">
        <span className="brand-mark"><FiBookOpen /></span><span>fiction<span className="brand-light"> library</span></span>
      </Link>
      <nav className={`main-nav${menuOpen ? ' main-nav-open' : ''}`} aria-label="Main navigation">
        <NavLink className={navClass} to={user ? '/dashboard' : '/books'} onClick={closeMenu}>Browse books</NavLink>
        {staffAccess && <NavLink className={navClass} to="/admin" onClick={closeMenu}>Librarian Home</NavLink>}
        <div className="mobile-nav-actions">
          {user ? <>{!staffAccess && <Link className="button button-quiet" to={profilePath} onClick={closeMenu}><FiUser /> My profile</Link>}<button className="button button-dark" onClick={signOut}><FiLogOut /> Sign out</button></> : <>
            <Link className="button button-quiet" to="/login" onClick={closeMenu}>Sign in</Link>
            <Link className="button button-dark" to="/register" onClick={closeMenu}>Create account</Link>
          </>}
        </div>
      </nav>
      <div className="nav-actions">
        {user ? <div className="profile-menu-wrap">
          <button className="profile-trigger" onClick={() => setProfileOpen((open) => !open)} aria-expanded={profileOpen}>
            <span className="avatar avatar-small">{initials || <FiUser />}</span><span className={staffAccess ? 'profile-trigger-name profile-staff-name' : 'profile-trigger-name'}>{user.fullName.split(' ')[0]}</span><span className="librarian-badge">{staffAccess ? 'Librarian' : 'User'}</span><FiChevronDown />
          </button>
          {profileOpen && <div className="profile-dropdown">
            {staffAccess && <Link to="/admin" onClick={() => setProfileOpen(false)}><FiBookOpen /> Librarian Home</Link>}
            {!staffAccess && <button onClick={switchToLibrarian}><FiBookOpen /> Switch to librarian</button>}
            {!staffAccess && <Link to={profilePath} onClick={() => setProfileOpen(false)}><FiUser /> My profile</Link>}
            <button onClick={signOut}><FiLogOut /> Sign out</button>
          </div>}
        </div> : <>
          <Link className="nav-signin" to="/login">Sign in</Link>
          <Link className="button button-dark nav-join" to="/register">Join the library <span>↗</span></Link>
        </>}
      </div>
      <button className="mobile-menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen((open) => !open)}>
        {menuOpen ? <FiX /> : <FiMenu />}
      </button>
    </div>
  </header>;
}
