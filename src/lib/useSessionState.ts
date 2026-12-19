import { useEffect, useState } from 'react';

/** useState that survives page reloads within the same browser tab (sessionStorage). */
export function useSessionState<T>(key: string, initial: T) {
  const storageKey = `deu-ui:${key}`;
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      /* storage full or disabled: keep in memory only */
    }
  }, [storageKey, value]);
  return [value, setValue] as const;
}
