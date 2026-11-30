import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** Teach tailwind-merge the custom token names so `text-body` isn't mistaken for a colour. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        'caption',
        'label',
        'small',
        'body',
        'lead',
        'title',
        'heading',
        'metric-sm',
        'metric',
        'metric-lg',
        'metric-xl',
        'display-sm',
        'display',
      ],
      shadow: ['card', 'tile', 'tile-active', 'panel', 'button', 'segment', 'pop', 'tooltip', 'thumb'],
      tracking: ['display', 'metric', 'heading'],
    },
  },
});

/** Merge class names, letting later Tailwind utilities override earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
