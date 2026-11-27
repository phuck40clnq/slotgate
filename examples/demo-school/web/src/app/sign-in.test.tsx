import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FakeSchoolServer } from '../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
import { renderPage } from '../testing/render-page.tsx';
import type { SchoolServer } from './school-server.ts';
import { RequireSignIn } from './sign-in.tsx';

function renderBehindSignIn(schoolServer: SchoolServer) {
  renderPage(
    <RequireSignIn>
      <p>Trang của sinh viên</p>
    </RequireSignIn>,
    { client: new FakeSlotGateClient(), schoolServer },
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
