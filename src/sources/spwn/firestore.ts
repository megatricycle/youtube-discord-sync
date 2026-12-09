/**
 * SPWN keeps stream metadata in its public Firestore database.
 *
 * Only document reads are used: the collection listing endpoints are denied by
 * the project's rules, but `GET documents/{path}` works without credentials.
 * A missing document also returns 403, so it is treated as terminal rather
 * than retried.
 *
 * The most important bit here is getting the stream's exact start time.
 * If we can get it thru other means, that would be more preferable to make it
 * more resilient just in case we lose access to the Firestore database.
 *
 */
import type { SpwnMetadata } from '../../types';
import { isRecord } from '../../shared/guards';

const FIRESTORE_BASE =
    'https://firestore.googleapis.com/v1/projects/spwn-balus/databases/(default)/documents';

export class SpwnMetadataError extends Error {}

export class TransientSpwnError extends Error {}

export type SpwnLocation = {
    eventId: string;
    vid: string;
};

export type SpwnMetadataResult =
    | { kind: 'ready'; metadata: SpwnMetadata; itemKey: string }
    | { kind: 'not-a-vod' }
    | { kind: 'malformed'; message: string };

/**
 * A document's fields as the REST API returns them. The values stay `unknown`:
 * only the accessors below read them, and each one validates the shape it
 * needs. A document carrying field types SPWN does not use must not make the
 * whole document invalid.
 */
type FirestoreFields = Record<string, unknown>;

/** The two SPWN player URLs that resolve to a `{eventId, vid}` pair. */
export function parseLocation(): SpwnLocation | null {
    const eventStreaming = location.pathname.match(
        /^\/events\/([^/]+)\/streaming\/?$/,
    );

    if (eventStreaming) {
        const vid = new URLSearchParams(location.search).get('vid');
        const eventId = eventStreaming[1];

        return vid && eventId ? { eventId, vid } : null;
    }

    const popout = location.pathname.match(/^\/streams\/p\/([^/]+)\/?$/);

    if (popout) {
        const params = new URLSearchParams(location.search);
        const eventId = params.get('event');
        const vid = params.get('vid') || popout[1];

        return eventId && vid ? { eventId, vid } : null;
    }

    return null;
}

/** True on the event streaming page, where SPWN adds `vid` after rendering. */
export function isPendingLocation(): boolean {
    return /^\/events\/[^/]+\/streaming\/?$/.test(location.pathname);
}

function stringField(
    fields: FirestoreFields | null,
    key: string,
): string | null {
    const field = fields?.[key];

    return isRecord(field) && typeof field.stringValue === 'string'
        ? field.stringValue
        : null;
}

function timestampField(
    fields: FirestoreFields | null,
    key: string,
): Date | null {
    const field = fields?.[key];

    if (!isRecord(field) || typeof field.timestampValue !== 'string') {
        return null;
    }

    const date = new Date(field.timestampValue);

    return Number.isNaN(date.getTime()) ? null : date;
}

function numberField(
    fields: FirestoreFields | null,
    key: string,
): number | null {
    const field = fields?.[key];

    if (!isRecord(field)) {
        return null;
    }

    if (typeof field.integerValue === 'string') {
        return Number(field.integerValue);
    }

    if (typeof field.doubleValue === 'number') {
        return field.doubleValue;
    }

    return null;
}

/** The document id at the end of a `referenceValue`. */
function referenceIdField(
    fields: FirestoreFields | null,
    key: string,
): string | null {
    const field = fields?.[key];

    if (!isRecord(field) || typeof field.referenceValue !== 'string') {
        return null;
    }

    const segments = field.referenceValue.split('/');

    return segments[segments.length - 1] ?? null;
}

async function fetchFields(
    path: string,
    signal: AbortSignal,
): Promise<FirestoreFields> {
    const response = await fetch(`${FIRESTORE_BASE}${path}`, {
        signal,
        cache: 'no-store',
        credentials: 'omit',
    });

    if (response.status === 403 || response.status === 404) {
        throw new SpwnMetadataError(
            `SPWN stream metadata is unavailable (${response.status}).`,
        );
    }

    if (!response.ok) {
        throw new TransientSpwnError(
            `SPWN metadata request failed (${response.status}).`,
        );
    }

    const body: unknown = await response.json();

    if (!isRecord(body) || !isRecord(body.fields)) {
        throw new SpwnMetadataError('SPWN stream metadata is malformed.');
    }

    return body.fields;
}

/**
 * How far `chatDatetime` sits before the video's first frame, in seconds.
 *
 * The two SPWN timestamps mean different things: `chatDatetime` is the chat's
 * own clock, `startAt` is the video clock. Every source's offset is defined
 * against the video clock, so the chat anchor is converted onto it here rather
 * than in the timestamp arithmetic.
 *
 * Inferred from the tuned offsets, not measured on a stream: `-3` against this
 * anchor used to land on the same instant as `+3` against the video clock. If
 * the anchor ever changes, re-derive it against a real stream.
 */
const CHAT_ANCHOR_LEAD_SECONDS = 6;

/**
 * Reads the per-stream document and, best-effort, its event document.
 *
 * The video document is required. The event document only enriches the popup
 * (title and fallback thumbnail), so a failure there must not fail the tab.
 */
export async function fetchSpwnMetadata(
    { eventId, vid }: SpwnLocation,
    signal: AbortSignal,
): Promise<SpwnMetadataResult> {
    const videoPath = `/streaming/${encodeURIComponent(
        eventId,
    )}/videos/${encodeURIComponent(vid)}`;

    const [videoResult, eventResult] = await Promise.allSettled([
        fetchFields(videoPath, signal),
        fetchFields(`/events/${encodeURIComponent(eventId)}`, signal),
    ]);

    if (videoResult.status === 'rejected') {
        throw videoResult.reason instanceof Error
            ? videoResult.reason
            : new Error(String(videoResult.reason));
    }

    return parseSpwnMetadata(
        eventId,
        vid,
        eventResult.status === 'fulfilled' ? eventResult.value : null,
        videoResult.value,
    );
}

function parseSpwnMetadata(
    eventId: string,
    vid: string,
    eventFields: FirestoreFields | null,
    videoFields: FirestoreFields,
): SpwnMetadataResult {
    // The chat's clock is the anchor, not the stream's `startAt`: Discord is
    // scrolled to a point in the chat, and SPWN's chat starts from
    // `chatDatetime`. It is converted onto the video clock so that the shared
    // offset means the same thing here as it does on YouTube; `startAt` is
    // already on that clock and needs no conversion.
    const chatAnchor =
        timestampField(videoFields, 'chatDatetime') ??
        timestampField(eventFields, 'chatDatetime');
    const startDateTime =
        chatAnchor === null
            ? timestampField(videoFields, 'startAt')
            : new Date(chatAnchor.getTime() + CHAT_ANCHOR_LEAD_SECONDS * 1000);

    if (!startDateTime) {
        return {
            kind: 'malformed',
            message: 'SPWN stream start time is missing.',
        };
    }

    // A live stream has no recorded duration yet; there is nothing to replay.
    const duration = numberField(videoFields, 'duration') ?? 0;

    if (duration <= 0) {
        return { kind: 'not-a-vod' };
    }

    const expiredAt = timestampField(videoFields, 'expiredAt');

    if (expiredAt && expiredAt.getTime() <= Date.now()) {
        return { kind: 'not-a-vod' };
    }

    const title =
        stringField(eventFields, 'title') ||
        stringField(videoFields, 'name') ||
        'SPWN stream';
    // The per-video thumbnail is often an empty string; the event banner is
    // the stable fallback.
    const thumbnail =
        stringField(videoFields, 'thumbnail') ||
        stringField(eventFields, 'defaultImg') ||
        null;
    const videoGroupRef = referenceIdField(videoFields, 'videoGroupRef');

    return {
        kind: 'ready',
        metadata: {
            id: `${eventId}:${vid}`,
            title,
            thumbnail,
            startDateTime,
            endDateTime: new Date(startDateTime.getTime() + duration * 1000),
        },
        // Camera angles share a video group, so switching between them is the
        // same broadcast and must not tear a Discord sync down.
        itemKey: videoGroupRef
            ? `${eventId}:${videoGroupRef}`
            : `${eventId}:${vid}`,
    };
}
