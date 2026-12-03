import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  Pill,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Truncate,
} from '@metamenu/ui';
import { projectQueries } from '../../api/queries';
import type { SchemaAudit } from '../../api/types';
import { useLinks, useProjectId } from '../../app/project';
import {
  ContentElementsTable,
  mockRow,
  type ContentRow,
} from '../../components/ContentElementsTable';
import { QueryError } from '../../components/QueryError';
import { StatusCellPill } from '../../components/StatusCellPill';
import type { ProjectSite } from '../../domain/compare';
import {
  faqSectionCells,
  presentCount,
  schemaCell,
  structuredDataCells,
  structuredDataSummary,
} from '../../domain/schema';
import { contentElements, subcategoryElementNames } from '../../mocks/audit';

/**
 * "Page audit and schema" tab. The schema markup card and the Structured data and FAQ section rows come from the
 * page scrape (which JSON-LD types each site's page carries); the other content elements are sample data until
 * the page audit crawl is loaded.
 */
export function AuditTab({
  subcategoryId,
  sites,
}: {
  subcategoryId: number;
  sites: ProjectSite[];
}) {
  const links = useLinks();
  const query = useQuery(projectQueries.schema(useProjectId(), subcategoryId));
  const names = sites.map((s) => s.site.name);
  const headers = sites.map((s) => (s.you ? 'You' : s.site.name));

  if (query.error) {
    return (
      <QueryError
        title="Couldn't load the page audit"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!query.data) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading the page audit"
        className="flex flex-col gap-6"
      >
        <Skeleton className="h-[420px]" />
        <Skeleton className="h-[320px]" />
      </div>
    );
  }
  const audit = query.data;

  return (
    <>
      <Callout tone="neutral" title="Partly sample data">
        Schema markup, Structured data and FAQ section come from the page scrape: which schema types
        each site's page carries. Rows tagged Sample show what the page audit will look like once
        its crawl is loaded.
      </Callout>
      <Card aria-label="Content elements">
        <CardHeader
          title="Content elements"
          actions={
            <Button asChild variant="text">
              <Link to={links.audit(subcategoryId)}>Open full page audit</Link>
            </Button>
          }
        />
        <ContentElementsTable elements={contentRows(audit, names)} sites={headers} />
      </Card>
      <Card aria-label="Schema markup">
        <CardHeader
          title="Schema markup"
          actions={
            <span className="text-small text-muted">
              {audit.pages[0]?.page_id == null
                ? `${names[0]} has no page for this subcategory`
                : `${presentCount(audit)} of ${audit.types.length} recommended types present`}
            </span>
          }
        />
        <Table minWidth={1020}>
          <colgroup>
            <col className="w-[200px]" />
            <col />
            <col className="w-[120px]" />
            {sites.map((s) => (
              <col key={s.site.id} className="w-[160px]" />
            ))}
          </colgroup>
          <TableHead>
            <TableRow>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>What it does</TableHeaderCell>
              <TableHeaderCell>Priority</TableHeaderCell>
              {headers.map((h) => (
                <TableHeaderCell key={h}>{h}</TableHeaderCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {audit.types.map((t) => (
              <TableRow key={t.name}>
                <TableCell className="font-mono text-small text-ink">{t.name}</TableCell>
                <TableCell>
                  <Truncate className="text-ink-3">{t.purpose}</Truncate>
                </TableCell>
                <TableCell>
                  <Pill>{t.priority}</Pill>
                </TableCell>
                {t.statuses.map((s, i) => (
                  <TableCell key={s.site_id}>
                    <StatusCellPill cell={schemaCell(s, names[i] ?? '')} site={headers[i] ?? ''} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}

/** The tab's content elements: Structured data and FAQ section from the scrape, the rest sample. */
function contentRows(audit: SchemaAudit, names: string[]): ContentRow[] {
  return contentElements
    .filter((e) => subcategoryElementNames.includes(e.name))
    .map((e) => {
      if (e.name === 'Structured data') {
        const cells = structuredDataCells(audit, names);
        const needed = cells[0]!.status !== 'present' && cells[0]!.status !== 'no_page';
        return {
          name: e.name,
          description: structuredDataSummary(audit),
          cells,
          fixLabel: needed ? e.fixLabel : undefined,
        };
      }
      if (e.name === 'FAQ section') {
        const cells = faqSectionCells(audit, names);
        return {
          name: e.name,
          description: `${e.description} (read from FAQPage markup)`,
          cells,
          fixLabel: cells[0]!.status === 'missing' ? e.fixLabel : undefined,
        };
      }
      return mockRow(e, true);
    });
}
