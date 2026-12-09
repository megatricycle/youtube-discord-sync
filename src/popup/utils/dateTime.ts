function pad(value: number): string {
    return String(value).padStart(2, '0');
}

/** The local calendar day a Discord `during:` search filter expects. */
export function formatLocalDate(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The local value a `datetime-local` input expects. */
export function formatLocalDateTimeInput(iso: string): string {
    const date = new Date(iso);

    return (
        formatLocalDate(date) +
        `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    );
}
