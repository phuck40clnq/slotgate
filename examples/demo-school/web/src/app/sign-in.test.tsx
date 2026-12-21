import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FakeCaptcha } from '../testing/fake-captcha.ts';
import { FakeSchoolServer } from '../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
import { renderPage } from '../testing/render-page.tsx';
import type { Captcha } from './captcha.tsx';
import type { SchoolServer } from './school-server.ts';
import { RequireSignIn } from './sign-in.tsx';

function renderBehindSignIn(schoolServer: SchoolServer, captcha?: Captcha) {
  renderPage(
    <RequireSignIn>
      <p>Trang của sinh viên</p>
    </RequireSignIn>,
    { client: new FakeSlotGateClient(), schoolServer, captcha },
  );
}

function signInAs(username: string, password: string) {
  fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: username } });
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
}

describe('RequireSignIn', () => {
  it('asks a visitor to sign in before it shows the page', async () => {
    renderBehindSignIn(new FakeSchoolServer(false));

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeDefined();
  });

  it('warns against typing a real account before the fields that ask for one', async () => {
    renderBehindSignIn(new FakeSchoolServer(false));

    const warning = await screen.findByText(/Đừng nhập tài khoản trường thật của bạn\./);

    const fieldsAfterIt = screen
      .getAllByLabelText(/Tên đăng nhập|Mật khẩu/)
      .filter((field) => warning.compareDocumentPosition(field) === Node.DOCUMENT_POSITION_FOLLOWING);
    expect(fieldsAfterIt).toHaveLength(2);
  });

  it('shows the seeded accounts', async () => {
    renderBehindSignIn(new FakeSchoolServer(false));

    const accounts = await screen.findByRole('region', { name: 'Tài khoản dùng thử' });

    expect(within(accounts).getByRole('row', { name: 'sv01 demo-sv01' })).toBeDefined();
  });

  it('shows the page once a seeded student signs in', async () => {
    renderBehindSignIn(new FakeSchoolServer(false));
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    signInAs('sv01', 'demo-sv01');

    expect(await screen.findByText('Trang của sinh viên')).toBeDefined();
  });

  it('says so when the username or the password is wrong', async () => {
    renderBehindSignIn(new FakeSchoolServer(false));
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    signInAs('sv01', 'wrong');

    expect((await screen.findByRole('alert')).textContent).toBe('Sai tên đăng nhập hoặc mật khẩu.');
  });

  it('says so when the server of the school cannot be reached', async () => {
    const schoolServer = new FakeSchoolServer();
    schoolServer.readSession = () => Promise.reject(new TypeError('Failed to fetch'));

    renderBehindSignIn(schoolServer);

    expect((await screen.findByRole('alert')).textContent).toContain('Không liên lạc được máy chủ của Trường Demo.');
  });
});

describe('the captcha of the sign-in form', () => {
  /** A server that accepts this one token only, as Cloudflare accepts each token once. */
  function schoolServerAccepting(captchaToken: string) {
    const schoolServer = new FakeSchoolServer(false);
    schoolServer.acceptedCaptchaToken = captchaToken;
    return schoolServer;
  }

  it('sends the token of the captcha with the sign-in', async () => {
    renderBehindSignIn(schoolServerAccepting('token-1'), new FakeCaptcha());
    await screen.findByText('Ô xác minh 1');

    signInAs('sv01', 'demo-sv01');

    expect(await screen.findByText('Trang của sinh viên')).toBeDefined();
  });

  it('shows a fresh captcha after a wrong password, whose token the next sign-in sends', async () => {
    const schoolServer = schoolServerAccepting('token-1');
    renderBehindSignIn(schoolServer, new FakeCaptcha());
    await screen.findByText('Ô xác minh 1');
    signInAs('sv01', 'wrong');
    await screen.findByText('Ô xác minh 2');

    schoolServer.acceptedCaptchaToken = 'token-2';
    signInAs('sv01', 'demo-sv01');

    expect(await screen.findByText('Trang của sinh viên')).toBeDefined();
  });

  it('asks to wait for the captcha when the server refuses its token', async () => {
    renderBehindSignIn(schoolServerAccepting('another-token'), new FakeCaptcha());
    await screen.findByText('Ô xác minh 1');

    signInAs('sv01', 'demo-sv01');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Chưa xác minh được bạn là người thật. Đợi ô xác minh báo thành công rồi bấm Đăng nhập lại.',
    );
  });

  it('says so when the captcha cannot load, and still lets the server decide', async () => {
    const captcha = new FakeCaptcha();
    captcha.isUnavailable = true;
    renderBehindSignIn(new FakeSchoolServer(false), captcha);
    const notice = await screen.findByRole('alert');

    signInAs('sv01', 'demo-sv01');

    expect(notice.textContent).toContain('Không tải được ô xác minh của Cloudflare.');
    expect(await screen.findByText('Trang của sinh viên')).toBeDefined();
  });
});
