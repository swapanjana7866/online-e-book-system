import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiArrowUpRight, FiBookOpen, FiCalendar, FiDownload, FiFileText, FiGlobe, FiHash, FiHeart, FiLayers, FiUser } from 'react-icons/fi';
import { bookService, downloadBookPdf } from '../services/catalog.js';
import { adminService } from '../services/admin.js';
import BookCover from '../components/BookCover.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useFavourites } from '../context/FavouritesContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { userLibraryService } from '../services/user-library.js';
import { apiMessage } from '../services/api.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

export default function BookDetailsPage({ manage = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isFavourite, toggle, pendingIds, loading: favouritesLoading } = useFavourites();
  const notify = useToast();
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const getBook = manage ? adminService.getBook : bookService.get;
    getBook(id, { signal: controller.signal }).then((record) => {
      if (controller.signal.aborted) return;
      setBook(record);
      if (user && record.isPublished !== false) userLibraryService.trackBookOpen(record._id).catch((requestError) => notify(apiMessage(requestError, 'Reading history could not be updated.'), 'error'));
    }).catch((requestError) => { if (requestError.code !== 'ERR_CANCELED') setError(apiMessage(requestError, 'This book could not be found.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, manage, user, notify]);

  if (loading) return <div className="page-container detail-loading"><LoadingSpinner full label="Finding that book…" /></div>;
  if (error || !book) return <div className="page-container detail-error"><div className="eyebrow">A SMALL DETOUR</div><h1>We couldn’t find<br /><em>that book.</em></h1><p>{error || 'It may have moved from this shelf.'}</p><Link className="button button-dark" to="/books"><FiArrowLeft /> Back to the library</Link></div>;

  const categoryName = typeof book.category === 'object' ? book.category?.name : '';
  const favourite = isFavourite(book._id);
  const toggleFavourite = async () => { if (!user) { navigate('/login'); return; } try { await toggle(book._id); notify(favourite ? 'Removed from your favourites.' : 'Saved to your favourites.'); } catch (requestError) { notify(apiMessage(requestError, 'Favourite could not be updated.'), 'error'); } };
  const downloadPdf = async () => {
    if (!user) { navigate('/login'); return; }
    setDownloading(true);
    try {
      await downloadBookPdf(book);
    } catch (requestError) { notify(apiMessage(requestError, 'This PDF could not be downloaded.'), 'error'); }
    finally { setDownloading(false); }
  };
  const categoryId = typeof book.category === 'object' ? book.category?._id : book.category;
  const date = book.publicationYear ?? (book.publicationDate ? new Date(book.publicationDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : 'Not listed');

  return <div className={manage ? 'book-detail-page dashboard-panel' : 'page-container book-detail-page'}>
    <Link className="back-link" to={manage ? '/admin' : '/books'}><FiArrowLeft /> Back to the library</Link>
    <div className="book-detail-grid">
      <div className="detail-cover-wrap"><div className="detail-cover">
        <BookCover book={book} large />
        {categoryName && <span className="cover-category">{categoryName}</span>}
      </div><div className="cover-caption"><FiBookOpen /> A story waiting to be opened</div></div>
      <div className="book-detail-copy">
        <div className="detail-topline"><span className="eyebrow">A BOOK FROM THE COLLECTION</span>{categoryName && <Link className="detail-category" to={`/books?category=${categoryId}`}><FiLayers /> {categoryName}</Link>}</div>
        <h1>{book.title}</h1><p className="detail-author">by <span>{book.author}</span></p>
        <div className="detail-rule" />
        <p className="detail-description">{book.description}</p>
        <div className="detail-meta-grid">
          <div><FiUser /><span><small>AUTHOR</small>{book.author}</span></div>
          <div><FiHash /><span><small>BOOK NUMBER</small>{book.bookNumber || String(book._id).slice(-8).toUpperCase()}</span></div>
          <div><FiCalendar /><span><small>PUBLISHED</small>{date}</span></div>
          <div><FiHash /><span><small>ISBN</small>{book.isbn || 'Not listed'}</span></div>
          <div><FiGlobe /><span><small>LANGUAGE</small>{book.language || 'English'}</span></div>
          <div><FiFileText /><span><small>PUBLISHER</small>{book.publisher || 'Not listed'}</span></div>
          <div><FiBookOpen /><span><small>LENGTH</small>{book.totalPages ? `${book.totalPages} pages` : 'Not listed'}</span></div>
          <div><FiLayers /><span><small>AVAILABILITY</small>{book.availableQuantity > 0 ? `${book.availableQuantity} of ${book.totalQuantity} available` : 'Currently unavailable'}</span></div>
        </div>
        <div className="detail-actions">
          {book.isPublished !== false && <button className="button button-outline detail-favourite" type="button" onClick={toggleFavourite} disabled={favouritesLoading || pendingIds.has(book._id)}><FiHeart /> {favourite ? "Saved to favourites" : "Save to favourites"}</button>}
          {manage && <Link className="button button-outline" to={`/admin/books/${book._id}/edit`}>Edit book</Link>}
          {book.pdfFile?.available && <Link className="button button-dark" to={`/books/${book._id}/read`}>Read book <FiArrowUpRight /></Link>}
          {book.pdfFile?.available && book.pdfFile.downloadAllowed && <button className="button button-outline" type="button" onClick={downloadPdf} disabled={downloading}>{downloading ? 'Preparing…' : 'Download PDF'} <FiDownload /></button>}
          {!book.pdfFile?.available && <span className="detail-action-note">Digital reading is not available for this title.</span>}
        </div>
        {book.pdfFile?.available && !book.pdfFile.downloadAllowed && <div className="detail-download-note"><FiDownload /> The library has enabled reading for this PDF but not downloads.</div>}
      </div>
    </div>
    <div className="detail-more"><span className="eyebrow">KEEP WANDERING</span><Link to="/books">There’s more on the shelf <FiArrowUpRight /></Link></div>
  </div>;
}






