import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TreeNav, type TreeNavNode } from './TreeNav';
import { NavItem, NavSection, ProjectSwitcher } from './Sidebar';
import { AppShell } from './AppShell';
import { PageHeader } from './PageHeader';
import { Card, CardHeader } from './Card';
import { Callout } from './Callout';
import { EmptyState } from './EmptyState';

const nodes: TreeNavNode[] = [
  {
    id: 'appl',
    label: 'Appliances',
    meta: '214',
    children: [
      {
        id: 'ref',
        label: 'Refrigerators',
        meta: '52',
        href: '#ref',
        children: [
          { id: 'fd', label: 'French door', href: '#fd' },
          { id: 'gar', label: 'Garage', gap: true, href: '#gar' },
          { id: 'ret', label: 'Retro', placement: 'added', href: '#ret' },
        ],
      },
      { id: 'cook', label: 'Cooking', meta: '64', children: [{ id: 'rng', label: 'Ranges' }] },
    ],
  },
  { id: 'out', label: 'Outdoor', meta: '46', children: [{ id: 'gr', label: 'Grills' }] },
];

function renderTree(props: Partial<Parameters<typeof TreeNav>[0]> = {}) {
  return render(
    <TreeNav
      label="Category tree"
      nodes={nodes}
      defaultExpandedIds={['appl', 'ref']}
      selectedId="ref"
      {...props}
    />,
  );
}

const item = (name: string) => screen.getByRole('treeitem', { name: new RegExp(`^${name}`) });

describe('TreeNav', () => {
  it('renders visible nodes with levels, selection and gap meta', () => {
    renderTree();
    expect(screen.getByRole('tree', { name: 'Category tree' })).toBeInTheDocument();
    expect(screen.getAllByRole('treeitem')).toHaveLength(7);
    expect(item('Refrigerators')).toHaveAttribute('aria-level', '2');
    expect(item('Refrigerators')).toHaveAttribute('aria-selected', 'true');
    expect(item('Refrigerators')).toHaveAttribute('aria-expanded', 'true');
    expect(item('French door')).not.toHaveAttribute('aria-expanded');
    expect(within(item('Garage')).getByText('Gap')).toBeInTheDocument();
  });

  it('marks nodes that are not on the site', () => {
    renderTree();
    expect(within(item('Retro')).getByText('(Not on your site yet)')).toBeInTheDocument();
    expect(within(item('French door')).queryByText(/Not on your site/)).not.toBeInTheDocument();
  });

  it('has a single tab stop on the selected node', async () => {
    renderTree();
    await userEvent.tab();
    expect(item('Refrigerators')).toHaveFocus();
    const tabbable = screen.getAllByRole('treeitem').filter((el) => el.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
  });

  it('supports arrow, Home and End navigation', async () => {
    renderTree();
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');
    expect(item('French door')).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(item('Appliances')).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(item('Outdoor')).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(item('Appliances')).toHaveFocus();
  });

  it('expands and collapses with Right/Left and moves to parent', async () => {
    renderTree();
    await userEvent.tab();
    await userEvent.keyboard('{End}{ArrowRight}');
    expect(item('Outdoor')).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{ArrowRight}');
    expect(item('Grills')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(item('Outdoor')).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(item('Outdoor')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('treeitem', { name: /Grills/ })).toBeNull();
  });

  it('toggles with the chevron button and reports controlled changes', async () => {
    const onExpandedChange = vi.fn();
    function Controlled() {
      const [ids, setIds] = useState(['appl']);
      return (
        <TreeNav
          label="Category tree"
          nodes={nodes}
          expandedIds={ids}
          onExpandedChange={(next) => {
            onExpandedChange(next);
            setIds(next);
          }}
        />
      );
    }
    render(<Controlled />);
    await userEvent.click(screen.getByRole('button', { name: 'Expand Refrigerators' }));
    expect(onExpandedChange).toHaveBeenLastCalledWith(['appl', 'ref']);
    expect(item('French door')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Collapse Refrigerators' }));
    expect(screen.queryByRole('treeitem', { name: /French door/ })).toBeNull();
  });

  it('activates the link with Enter and uses renderLink', async () => {
    const onOpen = vi.fn();
    renderTree({
      renderLink: (node, props) => (
        <a
          href={node.href ?? '#'}
          {...props}
          onClick={(e) => {
            e.preventDefault();
            onOpen(node.id);
          }}
        />
      ),
    });
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onOpen).toHaveBeenCalledWith('fd');
    expect(within(item('Refrigerators')).getByRole('link')).toHaveAttribute('aria-current', 'page');
  });
});

describe('Sidebar', () => {
  it('marks the active nav item and shows a count', () => {
    render(
      <NavSection label="Analysis">
        <NavItem href="/">Overview</NavItem>
        <NavItem href="/plan" active count={8}>
          Action plan
        </NavItem>
      </NavSection>,
    );
    const nav = screen.getByRole('navigation', { name: 'Analysis' });
    expect(within(nav).getByRole('link', { name: /Action plan/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(nav).getByText('8')).toBeInTheDocument();
  });

  it('puts icon and count inside an asChild link', () => {
    render(
      <NavItem asChild icon={<svg data-testid="icon" />} count={3}>
        <a href="/x">Competitors</a>
      </NavItem>,
    );
    const link = screen.getByRole('link', { name: /Competitors/ });
    expect(within(link).getByTestId('icon')).toBeInTheDocument();
    expect(link).toHaveTextContent('Competitors3');
  });

  it('calls onSwitch from the project switcher', async () => {
    const onSwitch = vi.fn();
    render(
      <ProjectSwitcher
        name="AJ Madison"
        domain="ajmadison.com"
        initials="AJ"
        onSwitch={onSwitch}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Switch project' }));
    expect(onSwitch).toHaveBeenCalled();
  });
});

describe('Page structure', () => {
  it('renders shell landmarks, header and card title', () => {
    render(
      <AppShell sidebar={<span>side</span>}>
        <PageHeader title="Overview" eyebrow="AJ Madison" actions={<button>Export</button>} />
        <Card>
          <CardHeader title="Actions" count={8} />
        </Card>
      </AppShell>,
    );
    expect(screen.getByRole('complementary', { name: 'App navigation' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Actions' })).toBeInTheDocument();
  });

  it('switches callout layout when a title is given', () => {
    const { rerender } = render(<Callout tone="warning">Inline note</Callout>);
    expect(screen.getByText('Inline note').closest('div')?.className).toContain('items-center');
    rerender(
      <Callout tone="brand" title="Recommended breadcrumb">
        Body
      </Callout>,
    );
    expect(screen.getByText('Recommended breadcrumb').className).toContain('text-brand');
  });
});

describe('EmptyState', () => {
  it('names a whole empty section with a heading', () => {
    render(
      <EmptyState title="No data for Refrigerators yet" aria-label="No data for this category">
        Comparisons appear here once the data is collected.
      </EmptyState>,
    );
    expect(screen.getByRole('region', { name: 'No data for this category' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'No data for Refrigerators yet' }),
    ).toBeInTheDocument();
  });

  it('inline: a plain box in place of a chart, no heading', () => {
    render(<EmptyState variant="inline" title="History not available" />);
    expect(screen.getByText('History not available')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
