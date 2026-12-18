import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBookOpen, FiClock, FiTrash2 } from 'react-icons/fi';
import { useToast } from '../context/ToastContext.jsx';
import { apiMessage } from '../services/api.js';
import { userLibraryService } from '../services/user-library.js';
import { coverImageUrl } from '../services/catalog.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export function ReadingHistoryPage() {
  const notify = useToast();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [clearing, setClearing] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    userLibraryService.listHistory().then((items) => { if (active) setHistory(items); })
      .catch((requestError) => { if (active) setError(apiMessage(requestError, 'Reading history could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const removeOne = async (bookId) => {
    try {
      await userLibraryService.removeHistoryItem(bookId);
      setHistory((current) => current.filter((item) => item.book?._id !== bookId));
      notify('That book was removed from your reading history.');
    } catch (requestError) { notify(apiMessage(requestError, 'The history entry could not be removed.'), 'error'); }
  };
  const clear = async () => {
    if (!window.confirm('Clear all books from your reading history?')) return;
    setClearing(true);
    try { await userLibraryService.clearHistory(); setHistory([]); notify('Your reading history has been cleared.'); }
    catch (requestError) { notify(apiMessage(requestError, 'Reading history could not be cleared.'), 'error'); }
    finally { setClearing(false); }
  };

  return <div className="dashboard-panel"><div className="history-heading"><div className="panel-title"><span className="eyebrow">YOUR READING LIFE</span><h2>Reading history<span className="heading-period">.</span></h2><p>Books you’ve opened, with your latest progress.</p></div>{history.length > 0 && <button className="button button-outline history-clear" onClick={clear} disabled={clearing}>{clearing ? 'Clearing…' : 'Clear history'} <FiTrash2 /></button>}</div>
    {error && <div className="inline-alert" role="alert">{error} <button className="alert-retry" onClick={() => setRefresh((value) => value + 1)}>Try again</button></div>}
    {loading ? <LoadingSpinner label="Loading your reading history…" /> : history.length ? <div className="history-list">{history.map((item) => <article className="history-row" key={item.id}><Link className="history-cover" to={`/books/${item.book._id}`}>{item.book.coverImage ? <img src={coverImageUrl(item.book.coverImage)} alt="" /> : <FiBookOpen />}</Link><div className="history-copy"><span className="eyebrow">LAST OPENED · {new Date(item.lastReadAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span><Link to={`/books/${item.book._id}`} className="history-title">{item.book.title}</Link><span className="history-author">{item.book.author}</span>{item.progress && <div className="history-progress"><span><FiClock /> Page {item.progress.lastPage} of {item.progress.totalPages}</span><strong>{item.progress.percentage}%</strong><i><b style={{ width: `${item.progress.percentage}%` }} /></i></div>}</div><button className="history-remove" onClick={() => removeOne(item.book._id)} aria-label={`Remove ${item.book.title} from history`}><FiTrash2 /></button></article>)}</div> : <div className="feature-unavailable feature-unavailable-short"><span className="feature-unavailable-icon"><FiClock /></span><h3>Your recent reads will find a home here.</h3><p>Open a book’s details page while signed in to add it to your history.</p><Link className="button button-outline" to="/books"><FiBookOpen /> Browse books</Link></div>}
  </div>;
}
