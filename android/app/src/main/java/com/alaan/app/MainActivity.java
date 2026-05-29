package com.alaan.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.os.Build;
import android.view.WindowManager;
import android.util.Log;
import java.io.File;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static boolean isAppRunning = false;
    public static String sPendingSignal = null;
    public static String sPendingIp = null;
    public static boolean sPendingIsAccepting = false;
    public static boolean sPendingIsRejecting = false;
    public static boolean sPendingIsAutoWakeup = false;

    private BroadcastReceiver toggleReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if ("com.alaan.app.TOGGLE_OFFLINE".equals(action)) {
                boolean state = intent.getBooleanExtra("state", false);
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().resumeTimers();
                    final String jsCode = "window.dispatchEvent(new CustomEvent('offline_toggle', { detail: { state: " + state + " } }));";
                    bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(jsCode, null));
                }
            } else if ("com.alaan.app.PAGER_MODE_CHANGED".equals(action)) {
                String mode = intent.getStringExtra("mode");
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().resumeTimers();
                    final String jsCode = "window.dispatchEvent(new CustomEvent('app-settings-changed', { detail: { key: 'pagerMode', value: '" + mode + "', source: 'native' } }));";
                    bridge.getWebView().post(() -> bridge.getWebView().evaluateJavascript(jsCode, null));
                }
            }
        }
    };

    private boolean isRooted() {
        String[] paths = { "/system/app/Superuser.apk", "/sbin/su", "/system/bin/su", "/system/xbin/su", "/data/local/xbin/su", "/data/local/bin/su", "/system/sd/xbin/su",
                "/system/bin/failsafe/su", "/data/local/su", "/su/bin/su" };
        for (String path : paths) {
            if (new File(path).exists()) return true;
        }
        return false;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            // Security checks - Modified to be less aggressive for Android 16 compatibility testing
            if (android.os.Debug.isDebuggerConnected()) {
                Log.w("AlaanSecurity", "Debugger detected! App would normally exit here, but bypassing for compatibility check.");
                // finish();
                // System.exit(0);
            }
            
            if (isRooted()) {
                 Log.e("AlaanSecurity", "Root detected!");
            }

            registerPlugin(NativeUdpPlugin.class);
            registerPlugin(ConfigPlugin.class);
            registerPlugin(FileOpenerPlugin.class);
        } catch (Exception e) {
            Log.e("MainActivity", "Error during early initialization", e);
        }

        super.onCreate(savedInstanceState);
        isAppRunning = true;
        
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            } else {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                                     WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
            }
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } catch (Exception e) {
            Log.w("MainActivity", "Error setting window flags", e);
        }

        try {
            IntentFilter filter = new IntentFilter();
            filter.addAction("com.alaan.app.TOGGLE_OFFLINE");
            filter.addAction("com.alaan.app.PAGER_MODE_CHANGED");

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(toggleReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(toggleReceiver, filter);
            }
        } catch (Exception e) {
            Log.e("MainActivity", "Error registering receivers", e);
        }

        try {
            // Initialize smart scheduling
            ScheduleManager.scheduleNextEvent(this);
        } catch (Exception e) {
            Log.e("MainActivity", "Error initializing schedule", e);
        }

        // Reset busy state on app startup to avoid stuck state from previous crashes
        try {
            Intent resetBusyIntent = new Intent(this, ForegroundService.class);
            resetBusyIntent.setAction("SET_BUSY");
            resetBusyIntent.putExtra("isBusy", false);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(resetBusyIntent);
            } else {
                startService(resetBusyIntent);
            }
        } catch (Exception e) {
            Log.w("MainActivity", "Could not reset busy state on startup", e);
        }

        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent.hasExtra("incoming_signal")) {
            sPendingSignal = intent.getStringExtra("incoming_signal");
            sPendingIp = intent.getStringExtra("incoming_ip");
            sPendingIsAccepting = intent.getBooleanExtra("is_accepting_session", false);
            sPendingIsRejecting = intent.getBooleanExtra("is_rejecting_session", false);
            sPendingIsAutoWakeup = intent.getBooleanExtra("is_auto_wakeup", false);
            
            // Add vibration feedback if accepting
            if (sPendingIsAccepting) {
                try {
                    android.os.Vibrator v = (android.os.Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                    if (v != null) {
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
                            v.vibrate(android.os.VibrationEffect.createOneShot(50, android.os.VibrationEffect.DEFAULT_AMPLITUDE));
                        } else {
                            v.vibrate(50);
                        }
                    }
                } catch (Exception e) {}
            }

            // Clear the call notification if it exists
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(2002);
            }

            boolean isOffline = !"firebase".equals(sPendingIp);
            String modeStr = isOffline ? "OFFLINE" : "ONLINE";

            // Update preferences so JS knows the mode on startup
            android.content.SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            prefs.edit()
                 .putString("pagerMode", modeStr)
                 .putString("isAcceptingFromNative", String.valueOf(sPendingIsAccepting))
                 .putString("isRejectingFromNative", String.valueOf(sPendingIsRejecting))
                 .putString("nativeActionTimestamp", String.valueOf(System.currentTimeMillis()))
                 .apply();

            if (bridge != null && bridge.getWebView() != null) {
                // Signal to JS to switch mode if it's not already
                final String toggleJs = "window.dispatchEvent(new CustomEvent('offline_toggle', { detail: { state: " + isOffline + ", silent: true } }));";
                bridge.getWebView().post(() -> {
                    bridge.getWebView().evaluateJavascript(toggleJs, null);
                });

                sendPendingSignal(sPendingIsAccepting, sPendingIsRejecting);
            }
        }
    }

    private void sendPendingSignal(boolean isAccepting, boolean isRejecting) {
        if (sPendingSignal != null && bridge != null && bridge.getWebView() != null) {
            Log.d("MainActivity", "Broadcasting pending signal to JS. isAccepting: " + isAccepting + ", isRejecting: " + isRejecting + ", isAutoWakeup: " + sPendingIsAutoWakeup);
            
            // Escape the JSON string for JS evaluation
            String escapedSignal = sPendingSignal.replace("\"", "\\\"").replace("'", "\\'");
            
            boolean isOffline = !"firebase".equals(sPendingIp);
            String eventName = isOffline ? "incoming_native_signal" : "pager_native_signal";
            
            final String jsCode = "window.dispatchEvent(new CustomEvent('" + eventName + "', { detail: { data: '" + escapedSignal + "', ip: '" + sPendingIp + "', isAccepting: " + isAccepting + ", isRejecting: " + isRejecting + ", isAutoWakeup: " + sPendingIsAutoWakeup + " } }));";
            bridge.getWebView().post(() -> {
                bridge.getWebView().evaluateJavascript(jsCode, null);
            });
            
            // DO NOT clear sPendingSignal here. 
            // It will be cleared in NativeUdpPlugin.getPendingSignal() 
            // when the JS layer explicitly requests it during startup.
            // This ensures that even if the evaluateJavascript call fails 
            // (because JS is not ready), the signal is still available.
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        isAppRunning = true;
        updateTileState();
        sendPendingSignal(sPendingIsAccepting, sPendingIsRejecting);
    }

    @Override
    public void onPause() {
        super.onPause();
        // stays true for visible-but-paused
    }

    @Override
    public void onStop() {
        super.onStop();
        // Removed isAppRunning = false; to keep tile disabled when app is in recents/background
    }

    private void updateTileState() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                android.service.quicksettings.TileService.requestListeningState(this, 
                    new android.content.ComponentName(this, PagerTileService.class));
            } catch (Exception e) {
                Log.w("MainActivity", "Failed to request tile update", e);
            }
        }
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        isAppRunning = false;
        
        updateTileState();
        try {
            unregisterReceiver(toggleReceiver);
        } catch (Exception e) {}
        
        // Reset busy state on app close to ensure user becomes available
        try {
            Intent resetBusyIntent = new Intent(this, ForegroundService.class);
            resetBusyIntent.setAction("SET_BUSY");
            resetBusyIntent.putExtra("isBusy", false);
            startService(resetBusyIntent);
        } catch (Exception e) {}
    }
}
