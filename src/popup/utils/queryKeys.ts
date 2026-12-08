import type { SourceId } from '../../types';

export const queryKeys = {
    sourceTabInformation: ['sourceTabInformation'] as const,
    discordTabInformation: ['discordTabInformation'] as const,
    discordTabs: ['discordTabs'] as const,
    sourceTabs: ['sourceTabs'] as const,
    playbackTimestamp: ['playbackTimestamp'] as const,
    manualSync: ['manualSync'] as const,
} as const;

export function sourceTabInformation(key: SourceId | number) {
    return [...queryKeys.sourceTabInformation, key] as const;
}

export function playbackTimestamp(tabId?: number) {
    return tabId === undefined
        ? queryKeys.playbackTimestamp
        : ([...queryKeys.playbackTimestamp, tabId] as const);
}

export function manualSync(tabId: number) {
    return [...queryKeys.manualSync, tabId] as const;
}
