import React, { createContext, useContext, useEffect, useState } from 'react';
import { onSnapshot, doc, collection, query, where, getDocs } from 'firebase/firestore';
import { masterDb, switchFirebaseInstance, db, auth } from '../services/firebaseConfig';
import { ActiveConfig, RemoteConfig } from '../types';
import { handleFirestoreError, OperationType } from '../services/firestoreErrorHandler';

interface DynamicFirebaseContextType {
  isReady: boolean;
  activeConfigId: string | null;
  currentDb: any;
  currentAuth: any;
}

const DynamicFirebaseContext = createContext<DynamicFirebaseContextType | undefined>(undefined);

export const DynamicFirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isReady, setIsReady] = useState(false);
  const [activeConfigId, setActiveConfigId] = useState<string | null>(null);
  const [currentDb, setCurrentDb] = useState(db);
  const [currentAuth, setCurrentAuth] = useState(auth);

  useEffect(() => {
    console.log("DYNAMIC_FIREBASE: Starting master listener...");
    
    // 1. Listen for active config ID
    const unsubActive = onSnapshot(doc(masterDb, 'admin_config', 'global'), async (snapshot) => {
      const data = snapshot.data() as ActiveConfig | undefined;
      const newActiveId = data?.activeId || null;
      
      console.log("DYNAMIC_FIREBASE: Active config ID changed to:", newActiveId);
      setActiveConfigId(newActiveId);

      if (!newActiveId) {
        console.log("DYNAMIC_FIREBASE: Using default (master) database.");
        await switchFirebaseInstance(null);
        setCurrentDb(db);
        setCurrentAuth(auth);
        setIsReady(true);
        return;
      }

      // 2. Fetch the config data for this ID
      try {
        const configSnap = await getDocs(query(collection(masterDb, 'remote_configs'), where('id', '==', newActiveId)));
        if (!configSnap.empty) {
          const configData = configSnap.docs[0].data() as RemoteConfig;
          console.log("DYNAMIC_FIREBASE: Found config for", configData.name);
          await switchFirebaseInstance(configData.config);
          setCurrentDb(db);
          setCurrentAuth(auth);
        } else {
          console.warn("DYNAMIC_FIREBASE: Config ID not found in remote_configs. Falling back to master.");
          await switchFirebaseInstance(null);
          setCurrentDb(db);
          setCurrentAuth(auth);
        }
      } catch (error) {
        console.error("DYNAMIC_FIREBASE: Error switching instance:", error);
        // Fallback to master on error
        await switchFirebaseInstance(null);
        setCurrentDb(db);
        setCurrentAuth(auth);
      } finally {
        setIsReady(true);
      }
    }, (error) => {
      console.error("DYNAMIC_FIREBASE: Master listener error:", error);
      setIsReady(true); // Proceed with master at least
      handleFirestoreError(error, OperationType.GET, 'admin_config/global');
    });

    return () => unsubActive();
  }, []);

  return (
    <DynamicFirebaseContext.Provider value={{ isReady, activeConfigId, currentDb, currentAuth }}>
      {children}
    </DynamicFirebaseContext.Provider>
  );
};

export const useDynamicFirebase = () => {
  const context = useContext(DynamicFirebaseContext);
  if (context === undefined) {
    throw new Error('useDynamicFirebase must be used within a DynamicFirebaseProvider');
  }
  return context;
};
