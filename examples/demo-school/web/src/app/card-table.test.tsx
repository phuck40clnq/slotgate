import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardTable, type Column } from './card-table.tsx';

interface Fruit {
  readonly name: string;
  readonly price: number;
}

const columns: readonly Column<Fruit>[] = [
  { heading: 'Tên', cell: ({ name }) => name },
  { heading: 'Giá', className: 'number', cell: ({ price }) => price },
];

function renderFruits(): HTMLElement {
  render(
    <CardTable
      caption="Trái cây"
      columns={columns}
      rows={[
        { name: 'Cam', price: 3 },
        { name: 'Xoài', price: 5 },
      ]}
      rowKey={({ name }) => name}
      total={{ label: 'Tổng cộng', span: 1, cells: [{ heading: 'Giá', content: 8 }, { content: '2 loại' }] }}
    />,
  );
  return screen.getByRole('table', { name: 'Trái cây' });
}

describe('CardTable', () => {
  // jsdom gives the elements of a table their roles without these attributes, so each test reads the attribute itself.
  it.each([
    ['thead, tbody, tfoot', ['rowgroup', 'rowgroup', 'rowgroup']],
    ['tr', ['row', 'row', 'row', 'row']],
    ['thead th', ['columnheader', 'columnheader']],
    ['tfoot th', ['rowheader']],
    ['td', ['cell', 'cell', 'cell', 'cell', 'cell', 'cell']],
  ])('states the role of each %s, which some browsers drop from a card', (selector, roles) => {
    const table = renderFruits();

    expect([...table.querySelectorAll(selector)].map((part) => part.getAttribute('role'))).toEqual(roles);
  });

  it('states its own role, which some browsers drop once its rows are cards', () => {
    const table = renderFruits();

    expect(table.getAttribute('role')).toBe('table');
  });

  it('names the column of each cell, so that a card can show it', () => {
    renderFruits();

    expect(screen.getAllByRole('cell').map((cell) => [cell.textContent, cell.getAttribute('data-label')])).toEqual([
      ['Cam', 'Tên'],
      ['3', 'Giá'],
      ['Xoài', 'Tên'],
      ['5', 'Giá'],
      ['8', 'Giá'],
      ['2 loại', null],
    ]);
  });
});
