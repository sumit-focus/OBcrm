'use client';

import React, { useEffect, useState } from 'react';
import { leadAPI as api } from '@/services/api';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { FormActions, FormFeedback, FormField } from '@/components/product/FormComponents';

const leadSchema = z.object({
  name: z.string().min(1, 'Full Name is required').max(100),
  email: z.string().min(1, 'Email is required').email('Please enter a valid email address'),
  status: z.string().min(1, 'Status is required'),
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
    formState: { errors, isSubmitting },
  } = useForm<LeadFormData>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      name: '',
      email: '',
      status: 'New',
    },
  });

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
      onSuccess();
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } }; message?: string };
      setSubmitError(
        err.response?.data?.message ||
          err.message ||
          `Failed to ${initialData ? 'update' : 'create'} lead`
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 p-6">
      {submitError ? (
        <FormFeedback
          tone="error"
          title="We could not save this lead"
          message={submitError}
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="Full Name" required error={errors.name?.message}>
          <input
            {...register('name')}
            type="text"
            className="ds-field w-full"
            placeholder="John Doe"
          />
        </FormField>

        <FormField label="Email Address" required error={errors.email?.message}>
          <input
            {...register('email')}
            type="email"
            className="ds-field w-full"
            placeholder="john@example.com"
          />
        </FormField>
      </div>

      <FormField
        label="Initial Status"
        required
        error={errors.status?.message}
        hint="This becomes the opening stage in the lead workflow."
      >
        <select {...register('status')} className="ds-field w-full bg-white">
          <option value="New">New</option>
          <option value="Contacted">Contacted</option>
          <option value="Qualified">Qualified</option>
          <option value="Converted">Converted</option>
        </select>
      </FormField>

      <FormActions>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? 'Saving...' : initialData ? 'Update Lead' : 'Save Lead'}
        </button>
      </FormActions>
    </form>
  );
}
