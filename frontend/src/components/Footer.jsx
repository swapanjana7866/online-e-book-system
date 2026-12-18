import { Link } from 'react-router-dom';
import { FiArrowUpRight, FiBookOpen } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';

export default function Footer() {
  const { user, loading } = useAuth();
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-brand-column">
        <Link className="brand brand-footer" to="/"><span className="brand-mark"><FiBookOpen /></span><span>leaf<span className="brand-light">&letter</span></span></Link>
        <p>A quieter corner of the internet for people who love a good book.</p>
      </div>
      <div className="footer-col"><h3>Discover</h3><Link to="/books">Browse all books</Link><a href="/#categories">Book collections</a></div>
      <div className="footer-col"><h3>Your library</h3>{user ? <>
        <Link to="/dashboard">Browse books</Link><Link to="/dashboard/profile">My profile</Link>
      </> : !loading && <><Link to="/login">Sign in</Link><Link to="/register">Create an account</Link></>}</div>
      <div className="footer-note"><span className="eyebrow">A GOOD PLACE TO BEGIN</span><p>Somewhere between the first page and the last, you might find exactly what you needed.</p><Link to="/books">Find your next read <FiArrowUpRight /></Link></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Fiction Library</span><span>Made for curious minds.</span></div>
  </footer>;
}
