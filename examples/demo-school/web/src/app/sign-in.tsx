import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type FormEvent, type ReactNode, useContext, useState } from 'react';
import { demoAccounts } from './demo-accounts.ts';
import type { SchoolServer } from './school-server.ts';

const SchoolServerContext = createContext<SchoolServer | undefined>(undefined);

export const sessionKey = ['session'] as const;

/** Gives every page the one client of the demo school server, so that a test can give a fake instead. */
export function SchoolServerProvider({
  server,
  children,
}: {
  readonly server: SchoolServer;
  readonly children: ReactNode;
}) {
  return <SchoolServerContext value={server}>{children}</SchoolServerContext>;
}

export function useSchoolServer(): SchoolServer {
  const server = useContext(SchoolServerContext);
  if (server === undefined) {
    throw new Error('useSchoolServer is called outside a SchoolServerProvider');
  }
  return server;
}

/** The signed-in student, as the demo school server knows it. */
export function useSession() {
  const server = useSchoolServer();
  return useQuery({ queryKey: sessionKey, queryFn: ({ signal }) => server.readSession(signal) });
}

/** Signs the student out, then resets every query, so that no data of this student stays on the page. */
export function useSignOut(): () => void {
  const server = useSchoolServer();
  const queryClient = useQueryClient();
  const signingOut = useMutation({
    mutationFn: () => server.signOut(),
    onSettled: () => queryClient.resetQueries(),
  });
  return () => signingOut.mutate();
}

/** Shows its children to a signed-in student, and the sign-in form to anyone else. */
export function RequireSignIn({ children }: { readonly children: ReactNode }) {
  const session = useSession();
  switch (session.status) {
    case 'pending':
      return <p role="status">Đang kiểm tra đăng nhập…</p>;
    case 'error':
      return (
        <div role="alert" className="load-failure">
          <p>Không liên lạc được máy chủ của Trường Demo.</p>
          <button type="button" onClick={() => session.refetch()}>
            Thử lại
          </button>
        </div>
      );
    case 'success':
      return session.data.kind === 'signed-in' ? children : <SignInForm />;
    default: {
      const unhandled: never = session;
      throw new Error(`Unhandled query state ${String(unhandled)}`);
    }
  }
}

function SignInForm() {
  const server = useSchoolServer();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const signingIn = useMutation({
    mutationFn: () => server.signIn(username, password),
    onSuccess: async (signedIn) => {
      if (signedIn) {
        await queryClient.invalidateQueries({ queryKey: sessionKey });
      }
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    signingIn.mutate();
  };
  return (
    <form className="sign-in" onSubmit={submit} aria-labelledby="sign-in-heading">
      <h1 id="sign-in-heading">Đăng nhập</h1>
      <p>Đây là trang mô phỏng, sinh viên ở đây không có thật. Đừng nhập tài khoản trường thật của bạn.</p>
      {signingIn.data === false && <p role="alert">Sai tên đăng nhập hoặc mật khẩu.</p>}
      {signingIn.status === 'error' && <p role="alert">Không liên lạc được máy chủ của Trường Demo.</p>}
      <label>
        Tên đăng nhập
        <input
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          required
        />
      </label>
      <label>
        Mật khẩu
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
      <button type="submit" disabled={signingIn.isPending}>
        Đăng nhập
      </button>
      <DemoAccounts />
    </form>
  );
}

function DemoAccounts() {
  return (
    <section className="demo-accounts" aria-labelledby="demo-accounts-heading">
      <h2 id="demo-accounts-heading">Tài khoản dùng thử</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">Tên đăng nhập</th>
            <th scope="col">Mật khẩu</th>
          </tr>
        </thead>
        <tbody>
          {demoAccounts.map(({ username, password }) => (
            <tr key={username}>
              <td>{username}</td>
              <td>{password}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
