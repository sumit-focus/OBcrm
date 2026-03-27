import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { BrandingProvider } from '@/context/BrandingContext';
import { AppDataProvider } from '@/context/AppDataStore';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { Toaster } from '@/components/ui/toaster';
import { ThemeProvider } from '@/context/ThemeContext';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Trust Education CRM',
  description: 'Enterprise Education CRM/ERP System',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className}>
        <AuthProvider>
          <AppDataProvider>
            <BrandingProvider>
              <ThemeProvider>
                <ConfirmProvider>{children}</ConfirmProvider>
                <Toaster />
              </ThemeProvider>
            </BrandingProvider>
          </AppDataProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
