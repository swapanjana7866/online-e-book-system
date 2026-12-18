import { useEffect, useState } from 'react';
import { FiEye, FiSearch, FiUserCheck, FiUserX, FiX } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { adminService } from '../services/admin.js';
import { apiMessage } from '../services/api.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import Pagination from '../components/Pagination.jsx';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const canManageAccounts = currentUser?.role === 'librarian';
  const notify = useToast();
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    adminService.listUsers({ search, role, status, page, limit: 20 }, { signal: controller.signal }).then((data) => { if (!controller.signal.aborted) setResult(data); })
      .catch((requestError) => { if (requestError.code !== 'ERR_CANCELED') setError(apiMessage(requestError, 'Users could not be loaded.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [search, role, status, page, refresh]);

  const updateFilter = (setter, value) => { setPage(1); setter(value); };
  const viewUser = async (id) => {
    setDetailLoading(true);
    try { setSelected(await adminService.getUser(id)); }
    catch (requestError) { notify(apiMessage(requestError, 'User details could not be loaded.'), 'error'); }
    finally { setDetailLoading(false); }
  };
  const toggleStatus = async (target) => {
    if (String(target.id) === String(currentUser?.id) && target.isActive) {
      notify('You cannot deactivate your own account.', 'error'); return;
    }
    const next = !target.isActive;
    if (!window.confirm(`${next ? 'Activate' : 'Deactivate'} ${target.fullName}’s account?`)) return;
    setBusyId(target.id);
    try {
      const updated = await adminService.setUserActive(target.id, next);
      setResult((current) => ({ ...current, users: current.users.map((item) => item.id === updated.id ? updated : item) }));
      setSelected((current) => current?.user.id === updated.id ? { ...current, user: updated } : current);
      notify(`Account ${next ? 'activated' : 'deactivated'}.`); setRefresh((value) => value + 1);
    } catch (requestError) { notify(apiMessage(requestError, 'Account status could not be changed.'), 'error'); }
    finally { setBusyId(''); }
  };


  return <div className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">READER ACCOUNTS</span><h2>{canManageAccounts ? 'User management' : 'Registered users'}<span className="heading-period">.</span></h2><p>{canManageAccounts ? 'Search accounts, review activity, and manage access.' : 'Search and view account information for library support.'}</p></div><span className="admin-list-total">{result?.pagination.total ?? '—'} accounts</span></div>
    <div className="admin-filter-bar"><label className="admin-search admin-search-icon"><FiSearch /><span className="sr-only">Search users by name or email</span><input value={search} onChange={(event) => updateFilter(setSearch, event.target.value)} placeholder="Search name or email" /></label><label className="admin-category-filter"><span className="sr-only">Filter by role</span><select value={role} onChange={(event) => updateFilter(setRole, event.target.value)}><option value="">All roles</option><option value="user">Users</option><option value="librarian">Librarians</option><option value="admin">Admins</option></select></label><label className="admin-category-filter"><span className="sr-only">Filter by status</span><select value={status} onChange={(event) => updateFilter(setStatus, event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div>
    {error && <div className="inline-alert" role="alert">{error}</div>}
    {loading ? <div className="admin-table-skeleton">{Array.from({ length: 6 }, (_, index) => <i key={index} />)}</div> : !result?.users.length ? <div className="empty-state"><h3>No accounts match these filters</h3><p>Try another name, email, role, or status.</p></div> : <>
      <div className="admin-table-wrap"><table className="admin-table admin-users-table"><thead><tr><th>USER NAME</th><th>EMAIL ADDRESS</th><th>ACCOUNT ROLE</th><th>ACCOUNT STATUS</th><th>REGISTERED</th><th>ACTIONS</th></tr></thead><tbody>{result.users.map((person) => <tr key={person.id}><td><div className="user-table-cell"><span className="avatar">{person.fullName.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span><strong>{person.fullName}</strong></span></div></td><td>{person.email}</td><td><span className={`role-pill ${person.role !== 'user' ? 'role-admin' : ''}`}>{person.role}</span></td><td><span className={`status-pill ${person.isActive ? 'status-active' : 'status-inactive'}`}>{person.isActive ? 'Active' : 'Inactive'}</span></td><td>{new Date(person.createdAt).toLocaleDateString()}</td><td><div className="table-actions"><button type="button" onClick={() => viewUser(person.id)} aria-label={`View details for ${person.fullName}`}><FiEye /> Details</button>{canManageAccounts && <button type="button" disabled={busyId === person.id || (person.id === currentUser?.id && person.isActive)} onClick={() => toggleStatus(person)} aria-label={`${person.isActive ? 'Deactivate' : 'Activate'} ${person.fullName}`}>{person.isActive ? <><FiUserX /> Deactivate</> : <><FiUserCheck /> Activate</>}</button>}</div></td></tr>)}</tbody></table></div>
      <Pagination page={result.pagination.page} pages={result.pagination.pages} onChange={setPage} />
    </>}
    {detailLoading && <div className="admin-modal-backdrop"><div className="admin-modal"><LoadingSpinner label="Loading account details…" /></div></div>}
    {selected && <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="user-detail-title"><button className="admin-modal-close" type="button" onClick={() => setSelected(null)} aria-label="Close user details"><FiX /></button><span className="eyebrow">ACCOUNT DETAILS</span><h3 id="user-detail-title">{selected.user.fullName}</h3><p className="admin-modal-email">{selected.user.email}</p><div className="user-detail-badges"><span className={`role-pill ${selected.user.role !== 'user' ? 'role-admin' : ''}`}>{selected.user.role}</span><span className={`status-pill ${selected.user.isActive ? 'status-active' : 'status-inactive'}`}>{selected.user.isActive ? 'Active' : 'Inactive'}</span></div><div className="user-detail-stats"><div><small>FAVOURITES</small><strong>{selected.stats.totalFavourites}</strong></div><div><small>READING HISTORY</small><strong>{selected.stats.totalReadingActivities}</strong></div><div><small>SAVED PROGRESS</small><strong>{selected.stats.booksWithProgress}</strong></div></div><p className="admin-modal-note">Member since {new Date(selected.user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>{canManageAccounts && selected.user.id !== currentUser?.id && <button className={`button ${selected.user.isActive ? 'button-outline' : 'button-dark'}`} type="button" disabled={busyId === selected.user.id} onClick={() => toggleStatus(selected.user)}>{selected.user.isActive ? 'Deactivate account' : 'Activate account'}</button>}</section></div>}
  </div>;
}

