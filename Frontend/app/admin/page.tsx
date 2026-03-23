'use client';

import { useMemo, useState, useCallback } from 'react';
import SectionHeader from '@/SectionHeader';
import DataTable, { Column } from '@/DataTable';
import StatusBadge from '@/StatusBadge';
import { useFetch } from '@/lib/hooks/useFetch';
import api from '@/lib/api';
import { Edit, Trash2 } from 'lucide-react';

export interface Lead {
    id: string;
    name: string;
    email: string;
    status: 'New' | 'Contacted' | 'Qualified' | 'Converted' | string;
    date: string;
}

export default function LeadsPage() {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [formData, setFormData] = useState({ name: '', email: '', status: 'New' });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [editingLeadId, setEditingLeadId] = useState<string | null>(null);

    // Use the custom hook to handle all fetching logic and state
    const { data: leads, isLoading, error, refetch } = useFetch<Lead[]>('/leads', []);

    const handleEditClick = useCallback((lead: Lead) => {
        setFormData({ name: lead.name, email: lead.email, status: lead.status });
        setEditingLeadId(lead.id);
        setIsModalOpen(true);
    }, []);

    const handleDeleteClick = useCallback(async (id: string) => {
        if (!window.confirm('Are you sure you want to delete this lead?')) return;

        try {
            await api.delete(`/leads/${id}`);
            refetch(); // Automatically refresh the table
        } catch (err: any) {
            console.error('Failed to delete lead:', err);
            alert(err.response?.data?.message || 'Failed to delete lead');
        }
    }, [refetch]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        setSubmitError(null);
        try {
            if (editingLeadId) {
                await api.put(`/leads/${editingLeadId}`, formData);
            } else {
                await api.post('/leads', formData);
            }
            setIsModalOpen(false);
            setFormData({ name: '', email: '', status: 'New' }); // Reset form
            setEditingLeadId(null);
            refetch(); // Automatically refresh the table
        } catch (err: any) {
            setSubmitError(err.response?.data?.message || err.message || `Failed to ${editingLeadId ? 'update' : 'create'} lead`);
        } finally {
            setIsSubmitting(false);
        }
    };

    const columns = useMemo<Column<Lead>[]>(() => [
        { header: 'Name', accessor: 'name' as const },
        { header: 'Email', accessor: 'email' as const },
        {
            header: 'Status',
            accessor: (row: Lead) => (
                <StatusBadge
                    status={row.status}
                    type={
                        row.status === 'Converted' ? 'success' :
                            row.status === 'New' ? 'info' :
                                row.status === 'Contacted' ? 'warning' : 'default'
                    }
                />
            )
        },
        { header: 'Date', accessor: 'date' as const },
        {
            header: 'Actions',
            accessor: (row: Lead) => (
                <div className="flex items-center space-x-3">
                    <button onClick={() => handleEditClick(row)} className="text-gray-400 hover:text-indigo-600 transition-colors" title="Edit Lead">
                        <Edit className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDeleteClick(row.id)} className="text-gray-400 hover:text-rose-600 transition-colors" title="Delete Lead">
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            )
        }
    ], [handleEditClick, handleDeleteClick]);

    return (
        <div className="animate-in fade-in duration-500 max-w-7xl mx-auto">
            <SectionHeader
                title="Leads & Pipeline"
                description="Manage and track prospective students."
                action={<button onClick={() => { setEditingLeadId(null); setFormData({ name: '', email: '', status: 'New' }); setIsModalOpen(true); }} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors shadow-sm">Add Lead</button>}
            />
            {isLoading ? (
                <div className="p-8 text-center text-gray-500 animate-pulse">Loading leads...</div>
            ) : error ? (
                <div className="p-8 text-center text-rose-500 bg-rose-50 rounded-lg">{error}</div>
            ) : (
                <DataTable columns={columns} data={leads} keyField="id" emptyMessage="No leads found." />
            )}

            {/* Create Lead Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                            <h3 className="text-lg font-semibold text-gray-900 tracking-tight">{editingLeadId ? 'Edit Lead' : 'Add New Lead'}</h3>
                        </div>
                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            {submitError && (
                                <div className="p-3 text-sm text-rose-600 bg-rose-50 rounded-lg border border-rose-100">
                                    {submitError}
                                </div>
                            )}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                                <input required type="text" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors" placeholder="John Doe" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                                <input required type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors" placeholder="john@example.com" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Initial Status</label>
                                <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors bg-white">
                                    <option value="New">New</option>
                                    <option value="Contacted">Contacted</option>
                                    <option value="Qualified">Qualified</option>
                                    <option value="Converted">Converted</option>
                                </select>
                            </div>
                            <div className="pt-4 flex justify-end space-x-3 border-t border-gray-50 mt-6">
                                <button type="button" onClick={() => { setIsModalOpen(false); setEditingLeadId(null); setFormData({ name: '', email: '', status: 'New' }); }} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 border border-gray-300 rounded-lg transition-colors">
                                    Cancel
                                </button>
                                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors shadow-sm disabled:opacity-50 flex items-center">
                                    {isSubmitting ? 'Saving...' : editingLeadId ? 'Update Lead' : 'Save Lead'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}