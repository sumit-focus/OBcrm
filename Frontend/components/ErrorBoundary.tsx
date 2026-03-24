'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

interface Props {
    children?: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
    };

    public static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error('Component level error caught:', error, errorInfo);
    }

    public render() {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="my-4 flex items-start space-x-3 rounded-lg border border-rose-200 bg-rose-50 p-4 text-rose-800">
                    <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0" />
                    <div>
                        <h3 className="text-sm font-semibold">Component failed to load</h3>
                        <p className="mt-1 text-xs opacity-80">This specific section encountered an error.</p>
                        <button onClick={() => this.setState({ hasError: false })} className="mt-3 rounded bg-rose-100 px-3 py-1.5 text-xs font-medium transition-colors hover:bg-rose-200">
                            Reload Section
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}
