import { Link, Outlet } from 'react-router';
import { creditLine } from './credit.ts';
import { useSession, useSignOut } from './sign-in.tsx';

/** The frame of every page: the school's header, the page, and the source credit in the footer. */
export function Layout() {
  return (
    <div className="page">
      <header className="page-header">
        <Link to="/" className="school-name">
          Trường Demo
        </Link>
        <nav aria-label="Chính">
          <Link to="/">Danh sách lớp</Link> <Link to="/registrations">Kết quả đăng ký</Link>
        </nav>
        <SignedInStudent />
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

function SignedInStudent() {
  const session = useSession();
  const signOut = useSignOut();
  if (session.data?.kind !== 'signed-in') {
    return null;
  }
  return (
    <p className="signed-in">
      {session.data.student.displayName}{' '}
      <button type="button" onClick={signOut}>
        Đăng xuất
      </button>
    </p>
  );
}
