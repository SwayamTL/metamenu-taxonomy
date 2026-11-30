import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActionTypePill, ElementStatusPill, MatchPill, RankingStatusPill, type RankingStatus } from './StatusPills';
import { BucketCard } from './BucketCard';
import { PlanToggleButton } from './PlanToggleButton';
import { PageMatchPicker } from './PageMatchPicker';
import { PathEditor } from './PathEditor';
import { ProposalCard } from './ProposalCard';
import { Well } from '../layout/Card';

const meta: Meta = {
  title: 'Patterns/Domain patterns',
  component: BucketCard,
  subcomponents: {
    RankingStatusPill,
    ElementStatusPill,
    MatchPill,
    ActionTypePill,
    PlanToggleButton,
    PageMatchPicker,
    PathEditor,
    ProposalCard,
  },
};
export default meta;

export const StatusVocabulary: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        {(['performing', 'potential', 'not-ranking', 'gap'] as const).map((s) => (
          <RankingStatusPill key={s} status={s} />
        ))}
      </div>
      <div className="flex gap-2">
        {(['present', 'partial', 'missing'] as const).map((s) => (
          <ElementStatusPill key={s} status={s} />
        ))}
      </div>
      <div className="flex gap-2">
        <MatchPill state="yours" />
        <MatchPill state="auto" confidence={98} />
        <MatchPill state="review" confidence={71} />
        <MatchPill state="confirmed" />
        <MatchPill state="changed" />
        <MatchPill state="rejected" />
      </div>
      <div className="flex gap-2">
        {(['new-page', 'structure', 'page-fix'] as const).map((t) => (
          <ActionTypePill key={t} type={t} />
        ))}
      </div>
    </div>
  ),
};

export const Buckets: StoryObj = {
  render: function Render() {
    const [filter, setFilter] = useState<RankingStatus | null>('potential');
    const buckets = [
      ['performing', 14, '41.2K'],
      ['potential', 23, '168.4K'],
      ['not-ranking', 9, '37.9K'],
      ['gap', 6, '14.6K'],
    ] as const;
    return (
      <Well columns={4}>
        {buckets.map(([status, count, traffic]) => (
          <BucketCard
            key={status}
            status={status}
            count={count}
            traffic={traffic}
            info="How this bucket is defined"
            selected={filter === status}
            onSelect={() => setFilter(filter === status ? null : status)}
          />
        ))}
      </Well>
    );
  },
};

export const PlanToggle: StoryObj = {
  render: function Render() {
    const [a, setA] = useState(false);
    const [b, setB] = useState(true);
    return (
      <div className="flex gap-3">
        <PlanToggleButton added={a} onToggle={setA} addLabel="+ Add" />
        <PlanToggleButton
          added={b}
          onToggle={setB}
          size="md"
          variant="primary"
          withIcon
          addLabel="Add to action plan"
          addedLabel="In action plan"
        />
      </div>
    );
  },
};

export const MatchPicker: StoryObj = {
  render: function Render() {
    const [result, setResult] = useState('');
    return (
      <div className="flex flex-col gap-3">
        <PageMatchPicker
          title="Choose the right Lowe's page"
          candidates={[
            { id: '1', name: 'Counter Depth French Door', url: 'lowes.com/pl/refrigerators/french-door-counter-depth/4294857960', meta: '7,400 visits a month · avg. position 4.0' },
            { id: '2', name: '4 Door Refrigerators', url: 'lowes.com/pl/refrigerators/4-door-refrigerators/4294857962', meta: '3,900 visits a month · avg. position 5.2' },
            { id: '3', name: 'French Door with Ice Maker', url: 'lowes.com/pl/refrigerators/french-door-ice-maker/4294857964', meta: '2,100 visits a month · avg. position 7.3' },
          ]}
          onUse={(choice) => setResult(JSON.stringify(choice))}
          onCancel={() => setResult('cancelled')}
        />
        <output className="font-mono text-caption text-muted">{result}</output>
      </div>
    );
  },
};

export const BreadcrumbEditor: StoryObj = {
  render: function Render() {
    const [levels, setLevels] = useState(['Home', 'Appliances', 'Refrigerators', 'French door refrigerators']);
    return (
      <div className="rounded-lg border border-info-wash-line bg-info-wash p-4">
        <PathEditor value={levels} onChange={setLevels} />
      </div>
    );
  },
};

export const Proposal: StoryObj = {
  render: function Render() {
    const [added, setAdded] = useState(true);
    return (
      <div className="grid grid-cols-2 gap-3">
        <ProposalCard
          name="36 inch French door refrigerators"
          url="/refrigerators/french-door/36-inch"
          need="Shoppers replacing a fridge in a fixed 36 inch opening."
          volume="12,100"
          competitors="Home Depot, Lowe’s, Abt"
          action={<PlanToggleButton added={added} onToggle={setAdded} />}
        />
      </div>
    );
  },
};
