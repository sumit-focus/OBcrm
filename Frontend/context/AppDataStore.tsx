'use client';
import React, { createContext, useContext } from 'react';

const AppDataContext = createContext({});

export const AppDataProvider = ({ children }: { children: React.ReactNode }) => {
    return <AppDataContext.Provider value={{}}>{children}</AppDataContext.Provider>;
};

export const useAppData = () => useContext(AppDataContext);

export const useTenantStore = () => ({
    tenants: [],
    loadingTenants: false,
    error: null,
    loadTenants: async () => { },
});

export const useDashboardStore = () => ({
    notifications: [],
    notificationMeta: { unreadCount: 0, byType: [] },
    loadingNotifications: false,
    error: null,
    loadNotifications: async () => {},
});
