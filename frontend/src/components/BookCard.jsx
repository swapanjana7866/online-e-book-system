import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowUpRight, FiDownload, FiHeart } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { useFavourites } from '../context/FavouritesContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { apiMessage } from '../services/api.js';
import { downloadBookPdf } from '../services/catalog.js';
import BookCover from './BookCover.jsx';

export default function BookCard({ book, compact = false, showActions = false, management }) {
  const [downloading, setDownloading] = useState(false);
  const { user } = useAuth();
  const { isFavourite, toggle, pendingIds, loading: favouritesLoading } = useFavourites();
  const notify = useToast();
  const navigate = useNavigate();
  const categoryName = typeof book.category === 'object' ? book.category?.name : '';
  const detailsPath = `/${management ? 'admin/books' : 'books'}/${book._id}`;
  const readPath = `/books/${book._id}/read`;
  const draft = book.isPublished === false;
  const favourite = isFavourite(book._id);
  const toggleFavourite = async () => {
    if (!user) { navigate('/login'); return; }
    try {
      await toggle(book._id);
      notify(favourite ? 'Removed from your favourites.' : 'Saved to your favourites.');
    } catch (error) {
      notify(apiMessage(error, 'Favourite could not be updated.'), 'error');
    }
  };
  const download = async () => {
    if (!user) { navigate('/login', { state: { from: { pathname: detailsPath } } }); return; }
    setDownloading(true);
    try { await downloadBookPdf(book); }
    catch (error) { notify(apiMessage(error, 'This PDF could not be downloaded.'), 'error'); }
    finally { setDownloading(false); }
  };

  return <article className={`book-card${compact ? ' book-card-compact' : ''}`}>
    <div className="book-card-cover-wrap">
      <Link className="book-cover-link" to={detailsPath} aria-label={`View ${book.title}`}>
        <div className="book-cover">
          <BookCover book={book} />
          {categoryName && <span className="cover-category">{categoryName}</span>}
        </div>
      </Link>
      {!draft && <button className={`favourite-toggle${favourite ? ' is-favourite' : ''}`} type="button" onClick={toggleFavourite} aria-label={favourite ? `Remove ${book.title} from favourites` : `Add ${book.title} to favourites`} aria-pressed={favourite} disabled={favouritesLoading || pendingIds.has(book._id)}><FiHeart /></button>}
    </div>
    <div className="book-card-copy">
      {categoryName && <span className="book-card-category">{categoryName}</span>}
      <Link className="book-card-title" to={detailsPath}>{book.title}</Link>
      <p className="book-card-author">{book.author}</p>
      {showActions && book.description && <p className="book-card-description">{book.description}</p>}
      <small className="book-card-number">Book No. {book.bookNumber || String(book._id).slice(-8).toUpperCase()}</small>
      {showActions ? <div className="book-card-actions">
        <Link className="button button-outline" to={detailsPath}>View details</Link>
        {book.pdfFile?.available && <Link className="button button-dark" to={readPath}>Read book</Link>}
        {book.pdfFile?.available && book.pdfFile.downloadAllowed && <button className="button button-outline" type="button" onClick={download} disabled={downloading}><FiDownload /> {downloading ? 'Preparing…' : 'Download PDF'}</button>}
      </div> : !compact && <div className="book-card-bottom"><span>{book.language || 'English'}</span><Link to={detailsPath} aria-label={`Details for ${book.title}`}><FiArrowUpRight /></Link></div>}
      {management && <div className="book-card-management">
        <Link to={`${detailsPath}/edit`}>Edit book</Link>
        <button type="button" disabled={Boolean(management.pendingBook)} onClick={() => management.changeBook(book)}>{draft ? 'Publish' : 'Unpublish'}</button>
        <button type="button" className="book-delete-action" disabled={Boolean(management.pendingBook)} onClick={() => management.changeBook(book, true)}>Delete book</button>
      </div>}
    </div>
  </article>;
}

