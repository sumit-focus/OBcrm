"use client";

import React, { createContext, useContext, useMemo, useState, useEffect } from "react";
import { useAuth } from "@/lib/context/AuthContext";

export interface TenantTheme {
    primaryColor: string;
    secondaryColor: string;
    logoUrl: string;
    companyName: string;
}

interface ThemeContextType {
    theme: TenantTheme;
    setTheme: (theme: TenantTheme) => void;
}

const defaultTheme: TenantTheme = {
    primaryColor: '#4f46e5', // indigo-600
    secondaryColor: '#1e293b', // slate-800
    logoUrl: '',
    companyName: 'Trust CRM',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const { user } = useAuth();
    const [theme, setTheme] = useState<TenantTheme>(defaultTheme);

    useEffect(() => {
        // Mock backend theme fetching based on user role to demonstrate white-label capability
        if (user?.role === 'ADMIN') {
            setTheme({
                primaryColor: '#0ea5e9', // custom sky blue
                secondaryColor: '#0f172a', // deep slate
                logoUrl: '',
                companyName: 'Global Edu Consult',
            });
        } else if (user?.role === 'STAFF') {
            setTheme({
                primaryColor: '#0d9488', // custom teal
                secondaryColor: '#134e4a', // dark teal
                logoUrl: '',
                companyName: 'Global Edu Consult',
            });
        } else {
            setTheme(defaultTheme);
        }
    }, [user]);

    const value = useMemo(() => ({ theme, setTheme }), [theme]);

    return (
        <ThemeContext.Provider value={value}>
            <div style={{ '--theme-primary': theme.primaryColor, '--theme-secondary': theme.secondaryColor } as React.CSSProperties} className="contents">
                {children}
            </div>
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) throw new Error("useTheme must be used within ThemeProvider");
    return context;
}