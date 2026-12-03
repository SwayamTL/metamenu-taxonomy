import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Check, Download, ExternalLink } from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  Button,
  Callout,
  Card,
  CardHeader,
  CheckIcon,
  CodeBlock,
  ElementStatusPill,
  InfoTip,
  ListRow,
  Mono,
  PageHeader,
  Pill,
} from '@metamenu/ui';
import { ContentElementsTable, mockRow } from '../components/ContentElementsTable';
import {
  auditTrail,
  auditUrl,
  contentElements,
  linkOpportunities,
  schemaTypes,
  technicalChecks,
} from '../mocks/audit';
import { project } from '../mocks/project';
import { projectQueries } from '../api/queries';
import { useLinks, useProjectId } from '../app/project';

export function AuditPage() {
  const links = useLinks();
  const { pageId } = useParams();
  // The audited subcategory and its parent come from the tree (shared cache); the audit itself is sample data.
  const tree = useQuery(projectQueries.tree(useProjectId()));
  const node = tree.data?.find((n) => String(n.id) === pageId);
  const parent = node && tree.data?.find((n) => n.id === node.parent_id);
  const [schemaName, setSchemaName] = useState('CollectionPage');
  const [added, setAdded] = useState<string[]>([]);
  const schema = schemaTypes.find((s) => s.name === schemaName) ?? schemaTypes[0]!;
  const passed = technicalChecks.filter((c) => c.passed).length;

  return (
    <>
      <PageHeader
        size="md"
        eyebrow={
          <Breadcrumb>
            <BreadcrumbItem asChild>
              <Link to={links.category(parent?.parent_id != null ? parent.id : undefined)}>
                {parent?.display_name ?? auditTrail.category}
              </Link>
            </BreadcrumbItem>
            {node ? (
              <BreadcrumbItem asChild>
                <Link to={links.subcategory(node.id)}>{node.display_name}</Link>
              </BreadcrumbItem>
            ) : (
              <BreadcrumbItem>{auditTrail.subcategory}</BreadcrumbItem>
            )}
          </Breadcrumb>
        }
        title="Page audit"
        subtitle={<Mono className="text-small text-ink-4">{auditUrl}</Mono>}
        actions={
          <>
            <Button asChild>
              <a href={`https://www.${auditUrl}`} target="_blank" rel="noreferrer">
                <ExternalLink size={16} aria-hidden />
                View live page
              </a>
            </Button>
            <Button variant="primary">
              <Download size={16} aria-hidden />
              Export
            </Button>
          </>
        }
      />

      <Callout tone="warning" title="Sample data">
        The page audit crawl isn&apos;t loaded yet. This page shows what an audit of a{' '}
        {project.name} category page will look like, with made-up figures.
      </Callout>

      <Card>
        <CardHeader
          title="Content elements"
          actions={
            <span className="text-small text-ink-4">
              Compared with each competitor's matched page
            </span>
          }
        />
        <ContentElementsTable elements={contentElements.map((e) => mockRow(e))} />
      </Card>

      <Card>
        <CardHeader title="Structured data" />
        <div className="flex flex-wrap border-t border-line-faint">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col">
            {schemaTypes.map((s) => (
              <ListRow
                key={s.name}
                selected={s.name === schemaName}
                onSelect={() => setSchemaName(s.name)}
                title={<span className="font-mono font-medium">{s.name}</span>}
                description={s.purpose}
                trailing={
                  <span className="inline-flex gap-2">
                    <Pill>{s.priority} priority</Pill>
                    <ElementStatusPill status={s.status} />
                  </span>
                }
              />
            ))}
          </div>
          <CodeBlock
            className="flex-[1_1_420px] border-l border-line-faint"
            title={`${schema.name} markup`}
            code={schema.code}
            copyText={`<script type="application/ld+json">\n${schema.code}\n</script>`}
          />
        </div>
      </Card>

      <section className="flex flex-wrap gap-5">
        <Card className="flex-[1_1_440px]">
          <CardHeader
            size="md"
            title="Technical SEO"
            count={`${passed} of ${technicalChecks.length} passing`}
          />
          {technicalChecks.map((c) => (
            <ListRow
              key={c.label}
              leading={<CheckIcon passed={c.passed} />}
              title={c.label}
              description={c.passed ? undefined : c.fix}
              trailing={c.value}
            />
          ))}
        </Card>

        <Card className="flex-[1_1_440px]">
          <CardHeader
            size="md"
            title="Internal linking opportunities"
            addon={
              <InfoTip content="Pages that should link here, ranked by their organic traffic" />
            }
          />
          {linkOpportunities.map((l) => (
            <ListRow
              key={l.from}
              title={<Mono className="block truncate text-label text-ink">{l.from}</Mono>}
              description={
                <span className="inline-flex gap-3">
                  <span>
                    Anchor text: <span className="text-ink-3">{l.anchor}</span>
                  </span>
                  <span className="tabular-nums">{l.visits} visits</span>
                </span>
              }
              trailing={
                added.includes(l.from) ? (
                  <span className="inline-flex items-center gap-1.5 text-small text-brand">
                    <Check size={14} aria-hidden />
                    Added
                  </span>
                ) : (
                  <Button size="sm" onClick={() => setAdded((a) => [...a, l.from])}>
                    Add link
                  </Button>
                )
              }
            />
          ))}
        </Card>
      </section>
    </>
  );
}
