package com.alaan.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

public class ScheduleReceiver extends BroadcastReceiver {
    private static final String TAG = "ScheduleReceiver";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        Log.d(TAG, "Received schedule action: " + action);

        if ("com.alaan.app.SCHEDULE_START".equals(action)) {
            handleStart(context);
        } else if ("com.alaan.app.SCHEDULE_STOP".equals(action)) {
            handleStop(context);
        }

        // Always schedule the next event after handling the current one
        ScheduleManager.scheduleNextEvent(context);
    }

    private void handleStart(Context context) {
        Log.d(TAG, "Handling SCHEDULE_START");
        
        // Check if app is already running in foreground
        if (MainActivity.isAppRunning) {
            Log.d(TAG, "App is in foreground. Skipping background service start.");
            return;
        }

        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        // Default to ONLINE mode for scheduled starts, unless user prefers OFFLINE
        String modeToStart = prefs.getString("scheduledModePreference", "ONLINE");
        
        // Save the mode so Tile and Service know what to do
        prefs.edit().putString("pagerMode", modeToStart).apply();

        // Broadcast to JS if it happens to be running in background
        Intent jsIntent = new Intent("com.alaan.app.PAGER_MODE_CHANGED");
        jsIntent.putExtra("mode", modeToStart);
        jsIntent.setPackage(context.getPackageName());
        context.sendBroadcast(jsIntent);

        // Start the service
        Intent serviceIntent = new Intent(context, ForegroundService.class);
        serviceIntent.setAction("SET_MODE");
        serviceIntent.putExtra("mode", modeToStart);
        
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to start service from schedule", e);
        }
    }

    private void handleStop(Context context) {
        Log.d(TAG, "Handling SCHEDULE_STOP");
        
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        prefs.edit().putString("pagerMode", "OFF").apply();

        // Broadcast to JS
        Intent jsIntent = new Intent("com.alaan.app.PAGER_MODE_CHANGED");
        jsIntent.putExtra("mode", "OFF");
        jsIntent.setPackage(context.getPackageName());
        context.sendBroadcast(jsIntent);

        // Stop the service
        Intent serviceIntent = new Intent(context, ForegroundService.class);
        context.stopService(serviceIntent);
    }
}
