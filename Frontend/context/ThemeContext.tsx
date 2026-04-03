"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  DEFAULT_BRANDING,
  applyBrandingToDocument,
  normalizeBranding,
} from "@/services/branding";

export interface TenantTheme {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  logoUrl: string;
  companyName: string;
  fontFamily: string;
  loginHeading: string;
  loginSubheading: string;
  supportEmail: string;
}

interface ThemeContextType {
  theme: TenantTheme;
  setTheme: (theme: TenantTheme) => void;
}

const defaultTheme: TenantTheme = {
  primaryColor: DEFAULT_BRANDING.primaryColor,
  secondaryColor: DEFAULT_BRANDING.secondaryColor,
  accentColor: DEFAULT_BRANDING.accentColor,
  logoUrl: DEFAULT_BRANDING.logo,
  companyName: DEFAULT_BRANDING.companyName,
  fontFamily: DEFAULT_BRANDING.fontFamily,
  loginHeading: DEFAULT_BRANDING.loginHeading,
  loginSubheading: DEFAULT_BRANDING.loginSubheading,
  supportEmail: DEFAULT_BRANDING.supportEmail,
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const resolveThemeFromUser = (user: any): TenantTheme => {
  const company = user?.company || {};
  const branding = normalizeBranding({
    companyName: company?.name || DEFAULT_BRANDING.companyName,
    supportEmail: company?.settings?.supportEmail || company?.email || "",
    ...(company?.settings || {}),
  });

  return {
    primaryColor: branding.primaryColor,
    secondaryColor: branding.secondaryColor,
    accentColor: branding.accentColor,
    logoUrl: branding.logo || "",
    companyName: branding.companyName,
    fontFamily: branding.fontFamily || DEFAULT_BRANDING.fontFamily,
    loginHeading: branding.loginHeading || DEFAULT_BRANDING.loginHeading,
    loginSubheading: branding.loginSubheading || DEFAULT_BRANDING.loginSubheading,
    supportEmail: branding.supportEmail || DEFAULT_BRANDING.supportEmail,
  };
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [theme, setTheme] = useState<TenantTheme>(defaultTheme);

  useEffect(() => {
    setTheme(user ? resolveThemeFromUser(user) : defaultTheme);
  }, [user]);

  useEffect(() => {
    applyBrandingToDocument({
      companyName: theme.companyName,
      logo: theme.logoUrl,
      primaryColor: theme.primaryColor,
      secondaryColor: theme.secondaryColor,
      accentColor: theme.accentColor,
      fontFamily: theme.fontFamily,
      loginHeading: theme.loginHeading,
      loginSubheading: theme.loginSubheading,
      supportEmail: theme.supportEmail,
    });
  }, [theme]);

  const value = useMemo(() => ({ theme, setTheme }), [theme]);

  return (
    <ThemeContext.Provider value={value}>
      <div
        style={
          {
            "--theme-primary": theme.primaryColor,
            "--theme-secondary": theme.secondaryColor,
            "--theme-accent": theme.accentColor,
            "--theme-font-family": theme.fontFamily,
          } as React.CSSProperties
        }
        className="contents"
      >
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
