'use client';

export const getChatSocket = (token: string): any => {
    if (typeof window === 'undefined') return null;

    // Placeholder for actual socket.io-client initialization
    // import { io } from 'socket.io-client';
    // return io(process.env.NEXT_PUBLIC_API_URL || '', { auth: { token } });
    return null;
};