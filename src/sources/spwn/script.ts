import { serializeMetadata } from '../../shared/metadata';
import type { SourceTabStatus, SpwnMetadata, SpwnTabReport } from '../../types';
import {
    createInspectionGate,
    createPendingRetry,
    createReporter,
    createVideoInstrumenter,
    listenForOffsetUpdates,
    startInspectionLoop,
} from '../scaffold';
import {
    TransientSpwnError,
    fetchSpwnMetadata,
    isPendingLocation,
    parseLocation,
    type SpwnLocation,
} from './firestore';

/**
 * Seconds of chat lag, shown and tuned exactly like YouTube's.
 *
 * No per-source arithmetic: `parseSpwnMetadata` already puts this source's
 * anchor on the video clock, so `getTimestamp` is the same formula here as it
 * is on YouTube.
 */
const DEFAULT_OFFSET = 3;
/** A live stream can turn into an archive while the tab stays open. */
const ARCHIVE_RECHECK_MS = 30_000;
/**
 * The stream document appears a moment after the page renders, so a failed read
 * is retried with back-off before it is reported as an error.
 */
const TRANSIENT_RETRY_DELAYS_MS = [1000, 2000, 4000];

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

    let videoStreamElement: HTMLVideoElement | null = null;

    /** The `${eventId}:${vid}` whose metadata read has been started. */
    let loadedKey: string | null = null;
    /** Bumped per read, so a stale response cannot overwrite a newer one. */
    let requestGeneration = 0;
    let abortController: AbortController | null = null;

    const reporter = createReporter<SpwnTabReport>({
        buildReport: () => ({
            type: 'spwn',
            status,
            error,
            metadata: serializeMetadata(metadata),
            offset,
            itemKey,
        }),
        getTimestamp,
    });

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

    const pendingRetry = createPendingRetry({
        isPending: () => status === 'pending',
        recheck: () => inspect(true),
    });

    const gate = createInspectionGate();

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

    async function loadMetadata(spwnLocation: SpwnLocation): Promise<void> {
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
                const metadataResult = await fetchSpwnMetadata(
                    spwnLocation,
                    controller.signal,
                );

                if (generation !== requestGeneration) {
                    return;
                }

                abortController = null;

                switch (metadataResult.kind) {
                    case 'ready':
                        metadata = metadataResult.metadata;
                        itemKey = metadataResult.itemKey;
                        status = 'active';
                        error = null;
                        pendingRetry.stop();
                        break;
                    case 'not-a-vod':
                        metadata = null;
                        status = 'invalid';
                        error = null;
                        pendingRetry.stop();
                        break;
                    case 'malformed':
                        metadata = null;
                        status = 'error';
                        error = metadataResult.message;
                        pendingRetry.stop();
                        break;
                }

                reporter.invalidate();
                reporter.report(getTimestamp());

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
                pendingRetry.stop();
                reporter.invalidate();
                reporter.report(null);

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
        pendingRetry.stop();
        reporter.invalidate();
        reporter.report(null);
    }

    /**
     * Recomputes the tab's state from the URL and the live player. This is the
     * only place that decides `status`, so a page that swaps players or videos
     * converges on the right answer.
     */
    function inspect(force = false): void {
        const href = location.href;
        const spwnLocation = parseLocation();
        const video = findVideoElement();
        const signature = `${href}\n${spwnLocation?.eventId ?? ''}:${
            spwnLocation?.vid ?? ''
        }`;

        if (gate.isRedundant(signature, force, video !== videoStreamElement)) {
            return;
        }

        gate.markInspected(signature);
        videoStreamElement = video;
        instrumentVideo(video);

        if (gate.hrefChanged(href)) {
            reporter.invalidate();
            abortController?.abort();
            abortController = null;
            loadedKey = null;
            metadata = null;
            status = 'pending';
            error = null;
            pendingRetry.stop();
        }

        if (!spwnLocation) {
            metadata = null;

            if (isPendingLocation()) {
                // The event page adds `vid` itself once it has picked a stream.
                status = 'pending';
                error = null;
                pendingRetry.start();
            } else {
                status = 'invalid';
                error = null;
                pendingRetry.stop();
            }

            reporter.report(null);

            return;
        }

        const key = `${spwnLocation.eventId}:${spwnLocation.vid}`;

        if (loadedKey === key) {
            // Metadata is already known, in flight, or failed for this URL.
            // The 30s re-check clears `loadedKey` to force a retry.
            reporter.report(getTimestamp());

            return;
        }

        status = 'pending';
        error = null;
        loadedKey = key;
        void loadMetadata(spwnLocation);

        reporter.report(null);
    }

    listenForOffsetUpdates({
        setOffset: (nextOffset) => {
            offset = nextOffset;
        },
        getTimestamp,
    });

    const { scheduleInspect } = startInspectionLoop({
        inspect,
        onDocumentHidden: () => {
            pendingRetry.stop();
            abortController?.abort();
        },
        onDocumentRestored: () => {
            // Every cached decision is stale after a document restore. A known
            // `itemKey` is kept, though: it is what makes a group change
            // detectable.
            reporter.invalidate();
            gate.reset();
            loadedKey = null;
            metadata = null;
            status = 'pending';
            abortController?.abort();
            abortController = null;
        },
    });

    const instrumentVideo = createVideoInstrumenter(reporter.sendTimestamp, {
        durationchange: scheduleInspect,
    });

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
