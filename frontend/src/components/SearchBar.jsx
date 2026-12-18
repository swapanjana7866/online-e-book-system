import { FiSearch, FiX } from 'react-icons/fi';

export default function SearchBar({ value, onChange, onSubmit, placeholder = 'Search by book number, title, author or ISBN…', large = false }) {
  return <form className={`search-bar${large ? ' search-bar-large' : ''}`} onSubmit={(event) => { event.preventDefault(); onSubmit?.(value); }} role="search">
    <FiSearch className="search-icon" aria-hidden="true" />
    <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label="Search books" maxLength={100} />
    {value && <button className="search-clear" type="button" aria-label="Clear search" onClick={() => { onChange(''); onSubmit?.(''); }}><FiX /></button>}
    <button className="button button-dark search-submit" type="submit">Search</button>
  </form>;
}
