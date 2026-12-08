import type { QueryClient } from '@tanstack/react-query';
import { queryKeys } from './queryKeys';
import { TAB_INFORMATION_REFETCH_MS } from './tabInformation';

/**
 * A content script registers a moment after its page loads, so the first
 * popup query can fail while the script is still booting. Retrying for a few
 * seconds covers that window instead of flashing an error page.
 */
export const RETRY = { retry: 15, retryDelay: 250 } as const;

/**
 * Polls while the query is healthy. A query that errored stops polling and
 * waits for an explicit refetch, so a dead tab is not hammered forever.
 */
export function pollWhileHealthy(
    query: { state: { status: string } },
    intervalMs: number = TAB_INFORMATION_REFETCH_MS,
): number | false {
    return query.state.status === 'error' ? false : intervalMs;
}

/**
 * Refreshes every view that renders sync state.
 *
 * Starting or stopping a sync changes which Discord tab a source drives, and
 * the source popup, the Discord popup and the selector all display that.
 */
export function invalidateSyncState(queryClient: QueryClient): void {
    void queryClient.invalidateQueries({
        queryKey: queryKeys.discordTabInformation,
    });
    void queryClient.invalidateQueries({
        queryKey: queryKeys.sourceTabInformation,
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.discordTabs });
    void queryClient.invalidateQueries({
        queryKey: queryKeys.playbackTimestamp,
    });
}

/** Refreshes the source card and the list of Discord tabs it can drive. */
export function invalidateSourceView(queryClient: QueryClient): void {
    void queryClient.invalidateQueries({
        queryKey: queryKeys.sourceTabInformation,
    });
    void queryClient.invalidateQueries({
        queryKey: queryKeys.playbackTimestamp,
    });
    void queryClient.invalidateQueries({ queryKey: queryKeys.discordTabs });
}
