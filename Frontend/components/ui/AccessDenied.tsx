'use client';
import React from 'react';

export default function AccessDenied() {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-gray-50">
            <div className="text-center space-y-2">
                <h1 className="text-2xl font-bold text-gray-900">Access Denied</h1>
                <p className="text-gray-500">You do not have permission to view this page.</p>
            </div>
        </div>
    );
}
