'use client';
import React, { createContext, useContext } from 'react';

const AppDataContext = createContext({});

export const AppDataProvider = ({ children }: { children: React.ReactNode }) => {
    return <AppDataContext.Provider value={{}}>{children}</AppDataContext.Provider>;
};

export const useAppData = () => useContext(AppDataContext);
