import { useCallback, useEffect, useRef, useState } from 'react';
import { SearchUnavailableError, searchSongs } from '../services/youtubeSearch';
import type { SongResult } from '../types';

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'done'; query: string; results: SongResult[]; keyProblem: string | null }
  | { status: 'unavailable'; query: string; keyProblem: string | null };

export function useSongSearch(apiKey: string) {
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const request = useRef<AbortController | null>(null);
  const activeQuery = useRef('');

  useEffect(() => () => request.current?.abort(), []);

  const clear = useCallback(() => {
    request.current?.abort();
    activeQuery.current = '';
    setState({ status: 'idle' });
  }, []);

  const search = useCallback(
    async (text: string) => {
      const query = text.trim();
      if (!query || query === activeQuery.current) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      activeQuery.current = query;
      setState({ status: 'loading', query });
      try {
        const outcome = await searchSongs(query, apiKey, controller.signal);
        if (!controller.signal.aborted) setState({ status: 'done', query, ...outcome });
      } catch (error) {
        if (controller.signal.aborted) return;
        activeQuery.current = '';
        const keyProblem = error instanceof SearchUnavailableError ? error.keyProblem : null;
        setState({ status: 'unavailable', query, keyProblem });
      }
    },
    [apiKey],
  );

  return { state, search, clear };
}
