'use client';

import { useState, useMemo } from 'react';

export function usePagination<T>(data: T[], itemsPerPage: number = 10) {
    const [currentPage, setCurrentPage] = useState(1);

    const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));

    // Ensure current page is within safe bounds (e.g. if filtering suddenly reduces data size)
    const safePage = Math.min(Math.max(1, currentPage), totalPages);

    const paginatedData = useMemo(() => {
        const startIndex = (safePage - 1) * itemsPerPage;
        return data.slice(startIndex, startIndex + itemsPerPage);
    }, [data, safePage, itemsPerPage]);

    const nextPage = () => setCurrentPage((p) => Math.min(p + 1, totalPages));
    const prevPage = () => setCurrentPage((p) => Math.max(p - 1, 1));
    const goToPage = (page: number) => setCurrentPage(Math.min(Math.max(1, page), totalPages));

    return {
        currentPage: safePage,
        totalPages,
        paginatedData,
        nextPage,
        prevPage,
        goToPage,
        startIndex: (safePage - 1) * itemsPerPage,
        endIndex: Math.min(safePage * itemsPerPage, data.length),
        totalItems: data.length,
    };
}
