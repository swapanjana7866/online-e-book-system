import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft, FiArrowRight, FiBookOpen, FiInfo } from 'react-icons/fi';
import { bookService, categoryService } from '../services/catalog.js';
import { adminService } from '../services/admin.js';
import { apiMessage } from '../services/api.js';
import { useToast } from '../context/ToastContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const emptyForm = { bookNumber: '', isPublished: false, distributionAuthorized: false, title: '', author: '', description: '', isbn: '', category: '', coverImage: '', coverFile: null, publicationYear: '', publicationDate: '', language: 'English', publisher: '', totalPages: '', totalQuantity: '1', availableQuantity: '1', pdfFile: null, downloadAllowed: false, savedDownloadAllowed: false, existingPdf: false, existingCover: false };
const pdfLimitMb = Number(import.meta.env.VITE_PDF_MAX_SIZE_MB) || 50;

export function AdminBookFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const notify = useToast();
  const [form, setForm] = useState(emptyForm);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoryError, setCategoryError] = useState('');
  const [categoryRetry, setCategoryRetry] = useState(0);
  const [loading, setLoading] = useState(editing);
  const [submitting, setSubmitting] = useState(false);
  const [createdBookId, setCreatedBookId] = useState(null);
  const [error, setError] = useState('');
  const [fileErrors, setFileErrors] = useState({});
  const [upload, setUpload] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [selectedCoverPreview, setSelectedCoverPreview] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setCategoriesLoading(true);
    setCategoryError('');
    categoryService.list({ signal: controller.signal })
      .then((categoryList) => { if (!controller.signal.aborted) setCategories(categoryList); })
      .catch((requestError) => { if (!controller.signal.aborted && requestError.code !== 'ERR_CANCELED') setCategoryError(apiMessage(requestError, 'Categories could not be loaded.')); })
      .finally(() => { if (!controller.signal.aborted) setCategoriesLoading(false); });
    return () => controller.abort();
  }, [categoryRetry]);

  useEffect(() => {
    if (!editing) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setCoverPreview('');
    adminService.getBook(id, { signal: controller.signal }).then((book) => {
      if (!book || controller.signal.aborted) return;
      const date = book.publicationDate?.slice(0, 10) || '';
      setForm({
        ...emptyForm,
        bookNumber: book.bookNumber || '', isPublished: book.isPublished !== false,
        distributionAuthorized: book.distributionAuthorized === true,
        title: book.title || '', author: book.author || '', description: book.description || '', isbn: book.isbn || '',
        category: book.category?._id || book.category || '',
        coverImage: book.coverImage || '',
        publicationYear: book.publicationYear || date.slice(0, 4),
        publicationDate: book.publicationYear ? '' : date,
        language: book.language || 'English', publisher: book.publisher || '', totalPages: book.totalPages || '', totalQuantity: String(book.totalQuantity ?? 1), availableQuantity: String(book.availableQuantity ?? 1),
        existingPdf: Boolean(book.pdfFile?.available), downloadAllowed: Boolean(book.pdfFile?.downloadAllowed), savedDownloadAllowed: Boolean(book.pdfFile?.downloadAllowed),
        existingCover: Boolean(book.coverImage),
      });
      if (book.coverImage?.startsWith('/api/')) {
        adminService.getBookCover(id, { signal: controller.signal }).then((blob) => {
          if (!controller.signal.aborted) setCoverPreview(URL.createObjectURL(blob));
        }).catch(() => {});
      } else if (book.coverImage) setCoverPreview(book.coverImage);
    }).catch((requestError) => { if (!controller.signal.aborted && requestError.code !== 'ERR_CANCELED') setError(apiMessage(requestError)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [editing, id]);

  useEffect(() => () => { if (coverPreview.startsWith('blob:')) URL.revokeObjectURL(coverPreview); }, [coverPreview]);
  useEffect(() => {
    if (!form.coverFile) {
      setSelectedCoverPreview('');
      return;
    }
    const preview = URL.createObjectURL(form.coverFile);
    setSelectedCoverPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [form.coverFile]);

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const chooseFile = (field, validate, message) => (event) => {
    const file = event.target.files?.[0] || null;
    const invalid = file && (!file.size || !validate(file));
    setFileErrors((current) => ({ ...current, [field]: invalid ? message : '' }));
    setForm((current) => ({ ...current, [field]: invalid ? null : file }));
    if (invalid) event.target.value = '';
  };
  const reportUpload = (label) => {
    setUpload({ label, percent: null });
    return ({ loaded, total }) => {
      setUpload({ label, percent: total ? Math.min(100, Math.round(loaded / total * 100)) : null });
    };
  };
  const submit = async (event) => {
    event.preventDefault();
    if (submitting || Object.values(fileErrors).some(Boolean)) return;
    const fields = event.currentTarget.elements;
    const publish = editing ? form.isPublished : event.nativeEvent.submitter?.value !== 'draft';
    const hasFiles = Boolean(form.coverFile || form.pdfFile);
    // Distribution authorization is handled by the librarian workflow.
    setError('');
    setSubmitting(true);
    const bookId = id || createdBookId;
    const publishAfterUploads = !editing && publish;
    const bookNumber = form.bookNumber.trim();
    const payload = {
      ...(bookNumber ? { bookNumber } : {}),
      distributionAuthorized: true,
      isPublished: publish && !publishAfterUploads,
      title: form.title.trim(), author: form.author.trim(), description: form.description.trim(), isbn: form.isbn.trim(),
      category: form.category, language: form.language.trim() || 'English',
      publisher: form.publisher.trim(), totalPages: form.totalPages ? Number(form.totalPages) : null,
      totalQuantity: Number(form.totalQuantity), availableQuantity: Number(form.availableQuantity),
      ...(form.publicationDate ? { publicationDate: form.publicationDate } : { publicationYear: Number(form.publicationYear) }),
    };
    if (form.coverImage.trim().startsWith('https://')) payload.coverImage = form.coverImage.trim();
    let failureMessage = 'The book could not be saved';
    try {
      const savedBook = bookId ? await bookService.update(bookId, payload) : await bookService.create(payload);
      if (!bookId) {
        setCreatedBookId(savedBook._id);
        setForm((current) => ({ ...current, bookNumber: savedBook.bookNumber || '' }));
      }
      if (form.coverFile) {
        failureMessage = 'Book details were saved, but the cover upload failed';
        const coverImage = await adminService.uploadBookCover(savedBook._id, form.coverFile, reportUpload('Cover image'));
        fields.namedItem('cover').value = '';
        setCoverPreview(URL.createObjectURL(form.coverFile));
        setForm((current) => ({ ...current, coverFile: null, coverImage, existingCover: true }));
      }
      if (form.pdfFile) {
        failureMessage = 'Book details were saved, but the PDF upload failed';
        await bookService.uploadPdf(savedBook._id, form.pdfFile, form.downloadAllowed, reportUpload('E-book PDF'));
        fields.namedItem('pdf').value = '';
        setForm((current) => ({ ...current, pdfFile: null, existingPdf: true, savedDownloadAllowed: form.downloadAllowed }));
      } else if (form.existingPdf && form.downloadAllowed !== form.savedDownloadAllowed) {
        failureMessage = 'Book details were saved, but download permission could not be updated';
        await bookService.updatePdfPermissions(savedBook._id, form.downloadAllowed);
        setForm((current) => ({ ...current, savedDownloadAllowed: form.downloadAllowed }));
      }
      if (publishAfterUploads) {
        setUpload(null);
        failureMessage = 'The book was saved as a draft, but publication failed';
        await bookService.update(savedBook._id, { isPublished: true });
      }
      notify(editing ? 'Book details saved.' : publish ? 'Book published to the library.' : 'Book saved as a draft.');
      navigate('/admin/books');
    } catch (requestError) {
      const message = `${failureMessage}. ${apiMessage(requestError)}`;
      setError(message);
      notify(message, 'error');
    } finally {
      setUpload(null);
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Opening the book form…" />;
  return <div className="admin-panel admin-form-panel"><Link to="/admin/books" className="back-link"><FiArrowLeft /> Back to all books</Link><div className="panel-title"><span className="eyebrow">{editing ? 'UPDATE THE CATALOG' : 'GROW THE COLLECTION'}</span><h2>{editing ? 'Edit this book' : 'Add a new book'}<span className="heading-period">.</span></h2><p>Fill in the details that help readers find this title.</p></div>
    {error && <div className="form-alert" role="alert">{error}</div>}
    <form className="admin-form" onSubmit={submit}>
      <fieldset className="book-form-fields" disabled={submitting}>
      <div className="form-section-heading"><span>01</span><div><h3>The essentials</h3><p>Title, author, and the story behind the cover.</p></div></div>
      <div className="admin-form-grid"><label className="form-field"><span>Book number (optional)</span><input value={form.bookNumber} onChange={change('bookNumber')} maxLength={40} placeholder="Generated if left blank" /></label><label className="form-field"><span>Book title *</span><input value={form.title} onChange={change('title')} required maxLength={200} placeholder="The book’s full title" /></label><label className="form-field"><span>Author *</span><input value={form.author} onChange={change('author')} required maxLength={160} placeholder="Author name" /></label><label className="form-field field-span-two"><span>Description *</span><textarea rows="5" value={form.description} onChange={change('description')} required maxLength={10000} placeholder="What should readers know about this book?" /></label></div>
      <div className="form-section-heading"><span>02</span><div><h3>Book details</h3><p>Help readers find the right edition.</p></div></div>
      <div className="admin-form-grid">
        <label className="form-field"><span>ISBN-10 or ISBN-13</span><input value={form.isbn} onChange={change('isbn')} maxLength={20} placeholder="Optional" /></label>
        <label className="form-field" htmlFor="book-category"><span>Category *</span><select id="book-category" value={form.category} onChange={change('category')} required disabled={categoriesLoading || categories.length === 0}><option value="">{categoriesLoading ? 'Loading categories…' : categories.length ? 'Choose a category' : 'No categories available'}</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select>{categoryError ? <span className="category-select-message" role="alert">{categoryError} <button type="button" className="text-link" onClick={() => setCategoryRetry((value) => value + 1)}>Try again</button></span> : !categoriesLoading && categories.length === 0 ? <span className="category-select-message">Create a category before adding a book. <Link className="text-link" to="/admin/categories">Manage categories</Link></span> : null}</label>
        <label className="form-field"><span>Publication year *</span><input type="number" value={form.publicationYear} min="1000" max="9999" required onChange={(event) => { const year = event.target.value; setForm((current) => ({ ...current, publicationYear: year, publicationDate: current.publicationDate.startsWith(`${year}-`) ? current.publicationDate : '' })); }} /></label>
        <label className="form-field"><span>Publisher</span><input value={form.publisher} onChange={change('publisher')} maxLength={160} /></label>
        <label className="form-field"><span>Language</span><input value={form.language} onChange={change('language')} maxLength={60} /></label>
        <label className="form-field"><span>Total pages</span><input type="number" value={form.totalPages} onChange={change('totalPages')} min="1" max="100000" placeholder="e.g. 240" /></label>
        <label className="form-field"><span>Total quantity *</span><input type="number" value={form.totalQuantity} onChange={change('totalQuantity')} min="0" required /></label>
        <label className="form-field"><span>Available quantity *</span><input type="number" value={form.availableQuantity} onChange={change('availableQuantity')} min="0" max={form.totalQuantity || undefined} required /></label>
      </div>
      <div className="form-section-heading"><span>03</span><div><h3>Cover & digital edition</h3><p>Upload a PDF to make the book available in the secure reader.</p></div></div>
      <div className="admin-form-grid">
        <div className="field-span-two">
          <label className="form-field"><span>Book cover image</span><input name="cover" type="file" accept="image/jpeg,image/png,image/webp" aria-invalid={Boolean(fileErrors.coverFile)} onChange={chooseFile('coverFile', (file) => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 5 * 1024 * 1024, 'Choose a nonempty JPEG, PNG, or WebP image up to 5 MB.')} /><small>JPEG, PNG, or WebP up to 5 MB.</small></label>
          {fileErrors.coverFile && <div className="form-alert" role="alert">{fileErrors.coverFile} <button type="button" className="text-link" onClick={() => setFileErrors((current) => ({ ...current, coverFile: '' }))}>Continue without this file</button></div>}
          {(selectedCoverPreview || coverPreview) && <img className="admin-cover-preview" src={selectedCoverPreview || coverPreview} alt="Book cover preview" />}
        </div>
        <div className="field-span-two">
          <label className="form-field"><span>E-book PDF {form.existingPdf && <small className="existing-file-tag">A PDF is already stored. Choose a file to replace it.</small>}</span><input name="pdf" type="file" accept="application/pdf,.pdf" aria-invalid={Boolean(fileErrors.pdfFile)} onChange={chooseFile('pdfFile', (file) => file.type === 'application/pdf' && /\.pdf$/i.test(file.name) && file.size <= pdfLimitMb * 1024 * 1024, `Choose a nonempty PDF up to ${pdfLimitMb} MB.`)} /><small>PDF up to {pdfLimitMb} MB.</small></label>
          {fileErrors.pdfFile && <div className="form-alert" role="alert">{fileErrors.pdfFile} <button type="button" className="text-link" onClick={() => setFileErrors((current) => ({ ...current, pdfFile: '' }))}>Continue without this file</button></div>}
        </div>
        <fieldset className="form-fieldset field-span-two"><legend>Book Status</legend><label className="form-check"><input type="radio" name="book-status" checked={Number(form.availableQuantity) > 0} onChange={() => setForm((current) => ({ ...current, availableQuantity: current.totalQuantity || '1' }))} /><span>Available</span></label><label className="form-check"><input type="radio" name="book-status" checked={Number(form.availableQuantity) === 0} onChange={() => setForm((current) => ({ ...current, availableQuantity: '0' }))} /><span>Unavailable</span></label></fieldset>
        {editing && <label className="form-check field-span-two"><input type="checkbox" checked={form.isPublished} onChange={(event) => setForm((current) => ({ ...current, isPublished: event.target.checked }))} /><span>Published in Browse Books</span></label>}
        <label className="form-check field-span-two"><input type="checkbox" checked={form.downloadAllowed} onChange={(event) => setForm((current) => ({ ...current, downloadAllowed: event.target.checked }))} /><span>Allow signed-in readers to download this PDF</span></label>
      </div>
      <div className="form-info-note"><FiInfo /><span>PDF files are stored privately and served only through authenticated requests.</span></div>
      {editing && form.existingCover && !form.coverFile && <button className="button button-outline pdf-remove-admin" type="button" onClick={async () => { if (!window.confirm('Remove this book cover?')) return; try { if (form.coverImage.startsWith('/api/')) await adminService.deleteBookCover(id); else await bookService.update(id, { coverImage: null }); setForm((current) => ({ ...current, coverImage: '', existingCover: false })); setCoverPreview(''); notify('Book cover removed.'); } catch (requestError) { setError(apiMessage(requestError, 'The cover could not be removed.')); } }}>Remove current cover</button>}
      {editing && form.existingPdf && <button className="button button-outline pdf-remove-admin" type="button" onClick={async () => { if (!window.confirm('Remove the stored PDF from this book?')) return; try { await bookService.deletePdf(id); setForm((current) => ({ ...current, existingPdf: false, downloadAllowed: false })); notify('PDF removed from this book.'); } catch (requestError) { setError(apiMessage(requestError, 'The PDF could not be removed.')); } }}>Remove current PDF</button>}
      </fieldset>
      {upload && <div className="book-upload-progress"><label htmlFor="book-upload-progress">{upload.label} {upload.percent === 100 ? 'processing…' : upload.percent == null ? 'uploading…' : ` · ${upload.percent}%`}</label><progress id="book-upload-progress" max="100" value={upload.percent ?? undefined} /></div>}
      <div className="admin-form-actions">
        <button className="button button-dark" type="submit" value="publish" disabled={submitting || categoriesLoading || categories.length === 0 || Object.values(fileErrors).some(Boolean)}>{submitting ? 'Saving…' : editing ? 'Save changes' : 'Publish Book'} <FiArrowRight /></button>
        {!editing && <button className="button button-outline" type="submit" value="draft" disabled={submitting || categoriesLoading || categories.length === 0 || Object.values(fileErrors).some(Boolean)}>Save draft</button>}
        {!submitting && <Link className="button button-outline" to="/admin/books">Cancel</Link>}
      </div>
    </form>
  </div>;
}

export function AdminCategoriesPage() {
  const notify = useToast();
  const { user } = useAuth();
  const canManage = user?.role === 'librarian';
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    adminService.listCategories({ signal: controller.signal }).then((items) => { if (!controller.signal.aborted) setCategories(items); }).catch((requestError) => { if (!controller.signal.aborted && requestError.code !== 'ERR_CANCELED') setLoadError(apiMessage(requestError, 'Categories could not be loaded.')); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);
  const reset = () => { setEditing(''); setForm({ name: '', description: '' }); setError(''); };
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError('');
    try {
      if (editing) await categoryService.update(editing, form); else await categoryService.create(form);
      notify(editing ? 'Category updated.' : 'Category created.'); reset(); setRefresh((value) => value + 1);
    } catch (requestError) { setError(apiMessage(requestError, 'The category could not be saved.')); }
    finally { setSaving(false); }
  };
  const edit = (category) => { setEditing(category._id); setForm({ name: category.name, description: category.description || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const remove = async (category) => {
    if (!window.confirm(`Delete the “${category.name}” category?`)) return;
    try { await categoryService.remove(category._id); notify('Category deleted.'); setRefresh((value) => value + 1); }
    catch (requestError) { notify(apiMessage(requestError, 'This category could not be deleted.'), 'error'); }
  };
  return <div className="admin-panel"><div className="panel-title"><span className="eyebrow">ORGANIZE THE SHELVES</span><h2>Categories<span className="heading-period">.</span></h2><p>{canManage ? 'Create and organize the places where books belong.' : 'Create and view the library’s book categories.'}</p></div>
    <form className="category-admin-form" onSubmit={submit}><h3>{editing ? 'Edit category' : 'Add a category'}</h3>{error && <div className="form-alert" role="alert">{error}</div>}<label className="form-field"><span>Category name *</span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} required minLength={2} maxLength={80} placeholder="e.g. Nature & the outdoors" /></label><label className="form-field"><span>Description</span><textarea rows="3" maxLength={1000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} placeholder="A short note about this collection" /></label><div className="admin-form-actions"><button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save category' : 'Create category'} <FiArrowRight /></button>{editing && <button type="button" className="button button-outline" onClick={reset}>Cancel edit</button>}</div></form>
    <div className="category-admin-list"><div className="admin-recent-heading"><div><span className="eyebrow">CURRENT COLLECTIONS</span><h3>On the shelves</h3></div><span className="category-count">{categories.length} categories</span></div>
      {loading ? <LoadingSpinner label="Loading categories…" /> : loadError ? <div className="inline-alert" role="alert">{loadError}</div> : categories.length ? categories.map((category, index) => <article className="category-admin-row" key={category._id}><span className="category-number">{String(index + 1).padStart(2, '0')}</span><div><h4>{category.name}</h4><p>{category.description || 'A collection waiting for a description.'}</p><small className="category-book-count">{category.bookCount} {category.bookCount === 1 ? 'book' : 'books'}</small></div>{canManage && <div className="category-row-actions"><button onClick={() => edit(category)}>Edit</button><button onClick={() => remove(category)} disabled={category.bookCount > 0} title={category.bookCount ? 'Remove books from this category before deleting it' : 'Delete category'}>Delete</button></div>}</article>) : <div className="empty-state"><h3>No categories yet</h3><p>Create one above to make it available in the Add Book form.</p></div>}
    </div>
  </div>;
}
