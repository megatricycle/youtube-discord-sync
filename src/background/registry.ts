/**
 * The cross-tab registry: the single source of truth for which source and
 * Discord tabs the extension can see, what state each is in, and which Discord
 * tabs are following which source tab.
 *
 * A "source" is where a timestamp comes from (ex. YouTube). Discord is always
 * the target. The registry never looks inside a source's payload, so adding a
 * source does not change this file beyond the type union it is handed.
 *
 * Content scripts in different tabs cannot talk to each other, and the popup
 * used to infer a Discord tab's identity from its title. Instead, each content
 * script reports itself here, and everything else - the background's routing
 * and the popup - reads from this state.
 */
import type {
    DiscordTab,
    DiscordTabEntry,
    DiscordTabInformation,
    DiscordTabReport,
    ManualSyncEntry,
    ManualSyncInformation,
    ManualSyncUpdate,
    RegistryState,
    SourceSyncOptions,
    SourceTabEntry,
    SourceTabInformation,
    SourceTabInformationValid,
    SourceTabReport,
    SyncOwner,
    TabEntry,
    TabStatus,
} from '../types';
import { isSourceId } from './sources';

const REGISTRY_KEY = 'tabRegistry';

export type SyncBadgeTarget = {
    tabId: number;
    paused: boolean;
};

let state: RegistryState = { tabs: {}, syncSessions: {}, manualSyncs: {} };

/**
 * Playback timestamps change about four times a second, so they are kept in
 * memory only. They are intentionally lost on a service-worker restart: the
 * next `timeupdate` re-reports the current value within ~250ms.
 */
const latestTimestamps = new Map<number, string | null>();

const mutationListeners = new Set<() => void>();

export function onRegistryMutation(listener: () => void): void {
    mutationListeners.add(listener);
}

function notifyMutationListeners(): void {
    for (const listener of mutationListeners) {
        try {
            listener();
        } catch (error) {
            console.error('A registry mutation listener failed', error);
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Validation                                                                 */
/* -------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isNullableString(value: unknown): value is string | null {
    return value === null || typeof value === 'string';
}

function isTabStatus(value: unknown): value is TabStatus {
    return value === 'active' || value === 'invalid' || value === 'error';
}

/** Source tabs also have the `pending` bootstrap state; Discord tabs do not. */
function isSourceTabStatus(value: unknown): boolean {
    return isTabStatus(value) || value === 'pending';
}

function isTabEntry(value: unknown): value is TabEntry {
    if (!isRecord(value) || typeof value.tabId !== 'number') {
        return false;
    }

    if (!isTabStatus(value.status) || typeof value.url !== 'string') {
        return false;
    }

    if (!isNullableString(value.error)) {
        return false;
    }

    if (value.type === 'discord') {
        return (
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
            typeof value.offset === 'number' &&
            typeof value.isPaused === 'boolean' &&
            isNullableString(value.itemKey)
        );
    }

    return false;
}

function isRegistryState(value: unknown): value is RegistryState {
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

    return (
        Object.values(value.tabs).every(isTabEntry) &&
        Object.values(value.syncSessions).every(
            (tabIds) =>
                Array.isArray(tabIds) &&
                tabIds.every((tabId) => typeof tabId === 'number'),
        ) &&
        Object.values(manualSyncs).every(isManualSyncEntry)
    );
}

function isManualSyncEntry(value: unknown): value is ManualSyncEntry {
    return (
        isRecord(value) &&
        typeof value.currentDateTime === 'string' &&
        typeof value.anchorRealTime === 'number' &&
        typeof value.isPaused === 'boolean'
    );
}

/* -------------------------------------------------------------------------- */
/* Loading                                                                    */
/* -------------------------------------------------------------------------- */

async function persist(): Promise<void> {
    await chrome.storage.session.set({ [REGISTRY_KEY]: state });
}

async function tabExists(tabId: number): Promise<boolean> {
    try {
        await chrome.tabs.get(tabId);

        return true;
    } catch {
        return false;
    }
}

/** Drops entries left behind by tabs that closed while the worker was asleep. */
async function pruneDeadTabs(): Promise<void> {
    let changed = false;

    for (const [tabIdKey, entry] of Object.entries(state.tabs)) {
        if (await tabExists(entry.tabId)) {
            continue;
        }

        delete state.tabs[tabIdKey];
        dropSourceSyncSessions(entry.tabId);
        removeDiscordTabFromSourceSyncSessions(entry.tabId);
        delete state.manualSyncs[String(entry.tabId)];
        latestTimestamps.delete(entry.tabId);
        changed = true;
    }

    if (changed) {
        await persist();
    }
}

/**
 * Resolves once the stored registry has been loaded and pruned. Every read and
 * every mutation waits on it - otherwise the first popup query after a
 * service-worker restart would see an empty registry and report no open tabs.
 */
const ready: Promise<void> = chrome.storage.session
    .get(REGISTRY_KEY)
    .then((storedState) => {
        const stored = storedState[REGISTRY_KEY];

        if (isRegistryState(stored)) {
            state = stored;
            // Normalize a snapshot that predates manual syncs.
            state.manualSyncs ??= {};
        }
    })
    .then(pruneDeadTabs)
    .catch((error: unknown) => {
        console.error('Failed to load the tab registry', error);
    });

let queue: Promise<unknown> = ready;

/** Serializes read-modify-write cycles so concurrent reports cannot be lost. */
async function mutate<T>(update: () => T): Promise<T> {
    await ready;

    let result!: T;
    const operation = queue.then(async () => {
        result = update();
        await persist();
        notifyMutationListeners();
    });

    // Keep the chain alive even if a single write fails.
    queue = operation.catch(() => undefined);
    await operation;

    return result;
}

/* -------------------------------------------------------------------------- */
/* Entry lookups                                                              */
/* -------------------------------------------------------------------------- */

function sourceEntry(tabId: number): SourceTabEntry | null {
    const entry = state.tabs[String(tabId)];

    return entry && entry.type !== 'discord' ? entry : null;
}

function discordEntry(tabId: number): DiscordTabEntry | null {
    const entry = state.tabs[String(tabId)];

    return entry?.type === 'discord' ? entry : null;
}

function findSyncOwner(discordTabId: number): SyncOwner {
    if (state.manualSyncs[String(discordTabId)]) {
        return { kind: 'manual' };
    }

    const sourceTabId = findSourceTabIdForDiscordTab(discordTabId);

    return sourceTabId === null ? null : { kind: 'source', sourceTabId };
}

function isOwnedByAnother(discordTabId: number, self: SyncOwner): boolean {
    const owner = findSyncOwner(discordTabId);

    if (owner === null) {
        return false;
    }

    if (owner.kind === 'source' && self?.kind === 'source') {
        return owner.sourceTabId !== self.sourceTabId;
    }

    return owner.kind !== self?.kind;
}

/** `/channels/{guild}/{channel}` - a thread id is not part of the identity. */
function channelKey(url: string): string {
    try {
        const { pathname } = new URL(url);
        const match = pathname.match(/^\/channels\/([^/]+)\/([^/]+)/);

        return match ? `${match[1]}/${match[2]}` : pathname;
    } catch {
        return url;
    }
}

function findSourceTabIdForDiscordTab(discordTabId: number): number | null {
    for (const [sourceTabIdKey, discordTabIds] of Object.entries(
        state.syncSessions,
    )) {
        if (discordTabIds.includes(discordTabId)) {
            return Number(sourceTabIdKey);
        }
    }

    return null;
}

/* -------------------------------------------------------------------------- */
/* Source sync session bookkeeping (in-memory, called inside `mutate`)         */
/* -------------------------------------------------------------------------- */

function dropSourceSyncSessions(sourceTabId: number): void {
    delete state.syncSessions[String(sourceTabId)];
    latestTimestamps.delete(sourceTabId);
}

function removeDiscordTabFromSourceSyncSessions(discordTabId: number): void {
    for (const [sourceTabIdKey, discordTabIds] of Object.entries(
        state.syncSessions,
    )) {
        const remaining = discordTabIds.filter(
            (tabId) => tabId !== discordTabId,
        );

        if (remaining.length === discordTabIds.length) {
            continue;
        }

        if (remaining.length) {
            state.syncSessions[sourceTabIdKey] = remaining;
        } else {
            delete state.syncSessions[sourceTabIdKey];
        }
    }
}

/* -------------------------------------------------------------------------- */
/* Mutations                                                                  */
/* -------------------------------------------------------------------------- */

export async function recordSourceTab(
    tabId: number,
    report: SourceTabReport,
    timestamp: string | null,
    tabUrl: string | undefined,
): Promise<void> {
    await mutate(() => {
        const existing = sourceEntry(tabId);
        const wasActive = existing?.status === 'active';
        const previousKey = existing === null ? null : existing.itemKey;
        const nextKey = report.itemKey;

        state.tabs[String(tabId)] = {
            ...report,
            tabId,
            isPaused: existing?.isPaused ?? false,
            // Prefer the URL Chrome reports over the entry's last one; fall
            // back to it when the message carries none.
            url: tabUrl ?? existing?.url ?? '',
        };

        latestTimestamps.set(tabId, timestamp);

        // Only the active -> unusable edge tears the pairing down. A tab that
        // keeps reporting "invalid" must not drop twice, and `pending` is a
        // bootstrap state: a watch page that is still rendering would
        // otherwise drop its sync on every re-render.
        const leftActive =
            wasActive &&
            (report.status === 'invalid' || report.status === 'error');

        // A tab can also move to another video without ever leaving `active`.
        // Identity comes from the report's `itemKey` when it has one (SPWN) or
        // from the URL otherwise (YouTube). Two reports that name no item are
        // not a change.
        const changedVideo =
            previousKey !== null && nextKey !== null && previousKey !== nextKey;

        if (leftActive || changedVideo) {
            dropSourceSyncSessions(tabId);
        }
    });
}

export async function recordDiscordTab(
    tabId: number,
    report: DiscordTabReport,
): Promise<void> {
    await mutate(() => {
        const existing = discordEntry(tabId);

        state.tabs[String(tabId)] = {
            ...report,
            type: 'discord',
            tabId,
        };

        const changedChannel =
            existing !== null &&
            channelKey(existing.url) !== channelKey(report.url);

        if (changedChannel || report.status !== 'active') {
            removeDiscordTabFromSourceSyncSessions(tabId);
            delete state.manualSyncs[String(tabId)];
        }
    });
}

/** In-memory only, so a report cannot resurrect a dropped session's timestamp. */
export async function recordTimestamp(
    tabId: number,
    timestamp: string | null,
): Promise<void> {
    await ready;

    if (sourceEntry(tabId)?.status !== 'active') {
        return;
    }

    latestTimestamps.set(tabId, timestamp);
}

export async function unregisterTab(tabId: number): Promise<void> {
    await mutate(() => {
        if (!state.tabs[String(tabId)]) {
            return;
        }

        delete state.tabs[String(tabId)];
        latestTimestamps.delete(tabId);
        dropSourceSyncSessions(tabId);
        removeDiscordTabFromSourceSyncSessions(tabId);
        delete state.manualSyncs[String(tabId)];
    });
}

/** Same origin and pathname; the query string may differ. */
function isSameDocument(a: string, b: string): boolean {
    try {
        const first = new URL(a);
        const second = new URL(b);

        return (
            first.origin === second.origin && first.pathname === second.pathname
        );
    } catch {
        return false;
    }
}

/**
 * Handles Chromium's `loading` update for a tab.
 *
 * A `pushState` shows up as a navigation too, yet the document - and its
 * content script - survive it. The entry is therefore kept when the item is
 * known and only the URL's query changed; the next report decides identity
 * through `itemKey`. Dropping the entry here is what tore a sync down on a SPWN
 * camera-angle switch, where only the `vid` query changes and the broadcast
 * stays the same.
 */
export async function unregisterTabForNavigation(
    tabId: number,
    nextUrl: string | undefined,
): Promise<void> {
    await ready;

    const entry = state.tabs[String(tabId)];

    // Keep the entry - and therefore any sync session - only when all of these
    // hold, otherwise fall through to a normal unregister:
    // - Chrome reported the new URL, so there is something to compare;
    // - the tab is registered, i.e. there is an entry to protect;
    // - it is a source tab: a Discord tab's identity is its channel, and its
    //   own report is what tears a session down;
    // - the item is known, because an unknown one cannot be compared and a
    //   report that names no item is not evidence of a move;
    // - only the query changed, which is what a `pushState` looks like.
    if (
        nextUrl !== undefined &&
        entry !== undefined &&
        entry.type !== 'discord' &&
        entry.itemKey !== null &&
        isSameDocument(entry.url, nextUrl)
    ) {
        return;
    }

    await unregisterTab(tabId);
}

export async function startSourceSync(
    sourceTabId: number,
    discordTabId: number,
): Promise<boolean> {
    return mutate(() => {
        const source = sourceEntry(sourceTabId);

        if (source?.status !== 'active') {
            return false;
        }

        if (discordEntry(discordTabId)?.status !== 'active') {
            return false;
        }

        if (isOwnedByAnother(discordTabId, { kind: 'source', sourceTabId })) {
            return false;
        }

        removeDiscordTabFromSourceSyncSessions(discordTabId);

        const key = String(sourceTabId);
        const targetTabIds = state.syncSessions[key] ?? [];

        if (!targetTabIds.includes(discordTabId)) {
            targetTabIds.push(discordTabId);
        }

        state.syncSessions[key] = targetTabIds;

        return true;
    });
}

export async function stopSourceSync(
    sourceTabId: number,
    discordTabId: number,
): Promise<void> {
    await mutate(() => {
        const key = String(sourceTabId);
        const targetTabIds = state.syncSessions[key];

        if (!targetTabIds) {
            return;
        }

        const remaining = targetTabIds.filter(
            (tabId) => tabId !== discordTabId,
        );

        if (remaining.length) {
            state.syncSessions[key] = remaining;
        } else {
            delete state.syncSessions[key];
        }
    });
}

/** Returns the offset the content script should be using, if it is known. */
export async function updateSourceSyncOptions(
    sourceTabId: number,
    options: Partial<SourceSyncOptions>,
): Promise<number | null> {
    return mutate(() => {
        const entry = sourceEntry(sourceTabId);

        if (!entry) {
            return null;
        }

        if (options.isPaused !== undefined) {
            entry.isPaused = options.isPaused;
        }

        if (options.offset !== undefined) {
            entry.offset = options.offset;
        }

        return entry.offset;
    });
}

/* -------------------------------------------------------------------------- */
/* Manual sync                                                                */
/* -------------------------------------------------------------------------- */

function currentManualTimestamp(entry: ManualSyncEntry, now: number): string {
    if (entry.isPaused) {
        return entry.currentDateTime;
    }

    const base = new Date(entry.currentDateTime).getTime();

    return new Date(base + (now - entry.anchorRealTime)).toISOString();
}

function toManualSyncInformation(
    entry: ManualSyncEntry,
    now: number,
): ManualSyncInformation {
    return {
        currentDateTime: currentManualTimestamp(entry, now),
        isPaused: entry.isPaused,
    };
}

export async function startManualSync(discordTabId: number): Promise<boolean> {
    return mutate(() => {
        if (discordEntry(discordTabId)?.status !== 'active') {
            return false;
        }

        if (isOwnedByAnother(discordTabId, { kind: 'manual' })) {
            return false;
        }

        if (state.manualSyncs[String(discordTabId)]) {
            return true;
        }

        const now = Date.now();

        state.manualSyncs[String(discordTabId)] = {
            currentDateTime: new Date(now).toISOString(),
            anchorRealTime: now,
            isPaused: true,
        };

        return true;
    });
}

export async function stopManualSync(discordTabId: number): Promise<void> {
    await mutate(() => {
        delete state.manualSyncs[String(discordTabId)];
    });
}

export async function updateManualSync(
    discordTabId: number,
    update: ManualSyncUpdate,
): Promise<ManualSyncInformation | null> {
    return mutate(() => {
        const entry = state.manualSyncs[String(discordTabId)];

        if (!entry) {
            return null;
        }

        const now = Date.now();

        if (update.currentDateTime !== undefined) {
            entry.currentDateTime = update.currentDateTime;
            entry.anchorRealTime = now;
        }

        if (
            update.isPaused !== undefined &&
            update.isPaused !== entry.isPaused
        ) {
            if (update.isPaused) {
                // Freeze the virtual clock where it currently is.
                entry.currentDateTime = currentManualTimestamp(entry, now);
                entry.anchorRealTime = now;
                entry.isPaused = true;
            } else {
                // Resume from the frozen position.
                entry.anchorRealTime = now;
                entry.isPaused = false;
            }
        }

        return toManualSyncInformation(entry, now);
    });
}

export async function getManualSyncInformation(
    tabId: number,
): Promise<ManualSyncInformation | null> {
    await ready;

    const entry = state.manualSyncs[String(tabId)];

    return entry ? toManualSyncInformation(entry, Date.now()) : null;
}

export async function getActiveManualSyncTargets(): Promise<
    Array<{ tabId: number; timestamp: string }>
> {
    await ready;

    const now = Date.now();

    return Object.entries(state.manualSyncs)
        .filter(([, entry]) => !entry.isPaused)
        .map(([tabIdKey, entry]) => ({
            tabId: Number(tabIdKey),
            timestamp: currentManualTimestamp(entry, now),
        }));
}

/* -------------------------------------------------------------------------- */
/* Reads                                                                      */
/* -------------------------------------------------------------------------- */

function toSourceTabInformation(entry: SourceTabEntry): SourceTabInformation {
    const common = {
        id: entry.tabId,
        status: entry.status,
        error: entry.error,
        syncingDiscordTabIds: [
            ...(state.syncSessions[String(entry.tabId)] ?? []),
        ],
        options: { offset: entry.offset, isPaused: entry.isPaused },
    };

    if (entry.type === 'youtube') {
        return { ...common, type: 'youtube', metadata: entry.metadata };
    }

    return { ...common, type: 'spwn', metadata: entry.metadata };
}

export async function getSourceTabInformation(
    tabId: number,
): Promise<SourceTabInformation | null> {
    await ready;

    const entry = sourceEntry(tabId);

    return entry ? toSourceTabInformation(entry) : null;
}

export async function getSourceTabs(): Promise<SourceTabInformationValid[]> {
    await ready;

    return Object.values(state.tabs)
        .filter((entry): entry is SourceTabEntry => entry.type !== 'discord')
        .filter(
            (entry) =>
                entry.status === 'active' &&
                entry.error === null &&
                entry.metadata !== null,
        )
        .sort((a, b) => a.tabId - b.tabId)
        .map(
            (entry) =>
                toSourceTabInformation(entry) as SourceTabInformationValid,
        );
}

export async function getDiscordTabs(): Promise<DiscordTab[]> {
    await ready;

    return Object.values(state.tabs)
        .filter((entry): entry is DiscordTabEntry => entry.type === 'discord')
        .filter((entry) => entry.status === 'active' && entry.channelName)
        .map((entry) => ({
            id: entry.tabId,
            status: 'active',
            error: entry.error,
            channelName: entry.channelName as string,
            serverName: entry.serverName,
            syncOwner: findSyncOwner(entry.tabId),
        }));
}

export async function getDiscordTabInformation(
    tabId: number,
): Promise<DiscordTabInformation | null> {
    await ready;

    const discord = discordEntry(tabId);

    if (!discord) {
        return null;
    }

    return {
        id: tabId,
        channelName: discord.channelName,
        syncOwner: findSyncOwner(tabId),
    };
}

export async function getSyncBadgeTargets(): Promise<SyncBadgeTarget[]> {
    await ready;

    const targets = new Map<number, boolean>();

    for (const [sourceTabIdKey, discordTabIds] of Object.entries(
        state.syncSessions,
    )) {
        const sourceTabId = Number(sourceTabIdKey);
        const source = sourceEntry(sourceTabId);

        if (!source || !discordTabIds.length) {
            continue;
        }

        targets.set(sourceTabId, source.isPaused);

        for (const discordTabId of discordTabIds) {
            // A session can name a tab that closed while the worker slept.
            if (discordEntry(discordTabId)) {
                targets.set(discordTabId, source.isPaused);
            }
        }
    }

    for (const [discordTabIdKey, entry] of Object.entries(state.manualSyncs)) {
        const discordTabId = Number(discordTabIdKey);

        if (discordEntry(discordTabId)) {
            targets.set(discordTabId, entry.isPaused);
        }
    }

    return [...targets].map(([tabId, paused]) => ({ tabId, paused }));
}

/** Discord tabs that should follow this source tab right now. */
export async function getActiveSourceSyncTargetTabIds(
    sourceTabId: number,
): Promise<number[]> {
    await ready;

    const entry = sourceEntry(sourceTabId);

    if (entry?.status !== 'active' || entry.isPaused) {
        return [];
    }

    return [...(state.syncSessions[String(sourceTabId)] ?? [])];
}

export async function getPlaybackTimestamp(
    tabId: number,
): Promise<string | null> {
    await ready;

    return latestTimestamps.get(tabId) ?? null;
}
