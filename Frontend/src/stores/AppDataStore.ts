import { create } from 'zustand';
import { leadAPI, notificationAPI, reportAPI } from '@/services/api';

export const useDashboardStore = create((set) => ({
  reports: null,
  loadingReports: false,
  notifications: [],
  notificationMeta: { unreadCount: 0, byType: [] },
  loadingNotifications: false,
  error: null,
  loadReports: async (params: any) => {
    set({ loadingReports: true, error: null });
    try {
      const response = await reportAPI.getReports(params);
      set({ reports: response.data?.data || null, loadingReports: false });
    } catch (error) {
      set({ error: (error as Error).message || 'Unknown error', loadingReports: false });
    }
  },
  loadNotifications: async (params: any) => {
    set({ loadingNotifications: true, error: null });
    try {
      const response = await notificationAPI.getNotifications(params);
      set({
        notifications: response.data?.data?.notifications || [],
        notificationMeta: {
          unreadCount: response.data?.data?.unreadCount || 0,
          byType: response.data?.data?.byType || [],
        },
        loadingNotifications: false,
      });
    } catch (error: any) {
      set({
        error: error?.response?.data?.message || (error as Error).message || 'Unknown error',
        loadingNotifications: false,
      });
    }
  },
}));

export const useLeadStore = create((set) => ({
  leads: [],
  loadingLeads: false,
  followUps: [],
  followUpSummary: null,
  loadingFollowUps: false,
  error: null,
  loadLeads: async (params: any) => {
    set({ loadingLeads: true, error: null });
    try {
      const response = await leadAPI.getLeads(params);
      set({
        leads: response.data?.data?.leads || [],
        loadingLeads: false,
      });
    } catch (error: any) {
      set({
        error: error?.response?.data?.message || (error as Error).message || 'Unknown error',
        loadingLeads: false,
      });
    }
  },
  loadFollowUps: async (params: any) => {
    set({ loadingFollowUps: true, error: null });
    try {
      const [followUpsResponse, summaryResponse] = await Promise.all([
        leadAPI.getFollowUps(params),
        leadAPI.getFollowUpSummary(),
      ]);

      set({
        followUps: followUpsResponse.data?.data?.followUps || [],
        followUpSummary: summaryResponse.data?.data || null,
        loadingFollowUps: false,
      });
    } catch (error: any) {
      set({
        error: error?.response?.data?.message || (error as Error).message || 'Unknown error',
        loadingFollowUps: false,
      });
    }
  },
}));
