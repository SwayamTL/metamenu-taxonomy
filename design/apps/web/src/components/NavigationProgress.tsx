import { useNavigation } from 'react-router';

/**
 * Thin bar along the top of the window while a route is loading (its code chunk downloading).
 * Data loads per section with its own placeholders, so this only shows on the first visit to a screen.
 */
export function NavigationProgress() {
  const navigation = useNavigation();
  if (navigation.state === 'idle') return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading page"
      className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-brand-soft"
    >
      <div className="h-full w-1/3 bg-brand motion-safe:animate-[nav-progress_1s_ease-in-out_infinite]" />
    </div>
  );
}
