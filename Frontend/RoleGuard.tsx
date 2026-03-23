'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/context/AuthContext';
import { Role } from '@/lib/types/auth';
import LoadingScreen from '@/components/ui/LoadingScreen';
import AccessDenied from '@/components/ui/AccessDenied';

interface RoleGuardProps {
    children: React.ReactNode;
    allowedRoles: Role[];
}

export default function RoleGuard({ children, allowedRoles }: RoleGuardProps) {
    const { user, isLoading, hasRole } = useAuth();
    const router = useRouter();
    const [isAuthorized, setIsAuthorized] = useState<boolean | null>(null);

    useEffect(() => {
        if (!isLoading) {
            if (!user) {
                router.push('/login');
            } else if (!hasRole(allowedRoles)) {
                setIsAuthorized(false);
            } else {
                setIsAuthorized(true);
            }
        }
    }, [user, isLoading, router, allowedRoles, hasRole]);

    if (isLoading || isAuthorized === null) return <LoadingScreen />;
    if (!isAuthorized) return <AccessDenied />;

    return <>{children}</>;
}