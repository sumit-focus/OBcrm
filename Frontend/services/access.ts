'use client';

export const hasPermission = (user: any, resource: string, action: string): boolean => {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') return true;

    // Default fallback for compilation; expand with real RBAC logic later
    return true;
};