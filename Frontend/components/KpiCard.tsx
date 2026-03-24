'use client';

import React from 'react';
import { ArrowUpRight, ArrowDownRight, LucideIcon } from 'lucide-react';

interface KpiCardProps {
    label: string;
    value: string | number;
    trend?: string;
    isUp?: boolean;
    icon: LucideIcon;
    colorClass: string;
}

export default function KpiCard({ label, value, trend, isUp, icon: Icon, colorClass }: KpiCardProps) {
    return (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex flex-col transition-all hover:shadow-md">
            <div className="flex justify-between items-start mb-4">
                <div className={`p-3 rounded-lg ${colorClass}`}>
                    <Icon className="w-5 h-5" />
                </div>
                {trend && (
                    <span className={`flex items-center text-xs font-semibold ${isUp ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {isUp ? <ArrowUpRight className="w-3 h-3 mr-1" /> : <ArrowDownRight className="w-3 h-3 mr-1" />}
                        {trend}
                    </span>
                )}
            </div>
            <div>
                <h3 className="text-2xl font-bold text-gray-800">{value}</h3>
                <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mt-1">{label}</p>
            </div>
        </div>
    );
}
