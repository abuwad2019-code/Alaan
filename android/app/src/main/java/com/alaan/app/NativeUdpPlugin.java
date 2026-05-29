package com.alaan.app;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;

import androidx.core.app.ActivityCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(
    name = "NativeUdp",
    permissions = {
        @Permission(
            alias = "nearby",
            strings = {
                Manifest.permission.NEARBY_WIFI_DEVICES,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        )
    }
)
public class NativeUdpPlugin extends Plugin {

    private BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String data = intent.getStringExtra("data");
            String ip = intent.getStringExtra("ip");
            
            JSObject ret = new JSObject();
            ret.put("data", data);
            ret.put("ip", ip);
            notifyListeners("onMessage", ret);
        }
    };

    private java.util.concurrent.ExecutorService executorService = java.util.concurrent.Executors.newCachedThreadPool();
    private android.net.wifi.WifiManager.MulticastLock pluginMulticastLock;
    private android.net.wifi.WifiManager.WifiLock pluginWifiLock;

    @Override
    public void load() {
        super.load();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(receiver, new IntentFilter("com.alaan.app.UDP_MESSAGE"), Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(receiver, new IntentFilter("com.alaan.app.UDP_MESSAGE"));
        }
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (getPermissionState("nearby") != PermissionState.GRANTED) {
                requestPermissionForAlias("nearby", call, "nearbyCallback");
            } else {
                JSObject ret = new JSObject();
                ret.put("nearby", "granted");
                call.resolve(ret);
            }
        } else {
            // On older versions, location might be needed
            if (ActivityCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                requestPermissionForAlias("nearby", call, "nearbyCallback");
            } else {
                JSObject ret = new JSObject();
                ret.put("nearby", "granted");
                call.resolve(ret);
            }
        }
    }

    @PermissionCallback
    private void nearbyCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("nearby", getPermissionState("nearby"));
        call.resolve(ret);
    }

    @PluginMethod
    public void acquireWifiLocks(PluginCall call) {
        try {
            android.net.wifi.WifiManager wifi = (android.net.wifi.WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                if (pluginMulticastLock == null) {
                    pluginMulticastLock = wifi.createMulticastLock("AlaanNativeUdpPlugin");
                    pluginMulticastLock.setReferenceCounted(false);
                }
                if (!pluginMulticastLock.isHeld()) {
                    pluginMulticastLock.acquire();
                }

                if (pluginWifiLock == null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        pluginWifiLock = wifi.createWifiLock(android.net.wifi.WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "AlaanNativeWifiLock");
                    } else {
                        pluginWifiLock = wifi.createWifiLock(android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "AlaanNativeWifiLock");
                    }
                    pluginWifiLock.setReferenceCounted(false);
                }
                if (!pluginWifiLock.isHeld()) {
                    pluginWifiLock.acquire();
                }
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to acquire locks", e);
        }
    }

    @PluginMethod
    public void releaseWifiLocks(PluginCall call) {
        try {
            if (pluginMulticastLock != null && pluginMulticastLock.isHeld()) {
                pluginMulticastLock.release();
            }
            if (pluginWifiLock != null && pluginWifiLock.isHeld()) {
                pluginWifiLock.release();
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to release locks", e);
        }
    }

    @PluginMethod
    public void refreshLocks(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        serviceIntent.setAction("REFRESH_LOCKS");
        getContext().startService(serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void startService(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(serviceIntent);
            } else {
                getContext().startService(serviceIntent);
            }
            call.resolve();
        } catch (Exception e) {
            call.reject("Failed to start service", e);
        }
    }

    @PluginMethod
    public void stopService(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        serviceIntent.setAction("STOP");
        getContext().startService(serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void stopServiceExplicitly(PluginCall call) {
        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        getContext().stopService(serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void setPagerMode(PluginCall call) {
        String mode = call.getString("mode", "OFF");
        
        // Persist mode for service to read even if app is killed
        Context context = getContext();
        android.content.SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        prefs.edit().putString("pagerMode", mode).apply();

        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        if ("OFF".equals(mode)) {
            getContext().stopService(serviceIntent);
        } else {
            serviceIntent.setAction("SET_MODE");
            serviceIntent.putExtra("mode", mode);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(serviceIntent);
            } else {
                getContext().startService(serviceIntent);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void setSchedule(PluginCall call) {
        String scheduleJson = call.getString("schedule");
        if (scheduleJson != null) {
            android.content.SharedPreferences prefs = getContext().getSharedPreferences("CapacitorStorage", android.content.Context.MODE_PRIVATE);
            prefs.edit().putString("pagerSchedule", scheduleJson).apply();
            
            // Recalculate and set the next alarm
            ScheduleManager.scheduleNextEvent(getContext());
            call.resolve();
        } else {
            call.reject("Schedule JSON is required");
        }
    }

    @PluginMethod
    public void syncSettings(PluginCall call) {
        String pagerCode = call.getString("pagerCode");
        String userName = call.getString("userName");
        String pagerMode = call.getString("pagerMode");
        String offlinePassword = call.getString("offlinePassword");
        String fallbackDeviceId = call.getString("fallbackDeviceId"); // Added support for device ID sync
        String firebaseProjectId = call.getString("firebaseProjectId");
        String firebaseApiKey = call.getString("firebaseApiKey");
        String firebaseDatabaseId = call.getString("firebaseDatabaseId");

        Context context = getContext();
        android.content.SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        android.content.SharedPreferences.Editor editor = prefs.edit();
        
        if (pagerCode != null) editor.putString("pagerCode", pagerCode);
        if (userName != null) editor.putString("offlineUserName", userName);
        if (pagerMode != null) editor.putString("pagerMode", pagerMode);
        if (fallbackDeviceId != null) editor.putString("fallbackDeviceId", fallbackDeviceId);
        editor.putString("offlinePassword", offlinePassword != null ? offlinePassword : "");
        if (firebaseProjectId != null) editor.putString("firebaseProjectId", firebaseProjectId);
        if (firebaseApiKey != null) editor.putString("firebaseApiKey", firebaseApiKey);
        if (firebaseDatabaseId != null) editor.putString("firebaseDatabaseId", firebaseDatabaseId);
        
        editor.apply();
        call.resolve();
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String targetIp = call.getString("ip", "255.255.255.255");
        String message = call.getString("message");
        
        if (message == null) {
            call.reject("Message is required");
            return;
        }

        executorService.submit(() -> {
            try {
                byte[] buffer = message.getBytes(StandardCharsets.UTF_8);
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length, InetAddress.getByName(targetIp), 55555);
                
                DatagramSocket sendSocket = new DatagramSocket();
                sendSocket.setBroadcast(true);
                sendSocket.send(packet);
                sendSocket.close();
                
                call.resolve();
            } catch (Exception e) {
                call.reject("Send failed", e);
            }
        });
    }

    @PluginMethod
    public void getPendingSignal(PluginCall call) {
        JSObject ret = new JSObject();
        if (MainActivity.sPendingSignal != null) {
            ret.put("signal", MainActivity.sPendingSignal);
            ret.put("ip", MainActivity.sPendingIp);
            ret.put("isAccepting", MainActivity.sPendingIsAccepting);
            ret.put("isRejecting", MainActivity.sPendingIsRejecting);
            
            // Clear it after retrieval
            MainActivity.sPendingSignal = null;
            MainActivity.sPendingIp = null;
            MainActivity.sPendingIsAccepting = false;
            MainActivity.sPendingIsRejecting = false;
        } else {
            ret.put("signal", null);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelCallNotification(PluginCall call) {
        android.app.NotificationManager manager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(2002);
        }
        call.resolve();
    }

    @PluginMethod
    public void setBusy(PluginCall call) {
        boolean isBusy = call.getBoolean("isBusy", false);
        Intent serviceIntent = new Intent(getContext(), ForegroundService.class);
        serviceIntent.setAction("SET_BUSY");
        serviceIntent.putExtra("isBusy", isBusy);
        getContext().startService(serviceIntent);
        call.resolve();
    }

    @PluginMethod
    public void showChatNotification(PluginCall call) {
        String title = call.getString("title", "رسالة جديدة");
        String body = call.getString("body", "");
        String channelId = "chat_messages";

        android.app.NotificationManager manager = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                android.app.NotificationChannel channel = new android.app.NotificationChannel(
                    channelId, "Chat Messages", android.app.NotificationManager.IMPORTANCE_HIGH);
                manager.createNotificationChannel(channel);
            }

            Intent intent = new Intent(getContext(), MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            android.app.PendingIntent pendingIntent = android.app.PendingIntent.getActivity(
                getContext(), 2003, intent, android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);

            androidx.core.app.NotificationCompat.Builder builder = new androidx.core.app.NotificationCompat.Builder(getContext(), channelId)
                .setSmallIcon(R.drawable.ic_lightning)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent);

            manager.notify(2003, builder.build());
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (executorService != null) {
            executorService.shutdown();
        }
        try {
            getContext().unregisterReceiver(receiver);
        } catch (Exception e) {
            // Ignore
        }
    }
}
