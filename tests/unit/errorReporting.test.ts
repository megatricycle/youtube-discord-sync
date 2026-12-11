import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    describeError,
    reportPopupError,
    reportPopupWarning,
} from '../../src/popup/utils/errorReporting';

describe('describeError', () => {
    it('keeps the name, message and stack of an Error', () => {
        const error = new Error('boom');

        expect(describeError(error)).toEqual({
            name: 'Error',
            message: 'boom',
            stack: error.stack,
        });
    });

    it('names a thrown string', () => {
        expect(describeError('plain failure')).toEqual({
            name: 'string',
            message: 'plain failure',
        });
    });

    it('serialises a plain object', () => {
        expect(describeError({ status: 503 })).toEqual({
            name: 'object',
            message: '{"status":503}',
        });
    });

    it('falls back when the value cannot be serialised', () => {
        const circular: Record<string, unknown> = {};
        circular.self = circular;

        expect(describeError(circular)).toEqual({
            name: 'object',
            message: '[object Object]',
        });
    });

    it('labels null and undefined', () => {
        expect(describeError(null)).toEqual({
            name: 'object',
            message: 'null',
        });
        expect(describeError(undefined)).toEqual({
            name: 'undefined',
            message: 'undefined',
        });
    });
});

describe('reportPopupError', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('logs one entry carrying the context and every error', () => {
        const log = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        const error = new Error('no content script');

        reportPopupError(
            {
                view: 'source',
                tabId: 42,
                sourceType: 'youtube',
                status: 'error',
                reportedError: 'malformed JSON',
            },
            error,
        );

        expect(log).toHaveBeenCalledTimes(1);

        const [message, details] = log.mock.calls[0] ?? [];

        expect(message).toBe('[Discord Time Machine] The source popup failed');
        expect(details).toEqual({
            view: 'source',
            tabId: 42,
            sourceType: 'youtube',
            status: 'error',
            reportedError: 'malformed JSON',
            errors: [
                {
                    name: 'Error',
                    message: 'no content script',
                    stack: error.stack,
                },
            ],
        });
    });
});

describe('reportPopupWarning', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('logs the warning and its context', () => {
        const warn = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);

        reportPopupWarning(
            { view: 'discord', tabId: 7, sourceTabId: 3, status: 'error' },
            'Falling back to the selector',
        );

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0]?.[0]).toBe(
            '[Discord Time Machine] Falling back to the selector',
        );
        expect(warn.mock.calls[0]?.[1]).toEqual({
            view: 'discord',
            tabId: 7,
            sourceTabId: 3,
            status: 'error',
        });
    });
});
