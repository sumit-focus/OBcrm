'use client';
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { superAdminAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';

const AppDataContext = createContext({});

export const AppDataProvider = ({ children }: { children: React.ReactNode }) => {
    const value = useMemo(() => ({}), []);
    return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
};

export const useAppData = () => useContext(AppDataContext);

export const useTenantStore = () => {
    const [overview, setOverview] = useState<any>(null);
    const [tenants, setTenants] = useState<any[]>([]);
    const [tenantDetail, setTenantDetail] = useState<any>(null);
    const [loadingOverview, setLoadingOverview] = useState(false);
    const [loadingTenants, setLoadingTenants] = useState(false);
    const [loadingTenantDetail, setLoadingTenantDetail] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const loadOverview = useCallback(async () => {
        setLoadingOverview(true);
        setError(null);
        try {
            const response = await superAdminAPI.getOverview();
            const data = response?.data?.data || null;
            setOverview(data);
            return data;
        } catch (requestError) {
            const message = getApiErrorMessage(
                requestError,
                'Failed to load the super admin overview.'
            );
            setError(message);
            throw requestError;
        } finally {
            setLoadingOverview(false);
        }
    }, []);

    const loadTenants = useCallback(async (params: Record<string, unknown> = {}) => {
        setLoadingTenants(true);
        setError(null);
        try {
            const response = await superAdminAPI.getTenants(params);
            const nextTenants = response?.data?.data?.tenants || [];
            setTenants(nextTenants);
            return nextTenants;
        } catch (requestError) {
            const message = getApiErrorMessage(
                requestError,
                'Failed to load tenants.'
            );
            setError(message);
            throw requestError;
        } finally {
            setLoadingTenants(false);
        }
    }, []);

    const loadTenantDetail = useCallback(async (tenantId: string) => {
        setLoadingTenantDetail(true);
        setError(null);
        try {
            const response = await superAdminAPI.getTenant(tenantId);
            const data = response?.data?.data || null;
            setTenantDetail(data);
            return data;
        } catch (requestError) {
            const message = getApiErrorMessage(
                requestError,
                'Failed to load tenant details.'
            );
            setError(message);
            throw requestError;
        } finally {
            setLoadingTenantDetail(false);
        }
    }, []);

    return {
        overview,
        tenants,
        tenantDetail,
        loadingOverview,
        loadingTenants,
        loadingTenantDetail,
        error,
        loadOverview,
        loadTenants,
        loadTenantDetail,
    };
};

export const useDashboardStore = () => ({
    notifications: [],
    notificationMeta: { unreadCount: 0, byType: [] },
    loadingNotifications: false,
    error: null,
    loadNotifications: async () => {},
});
