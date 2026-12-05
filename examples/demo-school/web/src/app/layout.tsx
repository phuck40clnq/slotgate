import { Link, Outlet } from 'react-router';
import { creditLine } from './credit.ts';

/** The frame of every page: the school's header, the page, and the source credit in the footer. */
export function Layout() {
  return (
    <div className="page">
      <header className="page-header">
        <Link to="/" className="school-name">
          Trường Demo
        </Link>
        <nav aria-label="Chính">
          <Link to="/">Danh sách lớp</Link>
        </nav>
      </header>
      <main className="page-main">
        <Outlet />
      </main>
      <footer className="page-footer">
        <p>{creditLine}</p>
      </footer>
    </div>
  );
}
