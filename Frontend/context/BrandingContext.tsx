'use client';

import React, { ReactNode } from 'react';
import { useTheme } from '@/context/ThemeContext';

interface BrandingContextType {
    brandName: string;
    logoUrl?: string;
    primaryColor?: string;
}

// Note: BrandingProvider is deprecated. State is now managed centrally by ThemeProvider.
export function BrandingProvider({ children }: { children: ReactNode }) {
    return <>{children}</>;
}

export const useBranding = (): BrandingContextType => {
    const { theme } = useTheme();
    return {
        brandName: theme.companyName,
        logoUrl: theme.logoUrl,
        primaryColor: theme.primaryColor,
    };
};