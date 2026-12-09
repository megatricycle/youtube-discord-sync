import type {
    ContentMessage,
    DiscordContentMessage,
    DiscordTabReport,
    TabStatus,
} from '../types';
import { latestMessageIndexAtOrBefore } from '../shared/chatTimeline';
import { isRecord } from '../shared/guards';

function isDiscordContentMessage(
    request: unknown,
): request is DiscordContentMessage {
    return (
        isRecord(request) &&
        request.type === 'video_timeupdate' &&
        typeof request.timestamp === 'string'
    );
}

/**
 * Derives the channel identity from the tab's own URL and title. Discord titles
 * look like `(1) Discord | #general | My Server`, so the unread badge has to be
 * ignored.
 */
function deriveIdentity(
    href: string,
    title: string,
): { channelName: string | null; serverName: string | null } {
    let pathname: string;

    try {
        pathname = new URL(href).pathname;
    } catch {
        return { channelName: null, serverName: null };
    }

    const match = pathname.match(/^\/channels\/([^/]+)\/(\d+)/);

    if (!match) {
        return { channelName: null, serverName: null };
    }

    const [, guildId] = match;

    if (guildId === undefined) {
        return { channelName: null, serverName: null };
    }

    // Titles read "Discord | <channel> | <server>", so the channel is the
    // second segment and the server the third.
    const segments = title.split(' | ');
    const channelName = segments[1] ?? null;

    if (guildId === '@me') {
        return { channelName, serverName: null };
    }

    if (!/^\d+$/.test(guildId)) {
        return { channelName: null, serverName: null };
    }

    return { channelName, serverName: segments[2] ?? null };
}

/**
 * How far above the scroller's bottom edge the synced message is parked. Landing
 * it flush against the edge leaves its last pixels on the boundary, where
 * subpixel rounding can clip them.
 */
const MESSAGE_BOTTOM_MARGIN_PX = 18;

/*
    Important - when scrolling, dispatch a WheelEvent as well. Not doing so usually gets Discord's virtualized list to
    not load succeeding messages
*/
function scrollToTimestamp(timestamp: string): void {
    const scroller = document.querySelector<HTMLElement>(
        "main div[class*='scroller']",
    );

    if (!scroller) {
        console.warn('Chat scroller not found');

        return;
    }

    const timeElements = Array.from(
        scroller.querySelectorAll<HTMLTimeElement>('time[datetime]'),
    );
    const latestIndex = latestMessageIndexAtOrBefore(
        timeElements.map((element) => element.getAttribute('datetime')),
        timestamp,
    );
    const closestTimeElement =
        latestIndex === null ? undefined : timeElements[latestIndex];

    if (!closestTimeElement) {
        // Nothing old enough has rendered yet: jump up a full viewport so
        // Discord's virtualized list loads the messages before this point. The
        // next timestamp update scrolls again with those in hand.
        scroller.dispatchEvent(
            new WheelEvent('wheel', {
                bubbles: true,
                cancelable: true,
                composed: true,
                deltaY: -scroller.clientHeight,
                deltaMode: WheelEvent.DOM_DELTA_PIXEL,
            }),
        );

        scroller.scrollBy({
            behavior: 'instant',
            top: -scroller.clientHeight,
        });

        return;
    }

    const currentChatElement = closestTimeElement.closest('li');

    if (!currentChatElement) {
        return;
    }

    // Brings the message's bottom edge to the scroller's bottom edge. Both are
    // measured in viewport coordinates, so the channel header above the scroller
    // needs no hardcoded height. The list is virtualized, so this only has to
    // land the message on screen; the wheel event is what makes Discord render
    // the messages around it.
    const scrollerBottom =
        scroller.getBoundingClientRect().top + scroller.clientHeight;
    const scrollDelta =
        currentChatElement.getBoundingClientRect().top +
        currentChatElement.clientHeight -
        scrollerBottom +
        MESSAGE_BOTTOM_MARGIN_PX;

    scroller.dispatchEvent(
        new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            composed: true,
            deltaY: scrollDelta,
            deltaMode: WheelEvent.DOM_DELTA_PIXEL,
        }),
    );

    scroller.scrollBy({ behavior: 'instant', top: scrollDelta });
}

function run(): void {
    let lastReport: string | null = null;

    function report(): void {
        const identity = deriveIdentity(location.href, document.title);
        const status: TabStatus = identity.channelName ? 'active' : 'invalid';
        const tabReport: DiscordTabReport = {
            url: location.href,
            status,
            error: null,
            ...identity,
        };
        const serialized = JSON.stringify(tabReport);

        // Unread badges mutate the title constantly; only report real changes.
        if (serialized === lastReport) {
            return;
        }

        lastReport = serialized;

        void chrome.runtime
            .sendMessage({
                type: 'update_discord_tab',
                report: tabReport,
            } satisfies ContentMessage)
            .catch(() => undefined);
    }

    report();

    chrome.runtime.onMessage.addListener((request) => {
        if (!isDiscordContentMessage(request)) {
            return false;
        }

        scrollToTimestamp(request.timestamp);

        return false;
    });

    new MutationObserver(report).observe(document.head, {
        childList: true,
        subtree: true,
        characterData: true,
    });

    // Discord is a single-page app, so the URL can change without the title
    // changing and without a navigation event.
    document.addEventListener('visibilitychange', report);

    window.addEventListener('pagehide', () => {
        void chrome.runtime
            .sendMessage({ type: 'unregister_tab' } satisfies ContentMessage)
            .catch(() => undefined);
    });

    window.addEventListener('pageshow', (event) => {
        if (event.persisted) {
            lastReport = null;
            report();
        }
    });
}

run();
