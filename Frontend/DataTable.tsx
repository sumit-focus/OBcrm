'use client';

import React from 'react';
import { usePagination } from '@/lib/hooks/usePagination';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface Column<T> {
    header: string;
    accessor: keyof T | ((row: T) => React.ReactNode);
    className?: string;
}

interface DataTableProps<T> {
    columns: Column<T>[];
    data: T[];
    keyField: keyof T;
    emptyMessage?: string;
    enablePagination?: boolean;
    itemsPerPage?: number;
    serverSide?: boolean;
    totalItems?: number;
    currentPage?: number;
    onPageChange?: (page: number) => void;
}

export default function DataTable<T>({ columns, data, keyField, emptyMessage = "No records found", enablePagination = false, itemsPerPage = 10, serverSide = false, totalItems = 0, currentPage = 1, onPageChange }: DataTableProps<T>) {
    const clientPagination = usePagination(data, itemsPerPage);

    const isServerSide = serverSide && enablePagination;
    const isClientSide = !serverSide && enablePagination;

    const displayData = isClientSide ? clientPagination.paginatedData : data;

    const activeCurrentPage = isServerSide ? currentPage : clientPagination.currentPage;
    const activeTotalItems = isServerSide ? totalItems : clientPagination.totalItems;
    const activeTotalPages = isServerSide ? Math.max(1, Math.ceil(activeTotalItems / itemsPerPage)) : clientPagination.totalPages;
    const activeStartIndex = (activeCurrentPage - 1) * itemsPerPage;
    const activeEndIndex = Math.min(activeCurrentPage * itemsPerPage, activeTotalItems);

    const handleNext = () => isServerSide ? onPageChange?.(activeCurrentPage + 1) : clientPagination.nextPage();
    const handlePrev = () => isServerSide ? onPageChange?.(activeCurrentPage - 1) : clientPagination.prevPage();
    const handleGoTo = (page: number) => isServerSide ? onPageChange?.(page) : clientPagination.goToPage(page);

    if (!data || data.length === 0) {
        return (
            <div className="p-8 text-center text-gray-500 border border-gray-100 rounded-xl bg-white shadow-sm">
                {emptyMessage}
            </div>
        );
    }

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                    <tr className="bg-gray-50 border-b border-gray-100 text-xs uppercase tracking-wider text-gray-500">
                        {columns.map((col, i) => (
                            <th key={i} className={`px-6 py-4 font-semibold ${col.className || ''}`}>
                                {col.header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                    {displayData.map((row) => (
                        <tr key={String(row[keyField])} className="hover:bg-gray-50 transition-colors group">
                            {columns.map((col, i) => (
                                <td key={i} className={`px-6 py-4 text-sm text-gray-700 ${col.className || ''}`}>
                                    {typeof col.accessor === 'function' ? col.accessor(row) : String(row[col.accessor])}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>

            {enablePagination && activeTotalPages > 1 && (
                <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/50">
                    <div className="text-sm text-gray-500">
                        Showing <span className="font-medium text-gray-900">{activeStartIndex + 1}</span> to <span className="font-medium text-gray-900">{activeEndIndex}</span> of <span className="font-medium text-gray-900">{activeTotalItems}</span> results
                    </div>
                    <div className="flex space-x-1 shadow-sm rounded-md">
                        <button
                            onClick={handlePrev}
                            disabled={activeCurrentPage === 1}
                            className="p-1.5 rounded-l-md border border-gray-200 text-gray-500 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <ChevronLeft className="w-5 h-5" />
                        </button>
                        {Array.from({ length: activeTotalPages }, (_, i) => i + 1).map((page) => (
                            <button
                                key={page}
                                onClick={() => handleGoTo(page)}
                                className={`px-3.5 py-1.5 text-sm font-medium border-y border-r border-gray-200 transition-colors ${activeCurrentPage === page ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                            >
                                {page}
                            </button>
                        ))}
                        <button
                            onClick={handleNext}
                            disabled={activeCurrentPage === activeTotalPages}
                            className="p-1.5 rounded-r-md border-y border-r border-gray-200 text-gray-500 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <ChevronRight className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}