import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';
import { IconButton } from './IconButton';
import { Pill } from './Pill';
import { StatusChip, type WorkStatus } from './StatusChip';
import { InfoTip } from './Tooltip';
import { SegmentedControl } from './SegmentedControl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs';
import { Switch } from './Switch';
import { TextField } from './TextField';
import { Breadcrumb, BreadcrumbItem } from './Breadcrumb';
import { PathCrumbs } from './PathCrumbs';
import { CodeBlock } from './Code';
import { Truncate } from './Text';
import { Skeleton } from './Skeleton';
import { Toast, ToastProvider, ToastViewport } from './Toast';
import { CountTabs } from './CountTabs';
import { Select } from './Select';

describe('Button', () => {
  it('is a type=button by default and fires onClick', async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Export</Button>);
    const btn = screen.getByRole('button', { name: 'Export' });
    expect(btn).toHaveAttribute('type', 'button');
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('exposes aria-pressed only when used as a toggle', () => {
    const { rerender } = render(<Button>Plain</Button>);
    expect(screen.getByRole('button')).not.toHaveAttribute('aria-pressed');
    rerender(<Button pressed>Added</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button').className).toContain('bg-success');
  });

  it('renders a link with asChild', () => {
    render(
      <Button asChild variant="primary">
        <a href="/plan">Open</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Open' });
    expect(link).toHaveAttribute('href', '/plan');
    expect(link).not.toHaveAttribute('type');
    expect(link.className).toContain('bg-brand');
  });
});

describe('IconButton', () => {
  it('has an accessible name', () => {
    render(<IconButton aria-label="Remove row">×</IconButton>);
    expect(screen.getByRole('button', { name: 'Remove row' })).toBeInTheDocument();
  });
});

describe('Pill', () => {
  it('maps tones to colour classes', () => {
    render(<Pill tone="warning">Ranking potential</Pill>);
    expect(screen.getByText('Ranking potential').className).toContain('bg-warning');
  });
});

describe('StatusChip', () => {
  it('is static text without a handler', () => {
    render(<StatusChip status="done" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Done')).toBeInTheDocument();
  });

  it('cycles To do → In progress → Done → To do', async () => {
    function Harness() {
      const [status, setStatus] = useState<WorkStatus>('todo');
      return <StatusChip status={status} onStatusChange={setStatus} />;
    }
    render(<Harness />);
    const chip = () => screen.getByRole('button');
    expect(chip()).toHaveAccessibleName('Status: To do. Select to change.');
    await userEvent.click(chip());
    expect(chip()).toHaveTextContent('In progress');
    await userEvent.click(chip());
    expect(chip()).toHaveTextContent('Done');
    await userEvent.click(chip());
    expect(chip()).toHaveTextContent('To do');
  });
});

describe('InfoTip', () => {
  it('shows its tooltip on keyboard focus', async () => {
    render(<InfoTip content="Monthly organic and paid traffic" />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Monthly organic and paid traffic' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Monthly organic and paid traffic',
    );
  });
});

describe('SegmentedControl', () => {
  function Harness() {
    const [value, setValue] = useState<'6m' | '1y' | '2y'>('2y');
    return (
      <>
        <SegmentedControl
          aria-label="Range"
          value={value}
          onValueChange={setValue}
          options={[
            { value: '6m', label: '6M' },
            { value: '1y', label: '1Y' },
            { value: '2y', label: '2Y' },
          ]}
        />
        <output>{value}</output>
      </>
    );
  }

  it('selects with click and never deselects the active item', async () => {
    render(<Harness />);
    expect(screen.getByRole('radiogroup', { name: 'Range' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: '6M' }));
    expect(screen.getByRole('status')).toHaveTextContent('6m');
    await userEvent.click(screen.getByRole('radio', { name: '6M' }));
    expect(screen.getByRole('status')).toHaveTextContent('6m');
    expect(screen.getByRole('radio', { name: '6M' })).toHaveAttribute('aria-checked', 'true');
  });

  it('moves focus with arrow keys', async () => {
    render(<Harness />);
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: '2Y' })).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: '1Y' })).toHaveFocus();
  });
});

describe('Tabs', () => {
  it('switches panels and supports arrow keys', async () => {
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Sections">
          <TabsTrigger value="a">Overview</TabsTrigger>
          <TabsTrigger value="b">Keywords</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Overview panel</TabsContent>
        <TabsContent value="b">Keywords panel</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Overview panel');
    await userEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Keywords' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Keywords panel');
  });
});

describe('Switch', () => {
  it('is labelled and toggles', async () => {
    const onChange = vi.fn();
    render(<Switch label="Exclude branded" checked={false} onCheckedChange={onChange} />);
    const sw = screen.getByRole('switch', { name: 'Exclude branded' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('TextField', () => {
  it('associates the (visually hidden) label with the input', async () => {
    render(<TextField label="Or paste a URL" hideLabel placeholder="Or paste a URL" />);
    const input = screen.getByLabelText('Or paste a URL');
    await userEvent.type(input, 'https://example.com');
    expect(input).toHaveValue('https://example.com');
  });
});

describe('Breadcrumb and PathCrumbs', () => {
  it('inserts separators and marks the current item', () => {
    render(
      <Breadcrumb>
        <BreadcrumbItem>Appliances</BreadcrumbItem>
        <BreadcrumbItem current>Refrigerators</BreadcrumbItem>
      </Breadcrumb>,
    );
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(nav.querySelectorAll('li')).toHaveLength(3);
    expect(screen.getByText('Refrigerators')).toHaveAttribute('aria-current', 'page');
  });

  it('emphasises the last path level', () => {
    render(<PathCrumbs parts={['Home', 'Appliances', 'Refrigerators']} />);
    expect(screen.getByText('Refrigerators')).toHaveAttribute('aria-current', 'location');
    expect(screen.getAllByText('/')).toHaveLength(2);
  });
});

describe('CodeBlock', () => {
  it('copies to the clipboard and confirms', async () => {
    const user = userEvent.setup();
    render(
      <CodeBlock
        title="ItemList markup"
        code='{"@type":"ItemList"}'
        copyText="<script>x</script>"
      />,
    );
    await user.click(screen.getByRole('button', { name: /copy/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /copied/i })).toBeInTheDocument(),
    );
    await expect(navigator.clipboard.readText()).resolves.toBe('<script>x</script>');
  });
});

describe('Truncate', () => {
  it('adds a title with the full text', () => {
    render(<Truncate>French door refrigerators with ice maker</Truncate>);
    expect(screen.getByText('French door refrigerators with ice maker')).toHaveAttribute(
      'title',
      'French door refrigerators with ice maker',
    );
  });
});

describe('Skeleton', () => {
  it('is hidden from assistive tech', () => {
    const { container } = render(<Skeleton className="h-6" />);
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('Toast', () => {
  it('offers one follow-up action, e.g. Undo', async () => {
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Toast title="Removed from the plan" action={{ label: 'Undo', onClick: onUndo }} />
        <ToastViewport />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalledOnce();
  });

  it('shows its title and description and closes from the dismiss button', async () => {
    const onOpenChange = vi.fn();
    render(
      <ToastProvider>
        <Toast
          tone="error"
          title="Couldn't add it"
          description="Server said no"
          onOpenChange={onOpenChange}
        />
        <ToastViewport />
      </ToastProvider>,
    );
    expect(screen.getByText("Couldn't add it")).toBeInTheDocument();
    expect(screen.getByText('Server said no')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('CountTabs', () => {
  function Groups() {
    const [value, setValue] = useState<'perf' | 'gap'>('perf');
    return (
      <CountTabs
        label="Page groups"
        value={value}
        onValueChange={setValue}
        tabs={[
          { value: 'perf', label: 'Performing well', count: 4 },
          { value: 'gap', label: 'Content gap', count: 5 },
        ]}
      >
        <p>Showing {value}</p>
      </CountTabs>
    );
  }

  it('shows counts, selects by click and by arrow key, and labels the panel', async () => {
    render(<Groups />);
    const list = screen.getByRole('tablist', { name: 'Page groups' });
    expect(list).toBeInTheDocument();
    const perf = screen.getByRole('tab', { name: /^Performing well,\s?4$/ });
    const gap = screen.getByRole('tab', { name: /^Content gap,\s?5$/ });
    expect(perf).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: /^Performing well,\s?4$/ })).toHaveTextContent(
      'Showing perf',
    );

    await userEvent.click(gap);
    expect(gap).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Showing gap');

    gap.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(perf).toHaveFocus();
    expect(perf).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Select', () => {
  it('is a labelled native select that reports the picked value', async () => {
    const onValueChange = vi.fn();
    render(
      <Select
        label="Page type"
        hideLabel
        value="all"
        onValueChange={onValueChange}
        options={[
          { value: 'all', label: 'All page types' },
          { value: 'Collection', label: 'Collection' },
        ]}
      />,
    );
    const select = screen.getByRole('combobox', { name: 'Page type' });
    expect(select).toHaveValue('all');
    await userEvent.selectOptions(select, 'Collection');
    expect(onValueChange).toHaveBeenCalledWith('Collection');
  });
});
