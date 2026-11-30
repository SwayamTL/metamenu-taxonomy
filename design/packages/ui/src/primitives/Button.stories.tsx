import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Copy, Download, X } from 'lucide-react';
import { Button } from './Button';
import { IconButton } from './IconButton';

const meta: Meta<typeof Button> = {
  title: 'Primitives/Button',
  component: Button,
  subcomponents: { IconButton },
  args: { children: 'Export', variant: 'primary', size: 'md' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'ghost', 'text'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Playground: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      {(['sm', 'md', 'lg'] as const).map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary" size={size}>
            <Download size={16} aria-hidden />
            Export
          </Button>
          <Button variant="secondary" size={size}>
            <Copy size={16} aria-hidden />
            Copy as brief
          </Button>
          <Button variant="ghost" size={size}>
            Ghost
          </Button>
          <Button variant="text" size={size}>
            Not a match
          </Button>
          <Button variant="primary" size={size} disabled>
            Disabled
          </Button>
        </div>
      ))}
    </div>
  ),
};

export const ToggleAdded: Story = {
  name: 'Toggle ("Added" state)',
  render: function Render() {
    const [on, setOn] = useState(true);
    return (
      <div className="flex gap-2.5">
        <Button size="sm" pressed={on} onClick={() => setOn(!on)}>
          {on ? 'In plan' : '+ Add'}
        </Button>
        <Button variant="primary" pressed={!on} onClick={() => setOn(!on)}>
          {!on ? 'In action plan' : 'Add to action plan'}
        </Button>
      </div>
    );
  },
};

export const AsLink: Story = {
  render: () => (
    <Button asChild variant="secondary" size="sm">
      <a href="#open">Open</a>
    </Button>
  ),
};

export const IconButtons: StoryObj<typeof IconButton> = {
  render: () => (
    <div className="flex items-center gap-3">
      {(['xs', 'sm', 'md', 'lg'] as const).map((size) => (
        <IconButton key={size} size={size} aria-label={`Remove (${size})`}>
          <X size={14} aria-hidden />
        </IconButton>
      ))}
      <IconButton variant="outline" aria-label="Page type rules">
        <Copy size={16} aria-hidden />
      </IconButton>
    </div>
  ),
};
