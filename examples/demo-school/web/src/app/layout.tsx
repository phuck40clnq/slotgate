import { Link, NavLink, Outlet } from 'react-router';
import { AccountMenu } from './account-menu.tsx';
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
        <StudentMenus />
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

/** The pages and the account of a signed-in student. A visitor can open none of them, so the header shows neither. */
function StudentMenus() {
  const session = useSession();
  const signOut = useSignOut();
  if (session.data?.kind !== 'signed-in') {
    return null;
  }
  return (
    <>
      {/* NavLink marks the link of the open page with aria-current, which the style sheet also shows. */}
      <nav aria-label="Chính" className="page-nav">
        <NavLink to="/">Danh sách lớp</NavLink>
        <NavLink to="/registrations">Kết quả đăng ký</NavLink>
      </nav>
      <AccountMenu name={session.data.student.displayName}>
        <NavLink to="/profile">Hồ sơ</NavLink>
        <button type="button" onClick={signOut}>
          Đăng xuất
        </button>
      </AccountMenu>
    </>
  );
}
