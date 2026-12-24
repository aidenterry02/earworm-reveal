import { useCallback, useState } from 'react';

// Every app on username.github.io shares one localStorage, so keys carry this app's name.
const PREFIX = 'earworm-reveal.';

/** State that survives a reload. `read` repairs whatever was saved. */
export function useStoredState<T>(key: string, read: (saved: unknown) => T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return read(JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null'));
    } catch {
      return read(null);
    }
  });

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(next));
      } catch {
        // Private browsing can refuse storage. The value still works until the page closes.
      }
    },
    [key],
  );

  return [value, update] as const;
}
