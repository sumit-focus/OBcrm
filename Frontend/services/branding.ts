import api from '@/services/api';

export const getPublicBranding = async (slug: string) => {
    return api.get(`/public/branding/${slug}`);
};