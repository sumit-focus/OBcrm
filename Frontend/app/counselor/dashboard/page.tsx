'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Phone, Calendar, CheckCircle, Clock, AlertTriangle, Plus, Eye, Users } from 'lucide-react';

interface Lead {
  _id: string;
  name: string;
  email: string;
  mobile: string;
  status: string;
  lastContacted: string;
  priority: 'high' | 'medium' | 'low';
}

interface FollowUp {
  _id: string;
  leadName: string;
  scheduledAt: string;
  type: string;
  status: 'pending' | 'completed' | 'overdue';
  priority: 'high' | 'medium' | 'low';
}

interface Task {
  _id: string;
  title: string;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed';
}

export default function CounselorDashboard() {
  const [myLeads, setMyLeads] = useState<Lead[]>([]);
  const [todayFollowUps, setTodayFollowUps] = useState<FollowUp[]>([]);
  const [myTasks, setMyTasks] = useState<Task[]>([]);
  const [overdueItems, setOverdueItems] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);

      // Mock data - in real implementation, this would fetch from APIs
      const leads: Lead[] = [
        {
          _id: '1',
          name: 'John Smith',
          email: 'john.smith@email.com',
          mobile: '+1234567890',
          status: 'new',
          lastContacted: '2024-01-10T10:00:00.000Z',
          priority: 'high'
        },
        {
          _id: '2',
          name: 'Sarah Johnson',
          email: 'sarah.j@email.com',
          mobile: '+0987654321',
          status: 'contacted',
          lastContacted: '2024-01-09T14:30:00.000Z',
          priority: 'medium'
        },
        {
          _id: '3',
          name: 'Mike Davis',
          email: 'mike.davis@email.com',
          mobile: '+1122334455',
          status: 'qualified',
          lastContacted: '2024-01-08T16:45:00.000Z',
          priority: 'low'
        }
      ];

      const followUps: FollowUp[] = [
        {
          _id: '1',
          leadName: 'John Smith',
          scheduledAt: '2024-01-12T10:00:00.000Z',
          type: 'call',
          status: 'pending',
          priority: 'high'
        },
        {
          _id: '2',
          leadName: 'Sarah Johnson',
          scheduledAt: '2024-01-12T14:00:00.000Z',
          type: 'email',
          status: 'overdue',
          priority: 'medium'
        },
        {
          _id: '3',
          leadName: 'Mike Davis',
          scheduledAt: '2024-01-12T16:00:00.000Z',
          type: 'meeting',
          status: 'completed',
          priority: 'low'
        }
      ];

      const tasks: Task[] = [
        {
          _id: '1',
          title: 'Prepare visa documents for John Smith',
          dueDate: '2024-01-15T17:00:00.000Z',
          priority: 'high',
          status: 'pending'
        },
        {
          _id: '2',
          title: 'Follow up with Sarah Johnson',
          dueDate: '2024-01-13T12:00:00.000Z',
          priority: 'medium',
          status: 'in_progress'
        }
      ];

      setMyLeads(leads);
      setTodayFollowUps(followUps);
      setMyTasks(tasks);

      // Dynamically compute overdue items
      const now = new Date();
      const overdueFollowUps = followUps.filter(fu => 
        fu.status === 'overdue' || (new Date(fu.scheduledAt) < now && fu.status !== 'completed')
      ).length;
      const overdueTasks = tasks.filter(task => 
        new Date(task.dueDate) < now && task.status !== 'completed'
      ).length;
      setOverdueItems(overdueFollowUps + overdueTasks);

    } catch (error) {
      console.error('Failed to fetch dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'text-red-600 bg-red-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'new': return 'bg-blue-100 text-blue-800';
      case 'contacted': return 'bg-purple-100 text-purple-800';
      case 'qualified': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getFollowUpStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'overdue': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getTaskStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-gray-100 text-gray-800';
      case 'in_progress': return 'bg-blue-100 text-blue-800';
      case 'completed': return 'bg-green-100 text-green-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Counsellor Dashboard</h1>
          <p className="text-gray-600">Manage your leads, follow-ups, and tasks</p>
        </div>
        <div className="flex items-center space-x-2">
          <Badge className="bg-red-100 text-red-800">
            {overdueItems} Overdue
          </Badge>
          <Button variant="outline" onClick={fetchDashboardData}>
            <Calendar className="h-4 w-4 mr-2" />
            Today&apos;s Schedule
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Leads */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Users className="h-5 w-5 mr-2" />
              My Leads ({myLeads.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {myLeads.map((lead) => (
                <div key={lead._id} className="flex items-center justify-between p-3 border-b">
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">{lead.name}</div>
                    <div className="text-sm text-gray-600">{lead.email}</div>
                    <div className="text-sm text-gray-600">Last: {new Date(lead.lastContacted).toLocaleDateString()}</div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Badge className={getPriorityColor(lead.priority)}>
                      {lead.priority}
                    </Badge>
                    <Badge className={getStatusColor(lead.status)}>
                      {lead.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            {myLeads.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                No leads assigned
              </div>
            )}
          </CardContent>
        </Card>

        {/* Today's Follow-ups */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Phone className="h-5 w-5 mr-2" />
              Today&apos;s Follow-ups ({todayFollowUps.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {todayFollowUps.map((followUp) => (
                <div key={followUp._id} className="flex items-center justify-between p-3 border-b">
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">{followUp.leadName}</div>
                    <div className="text-sm text-gray-600">{followUp.type} - {new Date(followUp.scheduledAt).toLocaleDateString()}</div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Badge className={getPriorityColor(followUp.priority)}>
                      {followUp.priority}
                    </Badge>
                    <Badge className={getFollowUpStatusColor(followUp.status)}>
                      {followUp.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            {todayFollowUps.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                No follow-ups scheduled for today
              </div>
            )}
          </CardContent>
        </Card>

        {/* My Tasks */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <CheckCircle className="h-5 w-5 mr-2" />
              My Tasks ({myTasks.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {myTasks.map((task) => (
                <div key={task._id} className="flex items-center justify-between p-3 border-b">
                  <div className="flex-1">
                    <div className="font-medium text-gray-900">{task.title}</div>
                    <div className="text-sm text-gray-600">Due: {new Date(task.dueDate).toLocaleDateString()}</div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Badge className={getPriorityColor(task.priority)}>
                      {task.priority}
                    </Badge>
                    <Badge className={getTaskStatusColor(task.status)}>
                      {task.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
            {myTasks.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                No tasks assigned
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Plus className="h-5 w-5 mr-2" />
            Quick Actions
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <Button className="w-full">
              <Plus className="h-4 w-4 mr-2" />
              Create New Lead
            </Button>
            <Button variant="outline" className="w-full">
              <Calendar className="h-4 w-4 mr-2" />
              Schedule Follow-up
            </Button>
            <Button variant="outline" className="w-full">
              <CheckCircle className="h-4 w-4 mr-2" />
              Log Activity
            </Button>
            <Button variant="outline" className="w-full">
              <Eye className="h-4 w-4 mr-2" />
              View Pipeline
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
