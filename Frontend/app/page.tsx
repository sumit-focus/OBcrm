'use client';

import React, { useState, useEffect } from 'react';
import StaffLayout from '@/StaffLayout';
import SectionHeader from '@/SectionHeader';
import DataTable, { Column } from '@/DataTable';
import StatusBadge from '@/StatusBadge';
import api from '@/lib/api';

export default function TasksPage() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const columns: Column<any>[] = [
    { header: 'Task', accessor: 'title' as const },
    { header: 'Priority', accessor: (row: any) => <span className={`text-xs font-semibold ${row.priority === 'High' ? 'text-rose-600' : 'text-amber-600'}`}>{row.priority}</span> },
    { header: 'Status', accessor: (row: any) => <StatusBadge status={row.status} type={row.status === 'Pending' ? 'warning' : 'info'} /> },
    { header: 'Due Date', accessor: 'dueDate' as const },
  ];

  useEffect(() => {
    const fetchTasks = async () => {
      try {
        setIsLoading(true);
        const response = await api.get('/tasks');
        setTasks(response.data?.data || []);
      } catch (err: any) {
        setError(err.response?.data?.message || err.message || 'Failed to fetch tasks');
      } finally {
        setIsLoading(false);
      }
    };
    fetchTasks();
  }, []);

  return (
    <StaffLayout>
      <div className="animate-in fade-in duration-500 max-w-7xl mx-auto">
        <SectionHeader
          title="My Tasks"
          description="Keep track of your daily action items."
          action={<button className="bg-teal-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-teal-700 transition-colors">Create Task</button>}
        />
        {isLoading ? (
          <div className="p-8 text-center text-gray-500 animate-pulse">Loading tasks...</div>
        ) : error ? (
          <div className="p-8 text-center text-rose-500 bg-rose-50 rounded-lg">{error}</div>
        ) : (
          <DataTable columns={columns} data={tasks} keyField="id" emptyMessage="No tasks found." />
        )}
      </div>
    </StaffLayout>
  );
}
