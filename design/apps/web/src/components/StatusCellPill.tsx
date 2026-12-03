import { ElementStatusPill, InfoTip, Pill } from '@metamenu/ui';
import type { StatusCell } from '../domain/schema';

const neutralLabel = { unknown: 'Not checked', no_page: 'No page' } as const;

/** One site's status in an audit table, with a tooltip when it was inferred or couldn't be read. */
export function StatusCellPill({ cell, site }: { cell: StatusCell; site: string }) {
  const pill =
    cell.status === 'unknown' || cell.status === 'no_page' ? (
      <Pill title={`${site}: ${neutralLabel[cell.status]}`}>{neutralLabel[cell.status]}</Pill>
    ) : (
      <ElementStatusPill status={cell.status} title={`${site}: ${cell.status}`} />
    );
  return (
    <span className="inline-flex items-center gap-1.5">
      {pill}
      {cell.note && <InfoTip content={cell.note} />}
    </span>
  );
}
