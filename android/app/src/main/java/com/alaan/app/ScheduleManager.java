package com.alaan.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

public class ScheduleManager {
    private static final String TAG = "ScheduleManager";

    public static void scheduleNextEvent(Context context) {
        SharedPreferences prefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String scheduleJsonStr = prefs.getString("pagerSchedule", null);
        
        if (scheduleJsonStr == null || scheduleJsonStr.isEmpty()) {
            Log.d(TAG, "No schedule found. Canceling alarms.");
            cancelAlarms(context);
            return;
        }

        try {
            JSONObject schedule = new JSONObject(scheduleJsonStr);
            boolean isEnabled = schedule.optBoolean("enabled", false);
            
            if (!isEnabled) {
                Log.d(TAG, "Schedule is disabled. Canceling alarms.");
                cancelAlarms(context);
                return;
            }

            JSONObject days = schedule.optJSONObject("days");
            if (days == null) return;

            Calendar now = Calendar.getInstance();
            long currentTimeMillis = now.getTimeInMillis();
            
            long nextEventTime = Long.MAX_VALUE;
            String nextEventType = null; // "START" or "STOP"
            boolean currentlyInSlot = false;

            // Look ahead up to 7 days to find the next event
            for (int dayOffset = 0; dayOffset <= 7; dayOffset++) {
                Calendar targetDay = (Calendar) now.clone();
                targetDay.add(Calendar.DAY_OF_YEAR, dayOffset);
                
                // JS days: 0=Sunday, 1=Monday... 6=Saturday
                // Java Calendar: 1=Sunday, 2=Monday... 7=Saturday
                int jsDay = targetDay.get(Calendar.DAY_OF_WEEK) - 1;
                
                JSONArray timeSlots = days.optJSONArray(String.valueOf(jsDay));
                if (timeSlots == null || timeSlots.length() == 0) continue;

                for (int i = 0; i < timeSlots.length(); i++) {
                    JSONObject slot = timeSlots.getJSONObject(i);
                    String startStr = slot.optString("start");
                    String endStr = slot.optString("end");
                    
                    if (startStr.isEmpty() || endStr.isEmpty()) continue;

                    // Parse start time
                    String[] startParts = startStr.split(":");
                    Calendar startTime = (Calendar) targetDay.clone();
                    startTime.set(Calendar.HOUR_OF_DAY, Integer.parseInt(startParts[0]));
                    startTime.set(Calendar.MINUTE, Integer.parseInt(startParts[1]));
                    startTime.set(Calendar.SECOND, 0);
                    startTime.set(Calendar.MILLISECOND, 0);

                    // Parse end time
                    String[] endParts = endStr.split(":");
                    Calendar endTime = (Calendar) targetDay.clone();
                    endTime.set(Calendar.HOUR_OF_DAY, Integer.parseInt(endParts[0]));
                    endTime.set(Calendar.MINUTE, Integer.parseInt(endParts[1]));
                    endTime.set(Calendar.SECOND, 0);
                    endTime.set(Calendar.MILLISECOND, 0);

                    // If end time is before start time, it means it crosses midnight into the next day
                    if (endTime.before(startTime)) {
                        endTime.add(Calendar.DAY_OF_YEAR, 1);
                    }

                    // Check if we are CURRENTLY in this slot
                    if (startTime.getTimeInMillis() <= currentTimeMillis && endTime.getTimeInMillis() > currentTimeMillis) {
                        currentlyInSlot = true;
                    }

                    // Check if start time is in the future and is the soonest
                    if (startTime.getTimeInMillis() > currentTimeMillis && startTime.getTimeInMillis() < nextEventTime) {
                        nextEventTime = startTime.getTimeInMillis();
                        nextEventType = "START";
                    }

                    // Check if end time is in the future and is the soonest
                    if (endTime.getTimeInMillis() > currentTimeMillis && endTime.getTimeInMillis() < nextEventTime) {
                        nextEventTime = endTime.getTimeInMillis();
                        nextEventType = "STOP";
                    }
                }
            }

            if (currentlyInSlot) {
                // If we are currently in a slot, handle start if appropriate
                String currentMode = prefs.getString("pagerMode", "OFF");
                if ("OFF".equals(currentMode)) {
                    Log.d(TAG, "Currently in a scheduled slot but mode is OFF. Triggering START.");
                    Intent startIntent = new Intent(context, ScheduleReceiver.class);
                    startIntent.setAction("com.alaan.app.SCHEDULE_START");
                    context.sendBroadcast(startIntent);
                }
            }

            if (nextEventTime != Long.MAX_VALUE && nextEventType != null) {
                Log.d(TAG, "Next scheduled event: " + nextEventType + " at " + nextEventTime);
                setAlarm(context, nextEventTime, nextEventType);
            } else {
                Log.d(TAG, "No future events found in schedule.");
                cancelAlarms(context);
            }

        } catch (Exception e) {
            Log.e(TAG, "Error parsing schedule", e);
        }
    }

    private static void setAlarm(Context context, long timeInMillis, String type) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        Intent intent = new Intent(context, ScheduleReceiver.class);
        intent.setAction("START".equals(type) ? "com.alaan.app.SCHEDULE_START" : "com.alaan.app.SCHEDULE_STOP");
        
        PendingIntent pendingIntent = PendingIntent.getBroadcast(
                context, 
                0, 
                intent, 
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        // Cancel any existing alarm first
        alarmManager.cancel(pendingIntent);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                if (alarmManager.canScheduleExactAlarms()) {
                    alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent);
                } else {
                    // Fallback if permission is denied
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent);
                }
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent);
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent);
            }
        } catch (SecurityException e) {
            Log.e(TAG, "Permission denied for exact alarm", e);
            // Fallback to inexact alarm
            alarmManager.set(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent);
        }
    }

    private static void cancelAlarms(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        Intent startIntent = new Intent(context, ScheduleReceiver.class);
        startIntent.setAction("com.alaan.app.SCHEDULE_START");
        PendingIntent startPending = PendingIntent.getBroadcast(context, 0, startIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarmManager.cancel(startPending);

        Intent stopIntent = new Intent(context, ScheduleReceiver.class);
        stopIntent.setAction("com.alaan.app.SCHEDULE_STOP");
        PendingIntent stopPending = PendingIntent.getBroadcast(context, 0, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarmManager.cancel(stopPending);
    }
}
