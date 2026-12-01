import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

/** How a value is read from and written to a search param. */
export interface ParamCodec<T> {
  /** undefined = not a valid value: the default is used instead. */
  parse: (raw: string) => T | undefined;
  serialize: (value: T) => string;
}

/** One of a fixed set of strings, e.g. a tab or a filter. Anything else falls back to the default. */
export function enumParam<T extends string>(values: readonly T[]): ParamCodec<T> {
  return {
    parse: (raw) => (values.includes(raw as T) ? (raw as T) : undefined),
    serialize: (value) => value,
  };
}

export const stringParam: ParamCodec<string> = { parse: (raw) => raw, serialize: (v) => v };

/**
 * View state kept in the URL's search params (`?status=gap&tab=keywords`), so it survives a
 * reload, works with Back, and can be shared as a link.
 *
 * - The default value is never written: clean URLs, and links without the param still work.
 * - Changes replace the history entry, so Back leaves the screen instead of undoing each click.
 * - Other params are kept.
 */
export function useUrlState<T>(
  key: string,
  defaultValue: T,
  codec: ParamCodec<T>,
): [T, (value: T) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key);
  const value = raw === null ? defaultValue : (codec.parse(raw) ?? defaultValue);

  const setValue = useCallback(
    (next: T) => {
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          const serialized = codec.serialize(next);
          if (serialized === codec.serialize(defaultValue) || serialized === '') out.delete(key);
          else out.set(key, serialized);
          return out;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [codec, defaultValue, key, setParams],
  );

  return [value, setValue];
}

/**
 * Remove several params in one URL update (e.g. "Clear filters"). Two setters called back to back
 * would each start from the same old URL, and the second would undo the first.
 */
export function useClearUrlState() {
  const [, setParams] = useSearchParams();
  return useCallback(
    (keys: string[]) =>
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          keys.forEach((k) => out.delete(k));
          return out;
        },
        { replace: true, preventScrollReset: true },
      ),
    [setParams],
  );
}

/**
 * Free text kept in the URL, for a text box (e.g. a search filter). The box keeps its own value, so
 * every keystroke shows at once: a URL update lands a moment later, and a box that read the URL
 * directly would drop keys typed in between. The URL is only read back when something else changes
 * it (Back, a "Clear filters" button).
 */
export function useUrlText(key: string): [string, (value: string) => void] {
  const [urlValue, setUrlValue] = useUrlState(key, '', stringParam);
  const [text, setText] = useState(urlValue);
  const written = useRef(urlValue);

  useEffect(() => {
    if (urlValue !== written.current) {
      written.current = urlValue;
      setText(urlValue);
    }
  }, [urlValue]);

  const set = useCallback(
    (value: string) => {
      setText(value);
      written.current = value;
      setUrlValue(value);
    },
    [setUrlValue],
  );
  return [text, set];
}
