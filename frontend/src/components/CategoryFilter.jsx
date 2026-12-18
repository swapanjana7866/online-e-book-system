export default function CategoryFilter({ categories = [], value, onChange, label = 'All subjects' }) {
  return <label className="filter-select-wrap">
    <span className="sr-only">Filter by category</span>
    <select className="filter-select" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{label}</option>
      {categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}
    </select>
  </label>;
}
