import fs from 'fs';
let lines = fs.readFileSync('src/App.tsx', 'utf8').split('\n');

// 1. Remove the misplaced hooks from lines 136-140 (approx)
let startHooks = -1;
for(let i=0; i<lines.length; i++) {
  if (lines[i].includes('useNativeSettingsSync(isOfflineMode);')) {
     startHooks = i;
     break;
  }
}
if (startHooks !== -1) {
  lines.splice(startHooks, 5);
}

// 2. Add them after `isCheckingPending`
let insertIdx = -1;
for(let i=0; i<lines.length; i++) {
  if (lines[i].includes('setIsCheckingPending = useState(Capacitor.isNativePlatform());')) {
     insertIdx = i;
     break;
  }
}
if (insertIdx !== -1) {
   lines.splice(insertIdx + 1, 0, 
`  useNativeSettingsSync(isOfflineMode);
  useForegroundService(session.appState);
  useThemeSync(isDark);
  useHardwareBackButton(currentViewRef as any, handleCleanupRef, handleJoinCancelRef, setCurrentView, setShowExitConfirm as any);
  useNativeSignals(pager, offlineSession, setIsOfflineMode, setCurrentView, setPendingJoinCode, setIsCheckingPending);`);
}

// 3. Delete checkPendingSignal up to [checkPendingSignal]);
let checkStart = -1, checkEnd = -1;
for(let i=0; i<lines.length; i++) {
  if (lines[i].includes('const checkPendingSignal = useCallback(async () => {')) checkStart = i;
  if (checkStart !== -1 && lines[i].includes('  }, [checkPendingSignal]);') && i > checkStart) {
     checkEnd = i;
  }
}
if (checkStart !== -1 && checkEnd !== -1) {
   lines.splice(checkStart - 2, checkEnd - checkStart + 3);  // inclusive, + some padding
}

fs.writeFileSync('src/App.tsx', lines.join('\n'));
