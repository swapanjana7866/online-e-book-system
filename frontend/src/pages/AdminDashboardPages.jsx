import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBarChart2, FiBookOpen, FiDownload, FiLayers, FiPlus, FiUsers } from 'react-icons/fi';
import { adminService } from '../services/admin.js';
import { apiMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export function LibrarianDashboardPage() {
  const { user } = useAuth();
  const notify = useToast();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    adminService.getOverview()
      .then((value) => { if (active) setOverview(value); })
      .catch((requestError) => { if (active) setError(apiMessage(requestError, 'The librarian overview could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const exportCatalog = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const first = await adminService.listBooks({ page: 1, limit: 100, sort: 'oldest' });
      const books = [...first.books];
      for (let page = 2; page <= first.pagination.pages; page += 1) {
        const next = await adminService.listBooks({ page, limit: 100, sort: 'oldest' });
        books.push(...next.books);
      }
      const headings = ['Book number', 'Title', 'Author', 'Category', 'ISBN', 'Publication year', 'Publisher', 'Language', 'Pages', 'Status', 'PDF available', 'Download allowed'];
      const rows = books.map((book) => [book.bookNumber, book.title, book.author, book.category?.name, book.isbn, book.publicationYear || book.publicationDate?.slice(0, 4), book.publisher, book.language, book.totalPages, book.isPublished === false ? 'Draft' : 'Published', book.pdfFile?.available ? 'Yes' : 'No', book.pdfFile?.downloadAllowed ? 'Yes' : 'No']);
      const csv = `\uFEFF${[headings, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `fiction-library-catalog-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(`${books.length} books exported for Excel.`);
    } catch (requestError) {
      notify(apiMessage(requestError, 'The catalog could not be exported.'), 'error');
    } finally {
      setExporting(false);
    }
  };

  return <div className="admin-panel librarian-home">
    <div className="admin-panel-heading"><div><span className="eyebrow">FICTION LIBRARY · LIBRARIAN</span><h2>Welcome, {user?.fullName?.split(/\s+/)[0] || 'Librarian'}<span className="heading-period">.</span></h2><p>Add books, organize the catalog, and keep the collection ready for readers.</p></div><Link className="button button-dark" to="/admin/books/new"><FiPlus /> Add new book</Link></div>
    {error && <div className="inline-alert" role="alert">{error}</div>}
    {loading ? <LoadingSpinner label="Opening the librarian section…" /> : overview && <>
      <div className="librarian-stat-grid">
        <article><FiBookOpen /><span>Books</span><strong>{overview.stats.totalBooks}</strong><small>{overview.publishedTotal || overview.stats.totalBooks} in the collection</small></article>
        <article><FiLayers /><span>Categories</span><strong>{overview.stats.totalCategories}</strong><small>organized shelves</small></article>
        <article><FiUsers /><span>Readers</span><strong>{overview.stats.totalUsers}</strong><small>registered accounts</small></article>
      </div>
      <div className="librarian-action-grid">
        <Link to="/admin/books/new"><FiPlus /><div><h3>Add a new book</h3><p>Create a draft or publish a PDF title.</p></div></Link>
        <Link to="/admin/books"><FiBookOpen /><div><h3>Manage books</h3><p>Edit details, covers, files, and publication status.</p></div></Link>
        <button type="button" onClick={exportCatalog} disabled={exporting}><FiDownload /><div><h3>{exporting ? 'Preparing export…' : 'Export for Excel'}</h3><p>Download the complete catalog as an Excel-compatible CSV.</p></div></button>
        <Link to="/admin/analytics"><FiBarChart2 /><div><h3>Reports</h3><p>Review library growth and reading activity.</p></div></Link>
      </div>
    </>}
    <section className="librarian-future"><span className="eyebrow">FUTURE SECTION</span><h3>What’s next for Fiction Library</h3><div><article><strong>Reading lists</strong><p>Librarian-made collections for genres, themes, and events.</p></article><article><strong>Book requests</strong><p>A simple way for readers to suggest the next title.</p></article><article><strong>Due-date reminders</strong><p>Optional notifications for future lending features.</p></article></div></section>
  </div>;
}

function HorizontalBars({ rows, valueLabel = 'records' }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  return rows.length ? <div className="report-bars">{rows.map((row) => <div className="report-bar-row" key={row.book?._id || row.categoryId || row.name}><div className="report-bar-label"><span>{row.book?.title || row.name}</span><strong>{row.count} {valueLabel}</strong></div><div className="report-bar-track"><i style={{ width: `${Math.max(2, row.count / max * 100)}%` }} /></div></div>)}</div> : <p className="admin-empty-note">No report data yet.</p>;
}

function MonthlyChart({ analytics }) {
  const series = [
    { key: 'registrations', label: 'Users', color: '#6f8771' },
    { key: 'booksAdded', label: 'Books', color: '#bd8168' },
    { key: 'readingActivity', label: 'Reading activity', color: '#b9aa79' },
  ];
  const max = Math.max(1, ...series.flatMap(({ key }) => analytics[key].map((item) => item.count)));
  const width = 760; const height = 250; const left = 30; const top = 12; const bottom = 36;
  const plotHeight = height - top - bottom; const groupWidth = (width - left) / analytics.months.length;
  const barWidth = Math.max(3, Math.min(14, groupWidth * 0.18));
  return <div className="monthly-chart-wrap"><div className="chart-legend">{series.map((item) => <span key={item.key}><i style={{ backgroundColor: item.color }} />{item.label}</span>)}</div><svg className="monthly-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly user registrations, book additions and reading activity">
    {[0, 0.5, 1].map((ratio) => <g key={ratio}><line x1={left} y1={top + plotHeight * ratio} x2={width} y2={top + plotHeight * ratio} stroke="#e8e5dc" /><text x="0" y={top + plotHeight * ratio + 4} className="chart-axis-label">{Math.round(max * (1 - ratio))}</text></g>)}
    {analytics.months.map((month, index) => <g key={month.key}>{series.map((item, seriesIndex) => {
      const value = analytics[item.key][index]?.count || 0;
      const barHeight = value / max * plotHeight;
      const x = left + index * groupWidth + groupWidth / 2 + (seriesIndex - 1) * (barWidth + 2) - barWidth / 2;
      return <rect key={item.key} x={x} y={top + plotHeight - barHeight} width={barWidth} height={Math.max(value ? 2 : 0, barHeight)} rx="2" fill={item.color}><title>{month.label}: {item.label} {value}</title></rect>;
    })}<text x={left + index * groupWidth + groupWidth / 2} y={height - 10} textAnchor="middle" className="chart-axis-label">{month.label.split(' ')[0]}</text></g>)}
  </svg></div>;
}

export function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; adminService.getAnalytics().then((value) => { if (active) setAnalytics(value); }).catch((requestError) => { if (active) setError(apiMessage(requestError, 'Analytics could not be loaded.')); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  return <div className="admin-panel"><div className="admin-panel-heading"><div><span className="eyebrow">REAL LIBRARY ACTIVITY</span><h2>Analytics & reports<span className="heading-period">.</span></h2><p>Monthly trends and leading titles, calculated from MongoDB records.</p></div></div>{error && <div className="inline-alert" role="alert">{error}</div>}{loading ? <LoadingSpinner label="Building library reports…" /> : analytics && <>
    <section className="report-panel report-panel-wide"><div className="report-title"><span className="eyebrow">LAST 12 MONTHS</span><h3>Library growth & reading</h3></div><MonthlyChart analytics={analytics} /></section>
    <div className="report-grid"><section className="report-panel"><div className="report-title"><span className="eyebrow">MOST SAVED</span><h3>Popular books</h3></div><HorizontalBars rows={analytics.popularBooks} valueLabel="favourites" /></section><section className="report-panel"><div className="report-title"><span className="eyebrow">MOST OPENED</span><h3>Most read books</h3></div><HorizontalBars rows={analytics.mostReadBooks} valueLabel="readers" /></section><section className="report-panel report-panel-wide"><div className="report-title"><span className="eyebrow">WHERE BOOKS LIVE</span><h3>Category distribution</h3></div><HorizontalBars rows={analytics.categoryDistribution} valueLabel="books" /></section></div>
  </>}</div>;
}
