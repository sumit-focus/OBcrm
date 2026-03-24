'use client';

import { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';

export function useFetch<T>(url: string, defaultData: T) {
    const [data, setData] = useState<T>(defaultData);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);

            const response = await api.get(url);
            // Checks for response.data.data (typical standard format) or falls back to response.data
            setData(response.data?.data ?? response.data);
        } catch (err: any) {
            setError(err.response?.data?.message || err.message || 'An unexpected error occurred');
        } finally {
            setIsLoading(false);
        }
    }, [url]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // We expose refetch for manual reloads, and setData for optimistic UI updates
    return { data, isLoading, error, refetch: fetchData, setData };
}
