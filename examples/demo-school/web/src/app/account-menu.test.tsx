import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AccountMenu } from './account-menu.tsx';

function renderMenu(): HTMLElement {
  render(
    <>
      <AccountMenu name="Sinh viên Demo 01">
        <button type="button">Đăng xuất</button>
      </AccountMenu>
      <button type="button">Ngoài menu</button>
    </>,
  );
  return screen.getByRole('button', { name: 'Sinh viên Demo 01' });
}

function renderOpenMenu(): HTMLElement {
  const toggle = renderMenu();
  fireEvent.click(toggle);
  return toggle;
}

/** The items of the menu that a student can see and reach. */
function visibleItems(): HTMLElement[] {
  return screen.queryAllByRole('button', { name: 'Đăng xuất' });
}

describe('AccountMenu', () => {
  it('hides its items until the student presses their name', () => {
    const toggle = renderMenu();

    expect(visibleItems()).toHaveLength(0);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows its items, and says which part of the page it opened', () => {
    const toggle = renderOpenMenu();

    expect(visibleItems()).toHaveLength(1);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(visibleItems()[0]?.parentElement?.id).toBe(toggle.getAttribute('aria-controls'));
  });

  it('closes when the student presses their name again', () => {
    const toggle = renderOpenMenu();

    fireEvent.click(toggle);

    expect(visibleItems()).toHaveLength(0);
  });

  it('closes on Escape and gives the focus back to the name of the student', () => {
    const toggle = renderOpenMenu();
    act(() => visibleItems()[0]?.focus());

    fireEvent.keyDown(document.body, { key: 'Escape' });

    expect(visibleItems()).toHaveLength(0);
    expect(document.activeElement).toBe(toggle);
  });

  it('closes when the student presses outside it', () => {
    renderOpenMenu();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Ngoài menu' }));

    expect(visibleItems()).toHaveLength(0);
  });

  it('closes when the focus moves on to the rest of the page', () => {
    renderOpenMenu();
    act(() => visibleItems()[0]?.focus());

    act(() => screen.getByRole('button', { name: 'Ngoài menu' }).focus());

    expect(visibleItems()).toHaveLength(0);
  });

  it('closes once the student chooses an item, and gives the focus back to the name of the student', () => {
    const toggle = renderOpenMenu();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(visibleItems()).toHaveLength(0);
    expect(document.activeElement).toBe(toggle);
  });

  it('takes only a click on an item for a choice, since the click that opens it reaches the document too', () => {
    renderOpenMenu();

    fireEvent.click(document.body);

    expect(visibleItems()).toHaveLength(1);
  });

  it('stays open while the student presses one of its items', () => {
    renderOpenMenu();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(visibleItems()).toHaveLength(1);
  });
});
