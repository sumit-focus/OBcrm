import React from 'react';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import OwnerConsole from '@/components/OwnerConsole';
import { AuthProvider } from '@/context/AuthContext';

export default function SuperAdminPage() {
    return (
        <AuthProvider>
            <SuperAdminLayout>
                <OwnerConsole />
            </SuperAdminLayout>
        </AuthProvider>
    );
}
