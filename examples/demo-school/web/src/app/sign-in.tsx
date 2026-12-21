import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type FormEvent, type ReactNode, useContext, useState } from 'react';
import { CaptchaField } from './captcha.tsx';
import { demoAccounts } from './demo-accounts.ts';
import { type SchoolServer, SchoolServerError } from './school-server.ts';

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

/** Shows its children to a signed-in student, and the sign-in page to anyone else. */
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
      return session.data.kind === 'signed-in' ? children : <SignInPage />;
    default: {
      const unhandled: never = session;
      throw new Error(`Unhandled query state ${String(unhandled)}`);
    }
  }
}

/** The parts in the order a phone shows them, which is also the reading order; the style sheet sets two columns. */
function SignInPage() {
  return (
    <div className="sign-in-page">
      <SignInForm />
      <DemoAccounts />
      <RegistrationRound />
      <Notices />
    </div>
  );
}

interface Credentials {
  readonly username: string;
  readonly password: string;
  readonly captchaToken: string | undefined;
}

function SignInForm() {
  const server = useSchoolServer();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string>();
  const [captchaTokensUsed, setCaptchaTokensUsed] = useState(0);
  const signingIn = useMutation({
    mutationFn: (credentials: Credentials) =>
      server.signIn(credentials.username, credentials.password, credentials.captchaToken),
    onSuccess: async (signedIn) => {
      if (signedIn) {
        await queryClient.invalidateQueries({ queryKey: sessionKey });
      }
    },
    // A token works once, so a sign-in that failed with one needs a fresh captcha for the next try.
    onSettled: (_signedIn, _error, credentials) => {
      if (credentials.captchaToken !== undefined) {
        setCaptchaToken(undefined);
        setCaptchaTokensUsed((used) => used + 1);
      }
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    signingIn.mutate({ username, password, captchaToken });
  };
  return (
    <form className="sign-in" onSubmit={submit} aria-labelledby="sign-in-heading">
      <h1 id="sign-in-heading">Đăng nhập</h1>
      <div className="sign-in-fields">
        <p className="sign-in-warning">
          Đây là trang mô phỏng, sinh viên ở đây không có thật. Đừng nhập tài khoản trường thật của bạn.
        </p>
        {signingIn.data === false && <p role="alert">Sai tên đăng nhập hoặc mật khẩu.</p>}
        {signingIn.status === 'error' && <p role="alert">{describeSignInFailure(signingIn.error)}</p>}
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
        <CaptchaField key={captchaTokensUsed} onToken={setCaptchaToken} />
        <button type="submit" disabled={signingIn.isPending}>
          Đăng nhập
        </button>
      </div>
    </form>
  );
}

function describeSignInFailure(error: Error): string {
  return error instanceof SchoolServerError && error.code === 'CAPTCHA_FAILED'
    ? 'Chưa xác minh được bạn là người thật. Đợi ô xác minh báo thành công rồi bấm Đăng nhập lại.'
    : 'Không liên lạc được máy chủ của Trường Demo.';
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

function RegistrationRound() {
  return (
    <section className="registration-round" aria-labelledby="registration-round-heading">
      <h2 id="registration-round-heading">Đợt đăng ký mẫu đang mở</h2>
      <p>Đăng nhập bằng một tài khoản dùng thử để xem danh sách lớp, giữ chỗ và đăng ký.</p>
    </section>
  );
}

function Notices() {
  return (
    <section className="notices" aria-labelledby="notices-heading">
      <h2 id="notices-heading">Thông báo</h2>
      <ul>
        <li>Giữ chỗ xong, bạn có 5 phút để xác nhận. Quá 5 phút, chỗ được trả lại cho người khác.</li>
        <li>Mỗi học phần chỉ chọn một lớp. Các lớp đã chọn không được trùng lịch hay vượt số tín chỉ của đợt.</li>
        <li>Nhiều người dùng chung các tài khoản dùng thử, nên bạn có thể thấy lớp mà người khác đã chọn.</li>
        <li>Mỗi lần đăng nhập dùng được 30 phút, sau đó bạn cần đăng nhập lại.</li>
      </ul>
    </section>
  );
}
