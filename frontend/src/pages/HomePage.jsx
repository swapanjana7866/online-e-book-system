import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiArrowDownRight, FiArrowRight, FiArrowUpRight, FiBookOpen, FiFeather, FiSearch } from 'react-icons/fi';
import { bookService, categoryService } from '../services/catalog.js';
import { apiMessage } from '../services/api.js';
import SearchBar from '../components/SearchBar.jsx';
import BookGrid from '../components/BookGrid.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const categoryNotes = ['A little wonder, a lot of heart.', 'Ideas that stay with you.', 'A world waiting between pages.', 'Stories for the in-between.'];

export default function HomePage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [books, setBooks] = useState([]);
  const [categories, setCategories] = useState([]);
  const [booksLoading, setBooksLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [booksError, setBooksError] = useState('');
  const [categoriesError, setCategoriesError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    bookService.list({ limit: 8, sort: 'newest' }, { signal })
      .then((result) => { if (!signal.aborted) setBooks(result.books); })
      .catch((error) => { if (!signal.aborted) setBooksError(apiMessage(error, 'Books could not be loaded.')); })
      .finally(() => { if (!signal.aborted) setBooksLoading(false); });
    categoryService.list({ signal })
      .then((result) => { if (!signal.aborted) setCategories(result); })
      .catch((error) => { if (!signal.aborted) setCategoriesError(apiMessage(error, 'Subjects could not be loaded.')); })
      .finally(() => { if (!signal.aborted) setCategoriesLoading(false); });
    return () => controller.abort();
  }, []);

  const searchBooks = (submitted) => navigate(`/books${submitted?.trim() ? `?search=${encodeURIComponent(submitted.trim())}` : ''}`);
  const latestBooks = books.slice(0, 4);
  const moreBooks = books.slice(4, 8);

  return <>
    <section className="hero-section">
      <div className="hero-backdrop" aria-hidden="true"><span className="hero-sun" /><span className="hero-arc hero-arc-one" /><span className="hero-arc hero-arc-two" /><span className="hero-leaf hero-leaf-one"><FiFeather /></span><span className="hero-leaf hero-leaf-two"><FiFeather /></span></div>
      <div className="hero-content page-container">
        <div className="hero-copy"><span className="eyebrow"><span className="eyebrow-dot" /> YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>Find a little<br />room to <em>read.</em></h1>
          <p className="hero-description">A thoughtfully gathered library for the curious, the daydreamers, and everyone in between.</p>
          <SearchBar value={search} onChange={setSearch} onSubmit={searchBooks} large />
          <div className="hero-meta"><span><FiBookOpen /> Stories worth staying up for</span><span className="meta-divider" /><span>Browse at your own pace</span></div>
        </div>
        <div className="hero-art" aria-label="Illustration of a quiet reading nook">
          <div className="art-window"><div className="art-window-sun" /><div className="art-window-hill art-hill-back" /><div className="art-window-hill art-hill-front" /><span className="art-window-line" /></div>
          <div className="art-table" /><div className="art-stack art-stack-one" /><div className="art-stack art-stack-two" /><div className="art-open-book"><span /><span /></div>
          <div className="art-caption"><span className="caption-mark">“</span><span>A whole world,<br />one page at a time.</span></div>
        </div>
      </div>
      <div className="hero-bottom page-container"><span>SCROLL TO EXPLORE</span><span className="hero-bottom-line" /><span>01 — 04</span></div>
    </section>

    <section className="section-block page-container" id="featured">
      <div className="section-heading"><div><h2>Latest additions<span className="heading-period">.</span></h2></div><Link className="text-link" to="/books">See the whole library <FiArrowUpRight /></Link></div>
      {booksLoading ? <LoadingSpinner label="Loading the latest books…" /> : booksError ? <div className="inline-alert" role="alert">{booksError}</div> : <BookGrid books={latestBooks} emptyTitle="The shelves are waiting" emptyText="New books will appear here as the library grows." />}
    </section>

    <section className="category-band" id="categories"><div className="page-container">
      <div className="section-heading section-heading-light"><div><span className="eyebrow">FOLLOW YOUR CURIOSITY</span><h2>Browse by subject<span className="heading-period">.</span></h2></div><Link className="text-link text-link-light" to="/books">All books <FiArrowUpRight /></Link></div>
      {categoriesLoading ? <div className="category-skeleton" role="status" aria-label="Loading subjects"><span /><span /><span /><span /></div> : categoriesError ? <div className="category-empty" role="alert">{categoriesError}</div> : categories.length ? <div className="home-category-grid">{categories.slice(0, 4).map((category, index) => <Link className="home-category-card" key={category._id} to={`/books?category=${category._id}`}>
        <span className={`category-number category-number-${index + 1}`}>0{index + 1}</span><span className="category-card-icon">{index === 0 ? <FiFeather /> : index === 1 ? <FiFeather /> : index === 2 ? <FiBookOpen /> : <FiSearch />}</span>
        <span className="category-card-name">{category.name}</span><span className="category-card-note">{category.description || categoryNotes[index % categoryNotes.length]}</span><FiArrowUpRight className="category-arrow" />
      </Link>)}</div> : <div className="category-empty">Collections are taking shape. Browse every book in the meantime.</div>}
    </div></section>

    {moreBooks.length > 0 && <section className="section-block page-container latest-section">
      <div className="section-heading"><h2>More from the library<span className="heading-period">.</span></h2></div>
      <BookGrid books={moreBooks} />
      <div className="center-action"><Link className="button button-outline" to="/books">Explore the library <FiArrowRight /></Link></div>
    </section>}

    <section className="quote-section"><div className="page-container quote-inner"><span className="quote-symbol">“</span><blockquote>Reading gives us someplace to go<br />when we have to stay where we are.</blockquote><span className="quote-attribution">— MASON COOLEY</span></div><div className="quote-decoration" aria-hidden="true"><span /><span /><span /></div></section>
    <section className="home-cta page-container"><div><span className="eyebrow">MAKE THIS YOUR CORNER</span><h2>A library that<br /><em>goes with you.</em></h2></div><div className="home-cta-copy"><p>Create your free account to keep your reading life in one place.</p><Link className="button button-dark" to="/register">Join the library <FiArrowUpRight /></Link></div><FiArrowDownRight className="home-cta-arrow" aria-hidden="true" /></section>
  </>;
}

