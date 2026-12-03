import { Link } from 'react-router';
import {
  Button,
  CellStack,
  ElementStatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@metamenu/ui';
import { auditSites, type ContentElement } from '../mocks/audit';
import { useLinks } from '../app/project';

/** Content elements on your page vs each competitor's matched page. */
export function ContentElementsTable({ elements }: { elements: ContentElement[] }) {
  const links = useLinks();
  return (
    <Table minWidth={1040}>
      {/* Widths from design-reference/Audit.dc.html: element, one column per site, action. */}
      <colgroup>
        <col className="w-[380px]" />
        {auditSites.map((site) => (
          <col key={site} className="w-[150px]" />
        ))}
        <col className="w-[210px]" />
      </colgroup>
      <TableHead>
        <TableRow>
          <TableHeaderCell>Element</TableHeaderCell>
          {auditSites.map((site) => (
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
              <CellStack primary={e.name} secondary={e.description} />
            </TableCell>
            {e.statuses.map((status, i) => (
              <TableCell key={auditSites[i]}>
                <ElementStatusPill status={status} title={`${auditSites[i]}: ${status}`} />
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
