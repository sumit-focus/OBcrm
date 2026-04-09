import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { BrandingProvider } from '@/context/BrandingContext';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { Toaster } from '@/components/ui/toaster';
import { ThemeProvider } from '@/context/ThemeContext';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Trust Education CRM',
  description: 'Enterprise Education CRM/ERP System',
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={plusJakarta.variable}>
        <AuthProvider>
          <BrandingProvider>
            <ThemeProvider>
              <ConfirmProvider>{children}</ConfirmProvider>
              <Toaster />
            </ThemeProvider>
          </BrandingProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
