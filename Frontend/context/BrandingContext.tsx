'use client';

import React, { createContext, useContext, ReactNode } from 'react';

interface BrandingContextType {
    brandName: string;
    logoUrl?: string;
    primaryColor?: string;
}

const BrandingContext = createContext<BrandingContextType>({
    brandName: 'Trust Education',
    primaryColor: '#4f46e5'
});

export function BrandingProvider({ children }: { children: ReactNode }) {
    return (
        <BrandingContext.Provider value={{ brandName: 'Trust Education', primaryColor: '#4f46e5' }}>
            {children}
        </BrandingContext.Provider>
    );
}

export const useBranding = () => useContext(BrandingContext);