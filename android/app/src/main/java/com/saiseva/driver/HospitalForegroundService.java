package com.saiseva.driver;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Persistent background alert service for Sai Seva Hospital APK.
 * Plays loud looping order_alert.mp3 sound + high-priority notification whenever a Customer
 * books a Hospital Bed while the Hospital app is closed or in the background.
 */
public class HospitalForegroundService extends Service {
    private static final String TAG = "SaiSevaHospitalSvc";
    public static final String ACTION_START = "com.saiseva.hospital.ACTION_START";
    public static final String ACTION_STOP = "com.saiseva.hospital.ACTION_STOP";
    public static final String EXTRA_HOSPITAL_ID = "hospital_id";
    public static final String EXTRA_SUPABASE_URL = "supabase_url";
    public static final String EXTRA_SUPABASE_KEY = "supabase_key";

    private static final String DUTY_CHANNEL_ID = "sai_seva_hospital_status_channel";
    private static final String ALERT_CHANNEL_ID = "sai_seva_hospital_bed_alert_channel_v1";
    private static final int STATUS_NOTIF_ID = 8001;
    private static final int BED_ALERT_NOTIF_ID = 8002;
    private static final String PREFS_NAME = "sai_seva_hospital_prefs";
    private static final String PREF_ALERTED_IDS = "alerted_bed_ids_csv";
    private static final long POLL_INTERVAL_MS = 8000L;

    private PowerManager.WakeLock wakeLock;
    private Handler handler;
    private ExecutorService executor;
    private boolean running = false;

    private String hospitalId = "";
    private String supabaseUrl = "";
    private String supabaseKey = "";
    private final Set<String> alertedBedIds = new HashSet<>();

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            boolean active = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("svc_active", false);
            if (!active) {
                stopServiceInternal();
                stopSelf();
                return;
            }
            if (!supabaseUrl.isEmpty() && !supabaseKey.isEmpty() && !hospitalId.isEmpty()) {
                executor.execute(() -> checkPendingBedRequests());
            }
            handler.postDelayed(this, POLL_INTERVAL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        handler = new Handler(Looper.getMainLooper());
        executor = Executors.newSingleThreadExecutor();
        loadAlertedIds();
        createNotificationChannels();
    }

    private void loadAlertedIds() {
        try {
            String csv = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getString(PREF_ALERTED_IDS, "");
            if (csv != null && !csv.isEmpty()) {
                for (String id : csv.split(",")) {
                    if (!id.trim().isEmpty()) alertedBedIds.add(id.trim());
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void persistAlertedId(String id) {
        alertedBedIds.add(id);
        try {
            StringBuilder sb = new StringBuilder();
            int count = 0;
            for (String item : alertedBedIds) {
                if (count++ >= 150) break;
                if (sb.length() > 0) sb.append(",");
                sb.append(item);
            }
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                    .edit()
                    .putString(PREF_ALERTED_IDS, sb.toString())
                    .apply();
        } catch (Exception ignored) {
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START;
        if (ACTION_STOP.equals(action)) {
            stopServiceInternal();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            String hId = intent.getStringExtra(EXTRA_HOSPITAL_ID);
            String sUrl = intent.getStringExtra(EXTRA_SUPABASE_URL);
            String sKey = intent.getStringExtra(EXTRA_SUPABASE_KEY);
            if (hId != null && !hId.isEmpty()) hospitalId = hId;
            if (sUrl != null && !sUrl.isEmpty()) supabaseUrl = sUrl;
            if (sKey != null && !sKey.isEmpty()) supabaseKey = sKey;
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                    .putString(EXTRA_HOSPITAL_ID, hospitalId)
                    .putString(EXTRA_SUPABASE_URL, supabaseUrl)
                    .putString(EXTRA_SUPABASE_KEY, supabaseKey)
                    .putBoolean("svc_active", true)
                    .apply();
        } else {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            if (!sp.getBoolean("svc_active", false)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            hospitalId = sp.getString(EXTRA_HOSPITAL_ID, "");
            supabaseUrl = sp.getString(EXTRA_SUPABASE_URL, "");
            supabaseKey = sp.getString(EXTRA_SUPABASE_KEY, "");
        }

        Notification statusNotif = buildStatusNotification("Listening for Customer Bed Bookings");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(STATUS_NOTIF_ID, statusNotif, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(STATUS_NOTIF_ID, statusNotif);
        }

        if (!running) {
            running = true;
            acquireWakeLock();
            handler.post(pollRunnable);
        }
        return START_STICKY;
    }

    private void createNotificationChannels() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel statusChannel = new NotificationChannel(
                DUTY_CHANNEL_ID,
                "Hospital Alert Monitor",
                NotificationManager.IMPORTANCE_LOW
        );
        statusChannel.setDescription("Keeps incoming bed booking alerts active while signed in");
        nm.createNotificationChannel(statusChannel);

        NotificationChannel alertChannel = new NotificationChannel(
                ALERT_CHANNEL_ID,
                "Urgent Bed Booking Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        alertChannel.setDescription("Loud alarm alert for incoming Customer hospital bed reservations");
        alertChannel.enableVibration(true);
        alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        try {
            Uri soundUri = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.order_alert);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            alertChannel.setSound(soundUri, attrs);
        } catch (Exception ignored) {
        }
        nm.createNotificationChannel(alertChannel);
    }

    private Notification buildStatusNotification(String text) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, HospitalForegroundService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
                this,
                1,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, DUTY_CHANNEL_ID)
                .setContentTitle("Sai Seva Hospital • Alerts Active")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setOngoing(true)
                .setContentIntent(contentPi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Pause Alerts", stopPi)
                .build();
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && (wakeLock == null || !wakeLock.isHeld())) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SaiSevaHospital:AlertWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(12 * 60 * 60 * 1000L);
            }
        } catch (Exception e) {
            Log.w(TAG, "WakeLock failed", e);
        }
    }

    private void checkPendingBedRequests() {
        if (!running || !getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("svc_active", false)) {
            return;
        }
        HttpURLConnection conn = null;
        try {
            String endpoint = supabaseUrl + "/rest/v1/admin_settings?select=value&key=eq.hospital_bed_requests";
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);
            if (conn.getResponseCode() != 200) return;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();

            JSONArray rows = new JSONArray(sb.toString());
            if (rows.length() == 0) return;
            String rawVal = rows.getJSONObject(0).optString("value", "[]");
            JSONArray reqs = new JSONArray(rawVal);

            for (int i = 0; i < reqs.length(); i++) {
                JSONObject r = reqs.optJSONObject(i);
                if (r == null) continue;
                String id = r.optString("id", "");
                if (id.isEmpty() || alertedBedIds.contains(id)) continue;
                String st = r.optString("status", "");
                if (!"Waiting".equalsIgnoreCase(st)) {
                    persistAlertedId(id);
                    continue;
                }
                String targetId = r.optString("targetHospitalId", "");
                boolean isBroadcast = r.optBoolean("isBroadcastAll", false);
                boolean matchesMe = hospitalId.equals(targetId);
                if (!matchesMe && isBroadcast) {
                    JSONArray qIds = r.optJSONArray("queueIds");
                    if (qIds != null) {
                        for (int j = 0; j < qIds.length(); j++) {
                            if (hospitalId.equals(qIds.optString(j, ""))) {
                                matchesMe = true;
                                break;
                            }
                        }
                    }
                }
                if (!matchesMe) continue;

                // Ignore stale bed requests older than 15 minutes
                long createdAt = r.optLong("createdAt", 0L);
                if (createdAt > 0L && (System.currentTimeMillis() - createdAt) > 15L * 60L * 1000L) {
                    persistAlertedId(id);
                    continue;
                }

                persistAlertedId(id);
                String custName = r.optString("customerName", "Patient");
                String bedType = r.optString("bedType", "Hospital Bed");
                showBedAlertNotification(this, id, custName, bedType);
                break;
            }
        } catch (Exception e) {
            Log.w(TAG, "Bed poll failed: " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static void showBedAlertNotification(Context ctx, String reqId, String patientName, String bedType) {
        Intent openMainIntent = new Intent(ctx, MainActivity.class);
        openMainIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openMainIntent.putExtra("openBedRequest", reqId);

        PendingIntent fullScreenPi = PendingIntent.getActivity(
                ctx,
                reqId.hashCode(),
                openMainIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(ctx, ALERT_CHANNEL_ID)
                .setContentTitle("NEW BED BOOKING REQUEST • " + bedType)
                .setContentText("Patient: " + patientName + " (" + reqId + ")")
                .setStyle(new NotificationCompat.BigTextStyle()
                        .bigText("Patient: " + patientName + "\nBed: " + bedType + "\nID: " + reqId + "\nTap to Accept / Reject"))
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setFullScreenIntent(fullScreenPi, true)
                .setContentIntent(fullScreenPi)
                .build();

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(BED_ALERT_NOTIF_ID, notif);
        }

        // Play loud looping custom alert sound even when app is closed
        OrderWakeActivity.startAlarmSound(ctx);
    }

    private void stopServiceInternal() {
        running = false;
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean("svc_active", false).apply();
        if (handler != null) handler.removeCallbacks(pollRunnable);
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
            }
        }
        OrderWakeActivity.stopActiveAlarm();
    }

    @Override
    public void onDestroy() {
        stopServiceInternal();
        if (executor != null) executor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
