import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Document, Page, pdfjs } from 'react-pdf';
import { FiArrowLeft, FiChevronLeft, FiChevronRight, FiMaximize, FiMinus, FiPlus, FiZoomIn } from 'react-icons/fi';
import { bookService } from '../services/catalog.js';
import { adminService } from '../services/admin.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isLibrarianSession } from '../services/auth.js';
import { userLibraryService } from '../services/user-library.js';
import { apiMessage } from '../services/api.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

export default function PdfReaderPage() {
  const { id } = useParams();
  return <BookReader key={id} id={id} />;
}

function BookReader({ id }) {
  const notify = useToast();
  const { user } = useAuth();
  const staff = isLibrarianSession(user);
  const detailsPath = `/${staff ? 'admin/books' : 'books'}/${id}`;
  const [book, setBook] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loadingBook, setLoadingBook] = useState(true);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [containerWidth, setContainerWidth] = useState(800);
  const [documentLoading, setDocumentLoading] = useState(true);
  const [documentError, setDocumentError] = useState('');
  const [saveState, setSaveState] = useState('');
  const readerRef = useRef(null);
  const timerRef = useRef(null);
  const pendingProgress = useRef(null);
  const saveQueue = useRef(Promise.resolve());
  const mounted = useRef(false);
  const token = localStorage.getItem('ebook-token');
  const source = useMemo(() => ({ url: bookService.pdfUrl(id), httpHeaders: { Authorization: `Bearer ${token}` } }), [id, token]);

  useEffect(() => {
    let active = true;
    setLoadingBook(true); setLoadError(''); setBook(null); setPageCount(0); setPageNumber(1); setDocumentLoading(true); setDocumentError(''); setSaveState('');
    const controller = new AbortController();
    const getBook = staff ? adminService.getBook : bookService.get;
    Promise.all([getBook(id, { signal: controller.signal }), userLibraryService.getProgress(id).catch((error) => {
      if (error.response?.status === 404) return null;
      throw error;
    })]).then(([record, progress]) => {
      if (!record.pdfFile?.available) throw new Error('This book does not have an available PDF.');
      if (active) { setBook(record); setPageNumber(progress?.lastPage || 1); }
    }).catch((error) => { if (active) setLoadError(apiMessage(error, 'This book could not be opened.')); })
      .finally(() => { if (active) setLoadingBook(false); });
    return () => { active = false; controller.abort(); };
  }, [id, staff]);

  useEffect(() => {
    const element = readerRef.current;
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => setContainerWidth(Math.max(1, Math.floor(entry.contentRect.width - 32))));
    observer.observe(element);
    return () => observer.disconnect();
  }, [book]);

  const flushProgress = useCallback(() => {
    clearTimeout(timerRef.current);
    const progress = pendingProgress.current;
    if (!progress) return;
    pendingProgress.current = null;
    if (mounted.current) setSaveState('saving');
    saveQueue.current = saveQueue.current.then(async () => {
      try {
        await userLibraryService.saveProgress(progress);
        if (mounted.current && !pendingProgress.current) setSaveState('saved');
      } catch (error) {
        if (!mounted.current) return;
        setSaveState('error');
        notify(apiMessage(error, 'Reading progress could not be saved.'), 'error');
      }
    });
  }, [notify]);

  const saveProgress = useCallback((nextPage) => {
    if (!pageCount || book?.isPublished === false) return;
    pendingProgress.current = { bookId: id, lastPage: nextPage, totalPages: pageCount };
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flushProgress, 800);
  }, [id, pageCount, book?.isPublished, flushProgress]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flushProgress();
    };
  }, [flushProgress]);

  const changePage = (nextPage) => {
    setPageInput(null);
    const page = Math.min(pageCount || 1, Math.max(1, Math.trunc(Number(nextPage) || 1)));
    if (page === pageNumber) return;
    setPageNumber(page); saveProgress(page);
  };
  const commitPageInput = (event) => {
    event.preventDefault();
    const value = event.currentTarget.elements.namedItem('page').value;
    if (value) changePage(value);
    else setPageInput(null);
  };
  const onDocumentLoad = ({ numPages }) => {
    setPageCount(numPages); setDocumentLoading(false); setDocumentError('');
    setPageNumber((current) => Math.min(numPages, Math.max(1, current)));
    if (book.isPublished !== false) userLibraryService.trackBookOpen(id).catch((error) => notify(apiMessage(error, 'Reading history could not be updated.'), 'error'));
  };
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await readerRef.current?.requestFullscreen();
      else await document.exitFullscreen();
    } catch { notify('Full-screen mode is not available in this browser.', 'error'); }
  };

  useEffect(() => {
    const handleKey = (event) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === 'ArrowLeft') { event.preventDefault(); changePage(pageNumber - 1); }
      if (event.key === 'ArrowRight') { event.preventDefault(); changePage(pageNumber + 1); }
      if (event.key === '+' || event.key === '=') { setFitWidth(false); setScale((value) => Math.min(2.5, value + 0.15)); }
      if (event.key === '-') { setFitWidth(false); setScale((value) => Math.max(0.5, value - 0.15)); }
      if (event.key.toLowerCase() === 'f') toggleFullscreen();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [pageNumber, pageCount]);

  if (loadingBook) return <div className="reader-loading"><LoadingSpinner full label="Opening your book…" /></div>;
  if (loadError || !book) return <div className="reader-error"><span className="eyebrow">READER UNAVAILABLE</span><h1>We couldn’t open this book.</h1><p>{loadError}</p><Link className="button button-dark" to={detailsPath}><FiArrowLeft /> Back to book details</Link></div>;

  return <section className="pdf-reader" ref={readerRef} aria-label={`PDF reader for ${book.title}`}>
    <header className="reader-toolbar"><div className="reader-book-label"><Link to={detailsPath} aria-label="Back to book details"><FiArrowLeft /></Link><div><span className="eyebrow">LEAF & LETTER READER</span><strong>{book.title}</strong></div></div>
      <div className="reader-controls"><button type="button" onClick={() => changePage(pageNumber - 1)} disabled={pageNumber <= 1} aria-label="Previous page"><FiChevronLeft /></button><form className="reader-page-indicator" onSubmit={commitPageInput} noValidate><input name="page" aria-label="Current page" type="number" min="1" max={pageCount || 1} value={pageInput ?? pageNumber} disabled={!pageCount} onChange={(event) => setPageInput(event.target.value)} /> <span>of {pageCount || '—'}</span></form><button type="button" onClick={() => changePage(pageNumber + 1)} disabled={!pageCount || pageNumber >= pageCount} aria-label="Next page"><FiChevronRight /></button><span className="reader-control-divider" /><button type="button" onClick={() => { setFitWidth(false); setScale((value) => Math.max(0.5, value - 0.15)); }} aria-label="Zoom out"><FiMinus /></button><span className="reader-zoom-value">{Math.round(scale * 100)}%</span><button type="button" onClick={() => { setFitWidth(false); setScale((value) => Math.min(2.5, value + 0.15)); }} aria-label="Zoom in"><FiPlus /></button><button type="button" className={fitWidth ? 'is-selected' : ''} onClick={() => setFitWidth((value) => !value)} aria-label="Fit to width"><FiZoomIn /></button><button type="button" onClick={toggleFullscreen} aria-label="Toggle full screen"><FiMaximize /></button></div>
    </header>
    <div className="reader-status" aria-live="polite">{documentLoading ? 'Loading the PDF…' : documentError ? <span role="alert">{documentError}</span> : saveState === 'saving' ? 'Saving reading position…' : saveState === 'error' ? 'Progress could not be saved' : saveState === 'saved' ? 'Reading position saved' : 'Use ← → to turn pages · + / − to zoom · F for full screen'}</div>
    <div className="reader-page-area"><Document file={source} loading={<LoadingSpinner label="Loading PDF pages…" />} error={<div className="reader-inline-error" role="alert">The PDF could not be loaded. Check your connection or sign-in and try again.</div>} onLoadSuccess={onDocumentLoad} onLoadError={(error) => { setDocumentLoading(false); setDocumentError(apiMessage(error, 'The PDF could not be rendered.')); }} onSourceError={() => { setDocumentLoading(false); setDocumentError('PDF access was denied or the file is unavailable.'); }}><Page pageNumber={pageNumber} width={fitWidth ? containerWidth : undefined} scale={fitWidth ? 1 : scale} renderTextLayer renderAnnotationLayer /></Document></div>
  </section>;
}
