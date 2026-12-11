import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { APP_NAME } from '../shared/appInfo';
import App from './components/App';
import { ErrorBoundary } from './components/ErrorBoundary';

import './index.css';

const queryClient = new QueryClient();

const rootElement = document.getElementById('root');

if (!rootElement) {
    // This happens before React mounts, so no error boundary can catch it.
    console.error(`[${APP_NAME}] The popup root element is missing`);
    throw new Error('The popup root element is missing');
}

ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
        <QueryClientProvider client={queryClient}>
            <ErrorBoundary>
                <App />
            </ErrorBoundary>
        </QueryClientProvider>
    </React.StrictMode>,
);
