import type {
    ContentMessage,
    SerializedSpwnMetadata,
    SourceContentMessage,
    SourceOptionsResponse,
    SourceTabStatus,
    SpwnMetadata,
    SpwnTabReport,
} from '../../types';
import {
    TransientSpwnError,
    fetchSpwnMetadata,
    isPendingLocation,
    parseLocation,
    type SpwnLocation,
} from './firestore';

/**
 * SPWN's own chat overlay anchors at `chatDatetime`. The default starts three
 * seconds behind the timeline to match the expected chat lag; the popup can
 * still tune it.
 */
const DEFAULT_OFFSET = -3;
const INSPECT_DEBOUNCE_MS = 150;
const PENDING_RETRY_MS = 1000;
const ARCHIVE_RECHECK_MS = 30_000;
const TRANSIENT_RETRY_DELAYS_MS = [1000, 2000, 4000];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isSourceContentMessage(
    request: unknown,
): request is SourceContentMessage {
    return (
        isRecord(request) &&
        request.type === 'options_updated' &&
        typeof request.offset === 'number'
    );
}

function serializeMetadata(
    metadata: SpwnMetadata | null,
): SerializedSpwnMetadata | null {
    if (!metadata) {
        return null;
    }

    return {
        ...metadata,
        startDateTime: metadata.startDateTime.toISOString(),
        endDateTime: metadata.endDateTime.toISOString(),
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function run(): void {
    let offset = DEFAULT_OFFSET;
    let metadata: SpwnMetadata | null = null;
    let status: SourceTabStatus = 'pending';
    let error: string | null = null;

    /**
     * Last known sync identity. Kept across pending reports so that a move to
     * a different video group can still be detected once its metadata arrives.
     */
    let itemKey: string | null = null;

    let lastReport: string | null = null;
    let lastReportedTimestamp: string | null = null;

    let videoStreamElement: HTMLVideoElement | null = null;
    const instrumentedVideos = new WeakSet<HTMLVideoElement>();

    let lastInspectedHref: string | null = null;
    let lastInspectedSignature: string | null = null;
    let inspectTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;

    /** The `${eventId}:${vid}` whose metadata read has been started. */
    let loadedKey: string | null = null;
    let requestGeneration = 0;
    let abortController: AbortController | null = null;

    function getTimestamp(): string | null {
        if (!videoStreamElement || !metadata) {
            return null;
        }

        const { currentTime } = videoStreamElement;

        if (!Number.isFinite(currentTime)) {
            return null;
        }

        const timestamp = new Date(
            metadata.startDateTime.getTime() + (currentTime - offset) * 1000,
        );

        if (Number.isNaN(timestamp.getTime())) {
            return null;
        }

        return timestamp.toISOString();
    }

    function report(timestamp: string | null): void {
        const report: SpwnTabReport = {
            type: 'spwn',
            status,
            error,
            metadata: serializeMetadata(metadata),
            offset,
            itemKey,
        };
        const serialized = JSON.stringify(report);

        if (serialized === lastReport && timestamp === lastReportedTimestamp) {
            return;
        }

        lastReport = serialized;
        lastReportedTimestamp = timestamp;

        void chrome.runtime
            .sendMessage({
                type: 'update_source_tab',
                report,
                timestamp,
            } satisfies ContentMessage)
            .catch(() => undefined);
    }

    function sendTimestamp(): void {
        void chrome.runtime
            .sendMessage({
                type: 'video_timeupdate',
                timestamp: getTimestamp(),
            } satisfies ContentMessage)
            .catch(() => undefined);
    }

    function instrumentVideo(element: HTMLVideoElement | null): void {
        if (!element || instrumentedVideos.has(element)) {
            return;
        }

        instrumentedVideos.add(element);
        element.addEventListener('timeupdate', sendTimestamp);
        element.addEventListener('durationchange', scheduleInspect);
    }

    /** The visible video.js player wins over hidden/stale players. */
    function findVideoElement(): HTMLVideoElement | null {
        const players = document.querySelectorAll<HTMLElement>('.video-js');

        for (const player of players) {
            if (player.getClientRects().length === 0) {
                continue;
            }

            const video = player.querySelector('video');

            if (video) {
                return video;
            }
        }

        return document.querySelector('video');
    }

    function stopPendingRetries(): void {
        if (pendingTimer === null) {
            return;
        }

        clearTimeout(pendingTimer);
        pendingTimer = null;
    }

    function retryWhilePending(): void {
        if (pendingTimer !== null) {
            return;
        }

        pendingTimer = setTimeout(() => {
            pendingTimer = null;
            inspect(true);

            if (status === 'pending') {
                retryWhilePending();
            }
        }, PENDING_RETRY_MS);
    }

    async function loadMetadata(locationInfo: SpwnLocation): Promise<void> {
        const generation = ++requestGeneration;

        abortController?.abort();

        const controller = new AbortController();
        abortController = controller;

        for (const delay of [0, ...TRANSIENT_RETRY_DELAYS_MS]) {
            if (delay > 0) {
                await sleep(delay);
            }

            if (generation !== requestGeneration) {
                return;
            }

            try {
                const result = await fetchSpwnMetadata(
                    locationInfo,
                    controller.signal,
                );

                if (generation !== requestGeneration) {
                    return;
                }

                abortController = null;

                switch (result.kind) {
                    case 'ready':
                        metadata = result.metadata;
                        itemKey = result.itemKey;
                        status = 'active';
                        error = null;
                        stopPendingRetries();
                        break;
                    case 'not-a-vod':
                        metadata = null;
                        status = 'invalid';
                        error = null;
                        stopPendingRetries();
                        break;
                    case 'malformed':
                        metadata = null;
                        status = 'error';
                        error = result.message;
                        stopPendingRetries();
                        break;
                }

                lastReport = null;
                report(getTimestamp());

                return;
            } catch (caught) {
                if (
                    controller.signal.aborted ||
                    generation !== requestGeneration
                ) {
                    return;
                }

                if (caught instanceof TransientSpwnError) {
                    continue;
                }

                metadata = null;
                status = 'error';
                error =
                    caught instanceof Error ? caught.message : String(caught);
                abortController = null;
                stopPendingRetries();
                lastReport = null;
                report(null);

                return;
            }
        }

        if (generation !== requestGeneration) {
            return;
        }

        metadata = null;
        status = 'error';
        error = 'Could not read SPWN stream metadata.';
        abortController = null;
        stopPendingRetries();
        lastReport = null;
        report(null);
    }

    /**
     * Recomputes the tab's state from the URL and the live player. This is the
     * only place that decides `status`, so a page that swaps players or videos
     * converges on the right answer.
     */
    function inspect(force = false): void {
        const href = location.href;
        const locationInfo = parseLocation();
        const video = findVideoElement();
        const videoReplaced = video !== videoStreamElement;
        const signature = `${href}\n${locationInfo?.eventId ?? ''}:${
            locationInfo?.vid ?? ''
        }`;

        if (!force && !videoReplaced && signature === lastInspectedSignature) {
            return;
        }

        lastInspectedSignature = signature;
        videoStreamElement = video;
        instrumentVideo(video);

        if (href !== lastInspectedHref) {
            lastInspectedHref = href;
            // Reports are deduplicated by content, so a URL change has to be
            // able to produce a new one even when nothing else moved.
            lastReport = null;
            abortController?.abort();
            abortController = null;
            loadedKey = null;
            metadata = null;
            status = 'pending';
            error = null;
            stopPendingRetries();
        }

        if (!locationInfo) {
            metadata = null;

            if (isPendingLocation()) {
                // The event page adds `vid` itself once it has picked a stream.
                status = 'pending';
                error = null;
                retryWhilePending();
            } else {
                status = 'invalid';
                error = null;
                stopPendingRetries();
            }

            report(null);

            return;
        }

        const key = `${locationInfo.eventId}:${locationInfo.vid}`;

        if (loadedKey === key) {
            // Metadata is already known, in flight, or failed for this URL.
            // The 30s re-check clears `loadedKey` to force a retry.
            report(getTimestamp());

            return;
        }

        status = 'pending';
        error = null;
        loadedKey = key;
        void loadMetadata(locationInfo);

        report(null);
    }

    function scheduleInspect(): void {
        if (inspectTimer !== null) {
            return;
        }

        inspectTimer = setTimeout(() => {
            inspectTimer = null;
            inspect();
        }, INSPECT_DEBOUNCE_MS);
    }

    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
        if (!isSourceContentMessage(request)) {
            return false;
        }

        offset = request.offset;

        // The response carries the recalculated timestamp so the background can
        // cache it before the popup refetches.
        sendResponse({
            timestamp: getTimestamp(),
        } satisfies SourceOptionsResponse);

        return false;
    });

    window.addEventListener('pagehide', () => {
        stopPendingRetries();
        abortController?.abort();

        if (inspectTimer !== null) {
            clearTimeout(inspectTimer);
            inspectTimer = null;
        }

        void chrome.runtime
            .sendMessage({ type: 'unregister_tab' } satisfies ContentMessage)
            .catch(() => undefined);
    });

    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) {
            return;
        }

        // The document was frozen, so every cached decision is stale. Keep a
        // known `itemKey`, though: it is what makes a group change detectable.
        lastReport = null;
        lastInspectedSignature = null;
        lastInspectedHref = null;
        loadedKey = null;
        metadata = null;
        status = 'pending';
        abortController?.abort();
        abortController = null;
        inspect(true);
    });

    window.addEventListener('popstate', scheduleInspect);

    document.addEventListener('visibilitychange', scheduleInspect);

    const mutationRoot = document.documentElement;

    if (mutationRoot) {
        const observer = new MutationObserver(scheduleInspect);

        observer.observe(mutationRoot, {
            childList: true,
            subtree: true,
            characterData: true,
        });
    }

    // SPWN switches videos with `history.pushState`, which fires no event. This
    // cheap signature-guarded poll also catches a replaced player element.
    setInterval(() => inspect(), 1000);

    // A live stream can become an archive while the tab stays open.
    setInterval(() => {
        if (status === 'active' || !parseLocation()) {
            return;
        }

        loadedKey = null;
        inspect(true);
    }, ARCHIVE_RECHECK_MS);

    inspect(true);
}

run();
