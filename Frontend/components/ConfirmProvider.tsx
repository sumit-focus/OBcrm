'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import { AlertTriangle, Info } from 'lucide-react';

interface ConfirmOptions {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
}

interface ConfirmContextType {
    confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ConfirmContext = createContext<ConfirmContextType | undefined>(undefined);

export const useConfirm = () => {
    const context = useContext(ConfirmContext);
    if (!context) {
        throw new Error('useConfirm must be used within a ConfirmProvider');
    }
    return context.confirm;
};

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
    const [promise, setPromise] = useState<{ resolve: (value: boolean) => void } | null>(null);
    const [options, setOptions] = useState<ConfirmOptions | null>(null);

    const confirm = useCallback((opts: ConfirmOptions) => {
        return new Promise<boolean>((resolve) => {
            setPromise({ resolve });
            setOptions(opts);
        });
    }, []);

    const handleClose = () => {
        setPromise(null);
        setOptions(null);
    };

    const handleConfirm = () => {
        promise?.resolve(true);
        handleClose();
    };

    const handleCancel = () => {
        promise?.resolve(false);
        handleClose();
    };

    return (
        <ConfirmContext.Provider value={{ confirm }}>
            {children}
            {promise && options && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6">
                            <div className="flex items-start space-x-4">
                                <div className={`p-2 rounded-full flex-shrink-0 ${options.variant === 'danger' ? 'bg-rose-100 text-rose-600' : options.variant === 'warning' ? 'bg-amber-100 text-amber-600' : 'bg-indigo-100 text-indigo-600'}`}>
                                    {options.variant === 'danger' ? <AlertTriangle className="w-6 h-6" /> : <Info className="w-6 h-6" />}
                                </div>
                                <div className="flex-1">
                                    <h3 className="text-lg font-semibold text-gray-900 tracking-tight">{options.title}</h3>
                                    <p className="mt-2 text-sm text-gray-500 leading-relaxed">{options.message}</p>
                                </div>
                            </div>
                        </div>
                        <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex justify-end space-x-3">
                            <button onClick={handleCancel} className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 bg-white border border-gray-300 rounded-lg transition-colors">
                                {options.cancelText || 'Cancel'}
                            </button>
                            <button onClick={handleConfirm} className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors shadow-sm ${options.variant === 'danger' ? 'bg-rose-600 hover:bg-rose-700' : options.variant === 'warning' ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'}`}>
                                {options.confirmText || 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </ConfirmContext.Provider>
    );
}
