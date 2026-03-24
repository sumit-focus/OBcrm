'use client';

import SectionHeader from '@/components/SectionHeader';

export default function AdminDashboardPage() {
    return (
        <div className="animate-in fade-in duration-500 max-w-7xl mx-auto">
            <SectionHeader
                title="Admin Dashboard"
                description="Welcome to the tenant administration console."
            />
            <div className="p-8 text-center text-gray-500 border border-dashed border-gray-200 bg-gray-50 rounded-xl mt-6">
                Dashboard metrics and overview will go here. Please use the sidebar to navigate to Leads &amp; Pipeline.
            </div>
        </div>
    );
}
