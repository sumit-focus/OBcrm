'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export default function GlobalError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        // Optionally log the error to an external service like Sentry
        console.error('Application Error Caught by Boundary:', error);
    }, [error]);

    return (
        <div className="flex min-h-[400px] w-full flex-col items-center justify-center rounded-xl border border-gray-100 bg-white p-8 text-center shadow-sm">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mb-2 text-xl font-semibold text-gray-900">Something went wrong!</h2>
            <p className="mb-6 max-w-md text-sm text-gray-500">
                We apologize for the inconvenience. An unexpected error has occurred while loading this page.
            </p>
            <button
                onClick={() => reset()}
                className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
            >
                Try again
            </button>
        </div>
    );
}
