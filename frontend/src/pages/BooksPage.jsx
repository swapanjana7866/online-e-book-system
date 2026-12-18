import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiPlus, FiSliders } from 'react-icons/fi';
import { adminService } from '../services/admin.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isLibrarianSession } from '../services/auth.js';
import { useToast } from '../context/ToastContext.jsx';
import { bookService, categoryService } from '../services/catalog.js';
import { apiMessage } from '../services/api.js';
import SearchBar from '../components/SearchBar.jsx';
import CategoryFilter from '../components/CategoryFilter.jsx';
import Pagination from '../components/Pagination.jsx';
import BookGrid from '../components/BookGrid.jsx';

export default function BooksPage({ dashboard = false, manage = false }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const search = params.get('search') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'newest';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [searchText, setSearchText] = useState(search);
  const [categories, setCategories] = useState([]);
  const [result, setResult] = useState({ books: [], pagination: { page: 1, pages: 0, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [pendingBook, setPendingBook] = useState(null);
  const notify = useToast();

  useEffect(() => setSearchText(search), [search]);
  useEffect(() => {
    const controller = new AbortController();
    const loadCategories = () => {
      categoryService.list({ signal: controller.signal }).then((items) => {
        if (controller.signal.aborted) return;
        setCategories(items);
        setCategoryError('');
      }).catch((requestError) => {
        if (!controller.signal.aborted) setCategoryError(apiMessage(requestError, 'Categories could not be loaded.'));
      });
    };
    loadCategories();
    window.addEventListener('focus', loadCategories);
    const timer = dashboard ? window.setInterval(() => {
      if (!document.hidden) loadCategories();
    }, 30000) : null;
    return () => {
      controller.abort();
      window.removeEventListener('focus', loadCategories);
      window.clearInterval(timer);
    };
  }, [dashboard, refresh]);
  useEffect(() => {
    let controller;
    const loadBooks = () => {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      const listBooks = manage ? adminService.listBooks : bookService.list;
      listBooks({ search, category: category || undefined, page, limit: 12, sort }, { signal })
        .then((data) => {
          if (signal.aborted) return;
          if (page > Math.max(1, data.pagination.pages)) {
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('page');
              return next;
            }, { replace: true });
            return;
          }
          setResult(data);
          setError('');
        })
        .catch((requestError) => { if (!signal.aborted) setError(apiMessage(requestError, 'Books could not be loaded.')); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    };
    setLoading(true);
    setError('');
    loadBooks();
    window.addEventListener('focus', loadBooks);
    const timer = dashboard ? window.setInterval(() => {
      if (!document.hidden) loadBooks();
    }, 30000) : null;
    return () => {
      controller?.abort();
      window.removeEventListener('focus', loadBooks);
      window.clearInterval(timer);
    };
  }, [dashboard, manage, search, category, page, sort, refresh, setParams]);

  const update = (next) => setParams((current) => {
    Object.entries(next).forEach(([key, value]) => value ? current.set(key, value) : current.delete(key));
    if (!Object.hasOwn(next, 'page')) current.delete('page');
    return current;
  });

  const submitSearch = (value = searchText) => update({ search: value?.trim() || '', page: '' });
  const clearFilters = () => { setSearchText(''); setParams({}); };
  const changeBook = async (book, remove = false) => {
    if (pendingBook) return;
    if (remove && !window.confirm(`Delete “${book.title}” and its stored files?`)) return;
    const publish = book.isPublished === false;
    if (!remove && publish && !window.confirm(`Publish “${book.title}”? Confirm that the library has permission to share it with readers.`)) return;
    setPendingBook(book._id);
    try {
      if (remove) {
        await bookService.remove(book._id);
        setResult((current) => ({ ...current, books: current.books.filter((item) => item._id !== book._id) }));
      } else {
        await bookService.update(book._id, publish ? { isPublished: true, distributionAuthorized: true } : { isPublished: false });
      }
      notify(remove ? 'Book deleted.' : publish ? 'Book published.' : 'Book unpublished.');
      setRefresh((value) => value + 1);
    } catch (requestError) {
      notify(apiMessage(requestError, 'The book could not be updated.'), 'error');
    } finally {
      setPendingBook(null);
    }
  };

  return <div className={dashboard ? 'dashboard-panel dashboard-catalog' : 'page-container library-page'}>
    {dashboard ? <div className="catalog-heading">
      <div className="catalog-heading-row">
        <h1>{manage ? 'Manage Books' : 'Browse Books'}<span className="heading-period">.</span></h1>
        {!manage && isLibrarianSession(user) && <Link className="button button-dark" to="/admin/books/new"><FiPlus /> Add Book</Link>}
      </div>
      {manage && <section className="catalog-management" aria-label="Manage books">
        <div>{result.publishedTotal !== undefined && <p>{result.publishedTotal} available to readers</p>}
          <div className="catalog-tools"><Link to="/admin/categories">Categories</Link><Link to="/admin/users">Accounts</Link><Link to="/admin/analytics">Analytics</Link></div>
        </div>
        <Link className="button button-dark" to="/admin/books/new"><FiPlus /> Add Book</Link>
      </section>}
    </div> : <>
      <div className="page-kicker"><span className="eyebrow">THE LEAF & LETTER COLLECTION</span><span className="kicker-line" /></div>
      <div className="library-title-row"><div><h1>Find your next<br /><em>good read.</em></h1><p className="page-intro">Take your time. The right book has a way of finding you.</p></div><div className="library-counter"><span>{result.pagination.total.toString().padStart(2, '0')}</span><small>{search || category ? 'matching books' : 'books in the library'}</small></div></div>
    </>}
    <div className="library-tools"><SearchBar value={searchText} onChange={setSearchText} onSubmit={submitSearch} /><div className="library-filters"><span className="filter-caption"><FiSliders /> Refine</span><CategoryFilter categories={categories} value={category} onChange={(value) => update({ category: value })} /><label className="filter-select-wrap"><span className="sr-only">Sort books</span><select className="filter-select" value={sort} onChange={(event) => update({ sort: event.target.value })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label></div></div>
    {(search || category) && <div className="active-filters"><span>Showing {search ? `results for “${search}”` : categories.find((item) => item._id === category)?.name || 'selected collection'}</span><button onClick={clearFilters}>Clear filters ×</button></div>}
    {(error || categoryError) && <div className="inline-alert" role="alert">{error || categoryError} <button className="alert-retry" onClick={() => setRefresh((value) => value + 1)}>Try again</button></div>}
    {loading ? <div role="status" aria-label="Loading books" className="book-grid book-grid-skeleton">{[1, 2, 3, 4].map((item) => <div key={item} aria-hidden="true"><span /><i /><i /></div>)}</div> : !error && <>
      <div className="library-results-label"><span>{search || category ? 'YOUR MATCHES' : 'ALL THE GOOD READS'}</span><span>{result.pagination.total} {result.pagination.total === 1 ? 'book' : 'books'}</span></div>
      <BookGrid books={result.books} showActions management={manage ? { changeBook, pendingBook } : null} emptyTitle={search || category ? 'No books found this time' : 'The shelves are ready'} emptyText={search || category ? 'Try a different book number, title, author, ISBN or collection.' : 'Books added to the library will appear here.'} />
      <Pagination page={result.pagination.page} pages={result.pagination.pages} onChange={(nextPage) => update({ page: String(nextPage) })} />
    </>}
  </div>;
}


