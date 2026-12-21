import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { FakeSchoolServer } from '../testing/fake-school-server.ts';
import { FakeSlotGateClient } from '../testing/fake-slot-gate-client.ts';
import { App } from './app.tsx';
import { creditLine } from './credit.ts';
import { routes } from './routes.tsx';

function renderApp(schoolServer = new FakeSchoolServer()) {
  const client = new FakeSlotGateClient();
  client.staysPending();
  render(
    <App
      client={client}
      queryClient={new QueryClient()}
      schoolServer={schoolServer}
      router={createMemoryRouter(routes)}
    />,
  );
}

function headerLinks() {
  return within(screen.getByRole('banner'))
    .getAllByRole('link')
    .map((link) => link.textContent);
}

describe('App', () => {
  it('shows the source credit in the footer of the page', () => {
    renderApp();

    expect(screen.getByRole('contentinfo').textContent).toBe(creditLine);
  });

  it('opens on the list of sections for a signed-in student', async () => {
    renderApp();

    expect(await screen.findByRole('heading', { name: 'Danh sách lớp học phần' })).toBeDefined();
  });

  it('marks the link of the open page in the navigation, and only that link', async () => {
    renderApp();

    fireEvent.click(await screen.findByRole('link', { name: 'Kết quả đăng ký' }));

    await screen.findByRole('heading', { name: 'Kết quả đăng ký' });
    const links = within(screen.getByRole('navigation', { name: 'Chính' })).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('aria-current')])).toEqual([
      ['Danh sách lớp', null],
      ['Kết quả đăng ký', 'page'],
    ]);
  });

  it('opens the profile from the menu under the name of the student, which then closes', async () => {
    renderApp();
    const account = await screen.findByRole('button', { name: 'Sinh viên Demo 01' });
    fireEvent.click(account);

    fireEvent.click(screen.getByRole('link', { name: 'Hồ sơ' }));

    expect(await screen.findByRole('heading', { name: 'Hồ sơ' })).toBeDefined();
    expect(account.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('link', { name: 'Hồ sơ' })).toBeNull();
  });

  it('signs the student out from the menu under their name, back to the sign-in form', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Sinh viên Demo 01' }));

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeDefined();
    expect(headerLinks()).toEqual(['Trường Demo']);
  });

  it('shows a visitor only the name of the school in the header', async () => {
    renderApp(new FakeSchoolServer(false));

    await screen.findByRole('heading', { name: 'Đăng nhập' });

    expect(headerLinks()).toEqual(['Trường Demo']);
  });

  it('shows the links to the pages once the student signs in', async () => {
    renderApp(new FakeSchoolServer(false));
    await screen.findByRole('heading', { name: 'Đăng nhập' });

    fireEvent.change(screen.getByLabelText('Tên đăng nhập'), { target: { value: 'sv01' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'demo-sv01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    await screen.findByRole('navigation', { name: 'Chính' });
    expect(headerLinks()).toEqual(['Trường Demo', 'Danh sách lớp', 'Kết quả đăng ký']);
  });
});
