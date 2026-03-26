
import { create } from 'zustand';
import { reportAPI } from '@/services/api'; 

export const useDashboardStore = create((set) => ({
  reports: null,
  loadingReports: false,
  error: null,
loadReports: async (params: any) => {
    set({ loadingReports: true, error: null });
    try {
      const response = await reportAPI.getReports(params);
      set({ reports: response.data, loadingReports: false });
  } catch (error) {
      set({ error: (error as Error).message || 'Unknown error', loadingReports: false });
    }
  },
}));

export const useLeadStore = create((set) => ({
    leads: [],
    loadingLeads: false,
    error: null,
loadLeads: async (params: any) => {
        set({ loadingLeads: true, error: null });
        try {
            // TODO: Implement leadAPI.getLeads(params)
            const response = { data: [] };
            set({ leads: response.data, loadingLeads: false });
        } catch (error) {
            set({ error: (error as Error).message || 'Unknown error', loadingLeads: false });
        }
    },
}));

