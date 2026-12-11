import type {
    DiscordTab,
    DiscordTabInformation,
    ManualSyncInformation,
    ManualSyncUpdate,
    PlaybackTimestampResponse,
    PopupRequest,
    SourceSyncOptions,
    SourceTabInformation,
    SourceTabInformationValid,
    TabContext,
} from '../../types';

export async function getCurrentTab() {
    return (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
}

/**
 * The tab the popup is running in.
 *
 * The popup always belongs to a tab, so a missing id means the caller is not
 * the popup. Throwing here keeps that assumption in one place instead of a
 * non-null assertion at every query.
 */
export async function requireCurrentTabId(): Promise<number> {
    const currentTab = await getCurrentTab();

    if (typeof currentTab?.id !== 'number') {
        throw new Error('The popup is not running in a tab');
    }

    return currentTab.id;
}

/**
 * The background is the only messaging endpoint: the popup never talks to a
 * content script directly.
 */
async function sendRequest<T>(request: PopupRequest): Promise<T | null> {
    try {
        const response = await chrome.runtime.sendMessage(request);

        return (response ?? null) as T | null;
    } catch (error) {
        // A rejection is almost always "Receiving end does not exist": the
        // service worker was not listening yet. Naming the request keeps the
        // popup's console entry actionable.
        throw new Error(
            `The "${request.type}" request failed: ${failureMessage(error)}`,
        );
    }
}

function failureMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

export async function getTabContext(
    tabId: NonNullable<chrome.tabs.Tab['id']>,
): Promise<TabContext> {
    const context = await sendRequest<TabContext>({
        type: 'get_tab_context',
        tabId,
    });

    return context ?? { kind: 'other' };
}

/**
 * Throws when the tab is not registered, i.e. the extension cannot reach its
 * content script. Returning `null` instead would render an empty popup that
 * never explains itself.
 */
export async function getSourceTabInformation(
    tabId: NonNullable<chrome.tabs.Tab['id']>,
): Promise<SourceTabInformation> {
    const response = await sendRequest<SourceTabInformation>({
        type: 'get_source_tab_information',
        tabId,
    });

    if (!response) {
        throw new Error(
            `No information for source tab ${tabId}: its content script is ` +
                'not registered yet (unsupported tab, or still loading).',
        );
    }

    return response;
}

export async function getDiscordTabs(): Promise<DiscordTab[]> {
    const tabs = await sendRequest<DiscordTab[]>({ type: 'get_discord_tabs' });

    return tabs ?? [];
}

export async function getSourceTabs(): Promise<SourceTabInformationValid[]> {
    const tabs = await sendRequest<SourceTabInformationValid[]>({
        type: 'get_source_tabs',
    });

    return tabs ?? [];
}

export async function getDiscordTabInformation(
    tabId: NonNullable<chrome.tabs.Tab['id']>,
): Promise<DiscordTabInformation> {
    const response = await sendRequest<DiscordTabInformation>({
        type: 'get_discord_tab_information',
        tabId,
    });

    if (!response) {
        throw new Error(
            `No information for Discord tab ${tabId}: its content script is ` +
                'not registered yet (unsupported tab, or still loading).',
        );
    }

    return response;
}

export async function getPlaybackTimestamp(
    tabId: NonNullable<chrome.tabs.Tab['id']>,
): Promise<string | null> {
    const response = await sendRequest<PlaybackTimestampResponse>({
        type: 'get_playback_timestamp',
        tabId,
    });

    return response?.timestamp ?? null;
}

export function startSourceSync(
    sourceTabId: number,
    discordTabId: number,
): Promise<unknown> {
    return sendRequest({
        type: 'start_source_sync',
        sourceTabId,
        discordTabId,
    });
}

export function stopSourceSync(
    sourceTabId: number,
    discordTabId: number,
): Promise<unknown> {
    return sendRequest({
        type: 'stop_source_sync',
        sourceTabId,
        discordTabId,
    });
}

export function updateSourceSyncOptions(
    sourceTabId: number,
    options: Partial<SourceSyncOptions>,
): Promise<PlaybackTimestampResponse | null> {
    return sendRequest({
        type: 'update_source_sync_options',
        sourceTabId,
        options,
    });
}

export function startManualSync(discordTabId: number): Promise<unknown> {
    return sendRequest({ type: 'start_manual_sync', discordTabId });
}

export function stopManualSync(discordTabId: number): Promise<unknown> {
    return sendRequest({ type: 'stop_manual_sync', discordTabId });
}

export function updateManualSync(
    discordTabId: number,
    update: ManualSyncUpdate,
): Promise<ManualSyncInformation | null> {
    return sendRequest({
        type: 'update_manual_sync',
        discordTabId,
        update,
    });
}

export async function getManualSync(
    tabId: NonNullable<chrome.tabs.Tab['id']>,
): Promise<ManualSyncInformation | null> {
    return sendRequest<ManualSyncInformation>({
        type: 'get_manual_sync',
        tabId,
    });
}
