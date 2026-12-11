import { APP_NAME } from '../../shared/appInfo';
import type { SourceId, SourceTabStatus } from '../../types';

/**
 * Where a popup failure happened. Included verbatim in the console entry, so
 * the names match the page that rendered `ErrorPage`.
 */
export type PopupErrorView = 'source' | 'discord' | 'manual' | 'render';

/**
 * Everything a console entry needs to identify a failure: which page broke,
 * which tab it belonged to, and what the registry or the thrown error said.
 * The popup has nowhere to show any of it, so it all goes to the console.
 */
export type PopupErrorContext = {
    view: PopupErrorView;
    /** The popup's own tab (source or Discord), when its id is known. */
    tabId?: number;
    /** The source tab a Discord popup was following. */
    sourceTabId?: number;
    sourceType?: SourceId;
    /** The status the registry reported for the tab. */
    status?: SourceTabStatus;
    /** The `error` string the content script attached to its report. */
    reportedError?: string | null;
};

export type DescribedError = {
    name: string;
    message: string;
    stack?: string;
};

/**
 * Normalises anything that can be thrown into a shape the console can print,
 * so the developer does not have to expand an opaque object to read it.
 */
export function describeError(value: unknown): DescribedError {
    if (value instanceof Error) {
        return {
            name: value.name,
            message: value.message,
            stack: value.stack,
        };
    }

    if (typeof value === 'string') {
        return { name: 'string', message: value };
    }

    try {
        const serialized = JSON.stringify(value);

        return {
            name: typeof value,
            message: serialized ?? String(value),
        };
    } catch {
        // A circular object or a BigInt cannot be serialized; the coarse
        // fallback is still better than losing the entry entirely.
        return { name: typeof value, message: String(value) };
    }
}

const LOG_PREFIX = `[${APP_NAME}]`;

/**
 * Logs a failure that sent the popup to `ErrorPage`.
 *
 * One entry per failure keeps the console readable. The details object expands
 * to the context plus every error and its stack, so the cause is visible
 * without stepping through the React Query cache.
 */
export function reportPopupError(
    context: PopupErrorContext,
    ...errors: unknown[]
): void {
    console.error(`${LOG_PREFIX} The ${context.view} popup failed`, {
        ...context,
        errors: errors.map((error) => describeError(error)),
    });
}

/**
 * Logs a failure the popup recovers from, e.g. a Discord page falling back to
 * the sync selector because its source tab reported an error.
 */
export function reportPopupWarning(
    context: PopupErrorContext,
    message: string,
): void {
    console.warn(`${LOG_PREFIX} ${message}`, { ...context });
}
