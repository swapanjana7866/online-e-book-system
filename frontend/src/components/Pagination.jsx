import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';

export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  const items = Array.from({ length: end - start + 1 }, (_, index) => start + index);
  return <nav className="pagination" aria-label="Book pages">
    <button className="page-button page-arrow" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><FiChevronLeft /></button>
    {items.map((number) => <button key={number} className={`page-button${number === page ? ' page-current' : ''}`} aria-current={number === page ? 'page' : undefined} onClick={() => onChange(number)}>{number}</button>)}
    <button className="page-button page-arrow" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page"><FiChevronRight /></button>
  </nav>;
}
