import { Link } from 'react-router';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  ElementStatusPill,
  Pill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Truncate,
} from '@metamenu/ui';
import { useLinks } from '../../app/project';
import { ContentElementsTable } from '../../components/ContentElementsTable';
import { contentElements, schemaTypes, subcategoryElementNames } from '../../mocks/audit';

/** "Page audit and schema" tab. Sample data until the page audit crawl is loaded. */
export function AuditTab() {
  const links = useLinks();
  return (
    <>
      <Callout tone="warning" title="Sample data">
        The page audit crawl isn't loaded yet. These rows show what the audit will look like.
      </Callout>
      <Card aria-label="Content elements">
        <CardHeader
          title="Content elements"
          actions={
            <Button asChild variant="text">
              <Link to={links.audit()}>Open full page audit</Link>
            </Button>
          }
        />
        <ContentElementsTable
          elements={contentElements.filter((e) => subcategoryElementNames.includes(e.name))}
        />
      </Card>
      <Card aria-label="Schema markup">
        <CardHeader
          title="Schema markup"
          actions={<span className="text-small text-muted">1 of 4 recommended types present</span>}
        />
        <Table minWidth={1020}>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>What it does</TableHeaderCell>
              <TableHeaderCell>Priority</TableHeaderCell>
              <TableHeaderCell>Status</TableHeaderCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {schemaTypes.map((s) => (
              <TableRow key={s.name}>
                <TableCell className="font-mono text-small text-ink">{s.name}</TableCell>
                <TableCell>
                  <Truncate className="text-ink-3">{s.purpose}</Truncate>
                </TableCell>
                <TableCell>
                  <Pill>{s.priority}</Pill>
                </TableCell>
                <TableCell>
                  <ElementStatusPill status={s.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
