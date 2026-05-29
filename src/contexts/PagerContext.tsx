import React, { createContext, useContext } from 'react';
import { usePager } from '../hooks/usePager';
import { useAudioContext } from './AudioContext';

type PagerContextType = ReturnType<typeof usePager>;

const PagerContext = createContext<PagerContextType | null>(null);

export const PagerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audio = useAudioContext();
  const pager = usePager(audio);
  return (
    <PagerContext.Provider value={pager}>
      {children}
    </PagerContext.Provider>
  );
};

export const usePagerContext = () => {
  const context = useContext(PagerContext);
  if (!context) {
    throw new Error('usePagerContext must be used within a PagerProvider');
  }
  return context;
};
