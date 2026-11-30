import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionTypePill, ElementStatusPill, MatchPill, RankingStatusPill } from './StatusPills';
import { BucketCard } from './BucketCard';
import { PlanToggleButton } from './PlanToggleButton';
import { PageMatchPicker } from './PageMatchPicker';
import { PathEditor } from './PathEditor';

describe('status pills', () => {
  it('maps domain states to labels and tones', () => {
    render(
      <>
        <RankingStatusPill status="potential" />
        <ElementStatusPill status="missing" />
        <MatchPill state="review" confidence={71} />
        <ActionTypePill type="new-page" />
      </>,
    );
    expect(screen.getByText('Ranking potential')).toHaveClass('bg-warning');
    expect(screen.getByText('Missing')).toHaveClass('bg-danger');
    expect(screen.getByText('71% match')).toHaveClass('bg-warning');
    expect(screen.getByText('New page')).toHaveClass('bg-info');
  });
});

describe('BucketCard', () => {
  it('toggles selection and keeps the info tip outside the button', async () => {
    const onSelect = vi.fn();
    render(
      <BucketCard
        status="gap"
        count={6}
        traffic="14.6K"
        info="Competitors rank and you have no page"
        selected
        onSelect={onSelect}
      />,
    );
    const card = screen.getByRole('button', { pressed: true });
    expect(card).toHaveTextContent('Content gap');
    await userEvent.click(card);
    expect(onSelect).toHaveBeenCalled();
    const info = screen.getByRole('button', { name: 'Competitors rank and you have no page' });
    expect(card).not.toContainElement(info);
  });
});

describe('PlanToggleButton', () => {
  it('switches label and pressed state', async () => {
    function Harness() {
      const [added, setAdded] = useState(false);
      return <PlanToggleButton added={added} onToggle={setAdded} addLabel="+ Add" />;
    }
    render(<Harness />);
    const btn = screen.getByRole('button', { name: '+ Add' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(btn);
    expect(screen.getByRole('button', { name: 'In plan' })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('PageMatchPicker', () => {
  const candidates = [
    { id: 'a', name: 'Counter Depth French Door', url: 'lowes.com/pl/a', meta: '7,400 visits' },
    { id: 'b', name: '4 Door Refrigerators', url: 'lowes.com/pl/b', meta: '3,900 visits' },
  ];

  it('requires a choice, then returns the picked candidate', async () => {
    const onUse = vi.fn();
    render(<PageMatchPicker title="Choose the right Lowe's page" candidates={candidates} onUse={onUse} onCancel={() => {}} />);
    const use = screen.getByRole('button', { name: 'Use this page' });
    expect(use).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /4 Door Refrigerators/ }));
    expect(screen.getByRole('button', { name: /4 Door Refrigerators/ })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(use);
    expect(onUse).toHaveBeenCalledWith({ kind: 'candidate', id: 'b' });
  });

  it('prefers a pasted URL and supports cancel', async () => {
    const onUse = vi.fn();
    const onCancel = vi.fn();
    render(<PageMatchPicker title="Pick" candidates={candidates} onUse={onUse} onCancel={onCancel} />);
    await userEvent.type(screen.getByLabelText('Or paste a URL'), 'https://lowes.com/x{Enter}');
    expect(onUse).toHaveBeenCalledWith({ kind: 'url', url: 'https://lowes.com/x' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('PathEditor', () => {
  function Harness({ initial }: { initial: string[] }) {
    const [levels, setLevels] = useState(initial);
    return (
      <>
        <PathEditor value={levels} onChange={setLevels} />
        <output>{levels.join(' / ')}</output>
      </>
    );
  }

  it('edits, adds above the page and removes levels', async () => {
    render(<Harness initial={['Home', 'Appliances', 'French door']} />);
    const out = () => screen.getByRole('status');
    await userEvent.clear(screen.getByLabelText('Level 2'));
    await userEvent.type(screen.getByLabelText('Level 2'), 'Kitchen');
    expect(out()).toHaveTextContent('Home / Kitchen / French door');
    await userEvent.click(screen.getByRole('button', { name: 'Add level' }));
    expect(out()).toHaveTextContent('Home / Kitchen / New level / French door');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Home' }));
    expect(out()).toHaveTextContent('Kitchen / New level / French door');
  });

  it('never removes the last remaining level', () => {
    render(<Harness initial={['French door']} />);
    expect(screen.getByRole('button', { name: 'Remove French door' })).toBeDisabled();
  });
});
