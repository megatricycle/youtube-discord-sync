import {
    isFiniteNumber,
    isNullableString,
    isRecord,
    isSourceTabStatus,
    isTabStatus,
} from '../shared/guards';
import type { ManualSyncEntry, RegistryState, TabEntry } from '../types';
import { isSourceId } from './sources';

export function isTabEntry(value: unknown): value is TabEntry {
    if (!isRecord(value) || typeof value.tabId !== 'number') {
        return false;
    }

    if (typeof value.url !== 'string' || !isNullableString(value.error)) {
        return false;
    }

    if (value.type === 'discord') {
        return (
            isTabStatus(value.status) &&
            isNullableString(value.channelName) &&
            isNullableString(value.serverName)
        );
    }

    if (isSourceId(value.type)) {
        return (
            isSourceTabStatus(value.status) &&
            // Without this, a stored entry that lost its `metadata` key would
            // pass `metadata !== null` in the popup and render undefined.
            (value.metadata === null || isRecord(value.metadata)) &&
            // An offset that is `NaN` or infinite would be stored as `null` and
            // fail this check on the next load, dropping the whole registry.
            isFiniteNumber(value.offset) &&
            typeof value.isPaused === 'boolean' &&
            isNullableString(value.itemKey)
        );
    }

    return false;
}

export function isManualSyncEntry(value: unknown): value is ManualSyncEntry {
    return (
        isRecord(value) &&
        typeof value.currentDateTime === 'string' &&
        typeof value.anchorRealTime === 'number' &&
        typeof value.isPaused === 'boolean'
    );
}

export function isRegistryState(value: unknown): value is RegistryState {
    if (!isRecord(value) || !isRecord(value.tabs)) {
        return false;
    }

    if (!isRecord(value.syncSessions)) {
        return false;
    }

    const manualSyncs = value.manualSyncs ?? {};

    if (!isRecord(manualSyncs)) {
        return false;
    }

    // Absent from a snapshot that predates offset persistence; the loader fills
    // it in.
    const sourceOffsets = value.sourceOffsets ?? {};

    if (!isRecord(sourceOffsets)) {
        return false;
    }

    return (
        Object.values(value.tabs).every(isTabEntry) &&
        Object.values(value.syncSessions).every(
            (tabIds) =>
                Array.isArray(tabIds) &&
                tabIds.every((tabId) => isFiniteNumber(tabId)),
        ) &&
        Object.values(manualSyncs).every(isManualSyncEntry) &&
        Object.values(sourceOffsets).every(isFiniteNumber)
    );
}
