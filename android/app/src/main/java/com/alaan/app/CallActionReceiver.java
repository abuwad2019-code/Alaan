package com.alaan.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

public class CallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (ForegroundService.ACTION_REJECT.equals(action)) {
            Log.d("CallActionReceiver", "Call rejected from notification");
            
            String callerIp = intent.getStringExtra("caller_ip");
            if (callerIp != null) {
                Intent rejectIntent = new Intent(context, ForegroundService.class);
                rejectIntent.setAction("REJECT_CALL");
                rejectIntent.putExtra("caller_ip", callerIp);
                context.startService(rejectIntent);
            }
            
            // Dismiss the notification
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(2002);
            }
        }
    }
}
