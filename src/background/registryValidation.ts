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
            isNullableString(value.itemKey) &&
            // `missingTimeSeconds` was added later, so a snapshot written by a
            // previous build has no such key. Rejecting it would drop the whole
            // registry - and every live sync - on the next worker start.
            (value.missingTimeSeconds === undefined ||
                value.missingTimeSeconds === null ||
                isFiniteNumber(value.missingTimeSeconds))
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

/**
 * A snapshot as it may have been stored by an older build.
 *
 * The collections added later are optional here because they predate them. The
 * guard deliberately returns this rather than `RegistryState`: claiming the
 * fields exist would make the loader's `?? {}` look redundant, and the compiler
 * could no longer tell that filling them in is required.
 */
export type StoredRegistryState = Omit<
    RegistryState,
    'manualSyncs' | 'sourceOffsets'
> & {
    manualSyncs?: RegistryState['manualSyncs'];
    sourceOffsets?: RegistryState['sourceOffsets'];
};

export function isStoredRegistryState(
    value: unknown,
): value is StoredRegistryState {
    if (!isRecord(value) || !isRecord(value.tabs)) {
        return false;
    }

    if (!isRecord(value.syncSessions)) {
        return false;
    }

    if (value.manualSyncs !== undefined && !isRecord(value.manualSyncs)) {
        return false;
    }

    if (value.sourceOffsets !== undefined && !isRecord(value.sourceOffsets)) {
        return false;
    }

    return (
        Object.values(value.tabs).every(isTabEntry) &&
        Object.values(value.syncSessions).every(
            (tabIds) =>
                Array.isArray(tabIds) &&
                tabIds.every((tabId) => isFiniteNumber(tabId)),
        ) &&
        Object.values(value.manualSyncs ?? {}).every(isManualSyncEntry) &&
        Object.values(value.sourceOffsets ?? {}).every(isFiniteNumber)
    );
}
