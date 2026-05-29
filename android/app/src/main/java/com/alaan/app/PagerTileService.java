package com.alaan.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import androidx.annotation.RequiresApi;

@RequiresApi(api = Build.VERSION_CODES.N)
public class PagerTileService extends TileService {
    private static final String TAG = "PagerTileService";
    
    public enum ServiceMode {
        OFF,
        ONLINE,
        OFFLINE
    }

    @Override
    public void onClick() {
        super.onClick();
        
        if (MainActivity.isAppRunning) {
            return;
        }
        
        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        String currentModeStr = prefs.getString("pagerMode", "OFF");
        ServiceMode currentMode = ServiceMode.OFF;
        try {
            currentMode = ServiceMode.valueOf(currentModeStr);
        } catch (Exception e) {}
        
        ServiceMode nextMode;
        if (currentMode == ServiceMode.OFF) nextMode = ServiceMode.ONLINE;
        else if (currentMode == ServiceMode.ONLINE) nextMode = ServiceMode.OFFLINE;
        else nextMode = ServiceMode.OFF;
        
        // Save new mode
        prefs.edit().putString("pagerMode", nextMode.name()).apply();
        
        // Update service
        updateService(nextMode);
        
        // Update tile UI
        updateTile(nextMode);
        
        // Broadcast to JS
        Intent intent = new Intent("com.alaan.app.PAGER_MODE_CHANGED");
        intent.putExtra("mode", nextMode.name());
        intent.setPackage(getPackageName());
        sendBroadcast(intent);
    }

    private void updateService(ServiceMode mode) {
        Intent serviceIntent = new Intent(this, ForegroundService.class);
        if (mode == ServiceMode.OFF) {
            stopService(serviceIntent);
        } else {
            serviceIntent.setAction("SET_MODE");
            serviceIntent.putExtra("mode", mode.name());
            serviceIntent.putExtra("source", "tile"); // Identify source for auto-off timer
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
        }
    }

    private void updateTile(ServiceMode mode) {
        Tile tile = getQsTile();
        if (tile == null) return;

        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        String scheduleJsonStr = prefs.getString("pagerSchedule", null);
        boolean isScheduled = false;
        if (scheduleJsonStr != null) {
            try {
                org.json.JSONObject schedule = new org.json.JSONObject(scheduleJsonStr);
                isScheduled = schedule.optBoolean("enabled", false);
            } catch (Exception e) {}
        }
        
        // Disable tile if app is in foreground or recents
        boolean isAppForeground = MainActivity.isAppRunning;
        if (isAppForeground) {
            tile.setState(Tile.STATE_UNAVAILABLE);
            tile.setLabel("ألان");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                tile.setSubtitle("التطبيق مفتوح حالياً");
            }
            tile.updateTile();
            return;
        }

        switch (mode) {
            case OFF:
                tile.setState(Tile.STATE_INACTIVE);
                tile.setLabel("ألان");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.setSubtitle(isScheduled ? "مجدول (في وضع الراحة)" : "التطبيق مغلق");
                }
                break;
            case ONLINE:
                tile.setState(Tile.STATE_ACTIVE);
                tile.setLabel("أونلاين");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.setSubtitle(isScheduled ? "مجدول (نشط الآن)" : "استقبال عبر السحاب");
                }
                break;
            case OFFLINE:
                tile.setState(Tile.STATE_ACTIVE);
                tile.setLabel("أوفلاين");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    tile.setSubtitle(isScheduled ? "مجدول (نشط الآن)" : "استقبال عبر الشبكة");
                }
                break;
        }
        tile.updateTile();
    }

    @Override
    public void onStartListening() {
        super.onStartListening();
        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        String currentModeStr = prefs.getString("pagerMode", "OFF");
        try {
            updateTile(ServiceMode.valueOf(currentModeStr));
        } catch (Exception e) {
            updateTile(ServiceMode.OFF);
        }
    }
}
