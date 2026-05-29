package com.alaan.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.wifi.WifiManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.content.pm.ServiceInfo;
import android.util.Base64;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.Timer;
import java.util.TimerTask;

public class ForegroundService extends Service {
    private static final String TAG = "ForegroundService";
    private static final int PORT = 55555;
    private static final String CHANNEL_ID = "PagerServiceChannel";
    private static final String CALL_CHANNEL_ID = "PagerCallChannel_v3";
    public static final String ACTION_REJECT = "com.alaan.app.ACTION_REJECT";
    
    public enum ServiceMode {
        OFF,
        ONLINE,
        OFFLINE
    }
    
    private ServiceMode currentMode = ServiceMode.OFF;
    private boolean isBusy = false;
    private boolean isTileActivated = false;
    private java.util.Map<String, Long> rejectedIps = new java.util.HashMap<>();
    
    private java.util.concurrent.ExecutorService executorService = java.util.concurrent.Executors.newCachedThreadPool();
    private java.util.concurrent.ScheduledExecutorService scheduler = java.util.concurrent.Executors.newSingleThreadScheduledExecutor();
    private java.util.concurrent.ScheduledFuture<?> firebaseTask;
    
    private DatagramSocket socket;
    private Thread receiveThread;
    private Timer broadcastTimer;
    private volatile boolean isUdpRunning = false;
    
    private Thread firebaseThread;
    private volatile boolean isFirebaseRunning = false;

    private android.os.Handler autoStopHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private Runnable autoStopRunnable = () -> {
        Log.i(TAG, "Auto-stop timer reached (15 mins). Automatically turning off service activation from tile.");
        updateMode(ServiceMode.OFF);
        
        // Update shared prefs so UI syncs
        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        prefs.edit().putString("pagerMode", "OFF").apply();
        
        // Broadcast change to JS
        Intent intent = new Intent("com.alaan.app.PAGER_MODE_CHANGED");
        intent.putExtra("mode", "OFF");
        intent.setPackage(getPackageName());
        sendBroadcast(intent);
    };
    private long onlineStartTime = 0;
    private static final long ONLINE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours
    
    private PowerManager.WakeLock wakeLock;
    private WifiManager.MulticastLock multicastLock;
    private WifiManager.WifiLock wifiLock;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        
        // Call startForeground immediately with a generic notification to prevent crashes on older/slower devices
        // This satisfies the Android requirement that startForeground must be called within 5 seconds.
        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("جاري التشغيل...")
                .setContentText("بدء خدمة المنادى")
                .setSmallIcon(R.drawable.ic_lightning)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .build();
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC | 
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE | 
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
            try {
                startForeground(12345, notification, types);
            } catch (Exception e) {
                Log.w(TAG, "Failed startForeground types in onCreate", e);
                try {
                    startForeground(12345, notification);
                } catch (Exception e2) {}
            }
        } else {
            try {
                startForeground(12345, notification);
            } catch (Exception e) {}
        }
        
        // Then update to the actual mode notification
        updateNotification();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Ensure startForeground is called immediately
        updateNotification();
        
        String action = intent != null ? intent.getAction() : null;
        
        if ("STOP".equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        
        if ("REFRESH_LOCKS".equals(action)) {
            acquireLocks();
            return START_STICKY;
        }
        
        if ("SET_BUSY".equals(action) && intent != null) {
            boolean previousBusy = this.isBusy;
            this.isBusy = intent.getBooleanExtra("isBusy", false);
            Log.d(TAG, "Busy state updated to: " + isBusy);
            
            if (isUdpRunning && previousBusy != this.isBusy) {
                // Send a burst of 3 presence packets with 200ms delay to ensure discovery update
                executorService.submit(() -> {
                    for (int i = 0; i < 3; i++) {
                        sendPresence(false);
                        try { Thread.sleep(200); } catch (Exception ignored) {}
                    }
                });
            }
            updateNotification();
            return START_STICKY;
        }

        if ("SET_MODE".equals(action) && intent != null) {
            String modeStr = intent.getStringExtra("mode");
            String source = intent.getStringExtra("source");
            
            try {
                ServiceMode newMode = ServiceMode.valueOf(modeStr);
                
                // Track if activated from tile
                if ("tile".equals(source)) {
                    isTileActivated = true;
                } else if (source != null) {
                    // If source is specified but not tile (e.g. app), reset the flag
                    isTileActivated = false;
                }
                
                updateMode(newMode);
                
                // If started from tile, set a 15-minute auto-off timer
                autoStopHandler.removeCallbacks(autoStopRunnable);
                if (isTileActivated && newMode != ServiceMode.OFF) {
                    Log.d(TAG, "Activation from Tile detected. Starting 15-minute auto-off timer.");
                    autoStopHandler.postDelayed(autoStopRunnable, 15 * 60 * 1000); // 15 minutes
                }
            } catch (Exception e) {
                Log.e(TAG, "Invalid mode: " + modeStr);
            }
            return START_STICKY;
        }
        
        if ("REJECT_CALL".equals(action) && intent != null) {
            // Add vibration feedback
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

            String ip = intent.getStringExtra("caller_ip");
            String signalType = intent.getStringExtra("signal_type");
            if (ip != null) {
                sendRejectSignal(ip, signalType, null);
                rejectedIps.put(ip, System.currentTimeMillis());
            }
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(2002);
            }
            lastWakeUpIp = "";
            lastWakeUpTime = 0;
            
            Intent jsIntent = new Intent("com.alaan.app.UDP_MESSAGE");
            jsIntent.setPackage(getPackageName());
            JSONObject rejectMsg = new JSONObject();
            try {
                rejectMsg.put("type", "signal");
                JSONObject payload = new JSONObject();
                payload.put("type", "local_reject");
                rejectMsg.put("payload", payload);
                jsIntent.putExtra("data", rejectMsg.toString());
                jsIntent.putExtra("ip", "127.0.0.1");
                sendBroadcast(jsIntent);
            } catch (Exception e) {}

            return START_STICKY;
        }

        // If service is restarted by OS (intent is null) or just starting, restore mode from prefs
        if (currentMode == ServiceMode.OFF) {
            SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            String savedModeStr = prefs.getString("pagerMode", "OFF");
            try {
                ServiceMode savedMode = ServiceMode.valueOf(savedModeStr);
                if (savedMode != ServiceMode.OFF) {
                    Log.d(TAG, "Restoring saved mode: " + savedMode);
                    updateMode(savedMode);
                } else {
                    // If mode is OFF, ensure we are not in foreground
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                        stopForeground(STOP_FOREGROUND_REMOVE);
                    } else {
                        stopForeground(true);
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed to restore mode", e);
            }
        }

        acquireLocks();
        if (currentMode != ServiceMode.OFF) {
            updateNotification();
        }

        return START_STICKY;
    }

    private void updateMode(ServiceMode newMode) {
        if (currentMode == newMode) return;
        
        Log.d(TAG, "Updating mode from " + currentMode + " to " + newMode);
        
        // Always clear the auto-stop timer when updating mode manually/via other sources
        autoStopHandler.removeCallbacks(autoStopRunnable);
        
        // Stop current operations
        stopUdpServer();
        stopFirebaseListener();
        
        currentMode = newMode;
        
        // Start new operations
        if (currentMode == ServiceMode.OFFLINE) {
            startUdpServer();
            updateNotification();
        } else if (currentMode == ServiceMode.ONLINE) {
            // Keep background service running for online mode to handle notifications 
            // even if app is foreground, to ensure reliability across all versions.
            onlineStartTime = System.currentTimeMillis();
            startFirebaseListener();
            updateNotification();
        } else {
            // Mode is OFF, remove foreground notification and stop service
            stopServiceExplicitly();
        }
    }

    public void stopServiceExplicitly() {
        stopUdpServer();
        stopFirebaseListener();
        releaseLocks();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        
        // Keep the service running if a mode is active (Pager functionality)
        if (currentMode != ServiceMode.OFF) {
            Log.i(TAG, "App task removed, but keeping service running for Pager mode: " + currentMode);
            return;
        }
        
        Log.i(TAG, "App task removed and mode is OFF. Stopping service.");
        stopServiceExplicitly();
    }

    private void updateNotification() {
        if (currentMode == ServiceMode.OFF) {
            // Fulfill foreground requirement if we were started as foreground before stopping
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                        .setContentTitle("جاري الإغلاق")
                        .setSmallIcon(R.drawable.ic_lightning)
                        .setPriority(NotificationCompat.PRIORITY_MIN)
                        .build();
                try {
                    startForeground(12345, notification);
                } catch (Exception e) {}
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            return;
        }

        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
        String userName = prefs.getString("offlineUserName", "مستخدم مجهول");
        String pagerCode = prefs.getString("pagerCode", "غير محدد");
        
        String title = "المنادى نشط";
        String text = "التطبيق يعمل في الخلفية";
        int color = android.graphics.Color.GRAY;
        
        if (currentMode == ServiceMode.OFFLINE) {
            title = isBusy ? "اوفلاين (مشغول)" : "اوفلاين";
            text = (isBusy ? "[مشغول] " : "") + "الجهاز مرئي للآخرين باسم: " + userName;
            color = isBusy ? android.graphics.Color.RED : android.graphics.Color.parseColor("#f59e0b");
        } else if (currentMode == ServiceMode.ONLINE) {
            title = "أونلاين";
            text = "أستمع للنداءات على الكود: " + pagerCode;
            color = android.graphics.Color.parseColor("#34d399");
        }

        Intent notificationIntent = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, notificationIntent, PendingIntent.FLAG_IMMUTABLE);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(text)
                .setSmallIcon(R.drawable.ic_lightning)
                .setContentIntent(pendingIntent)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setOngoing(true)
                .setColor(color)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC | 
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE | 
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
            try {
                startForeground(12345, notification, types);
            } catch (Exception e) {
                Log.w(TAG, "Failed startForeground in updateNotification", e);
                try {
                    startForeground(12345, notification);
                } catch (Exception e2) {}
            }
        } else {
            try {
                startForeground(12345, notification);
            } catch (Exception e) {}
        }
    }

    private void startFirebaseListener() {
        if (isFirebaseRunning) return;
        isFirebaseRunning = true;
        
        if (firebaseTask != null) firebaseTask.cancel(true);
        
        firebaseTask = scheduler.scheduleWithFixedDelay(() -> {
            if (!isFirebaseRunning) return;
            
            // Check for 5-minute timeout
            if (currentMode == ServiceMode.ONLINE && onlineStartTime > 0) {
                if (System.currentTimeMillis() - onlineStartTime > ONLINE_TIMEOUT_MS) {
                    Log.d(TAG, "Online background service timed out after 5 minutes. Stopping.");
                    
                    // Update preferences so UI knows it's off
                    SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
                    prefs.edit().putString("pagerMode", "OFF").apply();
                    
                    // Signal to JS layer if possible (though app is likely backgrounded)
                    Intent intent = new Intent("com.alaan.app.PAGER_MODE_CHANGED");
                    intent.putExtra("mode", "OFF");
                    sendBroadcast(intent);
                    
                    // Stop service
                    stopServiceExplicitly();
                    return;
                }
            }
            
            try {
                SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
                String pagerCode = prefs.getString("pagerCode", "");
                if (pagerCode.isEmpty()) return;
                
                String hashedCode = hashPagerCode(pagerCode);
                String projectId = prefs.getString("firebaseProjectId", "gen-lang-client-0802635279");
                String apiKey = prefs.getString("firebaseApiKey", "AIzaSyA7U8J1tIFTUhYrovGAK7L1N_c4D-rLb3M");
                String databaseId = prefs.getString("firebaseDatabaseId", "ai-studio-4e38dbf3-dd1a-4265-99d8-bebc6a6eefa9");
                
                String urlStr = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/" + databaseId + "/documents/pagers/" + hashedCode + "?key=" + apiKey;
                
                java.net.URL url = new java.net.URL(urlStr);
                java.net.HttpURLConnection conn = (java.net.HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                
                int responseCode = conn.getResponseCode();
                if (responseCode == 200) {
                    java.io.InputStream is = conn.getInputStream();
                    java.io.BufferedReader in = new java.io.BufferedReader(new java.io.InputStreamReader(is));
                    StringBuilder response = new StringBuilder();
                    String inputLine;
                    while ((inputLine = in.readLine()) != null) {
                        response.append(inputLine);
                    }
                    in.close();
                    
                    JSONObject json = new JSONObject(response.toString());
                    JSONObject fields = json.optJSONObject("fields");
                    if (fields != null) {
                        JSONObject statusObj = fields.optJSONObject("status");
                        String status = statusObj != null ? statusObj.optString("stringValue") : "";
                        
                        if ("ringing".equals(status)) {
                            JSONObject timestampObj = fields.optJSONObject("timestamp");
                            long timestamp = 0;
                            if (timestampObj != null) {
                                String intVal = timestampObj.optString("integerValue");
                                if (!intVal.isEmpty()) {
                                    timestamp = Long.parseLong(intVal);
                                } else {
                                    timestamp = (long) timestampObj.optDouble("doubleValue", 0);
                                }
                            }
                            
                            long currentTime = System.currentTimeMillis();
                            if (currentTime - timestamp <= 60000) {
                                JSONObject senderIdObj = fields.optJSONObject("senderId");
                                String senderId = senderIdObj != null ? senderIdObj.optString("stringValue") : "مجهول";
                                senderId = decryptString(senderId);
                                
                                JSONObject sessionIdObj = fields.optJSONObject("sessionId");
                                String sessionId = sessionIdObj != null ? sessionIdObj.optString("stringValue") : "";
                                
                                Log.d(TAG, "Firebase: Incoming call from " + senderId);
                                
                                JSONObject payload = new JSONObject();
                                payload.put("type", "connection_request");
                                payload.put("name", senderId);
                                payload.put("sessionId", sessionId);
                                
                                if (!MainActivity.isAppRunning) {
                                    wakeUpApp(payload.toString(), "firebase", senderId, "connection_request");
                                }
                            }
                        }
                    }
                }
                conn.disconnect();
            } catch (Exception e) {
                Log.e(TAG, "Firebase poll error", e);
            }
        }, 0, 5000, java.util.concurrent.TimeUnit.MILLISECONDS); // Increased to 5 seconds
    }

    private void stopFirebaseListener() {
        isFirebaseRunning = false;
        if (firebaseTask != null) {
            firebaseTask.cancel(true);
            firebaseTask = null;
        }
    }

    private String normalizePagerCode(String code) {
        if (code == null) return "";
        return code.trim()
            .toLowerCase()
            .replaceAll("\\s+", "") // Remove all spaces
            .replace('أ', 'ا')
            .replace('إ', 'ا')
            .replace('آ', 'ا')
            .replace('ة', 'ه')
            .replace('ى', 'ي');
    }

    private String hashPagerCode(String code) {
        try {
            String normalized = normalizePagerCode(code);
            String salt = "alaan-app-static-salt-v1";
            java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest((normalized + salt).getBytes(StandardCharsets.UTF_8));
            StringBuilder hexString = new StringBuilder();
            for (byte b : hash) {
                String hex = Integer.toHexString(0xff & b);
                if (hex.length() == 1) hexString.append('0');
                hexString.append(hex);
            }
            return "alaan-app-" + hexString.toString();
        } catch (Exception e) {
            Log.e(TAG, "Hashing error", e);
            return "alaan-app-" + code;
        }
    }

    private String decryptString(String ciphertext) {
        if (ciphertext == null || !ciphertext.startsWith("U2FsdGVkX1")) return ciphertext;
        try {
            byte[] data = Base64.decode(ciphertext, Base64.NO_WRAP);
            byte[] salt = java.util.Arrays.copyOfRange(data, 8, 16);
            byte[] encrypted = java.util.Arrays.copyOfRange(data, 16, data.length);

            String secret = "alaan-app-secure-session-v1";
            byte[][] keyAndIv = deriveKeyAndIv(secret.getBytes(StandardCharsets.UTF_8), salt);
            byte[] key = keyAndIv[0];
            byte[] iv = keyAndIv[1];

            javax.crypto.Cipher cipher = javax.crypto.Cipher.getInstance("AES/CBC/PKCS5Padding");
            cipher.init(javax.crypto.Cipher.DECRYPT_MODE, new javax.crypto.spec.SecretKeySpec(key, "AES"), new javax.crypto.spec.IvParameterSpec(iv));
            byte[] decrypted = cipher.doFinal(encrypted);
            return new String(decrypted, StandardCharsets.UTF_8);
        } catch (Exception e) {
            Log.e(TAG, "Decryption error", e);
            return ciphertext;
        }
    }

    private byte[][] deriveKeyAndIv(byte[] password, byte[] salt) throws Exception {
        java.security.MessageDigest md = java.security.MessageDigest.getInstance("MD5");
        byte[] keyAndIv = new byte[48];
        byte[] dx = new byte[0];
        int offset = 0;
        while (offset < 48) {
            md.update(dx);
            md.update(password);
            md.update(salt);
            dx = md.digest();
            int len = Math.min(dx.length, 48 - offset);
            System.arraycopy(dx, 0, keyAndIv, offset, len);
            offset += len;
        }
        byte[][] result = new byte[2][];
        result[0] = java.util.Arrays.copyOfRange(keyAndIv, 0, 32);
        result[1] = java.util.Arrays.copyOfRange(keyAndIv, 32, 48);
        return result;
    }

    private void startUdpServer() {
        if (isUdpRunning) return;
        isUdpRunning = true;

        try {
            socket = new DatagramSocket(PORT);
            socket.setBroadcast(true);
            socket.setReuseAddress(true);

            receiveThread = new Thread(() -> {
                byte[] buffer = new byte[8192];
                while (isUdpRunning && socket != null && !socket.isClosed()) {
                    try {
                        DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                        socket.receive(packet);
                        String data = new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8);
                        handlePacket(data, packet.getAddress().getHostAddress());
                    } catch (Exception e) {
                        if (isUdpRunning) Log.e(TAG, "Receive error", e);
                    }
                }
            });
            receiveThread.start();

            startBroadcasting();

        } catch (Exception e) {
            Log.e(TAG, "Socket error", e);
        }
    }

    private void stopUdpServer() {
        isUdpRunning = false;
        this.isBusy = false; // Reset busy state on server stop
        if (broadcastTimer != null) {
            broadcastTimer.cancel();
            broadcastTimer = null;
        }
        if (receiveThread != null) {
            receiveThread.interrupt();
            receiveThread = null;
        }
        if (socket != null) {
            socket.close();
            socket = null;
        }
    }

    private void startBroadcasting() {
        broadcastTimer = new Timer();
        broadcastTimer.scheduleAtFixedRate(new TimerTask() {
            @Override
            public void run() {
                acquireLocks(); 
                sendPresence(false);
            }
        }, 0, 15000);
    }

    private static final String UDP_DISCOVERY_SECRET = "alaan-discovery-v2-secure";

    /**
     * XOR Obfuscation to match JS layer
     */
    private String obfuscate(String data) {
        try {
            byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
            byte[] secretBytes = UDP_DISCOVERY_SECRET.getBytes(StandardCharsets.UTF_8);
            byte[] encrypted = new byte[bytes.length];
            for (int i = 0; i < bytes.length; i++) {
                encrypted[i] = (byte) (bytes[i] ^ secretBytes[i % secretBytes.length]);
            }
            return Base64.encodeToString(encrypted, Base64.NO_WRAP);
        } catch (Exception e) {
            return Base64.encodeToString(data.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
        }
    }

    private String deobfuscate(String data) {
        try {
            byte[] encrypted = Base64.decode(data, Base64.DEFAULT);
            byte[] secretBytes = UDP_DISCOVERY_SECRET.getBytes(StandardCharsets.UTF_8);
            byte[] decrypted = new byte[encrypted.length];
            for (int i = 0; i < encrypted.length; i++) {
                decrypted[i] = (byte) (encrypted[i] ^ secretBytes[i % secretBytes.length]);
            }
            return new String(decrypted, StandardCharsets.UTF_8);
        } catch (Exception e) {
            return data;
        }
    }

    private boolean getSafeBoolPref(SharedPreferences prefs, String key, boolean defaultValue) {
        try {
            // Capacitor Preferences usually stores everything as String
            Object val = prefs.getAll().get(key);
            if (val instanceof String) {
                return "true".equalsIgnoreCase((String) val);
            } else if (val instanceof Boolean) {
                return (Boolean) val;
            }
        } catch (Exception e) {
            // Fallback
        }
        return defaultValue;
    }

    private void sendPresence(boolean isOffline) {
        try {
            SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            String userName = prefs.getString("offlineUserName", "مستخدم مجهول");
            String pwd = prefs.getString("offlinePassword", "");
            String deviceId = prefs.getString("fallbackDeviceId", ""); // Fixed key mismatch
            boolean hasPassword = pwd != null && pwd.length() > 0;

            JSONObject json = new JSONObject();
            json.put("type", "presence");
            json.put("name", userName);
            json.put("deviceId", deviceId);
            json.put("discoveryCode", prefs.getString("offlineDiscoveryCode", ""));
            json.put("hasPassword", hasPassword);
            json.put("isOffline", isOffline);
            json.put("isBusy", this.isBusy);
            json.put("isVisible", getSafeBoolPref(prefs, "offlineVisibility", true));
            json.put("timestamp", System.currentTimeMillis());

            String message = json.toString();
            String encoded = obfuscate(message);
            byte[] buffer = encoded.getBytes(StandardCharsets.UTF_8);

            // Smart Address Selection (similar to JS layer)
            java.util.List<InetAddress> targets = new java.util.ArrayList<>();
            targets.add(InetAddress.getByName("255.255.255.255"));
            targets.add(InetAddress.getByName("239.255.255.250")); // Multicast
            
            // Add common hotspot subnets
            String[] commonSubnets = {"192.168.43.255", "192.168.43.1", "192.168.1.255", "192.168.0.255"};
            for (String subnet : commonSubnets) {
                try { targets.add(InetAddress.getByName(subnet)); } catch (Exception e) {}
            }

            // Detect local subnet and add broadcast address
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                int ipAddress = wm.getConnectionInfo().getIpAddress();
                if (ipAddress != 0) {
                    String ip = String.format("%d.%d.%d.%d", (ipAddress & 0xff), (ipAddress >> 8 & 0xff), (ipAddress >> 16 & 0xff), (ipAddress >> 24 & 0xff));
                    String[] parts = ip.split("\\.");
                    if (parts.length == 4) {
                        targets.add(InetAddress.getByName(parts[0] + "." + parts[1] + "." + parts[2] + ".255"));
                    }
                }
            } catch (Exception e) {
                Log.e(TAG, "Error detecting subnet broadcast", e);
            }

            for (InetAddress target : targets) {
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length, target, PORT);
                if (socket != null && !socket.isClosed()) {
                    socket.send(packet);
                }
            }
            Log.d(TAG, "Presence sent (isOffline=" + isOffline + "): " + message);
        } catch (Exception e) {
            Log.e(TAG, "Broadcast error", e);
        }
    }

    private void sendRejectSignal(String targetIp, String signalType, String reason) {
        executorService.submit(() -> {
            try {
                if ("online".equals(signalType)) {
                    // Update Firebase status to rejected
                    SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
                    String pagerCode = prefs.getString("pagerCode", "");
                    if (!pagerCode.isEmpty()) {
                        String hashedCode = hashPagerCode(pagerCode);
                        String projectId = prefs.getString("firebaseProjectId", "gen-lang-client-0802635279");
                        String apiKey = prefs.getString("firebaseApiKey", "AIzaSyA7U8J1tIFTUhYrovGAK7L1N_c4D-rLb3M");
                        String databaseId = prefs.getString("firebaseDatabaseId", "ai-studio-4e38dbf3-dd1a-4265-99d8-bebc6a6eefa9");
                        
                        String urlStr = "https://firestore.googleapis.com/v1/projects/" + projectId + "/databases/" + databaseId + "/documents/pagers/" + hashedCode + "?updateMask.fieldPaths=status&key=" + apiKey;
                        
                        JSONObject json = new JSONObject();
                        JSONObject fields = new JSONObject();
                        JSONObject statusField = new JSONObject();
                        statusField.put("stringValue", "rejected");
                        fields.put("status", statusField);
                        json.put("fields", fields);
                        
                        java.net.URL url = new java.net.URL(urlStr);
                        java.net.HttpURLConnection conn = (java.net.HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("POST"); // Firestore PATCH via POST with X-HTTP-Method-Override
                        conn.setRequestProperty("X-HTTP-Method-Override", "PATCH");
                        conn.setRequestProperty("Content-Type", "application/json");
                        conn.setConnectTimeout(5000);
                        conn.setReadTimeout(5000);
                        conn.setDoOutput(true);
                        
                        java.io.OutputStream os = conn.getOutputStream();
                        os.write(json.toString().getBytes(StandardCharsets.UTF_8));
                        os.close();
                        
                        int responseCode = conn.getResponseCode();
                        Log.d(TAG, "Firebase Reject Response: " + responseCode);
                        conn.disconnect();
                    }
                    return;
                }

                JSONObject signal = new JSONObject();
                
                if ("connection_request".equals(signalType)) {
                    signal.put("type", "connection_reject");
                    if (reason != null && !reason.isEmpty()) {
                        signal.put("reason", reason);
                    }
                } else {
                    JSONObject payload = new JSONObject();
                    payload.put("type", "SIGNAL");
                    payload.put("content", "CALL_REJECTED");
                    payload.put("sender", "guest"); // Default role for receiver
                    
                    signal.put("type", "call_signal");
                    signal.put("payload", payload);
                }
                
                JSONObject msg = new JSONObject();
                msg.put("type", "signal");
                msg.put("payload", signal);
                
                String encoded = obfuscate(msg.toString());
                byte[] data = encoded.getBytes(StandardCharsets.UTF_8);
                DatagramPacket packet = new DatagramPacket(data, data.length, InetAddress.getByName(targetIp), PORT);
                
                if (socket != null && !socket.isClosed()) {
                    // Send multiple times for reliability over UDP
                    socket.send(packet);
                    Thread.sleep(200);
                    socket.send(packet);
                    Thread.sleep(500);
                    socket.send(packet);
                    Thread.sleep(1000);
                    socket.send(packet);
                    Log.d(TAG, "Sent reject signal to " + targetIp + " multiple times");
                }
            } catch (Exception e) {
                Log.e(TAG, "Error sending reject signal", e);
            }
        });
    }

    private void handlePacket(String data, String ip) {
        try {
            Log.d(TAG, "Received packet from " + ip + ": " + data);
            String decoded = deobfuscate(data);
            
            Log.d(TAG, "Decoded packet: " + decoded);
            JSONObject json = new JSONObject(decoded);
            String type = json.optString("type");
            String packetDeviceId = json.optString("deviceId");

            SharedPreferences prefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            String myDeviceId = prefs.getString("offlineDeviceId", "");

            if (myDeviceId != null && myDeviceId.length() > 0 && myDeviceId.equals(packetDeviceId)) {
                Log.d(TAG, "Ignoring packet from self (ID: " + myDeviceId + ")");
                return;
            }

            // Password Validation for connection requests - DO THIS FIRST
            JSONObject payload = json.optJSONObject("payload");
            String actualSignalType = "signal".equals(type) && payload != null ? payload.optString("type") : type;

            if ("connection_request".equals(actualSignalType)) {
                String providedPassword = payload != null ? payload.optString("password", "") : json.optString("password", "");
                String myPassword = prefs.getString("offlinePassword", "");
                
                if (myPassword != null && !myPassword.isEmpty() && !myPassword.equals(providedPassword)) {
                    Log.d(TAG, "Invalid password provided for connection request. Rejecting immediately.");
                    sendRejectSignal(ip, "connection_request", "invalid_password");
                    return; // Stop processing this packet
                }
            } else if ("connection_bye".equals(actualSignalType) || "connection_reject".equals(actualSignalType) || "connection_cancel".equals(actualSignalType)) {
                // If the caller cancels or ends the session, dismiss the ringing notification
                NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (manager != null) {
                    manager.cancel(2002);
                }
            }

            // Broadcast to JS if app is running
            Intent intent = new Intent("com.alaan.app.UDP_MESSAGE");
            intent.setPackage(getPackageName());
            intent.putExtra("data", decoded);
            intent.putExtra("ip", ip);
            sendBroadcast(intent);

            // Wake up logic
            if ("signal".equals(type) || "connection_request".equals(type)) {
                boolean shouldWakeUp = "connection_request".equals(type);
                String callerName = ip;
                String signalType = type;
                
                if (payload != null) {
                    callerName = payload.optString("name", ip);
                    String sessionIntent = payload.optString("intent", json.optString("intent", ""));
                    if ("direct_audio".equals(sessionIntent)) {
                        signalType = "direct_audio";
                    }
                    if (!shouldWakeUp && "signal".equals(type)) {
                        signalType = payload.optString("type");
                        if ("offer".equals(signalType) || "webrtc_offer".equals(signalType) || "webrtc_answer".equals(signalType) || "ice_candidate".equals(signalType) || "call_request".equals(signalType) || "connection_request".equals(signalType) || "call_signal".equals(signalType)) {
                            shouldWakeUp = true;
                        }
                    }
                } else if ("connection_request".equals(type)) {
                    callerName = json.optString("name", ip);
                    String sessionIntent = json.optString("intent", "");
                    if ("direct_audio".equals(sessionIntent)) {
                        signalType = "direct_audio";
                    }
                }

                if (shouldWakeUp && !MainActivity.isAppRunning) {
                    if (this.isBusy && "connection_request".equals(signalType)) {
                        Log.d(TAG, "Device is busy. Rejecting session request from " + ip);
                        sendRejectSignal(ip, "connection_request", "busy");
                        return;
                    }
                    Log.d(TAG, "Waking up app for signal/request from " + callerName + " (" + ip + ")");
                    wakeUpApp(decoded, ip, callerName, signalType);
                }
            } else if ("discovery_request".equals(type)) {
                Log.d(TAG, "Discovery request from " + ip + ". Responding.");
                sendPresence(false); // Immediate response
            }
        } catch (Exception e) {
            Log.e(TAG, "Packet handling error", e);
        }
    }

    private long lastWakeUpTime = 0;
    private String lastWakeUpIp = "";

    private void wakeUpApp(String payload, String ip, String callerName, String signalType) {
        long currentTime = System.currentTimeMillis();
        
        // Check 35-second cooldown for rejected IPs to prevent re-ringing during the same call attempt
        Long lastRejected = rejectedIps.get(ip);
        if (lastRejected != null && (currentTime - lastRejected < 35000)) {
            Log.d(TAG, "Ignoring call from " + ip + " due to 35s cooldown.");
            return;
        }

        boolean isNewCall = !ip.equals(lastWakeUpIp) || (currentTime - lastWakeUpTime > 5000);
        lastWakeUpIp = ip;
        lastWakeUpTime = currentTime;

        // Default Intent (just open app)
        Intent defaultIntent = new Intent(this, MainActivity.class);
        defaultIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        defaultIntent.putExtra("incoming_signal", payload);
        defaultIntent.putExtra("incoming_ip", ip);
        defaultIntent.putExtra("is_accepting_session", false);
        PendingIntent defaultPendingIntent = PendingIntent.getActivity(this, 1001, defaultIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Accept Intent
        Intent acceptIntent = new Intent(this, MainActivity.class);
        acceptIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        acceptIntent.putExtra("incoming_signal", payload);
        acceptIntent.putExtra("incoming_ip", ip);
        acceptIntent.putExtra("is_accepting_session", true);
        PendingIntent acceptPendingIntent = PendingIntent.getActivity(this, 1002, acceptIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Reject Intent - use Service intent for better reliability
        Intent rejectIntent = new Intent(this, ForegroundService.class);
        rejectIntent.setAction("REJECT_CALL");
        rejectIntent.putExtra("caller_ip", ip);
        rejectIntent.putExtra("signal_type", signalType);
        PendingIntent rejectPendingIntent = PendingIntent.getService(this, 1003, rejectIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        // Custom Layout
        android.widget.RemoteViews remoteViews = new android.widget.RemoteViews(getPackageName(), R.layout.custom_notification);
        if ("direct_audio".equals(signalType)) {
            remoteViews.setTextViewText(R.id.notification_title, "طلب مكالمة صوتية");
            remoteViews.setTextViewText(R.id.notification_text, "مكالمة واردة من " + callerName);
        } else {
            remoteViews.setTextViewText(R.id.notification_title, "طلب جلسة");
            remoteViews.setTextViewText(R.id.notification_text, "طلب جلسة من " + callerName);
        }
        
        // Set button intents
        remoteViews.setOnClickPendingIntent(R.id.btn_accept, acceptPendingIntent);
        remoteViews.setOnClickPendingIntent(R.id.btn_reject, rejectPendingIntent);
        
        // Dummy Intent for notification body (does nothing)
        Intent dummyIntent = new Intent("com.alaan.app.ACTION_IGNORE");
        PendingIntent dummyPendingIntent = PendingIntent.getBroadcast(this, 1004, dummyIntent, PendingIntent.FLAG_IMMUTABLE);
        
        // Explicitly set the background to the dummy intent as well to ensure it's frozen
        // Note: Do NOT set it to notification_main_container if it blocks buttons.
        // ContentIntent on builder is usually enough.
        // remoteViews.setOnClickPendingIntent(R.id.notification_main_container, dummyPendingIntent);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CALL_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_lightning)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setFullScreenIntent(defaultPendingIntent, true)
                .setContentIntent(dummyPendingIntent)
                .setCustomContentView(remoteViews)
                .setCustomBigContentView(remoteViews)
                .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setAutoCancel(false)
                .setOngoing(true)
                .setColor(0xFFF59E0B);

        if (!isNewCall) {
            builder.setOnlyAlertOnce(true);
        }

        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager != null) {
            manager.notify(2002, builder.build());
        }
        
        // Do NOT call startActivity(defaultIntent) here. 
        // The FullScreenIntent in the notification will handle showing the UI 
        // if the screen is locked or the user is in another app.
        // This prevents the "Home screen opening on Online mode" issue.
    }

    private void acquireLocks() {
        try {
            PowerManager powerManager = (PowerManager) getSystemService(POWER_SERVICE);
            if (wakeLock == null) {
                wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Alaan::UdpWakeLock");
            }
            if (!wakeLock.isHeld()) wakeLock.acquire();

            WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                if (multicastLock == null) {
                    multicastLock = wifi.createMulticastLock("AlaanMulticastLock");
                    multicastLock.setReferenceCounted(true);
                }
                if (!multicastLock.isHeld()) multicastLock.acquire();

                if (wifiLock == null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_LOW_LATENCY, "AlaanWifiLock");
                    } else {
                        wifiLock = wifi.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "AlaanWifiLock");
                    }
                }
                if (!wifiLock.isHeld()) wifiLock.acquire();
            }
        } catch (Exception e) {
            Log.e(TAG, "Error acquiring locks", e);
        }
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
            if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
            if (wifiLock != null && wifiLock.isHeld()) wifiLock.release();
        } catch (Exception e) {
            Log.e(TAG, "Error releasing locks", e);
        }
    }

    @Override
    public void onDestroy() {
        Log.d(TAG, "Service onDestroy");
        isUdpRunning = false;
        isFirebaseRunning = false;
        
        if (broadcastTimer != null) {
            broadcastTimer.cancel();
            broadcastTimer = null;
        }
        
        stopFirebaseListener();
        
        if (executorService != null) {
            executorService.shutdown();
        }
        
        if (scheduler != null) {
            scheduler.shutdown();
        }
        
        // Send one last presence packet indicating we are going offline
        new Thread(() -> {
            try {
                sendPresence(true);
                Thread.sleep(500);
            } catch (Exception e) {
                Log.e(TAG, "Error in onDestroy cleanup", e);
            } finally {
                if (socket != null) {
                    socket.close();
                    socket = null;
                }
            }
        }).start();
        
        releaseLocks();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                NotificationChannel serviceChannel = new NotificationChannel(
                        CHANNEL_ID,
                        "Offline Service Channel",
                        NotificationManager.IMPORTANCE_LOW
                );
                manager.createNotificationChannel(serviceChannel);
                
                NotificationChannel callChannel = new NotificationChannel(
                        CALL_CHANNEL_ID,
                        "Incoming Sessions",
                        NotificationManager.IMPORTANCE_HIGH
                );
                callChannel.setDescription("Notifications for incoming offline sessions");
                
                // Set sound for the channel
                Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                AudioAttributes audioAttributes = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                callChannel.setSound(ringtoneUri, audioAttributes);
                
                callChannel.enableVibration(true);
                callChannel.setVibrationPattern(new long[]{0, 1000, 500, 1000, 500, 1000});
                callChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                callChannel.setImportance(NotificationManager.IMPORTANCE_HIGH);
                
                manager.createNotificationChannel(callChannel);
            }
        }
    }
}
