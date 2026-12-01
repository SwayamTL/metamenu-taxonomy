import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Pill } from './Pill';
import { StatusChip, type WorkStatus } from './StatusChip';
import { InfoTip, Tooltip } from './Tooltip';
import { Avatar, AvatarStack } from './Avatar';
import { Spinner, Truncate } from './Text';
import { Button } from './Button';
import { Skeleton } from './Skeleton';
import { Toast, ToastProvider, ToastViewport } from './Toast';

const meta: Meta = {
  title: 'Primitives/Status and feedback',
  component: Pill,
  subcomponents: {
    StatusChip,
    Tooltip,
    InfoTip,
    Avatar,
    AvatarStack,
    Truncate,
    Spinner,
    Skeleton,
    Toast,
  },
};
export default meta;

const tones = ['neutral', 'success', 'warning', 'danger', 'info', 'brand'] as const;

export const Pills: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4">
      {(['soft', 'outline'] as const).map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          {tones.map((tone) => (
            <Pill key={tone} variant={variant} tone={tone}>
              {tone}
            </Pill>
          ))}
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Pill size="sm">Primary</Pill>
        <Pill size="md" tone="warning">
          2 levels deeper
        </Pill>
        <Pill size="lg" tone="warning">
          Ranking potential
        </Pill>
      </div>
    </div>
  ),
};

export const StatusChips: StoryObj = {
  render: function Render() {
    const [status, setStatus] = useState<WorkStatus>('todo');
    return (
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip status={status} onStatusChange={setStatus} />
        <span className="text-small text-muted">← click to cycle</span>
        <StatusChip status="done">
          <span className="tabular-nums">1</span>
        </StatusChip>
        <StatusChip status="in-progress">
          <span className="tabular-nums">2</span>
        </StatusChip>
        <StatusChip status="todo">
          <span className="tabular-nums">5</span>
        </StatusChip>
      </div>
    );
  },
};

export const Tooltips: StoryObj = {
  render: () => (
    <div className="flex items-center gap-8 py-10">
      <span className="inline-flex items-center gap-1.5 text-body text-ink-3">
        Authority score
        <InfoTip content="Strength of your backlink profile on a 0 to 100 scale" />
      </span>
      <Tooltip content="ajmadison.com/refrigerators/full-size/french-door" maxWidth={320}>
        <span tabIndex={0} className="font-mono text-caption text-muted">
          ajmadison.com/…/french-door
        </span>
      </Tooltip>
      <Tooltip content="Page type rules" side="bottom">
        <Button size="sm">Hover me</Button>
      </Tooltip>
    </div>
  ),
};

export const Avatars: StoryObj = {
  render: () => (
    <div className="flex items-center gap-4">
      <Avatar initials="AJ" />
      <AvatarStack initials={['HD', 'L', 'A']} />
    </div>
  ),
};

export const TextUtilities: StoryObj = {
  render: () => (
    <div className="flex w-64 flex-col gap-3">
      <Truncate>French door refrigerators with ice maker and craft ice</Truncate>
      <Truncate lines={2} className="text-small">
        Remove this level and move its 6 categories up to Appliances, then redirect old URLs.
      </Truncate>
      <Spinner />
    </div>
  ),
};

export const Skeletons: StoryObj = {
  render: () => (
    <div aria-busy="true" aria-label="Loading example" className="flex w-80 flex-col gap-3">
      <Skeleton shape="text" className="w-24" />
      <Skeleton shape="text" className="h-8 w-48" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    </div>
  ),
};

export const Toasts: StoryObj = {
  render: function Render() {
    const [open, setOpen] = useState<Array<'neutral' | 'success' | 'error'>>([]);
    return (
      <ToastProvider swipeDirection="right">
        <div className="flex gap-2">
          {(['neutral', 'success', 'error'] as const).map((tone) => (
            <Button key={tone} size="sm" onClick={() => setOpen((o) => [...o, tone])}>
              Show {tone}
            </Button>
          ))}
        </div>
        {open.map((tone, i) => (
          <Toast
            key={i}
            tone={tone}
            title={
              tone === 'error' ? "Couldn't add it to the action plan" : 'Added to the action plan'
            }
            description="Create a category page for Refrigerators"
            onOpenChange={(o) => !o && setOpen((all) => all.filter((_, j) => j !== i))}
          />
        ))}
        <ToastViewport />
      </ToastProvider>
    );
  },
};
