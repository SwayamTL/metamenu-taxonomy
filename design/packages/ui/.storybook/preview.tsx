import type { Preview } from '@storybook/react-vite';
import '../src/styles/index.css';

const preview: Preview = {
  // Generates a docs page with a props table (from TypeScript types and JSDoc) for every component.
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    a11y: { test: 'error' },
    options: {
      storySort: { order: ['Foundations', 'Primitives', 'Layout', 'Data', 'Charts', 'Patterns'] },
    },
  },
  decorators: [
    (Story, context) =>
      context.parameters.bare ? (
        <Story />
      ) : (
        // Most components live inside the white main panel.
        <div className={context.viewMode === 'docs' ? 'bg-canvas p-4' : 'min-h-screen bg-canvas p-6'}>
          <div className="rounded-3xl border border-line bg-surface p-8 shadow-panel">
            <Story />
          </div>
        </div>
      ),
  ],
};

export default preview;
