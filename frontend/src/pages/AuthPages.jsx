import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiArrowRight, FiBookOpen, FiEye, FiEyeOff, FiLock, FiMail, FiUser } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { authErrorMessage, isLibrarianSession } from '../services/auth.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

function AuthFrame({ children, sideTitle, sideCopy, mode }) {
  return <div className="auth-page">
    <div className="auth-panel"><Link to="/" className="auth-back"><FiArrowLeft /> Back to the library</Link><div className="auth-form-wrap">{children}</div><div className="auth-bottom-note"><FiBookOpen /> A quiet place for your next chapter.</div></div>
    <aside className="auth-art-panel"><div className="auth-art-orbit auth-orbit-one" /><div className="auth-art-orbit auth-orbit-two" /><div className="auth-art-book"><span /><span /><i /></div><div className="auth-art-quote"><span className="eyebrow">LEAF & LETTER LIBRARY</span><h2>{sideTitle}</h2><p>{sideCopy}</p><span className="auth-art-dots">● &nbsp; ● &nbsp; ●</span></div><span className="auth-art-footer">{mode === 'login' ? 'WELCOME BACK, READER' : 'A NEW STORY BEGINS'}</span></aside>
  </div>;
}

function PasswordField({ id, name, label, autoComplete, minLength }) {
  const [visible, setVisible] = useState(false);
  return <label className="form-field" htmlFor={id}><span>{label}</span><div className="input-with-icon"><FiLock /><input id={id} name={name} type={visible ? 'text' : 'password'} required autoComplete={autoComplete} minLength={minLength} /><button className="password-toggle" type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible((state) => !state)}>{visible ? <FiEyeOff /> : <FiEye />}</button></div></label>;
}

export function LoginPage({ librarian = false }) {
  const { user, loading, sessionError, login } = useAuth();
  const notify = useToast();
  const location = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  if (loading) return <LoadingSpinner full />;
  if (user) {
    const from = location.state?.from?.pathname;
    const destination = /^\/books\/[a-f\d]{24}\/read$/i.test(from || '') ? from : isLibrarianSession(user) ? '/admin' : '/dashboard';
    return <Navigate to={destination} replace />;
  }

  const submit = async (event) => {
    event.preventDefault();
    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setSubmitting(true);
    try {
      const account = await login(credentials, librarian);
      notify(`Welcome back, ${account.fullName.split(' ')[0]}.`);
    } catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setSubmitting(false); }
  };

  return <AuthFrame mode="login" sideTitle={<>Your digital<br />library.</>} sideCopy="Browse the collection and read ebooks online.">
    <h1>{librarian ? 'Librarian Login' : 'User Login'}<span className="heading-period">.</span></h1>
    {(error || sessionError) && <div className="form-alert" role="alert">{error || sessionError}</div>}
    <form className="auth-form" onSubmit={submit}>
      <label className="form-field" htmlFor="login-email"><span>{librarian ? 'Librarian ID' : 'Email address'}</span><div className="input-with-icon"><FiMail /><input id="login-email" name={librarian ? 'id' : 'email'} type={librarian ? 'text' : 'email'} required autoComplete="username" maxLength={254} /></div></label>
      <PasswordField id="login-password" name="password" label="Password" autoComplete="current-password" />
      <button className="button button-dark auth-submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'} <FiArrowRight /></button>
    </form>
    {!librarian && <p className="auth-switch">New to the library? <Link to="/register">Create an account</Link></p>}
    <p className="auth-switch"><Link to={librarian ? '/login' : '/librarian/login'}>{librarian ? 'User Login' : 'Librarian Login'}</Link></p>
  </AuthFrame>;
}

export function RegisterPage() {
  const { user, loading, register } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  if (loading) return <LoadingSpinner full />;
  if (user) return <Navigate to="/dashboard" replace />;
  const submit = async (event) => {
    event.preventDefault(); setError('');
    const form = Object.fromEntries(new FormData(event.currentTarget));
    if (form.password !== form.confirmPassword) { setError('Those passwords don’t match yet.'); return; }
    if (new TextEncoder().encode(form.password).length > 72) { setError('Password must be 72 bytes or fewer.'); return; }
    setSubmitting(true);
    try {
      await register(form);
      notify('Your library account is ready.');
      navigate('/dashboard', { replace: true });
    } catch (requestError) { setError(authErrorMessage(requestError)); }
    finally { setSubmitting(false); }
  };

  return <AuthFrame mode="register" sideTitle={<>Make space<br />for a story.</>} sideCopy="Keep your favourite discoveries and reading life close at hand.">
    <span className="eyebrow">YOUR OWN LITTLE LIBRARY</span><h1>Join the<br /><em>story.</em></h1><p className="auth-intro">Create an account. It only takes a moment.</p>
    {error && <div className="form-alert" role="alert">{error}</div>}
    <form className="auth-form" onSubmit={submit}>
      <label className="form-field" htmlFor="register-name"><span>Full name</span><div className="input-with-icon"><FiUser /><input id="register-name" name="fullName" required minLength={2} maxLength={100} autoComplete="name" placeholder="Your name" /></div></label>
      <label className="form-field" htmlFor="register-email"><span>Email address</span><div className="input-with-icon"><FiMail /><input id="register-email" name="email" type="email" required autoComplete="username" maxLength={254} placeholder="you@example.com" /></div></label>
      <PasswordField id="register-password" name="password" label="Password · at least 8 characters" autoComplete="new-password" minLength={8} />
      <PasswordField id="register-confirm" name="confirmPassword" label="Confirm password" autoComplete="new-password" minLength={8} />
      <button className="button button-dark auth-submit" disabled={submitting}>{submitting ? 'Creating your account…' : 'Create account'} <FiArrowRight /></button>
    </form>
    <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
  </AuthFrame>;
}
