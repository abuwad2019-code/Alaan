import fs from 'fs';

let content = fs.readFileSync('src/App.tsx', 'utf8');

const imports = `import { useNativeSettingsSync, useForegroundService, useHardwareBackButton, useThemeSync } from './hooks/useAppLifecycle';
import { useNativeSignals } from './hooks/useNativeSignals';\n`;

const firstImportIndex = content.indexOf('import React');
content = content.slice(0, firstImportIndex) + imports + content.slice(firstImportIndex);

// Replace bulky logic inside App.tsx
// delete lines starting from `const handleSettingsChange` down to end of `useThemeSync` which ends at `metaThemeColor.setAttribute('content', isDark ? '#0f172a' : '#ffffff'); ...`
// actually, I'll use regex to remove useEffect blocks

const removeBlock = (startRegex: RegExp, endMarker: RegExp) => {
    const match = content.match(startRegex);
    if (!match) return;
    const startIndex = match.index!;
    const endMatch = content.substring(startIndex).match(endMarker);
    if (endMatch) {
       const endIndex = startIndex + endMatch.index! + endMatch[0].length;
       content = content.slice(0, startIndex) + content.slice(endIndex);
    }
}

// remove settings listeners:
removeBlock(/    const syncSettingsToNative = async \(\) => {/ ,/window\.removeEventListener\('app-settings-changed', handleSettingsChange as any\);\n  \}, \[\]\);/);

// remove theme sync:
removeBlock(/    const updateStatusBar = async \(\) => {/, /metaThemeColor\.setAttribute\('content', isDark \? '#0f172a' : '#ffffff'\);\n      \}\n  \}, \[isDark\]\);/);

// remove checkPendingSignal and all native signals:
removeBlock(/  const checkPendingSignal = useCallback\(async \(\) => {/, /listener\.then\(l => l\.remove\(\)\);\n    \};\n  \}, \[checkPendingSignal\]\);/);
removeBlock(/  \/\/ Effect 3: Handle Native Signals \(Pager\/Offline\)/, /window\.removeEventListener\('incoming_native_signal', handleOfflineSignal as any\);\n    \};\n  \}, \[pager, offlineSession, setIsOfflineMode, setCurrentView\]\);/);

// remove App State Mode Sync:
removeBlock(/  \/\/ Effect: Sync app mode to Quick Settings tile/, /    \}\n  \}, \[isOfflineMode\]\);/);

// remove ForegroundService:
removeBlock(/  \/\/ Enable\/Disable Foreground Service based on session state/, /    \}\n  \}, \[session\.appState\]\);/);

// remove Back Button Listener:
removeBlock(/  \/\/ Back Button \/ Navigation Handle/, /    \};\n  \}, \[setCurrentView, showExitConfirm, currentViewRef, handleCleanupRef, handleJoinCancelRef\]\);/);

// remove the rest of hardwareBackTimer:
removeBlock(/let hardwareBackTimer: any = null;/, /\n/);

// Finally, inject the calls to the custom hooks at the beginning of MainApp
const injectionPoint = content.indexOf('const checkPendingSignal = useCallback');
// if not found, let's inject after `const updateStatusBar` ... wait, I've removed them.
// I will just inject it inside MainApp:

const mainAppStart = content.indexOf('const offlineSession = useOfflineSessionContext();') + 'const offlineSession = useOfflineSessionContext();'.length;

const injections = `\n
  useNativeSettingsSync(isOfflineMode);
  useForegroundService(session.appState);
  useThemeSync(isDark);
  useHardwareBackButton(currentViewRef as any, handleCleanupRef, handleJoinCancelRef, setCurrentView, setShowExitConfirm as any);
  useNativeSignals(pager, offlineSession, setIsOfflineMode, setCurrentView, setPendingJoinCode, setIsCheckingPending);
`;

content = content.slice(0, mainAppStart) + injections + content.slice(mainAppStart);

fs.writeFileSync('src/App.tsx', content);

