import { useEffect, useState } from "react";
import type { FilterBy } from "../types";

/**
 * Load chart data whenever the selected period changes.
 *
 * Responses that arrive after the period changed again (or after unmount) are ignored.
 */
export const useChartData = <T>(fetcher: (filterBy: FilterBy) => Promise<T[]>, filterBy: FilterBy) => {
  const [data, setData] = useState<T[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    fetcher(filterBy)
      .then((result) => {
        if (active) setData(result);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
    // The fetcher comes from a memoized API client, only reload when the period changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterBy]);

  return { data, error };
};
