'use client';

import { AppProgressBar as ProgressBar } from 'next-nprogress-bar';

export default function ProgressBarProvider({ children }: { children: React.ReactNode }) {
    return (
        <>
            {children}
            <ProgressBar
                height="4px"
                color="#4f46e5" // Tailwind indigo-600 to match your current branding
                options={{ showSpinner: false }}
                shallowRouting
            />
        </>
    );
}
