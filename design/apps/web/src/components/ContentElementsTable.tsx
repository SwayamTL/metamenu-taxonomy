import { Link } from 'react-router';
import {
  Button,
  CellStack,
  Pill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@metamenu/ui';
import { auditSites, type ContentElement } from '../mocks/audit';
import { useLinks } from '../app/project';
import type { StatusCell } from '../domain/schema';
import { StatusCellPill } from './StatusCellPill';

/** One content element: a cell per site (in `sites` order). `sample` = not real data yet (tagged on screen). */
export interface ContentRow {
  name: string;
  description: string;
  cells: StatusCell[];
  fixLabel?: string;
  sample?: boolean;
}

/** A row of the sample audit (mocks/audit.ts). */
export function mockRow(e: ContentElement, sample = false): ContentRow {
  return {
    name: e.name,
    description: e.description,
    cells: e.statuses.map((status) => ({ status })),
    fixLabel: e.fixLabel,
    sample,
  };
}

/** Content elements on your page vs each competitor's matched page. */
export function ContentElementsTable({
  elements,
  sites = auditSites,
}: {
  elements: ContentRow[];
  /** Column headers: the client ("You"), then competitors in project order. */
  sites?: string[];
}) {
  const links = useLinks();
  return (
    <Table minWidth={1040}>
      {/* Widths from design-reference/Audit.dc.html: element, one column per site, action. */}
      <colgroup>
        <col className="w-[380px]" />
        {sites.map((site) => (
          <col key={site} className="w-[150px]" />
        ))}
        <col className="w-[210px]" />
      </colgroup>
      <TableHead>
        <TableRow>
          <TableHeaderCell>Element</TableHeaderCell>
          {sites.map((site) => (
            <TableHeaderCell key={site}>{site}</TableHeaderCell>
          ))}
          <TableHeaderCell align="right" srOnly>
            Action
          </TableHeaderCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {elements.map((e) => (
          <TableRow key={e.name}>
            <TableCell>
              <CellStack
                primary={
                  e.sample ? (
                    <span className="inline-flex items-center gap-2">
                      {e.name}
                      <Pill size="sm">Sample</Pill>
                    </span>
                  ) : (
                    e.name
                  )
                }
                secondary={e.description}
              />
            </TableCell>
            {e.cells.map((cell, i) => (
              <TableCell key={sites[i] ?? i}>
                <StatusCellPill cell={cell} site={sites[i] ?? ''} />
              </TableCell>
            ))}
            <TableCell align="right">
              {e.fixLabel && (
                <Button asChild size="sm">
                  <Link to={links.plan()}>{e.fixLabel}</Link>
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
