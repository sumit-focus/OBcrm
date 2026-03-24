'use client';

import { useState, useCallback } from 'react';

export function useModal<T = any>(initialState: boolean = false) {
    const [isOpen, setIsOpen] = useState<boolean>(initialState);
    const [data, setData] = useState<T | null>(null);

    const openModal = useCallback((modalData?: T) => {
        if (modalData !== undefined) {
            setData(modalData);
        }
        setIsOpen(true);
    }, []);

    const closeModal = useCallback(() => {
        setIsOpen(false);
        // Delay clearing data slightly to allow CSS exit animations 
        // to complete without the content flickering/disappearing instantly.
        setTimeout(() => setData(null), 300);
    }, []);

    const toggle = useCallback(() => {
        setIsOpen((prev) => !prev);
    }, []);

    return {
        isOpen,
        openModal,
        closeModal,
        toggle,
        data,
        setData,
    };
}
