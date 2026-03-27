'use client';

import React, { useState, useEffect } from 'react';
import { leadAPI as api } from '@/services/api';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';

const leadSchema = z.object({
    name: z.string().min(1, "Full Name is required").max(100),
    email: z.string().min(1, "Email is required").email("Please enter a valid email address"),
    status: z.string().min(1, "Status is required"),
});

type LeadFormData = z.infer<typeof leadSchema>;

export interface LeadFormProps {
    initialData?: {
        id?: string;
        name?: string;
        email?: string;
        status?: string;
    };
    onSuccess: () => void;
    onCancel: () => void;
}

export default function LeadForm({ initialData, onSuccess, onCancel }: LeadFormProps) {
    const [submitError, setSubmitError] = useState<string | null>(null);

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting }
    } = useForm<LeadFormData>({
        resolver: zodResolver(leadSchema),
        defaultValues: {
            name: '',
            email: '',
            status: 'New'
        }
    });

    // Pre-fill the form if we are editing an existing lead
    useEffect(() => {
        if (initialData) {
            reset({
                name: initialData.name || '',
                email: initialData.email || '',
                status: initialData.status || 'New',
            });
        } else {
            reset({ name: '', email: '', status: 'New' });
        }
    }, [initialData, reset]);

    const onSubmit = async (data: LeadFormData) => {
        setSubmitError(null);
        try {
            if (initialData?.id) {
                await api.updateLead(initialData.id, data);
            } else {
                await api.createLead(data);
            }
            onSuccess(); // Close modal and refresh table
        } catch (error: unknown) {
            const err = error as { response?: { data?: { message?: string } }, message?: string };
            setSubmitError(err.response?.data?.message || err.message || `Failed to ${initialData ? 'update' : 'create'} lead`);
        }
    };

    return (
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4">
            {submitError && (
                <div className="p-3 text-sm text-rose-600 bg-rose-50 rounded-lg border border-rose-100">
                    {submitError}
                </div>
            )}
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                <input
                    {...register('name')}
                    type="text"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors ${errors.name ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20' : 'border-gray-300'}`}
                    placeholder="John Doe"
                />
                {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name.message}</p>}
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                <input
                    {...register('email')}
                    type="email"
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors ${errors.email ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20' : 'border-gray-300'}`}
                    placeholder="john@example.com"
                />
                {errors.email && <p className="mt-1 text-xs text-rose-500">{errors.email.message}</p>}
            </div>
            <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Initial Status</label>
                <select
                    {...register('status')}
                    className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white ${errors.status ? 'border-rose-500' : 'border-gray-300'}`}
                >
                    <option value="New">New</option>
                    <option value="Contacted">Contacted</option>
                    <option value="Qualified">Qualified</option>
                    <option value="Converted">Converted</option>
                </select>
                {errors.status && <p className="mt-1 text-xs text-rose-500">{errors.status.message}</p>}
            </div>
            <div className="pt-4 flex justify-end space-x-3 border-t border-gray-50 mt-6">
                <button type="button" onClick={onCancel} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 border border-gray-300 rounded-lg transition-colors">
                    Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 flex items-center">
                    {isSubmitting ? 'Saving...' : initialData ? 'Update Lead' : 'Save Lead'}
                </button>
            </div>
        </form>
    );
}
