import { Toast, ToastProvider, ToastViewport } from '@metamenu/ui';
import { dismissToast, useToasts } from '../lib/toast';

/** Shows the messages queued with `toast()`. Rendered once, at the root. */
export function Toaster() {
  const toasts = useToasts();
  return (
    <ToastProvider swipeDirection="right">
      {toasts.map((t) => (
        <Toast
          key={t.id}
          tone={t.tone}
          title={t.title}
          description={t.description}
          action={t.action}
          onOpenChange={(open) => !open && dismissToast(t.id)}
        />
      ))}
      <ToastViewport />
    </ToastProvider>
  );
}
