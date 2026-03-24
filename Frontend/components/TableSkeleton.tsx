'use client';

import React from 'react';

interface TableSkeletonProps {
    columns?: number;
    rows?: number;
}

export default function TableSkeleton({ columns = 4, rows = 5 }: TableSkeletonProps) {
    // Helper to generate slightly varying widths for skeleton items
    const getWidthClass = (index: number) => ['w-3/4', 'w-5/6', 'w-1/2', 'w-2/3'][index % 4];

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                        {[...Array(columns)].map((_, i) => (
                            <th key={i} className="px-6 py-4">
                                <div className="h-4 bg-gray-200 rounded w-24"></div>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                    {[...Array(rows)].map((_, rowIndex) => (
                        <tr key={rowIndex} className="animate-pulse">
                            {[...Array(columns)].map((_, colIndex) => (
                                <td key={colIndex} className="px-6 py-4">
                                    <div className={`h-4 bg-gray-200 rounded ${getWidthClass(colIndex)}`}></div>
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
