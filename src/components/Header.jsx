export default function Header({ view, onView, count, onAbout }) {
  return (
    <header className="top label">
      <a className="name" href="/">MOEYO777</a>
      <nav aria-label="Main">
        <a href="/" aria-current="page">Work<sup>{String(count).padStart(2, '0')}</sup></a>
        <button type="button" onClick={onAbout}>About</button>
        <a href="https://github.com/Moeyo777" target="_blank" rel="noreferrer">GitHub</a>
      </nav>
      <div className="view" role="group" aria-label="View">
        <button type="button" aria-pressed={view === 'slider'} onClick={() => onView('slider')}>Slider</button>
        {' / '}
        <button type="button" aria-pressed={view === 'list'} onClick={() => onView('list')}>List</button>
      </div>
    </header>
  );
}
