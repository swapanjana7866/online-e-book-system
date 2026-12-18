import { FiBookOpen } from 'react-icons/fi';
import BookCard from './BookCard.jsx';

export default function BookGrid({ books = [], compact = false, showActions = false, management, emptyTitle = 'A little quiet on these shelves', emptyText = 'Try another search or check back soon.' }) {
  if (!books.length) return <div className="empty-state"><span className="empty-icon"><FiBookOpen /></span><h3>{emptyTitle}</h3><p>{emptyText}</p></div>;
  return <div className={`book-grid${compact ? ' book-grid-compact' : ''}`}>{books.map((book) => <BookCard key={book._id} book={book} compact={compact} showActions={showActions} management={management} />)}</div>;
}
