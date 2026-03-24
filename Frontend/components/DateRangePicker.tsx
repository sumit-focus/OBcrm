'use client';

import React from 'react';
import { Calendar } from 'lucide-react';

interface DateRangePickerProps {
    fromDate: string;
    toDate: string;
    onChange: (fromDate: string, toDate: string) => void;
}

export default function DateRangePicker({ fromDate, toDate, onChange }: DateRangePickerProps) {
    return (
        <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-40">
                <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => onChange(e.target.value, toDate)}
                    className="w-full pl-9 pr-3 py-2 min-h-[42px] border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white shadow-sm"
                    title="From Date"
                />
            </div>
            <span className="text-gray-400 text-sm hidden sm:block">-</span>
            <div className="relative w-full sm:w-40">
                <Calendar className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                <input
                    type="date"
                    value={toDate}
                    onChange={(e) => onChange(fromDate, e.target.value)}
                    className="w-full pl-9 pr-3 py-2 min-h-[42px] border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white shadow-sm"
                    title="To Date"
                />
            </div>
        </div>
    );
}
