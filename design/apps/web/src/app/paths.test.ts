import { describe, expect, it } from 'vitest';
import { linksFor, nodeHref } from './paths';

describe('nodeHref', () => {
  const links = linksFor(1);
  it('opens the root on All categories', () => {
    expect(nodeHref(links, { id: 1, level: 0, child_count: 29 })).toBe('/projects/1/categories');
  });
  it('opens a category on its Category screen', () => {
    expect(nodeHref(links, { id: 13, level: 1, child_count: 4 })).toBe('/projects/1/categories/13');
  });
  it('opens subcategories, and a category with nothing under it, on the Subcategory screen', () => {
    expect(nodeHref(links, { id: 40, level: 2, child_count: 3 })).toBe(
      '/projects/1/subcategories/40',
    );
    expect(nodeHref(links, { id: 41, level: 1, child_count: 0 })).toBe(
      '/projects/1/subcategories/41',
    );
  });
});
