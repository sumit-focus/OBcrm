import React from 'react';
import SuperAdminLayout from '@/SuperAdminLayout';
import OwnerConsole from '@/OwnerConsole';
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
