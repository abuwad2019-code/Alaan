import { initializeApp, FirebaseApp, getApp, getApps, deleteApp } from "firebase/app";
import { initializeFirestore, doc, getDocFromServer, Firestore } from "firebase/firestore";
import { getAuth, signInAnonymously, onAuthStateChanged, Auth } from "firebase/auth";
import { Capacitor } from '@capacitor/core';
import firebaseConfigJson from "../../firebase-applet-config.json";

// Master instances (always connected to the built-in project)
export let masterApp: FirebaseApp;
export let masterDb: Firestore;
export let masterAuth: Auth;

const initFirebase = (config: any, name?: string) => {
    // Only attempt to construct databaseURL if it might be needed, 
    // but better to leave it out if not in config to avoid Firebase warnings.
    const fConfig: any = {
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        messagingSenderId: config.messagingSenderId,
        appId: config.appId,
        measurementId: config.measurementId
    };
    
    if (config.databaseURL) {
        fConfig.databaseURL = config.databaseURL;
    }

    return initializeApp(fConfig, name);
};

// Initialize Master App
masterApp = initFirebase(firebaseConfigJson, "master");
masterDb = initializeFirestore(masterApp, {
    experimentalForceLongPolling: true,
}, firebaseConfigJson.firestoreDatabaseId || "(default)");
masterAuth = getAuth(masterApp);

// Active instances (can be switched)
export let db: Firestore = masterDb;
export let auth: Auth = masterAuth;
export let database: any = null; // Mocked for compatibility while refactoring

// Function to switch the active Firebase instance
export const switchFirebaseInstance = async (config: any | null) => {
    console.log("FIREBASE: Switching instance...", config ? config.projectId : "Default");

    if (!config) {
        // Switch back to master
        db = masterDb;
        auth = masterAuth;
        return;
    }

    try {
        const dynamicAppName = "dynamic-app";
        
        // Cleanup existing dynamic app if it exists
        const existingApps = getApps();
        const dynamicApp = existingApps.find(a => a.name === dynamicAppName);
        if (dynamicApp) {
            await deleteApp(dynamicApp);
        }

        const newApp = initFirebase(config, dynamicAppName);
        const newDb = initializeFirestore(newApp, {
            experimentalForceLongPolling: true,
        }, config.firestoreDatabaseId || "(default)");
        const newAuth = getAuth(newApp);

        // Test connection before switching
        await getDocFromServer(doc(newDb, 'test', 'connection')).catch(() => {
            console.warn("FIREBASE: New instance connection test failed, but proceeding...");
        });

        // Update active instances
        db = newDb;
        auth = newAuth;

        // Ensure anonymous sign-in on the new instance
        await signInAnonymously(auth).catch(e => console.error("FIREBASE: Dynamic anonymous sign-in failed", e));

        console.log("FIREBASE: Successfully switched to", config.projectId);
    } catch (error) {
        console.error("FIREBASE: Failed to switch instance", error);
        throw error;
    }
};

// Ensure user is signed in anonymously on master
onAuthStateChanged(masterAuth, (user) => {
  if (!user) {
    signInAnonymously(masterAuth).catch((error) => {
      console.error("FIREBASE: Master anonymous sign-in failed", error);
    });
  }
});

// Initial connection test for master
const HAS_TESTED_CONNECTION = 'alaan_connection_tested';
async function testMasterConnection() {
  if (sessionStorage.getItem(HAS_TESTED_CONNECTION)) return;
  try {
    await getDocFromServer(doc(masterDb, 'test', 'connection'));
    sessionStorage.setItem(HAS_TESTED_CONNECTION, 'true');
    console.log("FIREBASE: Master connection test succeeded.");
  } catch (error) {
    console.error("FIREBASE: Master connection test failed:", error);
  }
}
testMasterConnection();
