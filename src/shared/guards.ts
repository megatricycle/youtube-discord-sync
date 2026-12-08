import type { SourceTabStatus, TabStatus } from '../types';

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

export function isNullableString(value: unknown): value is string | null {
    return value === null || typeof value === 'string';
}

export function isTabStatus(value: unknown): value is TabStatus {
    return value === 'active' || value === 'invalid' || value === 'error';
}

export function isSourceTabStatus(value: unknown): value is SourceTabStatus {
    return isTabStatus(value) || value === 'pending';
}

/**
 * `typeof value === 'number'` accepts `NaN` and the infinities, but
 * `chrome.storage` serialises all three to `null`. A value read back from
 * storage therefore has to be checked with this, not with `typeof`.
 */
export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}
