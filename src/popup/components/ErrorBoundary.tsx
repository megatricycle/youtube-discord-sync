import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportPopupError } from '../utils/errorReporting';
import { ErrorPage } from './ErrorPage';

type ErrorBoundaryProps = {
    children: ReactNode;
};

type ErrorBoundaryState = {
    error: Error | null;
};

/**
 * Catches rendering failures that no query error covers - a malformed payload
 * reaching a component, or a bad assumption inside a page - and shows the same
 * error page instead of leaving the popup blank.
 *
 * Class component on purpose: React only exposes error boundaries through
 * `componentDidCatch`, which has no hook equivalent.
 */
export class ErrorBoundary extends Component<
    ErrorBoundaryProps,
    ErrorBoundaryState
> {
    state: ErrorBoundaryState = { error: null };

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo): void {
        // `componentStack` only exists here, so the boundary owns this entry;
        // the fallback page is rendered without errors and logs nothing.
        reportPopupError(
            { view: 'render' },
            error,
            info.componentStack ?? 'No component stack reported',
        );
    }

    render(): ReactNode {
        if (this.state.error) {
            return <ErrorPage context={{ view: 'render' }} />;
        }

        return this.props.children;
    }
}
