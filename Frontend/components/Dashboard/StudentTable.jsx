'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { GraduationCap, Plus } from 'lucide-react';
import { studentAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { canCreateStudents } from '@/services/access';
import { useAuth } from '@/context/AuthContext';
import StudentFormModal from './StudentFormModal';

export default function StudentTable({
  branchId = '',
  title = 'Students',
  description = 'Recently added students from the current workspace scope.',
}) {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const allowCreate = canCreateStudents(user);

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await studentAPI.getStudents({
        compact: 'dashboard',
        limit: 6,
        ...(branchId ? { branchId } : {}),
      });
      setStudents(response.data?.data?.students || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load students'));
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents, refreshKey]);

  const handleCreate = () => {
    setShowForm(true);
  };

  const handleCreated = () => {
    setShowForm(false);
    setRefreshKey(prev => prev + 1);
  };

  return (
    <Card className="rounded-[1.75rem] border-slate-200 shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <GraduationCap className="h-5 w-5 text-emerald-600" />
              {title}
            </CardTitle>
            <p className="mt-2 text-sm text-slate-500">{description}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/tenant/students">View all</Link>
            </Button>
            {allowCreate ? (
              <Button onClick={handleCreate} size="sm">
                <Plus className="mr-2 h-4 w-4" />
                New Student
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
            Loading students...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        ) : students.length ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Branch</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.map((student) => (
                  <TableRow key={student._id}>
                    <TableCell>
                      <div className="font-medium text-slate-900">{student.fullName}</div>
                      <div className="text-xs text-slate-500">{student.email || 'No email'}</div>
                    </TableCell>
                    <TableCell>{student.branchName || 'Unassigned'}</TableCell>
                    <TableCell>{student.phone || student.mobile || 'No phone'}</TableCell>
                    <TableCell className="capitalize">{student.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
            No student records are available in this workspace yet.
          </div>
        )}
      </CardContent>
      {showForm && <StudentFormModal onClose={() => setShowForm(false)} onCreated={handleCreated} />}
    </Card>
  );
}
