
import { create } from 'zustand';
import { reportAPI } from '@/services/api'; 

export const useDashboardStore = create((set) => ({
  reports: null,
  loadingReports: false,
  error: null,
  loadReports: async (params) => {
    set({ loadingReports: true, error: null });
    try {
      const response = await reportAPI.getReports(params);
      set({ reports: response.data, loadingReports: false });
    } catch (error) {
      set({ error: error.message, loadingReports: false });
    }
  },
}));

export const useLeadStore = create((set) => ({
    leads: [],
    loadingLeads: false,
    error: null,
    loadLeads: async (params) => {
        set({ loadingLeads: true, error: null });
        try {
            const response = await leadAPI.getLeads(params);
            set({ leads: response.data, loadingLeads: false });
        } catch (error) {
            set({ error: error.message, loadingLeads: false });
        }
    },
}));

