import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowRight, FiHeart } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { useFavourites } from '../context/FavouritesContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiMessage } from '../services/api.js';
import { userLibraryService } from '../services/user-library.js';
import BookGrid from '../components/BookGrid.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export function UserProfilePage() {
  const { user, updateUser } = useAuth();
  const notify = useToast();
  const [profile, setProfile] = useState({ fullName: user?.fullName || '', email: user?.email || '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    userLibraryService.getProfile().then((data) => { if (active) setProfile({ fullName: data.fullName, email: data.email }); })
      .catch((requestError) => { if (active) setProfileError(apiMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault(); setProfileError(''); setSavingProfile(true);
    try {
      const updated = await userLibraryService.updateProfile(profile);
      updateUser(updated); setProfile({ fullName: updated.fullName, email: updated.email }); notify('Your profile has been updated.');
    } catch (requestError) { setProfileError(apiMessage(requestError, 'Profile changes could not be saved.')); }
    finally { setSavingProfile(false); }
  };
  const changePassword = async (event) => {
    event.preventDefault(); setPasswordError(''); setSavingPassword(true);
    try {
      await userLibraryService.changePassword(password);
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' }); notify('Your password has been changed.');
    } catch (requestError) { setPasswordError(apiMessage(requestError, 'Password could not be changed.')); }
    finally { setSavingPassword(false); }
  };

  return <div className="dashboard-panel"><div className="panel-title"><span className="eyebrow">YOUR DETAILS</span><h2>My profile<span className="heading-period">.</span></h2><p>Update the details attached to your library account.</p></div>
    {loading ? <LoadingSpinner label="Loading your profile…" /> : <>
      <form className="profile-edit-form" onSubmit={saveProfile}>{profileError && <div className="form-alert" role="alert">{profileError}</div>}<label className="form-field"><span>Full name</span><input value={profile.fullName} onChange={(event) => setProfile((current) => ({ ...current, fullName: event.target.value }))} required minLength={2} maxLength={100} autoComplete="name" /></label><label className="form-field"><span>Email address</span><input type="email" value={profile.email} onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))} required autoComplete="email" /></label><button className="button button-dark" disabled={savingProfile}>{savingProfile ? 'Saving…' : 'Save profile'} <FiArrowRight /></button></form>
      <div className="profile-security"><div className="panel-title"><span className="eyebrow">ACCOUNT SECURITY</span><h3>Change password</h3></div><form className="profile-edit-form" onSubmit={changePassword}>{passwordError && <div className="form-alert" role="alert">{passwordError}</div>}<label className="form-field"><span>Current password</span><input type="password" value={password.currentPassword} onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))} required autoComplete="current-password" /></label><label className="form-field"><span>New password</span><input type="password" value={password.newPassword} onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))} required minLength={8} maxLength={72} autoComplete="new-password" /></label><label className="form-field"><span>Confirm new password</span><input type="password" value={password.confirmPassword} onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))} required minLength={8} maxLength={72} autoComplete="new-password" /></label><button className="button button-outline" disabled={savingPassword}>{savingPassword ? 'Changing…' : 'Change password'} <FiArrowRight /></button></form></div>
      <div className="profile-member-note"><span className="eyebrow">MEMBER SINCE</span><strong>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '—'}</strong></div>
    </>}
  </div>;
}

export function FavouritesPage() {
  const { books, loading } = useFavourites();
  return <div className="dashboard-panel"><div className="panel-title"><span className="eyebrow">THE ONES TO RETURN TO</span><h2>Favourites<span className="heading-period">.</span></h2><p>Your saved books, synced with your account.</p></div>
    {loading ? <LoadingSpinner label="Gathering your favourites…" /> : books.length ? <BookGrid books={books} compact /> : <div className="feature-unavailable"><span className="feature-unavailable-icon"><FiHeart /></span><h3>Your saved shelf is waiting.</h3><p>Choose the heart on a book to keep it close. Your favourites are saved to your account.</p><Link className="button button-outline" to="/books">Explore the library <FiArrowRight /></Link></div>}
  </div>;
}
