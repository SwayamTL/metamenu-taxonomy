import type { Meta, StoryObj } from '@storybook/react-vite';
import { Breadcrumb, BreadcrumbItem } from './Breadcrumb';
import { PathCrumbs } from './PathCrumbs';
import { CodeBlock, Mono } from './Code';

const meta: Meta = {
  title: 'Primitives/Paths and code',
  component: Breadcrumb,
  subcomponents: { BreadcrumbItem, PathCrumbs, CodeBlock, Mono },
};
export default meta;

export const Breadcrumbs: StoryObj = {
  render: () => (
    <Breadcrumb>
      <BreadcrumbItem>Appliances</BreadcrumbItem>
      <BreadcrumbItem asChild>
        <a href="#refrigerators">Refrigerators</a>
      </BreadcrumbItem>
      <BreadcrumbItem current>French door refrigerators</BreadcrumbItem>
    </Breadcrumb>
  ),
};

export const CategoryPath: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4">
      <PathCrumbs parts={['Home', 'Appliances', 'Refrigeration', 'Refrigerators', 'Full size', 'French door']} />
      <div className="rounded-lg bg-info-wash p-4">
        <PathCrumbs variant="onTint" parts={['Home', 'Appliances', 'Refrigerators', 'French door refrigerators']} />
      </div>
      <Mono className="text-ink-4">ajmadison.com/refrigerators/french-door</Mono>
    </div>
  ),
};

export const Code: StoryObj = {
  render: () => (
    <CodeBlock
      title="CollectionPage markup"
      className="rounded-lg border border-line-faint"
      code={`{\n  "@context": "https://schema.org",\n  "@type": "CollectionPage",\n  "name": "French Door Refrigerators"\n}`}
    />
  ),
};
