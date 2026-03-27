import { publicAPI } from '@/services/api';

export const getPublicBranding = async (slug: string) => {
    return publicAPI.getForm(slug);
};
