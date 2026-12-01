import { useSyncExternalStore } from 'react';

export type ToastTone = 'neutral' | 'success' | 'error';

export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
}

/**
 * A tiny global toast queue. Call `toast()` from anywhere (mutations included);
 * `<Toaster />` (rendered once in main.tsx) shows them.
 */
let toasts: ToastMessage[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export function toast(message: {
  title: string;
  description?: string;
  tone?: ToastTone;
  action?: ToastMessage['action'];
}) {
  toasts = [...toasts, { tone: 'neutral', ...message, id: nextId++ }];
  emit();
}

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Drop every toast (tests). */
export function resetToasts() {
  toasts = [];
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useToasts(): ToastMessage[] {
  return useSyncExternalStore(subscribe, () => toasts);
}
