'use client';

import React, { useState } from 'react';
import TenantAdminLayout from '@/TenantAdminLayout';
import SectionHeader from '@/SectionHeader';
import DataTable from '@/DataTable';
import StatusBadge from '@/StatusBadge';
import { useFetch } from '@/lib/hooks/useFetch';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { Search, Filter } from 'lucide-react';
import TableSkeleton from '@/TableSkeleton';

export default function LeadsPage() {
    const [page, setPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('');

    // Delays the search execution until 500ms after the user stops typing
    const debouncedSearch = useDebounce(searchTerm, 500);
    const limit = 10;

    // Dynamically builds the URL. When state changes, useFetch automatically refetches!
    const { data: response, isLoading, error } = useFetch<any>(
        `/leads?page=${page}&limit=${limit}&search=${encodeURIComponent(debouncedSearch)}&status=${encodeURIComponent(statusFilter)}`,
        { data: [], total: 0 }
    );

    const columns = [
        { header: 'Name', accessor: 'name' as const },
        { header: 'Email', accessor: 'email' as const },
        { header: 'Status', accessor: (row: any) => <StatusBadge status={row.status} type={row.status === 'New' ? 'info' : 'default'} /> },
        { header: 'Date', accessor: 'date' as const },
    ];

    return (
        <TenantAdminLayout>
            <div className="animate-in fade-in duration-500 max-w-7xl mx-auto">
                <SectionHeader
                    title="Leads & Pipeline"
                    description="Manage and track prospective students."
                    action={<button className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">Add Lead</button>}
                />

                {/* Search and Filter Controls */}
                <div className="flex flex-col sm:flex-row gap-4 mb-6">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search leads by name or email..."
                            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                            value={searchTerm}
                            onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }} // Reset to page 1 on new search
                        />
                    </div>
                    <div className="relative w-full sm:w-64">
                        <Filter className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" />
                        <select
                            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors appearance-none bg-white"
                            value={statusFilter}
                            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} // Reset to page 1 on filter
                        >
                            <option value="">All Statuses</option>
                            <option value="New">New</option>
                            <option value="Contacted">Contacted</option>
                            <option value="Qualified">Qualified</option>
                            <option value="Converted">Converted</option>
                        </select>
                    </div>
                </div>

                {isLoading ? (
                    <TableSkeleton columns={columns.length} rows={limit} />
                ) : error ? (
                    <div className="p-8 text-center text-rose-500 bg-rose-50 rounded-lg">{error}</div>
                ) : (
                    <DataTable
                        columns={columns}
                        data={response?.data || []}
                        keyField="id"
                        emptyMessage="No leads found matching your criteria."
                        enablePagination={true}
                        serverSide={true}
                        totalItems={response?.total || 0}
                        currentPage={page}
                        itemsPerPage={limit}
                        onPageChange={(newPage) => setPage(newPage)}
                    />
                )}
            </div>
        </TenantAdminLayout>
    );
}