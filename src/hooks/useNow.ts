import { useEffect, useState } from 'react';

/**
 * Returns a live local `Date` that refreshes periodically so calendar boundaries
 * stay aligned with the system clock without requiring a page reload.
 */
export function useNow(refreshIntervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), refreshIntervalMs);
    return () => window.clearInterval(timer);
  }, [refreshIntervalMs]);

  return now;
}
