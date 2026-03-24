'use client';

import React from 'react';

type StatusType = 'success' | 'warning' | 'danger' | 'info' | 'default';

interface StatusBadgeProps {
    status: string;
    type?: StatusType;
}

export default function StatusBadge({ status, type = 'default' }: StatusBadgeProps) {
    const styles: Record<StatusType, string> = {
        success: 'bg-emerald-100 text-emerald-700',
        warning: 'bg-amber-100 text-amber-700',
        danger: 'bg-rose-100 text-rose-700',
        info: 'bg-blue-100 text-blue-700',
        default: 'bg-gray-100 text-gray-700',
    };

    return (
        <span className={`px-2.5 py-1 text-xs font-medium rounded-full ${styles[type]}`}>
            {status}
        </span>
    );
}
