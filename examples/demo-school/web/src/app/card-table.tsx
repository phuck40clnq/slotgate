// biome-ignore-all lint/a11y/noRedundantRoles: some browsers drop these roles once the style sheet changes `display`.
import type { ReactNode } from 'react';

/** One column of a `CardTable`: its heading, which also names its cells on a card, and what each row shows in it. */
export interface Column<Row> {
  readonly heading: string;
  readonly className?: string;
  readonly cell: (row: Row) => ReactNode;
}

/** A cell of the total row. Without a `heading`, its content says by itself what it counts. */
export interface TotalCell {
  readonly heading?: string;
  readonly className?: string;
  readonly span?: number;
  readonly content: ReactNode;
}

/** The last row of a table, whose label takes the first `span` columns. */
export interface TotalRow {
  readonly label: string;
  readonly span: number;
  readonly cells: readonly TotalCell[];
}

/**
 * A table that a narrow screen shows as one card a row, where each cell names its column. The style sheet does that
 * with `display`, which makes some browsers drop the roles of a table, so every part states its own role.
 */
export function CardTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  rowClassName,
  total,
}: {
  readonly caption: string;
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  readonly rowKey: (row: Row) => string;
  readonly rowClassName?: (row: Row) => string | undefined;
  readonly total?: TotalRow;
}) {
  return (
    <table role="table" className="section-table">
      <caption>{caption}</caption>
      <thead role="rowgroup">
        <tr role="row">
          {columns.map(({ heading, className }) => (
            <th key={heading} role="columnheader" scope="col" className={className}>
              {heading}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row) => (
          <tr key={rowKey(row)} role="row" className={rowClassName?.(row)}>
            {columns.map(({ heading, className, cell }) => (
              <td key={heading} role="cell" className={className} data-label={heading}>
                {cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {total !== undefined && (
        <tfoot role="rowgroup">
          <tr role="row">
            <th role="rowheader" scope="row" colSpan={total.span}>
              {total.label}
            </th>
            {total.cells.map(({ heading, className, span, content }) => (
              <td key={heading ?? 'count'} role="cell" className={className} colSpan={span} data-label={heading}>
                {content}
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}
