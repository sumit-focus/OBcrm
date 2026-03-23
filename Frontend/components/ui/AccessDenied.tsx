'use client';

import React from 'react';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';

export default function AccessDenied() {
    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
            <div className="max-w-md w-full bg-white rounded-2xl shadow-xl shadow-gray-200/50 border border-gray-100 p-8 text-center animate-in fade-in zoom-in duration-300">
                <div className="mx-auto w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mb-6">
                    <ShieldAlert className="h-8 w-8 text-rose-500" />
                </div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h1>
                <p className="text-sm text-gray-500 mb-8 leading-relaxed">
                    You do not have the required permissions to view this module.
                    Please contact your system administrator if you believe this is a mistake.
                </p>
                <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center w-full px-4 py-2.5 bg-indigo-600 text-white font-medium text-sm rounded-lg hover:bg-indigo-700 transition-colors shadow-sm"
                >
                    Return to Dashboard
                </Link>
            </div>
        </div>
    );
}