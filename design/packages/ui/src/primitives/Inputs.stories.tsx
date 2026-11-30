import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Search } from 'lucide-react';
import { SegmentedControl } from './SegmentedControl';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs';
import { Switch } from './Switch';
import { TextField } from './TextField';
import { InfoTip } from './Tooltip';

const meta: Meta = {
  title: 'Primitives/Inputs and navigation',
  component: SegmentedControl,
  subcomponents: { Tabs, TabsTrigger, Switch, TextField },
};
export default meta;

export const Segmented: StoryObj = {
  render: function Render() {
    const [range, setRange] = useState<'6m' | '1y' | '2y'>('2y');
    const [filter, setFilter] = useState('all');
    return (
      <div className="flex flex-col items-start gap-4">
        <SegmentedControl
          aria-label="Range"
          value={range}
          onValueChange={setRange}
          options={[
            { value: '6m', label: '6M' },
            { value: '1y', label: '1Y' },
            { value: '2y', label: '2Y' },
          ]}
        />
        <SegmentedControl
          aria-label="Filter by action type"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'new', label: 'New pages' },
            { value: 'struct', label: 'Structure' },
            { value: 'fix', label: 'Page fixes' },
          ]}
        />
      </div>
    );
  },
};

export const UnderlineTabs: StoryObj = {
  render: () => (
    <Tabs defaultValue="overview">
      <TabsList aria-label="Subcategory sections">
        <TabsTrigger value="overview">Overview and structure</TabsTrigger>
        <TabsTrigger value="kw">Keywords</TabsTrigger>
        <TabsTrigger value="audit">Page audit and schema</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="pt-6 text-body">
        Overview panel
      </TabsContent>
      <TabsContent value="kw" className="pt-6 text-body">
        Keywords panel
      </TabsContent>
      <TabsContent value="audit" className="pt-6 text-body">
        Audit panel
      </TabsContent>
    </Tabs>
  ),
};

export const Switches: StoryObj = {
  render: function Render() {
    const [a, setA] = useState(true);
    const [b, setB] = useState(false);
    return (
      <div className="flex w-72 flex-col gap-4">
        <Switch label="Exclude branded" checked={a} onCheckedChange={setA} />
        <Switch
          label='Exclude "Other"'
          labelAddon={<InfoTip content="Other covers pages we could not classify." />}
          checked={b}
          onCheckedChange={setB}
        />
        <Switch label="Show content gaps" spread checked={a} onCheckedChange={setA} />
        <Switch label="Disabled" checked={false} onCheckedChange={() => {}} disabled />
      </div>
    );
  },
};

export const TextFields: StoryObj = {
  render: () => (
    <div className="flex w-96 flex-col gap-4">
      <TextField label="Site" placeholder="example.com" leadingIcon={<Search size={16} aria-hidden />} />
      <TextField label="Or paste a URL" hideLabel size="sm" placeholder="Or paste a URL" />
    </div>
  ),
};
