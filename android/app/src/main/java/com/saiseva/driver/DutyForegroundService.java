package com.saiseva.driver;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class DutyForegroundService extends Service implements LocationListener {
    private static final String TAG = "SaiSevaDutyService";
    public static final String ACTION_START = "com.saiseva.driver.ACTION_START_DUTY";
    public static final String ACTION_STOP = "com.saiseva.driver.ACTION_STOP_DUTY";
    public static final String EXTRA_DRIVER_ID = "driver_id";
    public static final String EXTRA_SUPABASE_URL = "supabase_url";
    public static final String EXTRA_SUPABASE_KEY = "supabase_key";

    private static final String DUTY_CHANNEL_ID = "sai_seva_duty_channel";
    private static final String ALERT_CHANNEL_ID = "sai_seva_urgent_order_channel_v2";
    private static final int DUTY_NOTIF_ID = 7001;
    private static final int ORDER_NOTIF_ID = 7002;
    private static final String PREFS_NAME = "sai_seva_duty_prefs";
    private static final String PREF_ALERTED_IDS = "alerted_order_ids_csv";
    private static final long POLL_INTERVAL_MS = 15000L;
    private static final long STALE_ORDER_MAX_AGE_MS = 10L * 60L * 1000L; // Ignore orders older than 10 min

    private PowerManager.WakeLock wakeLock;
    private LocationManager locationManager;
    private Handler handler;
    private ExecutorService executor;
    private boolean running = false;

    private String driverId = "";
    private String supabaseUrl = "";
    private String supabaseKey = "";
    private final Set<String> alertedOrderIds = new HashSet<>();

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            boolean onDuty = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("on_duty", false);
            if (!onDuty) {
                stopDutyInternal();
                stopSelf();
                return;
            }
            if (!supabaseUrl.isEmpty() && !supabaseKey.isEmpty()) {
                executor.execute(() -> checkPendingOrders());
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
                    if (!id.trim().isEmpty()) alertedOrderIds.add(id.trim());
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void persistAlertedId(String id) {
        alertedOrderIds.add(id);
        try {
            StringBuilder sb = new StringBuilder();
            int count = 0;
            for (String item : alertedOrderIds) {
                if (count++ >= 120) break;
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
            stopDutyInternal();
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            String dId = intent.getStringExtra(EXTRA_DRIVER_ID);
            String sUrl = intent.getStringExtra(EXTRA_SUPABASE_URL);
            String sKey = intent.getStringExtra(EXTRA_SUPABASE_KEY);
            if (dId != null && !dId.isEmpty()) driverId = dId;
            if (sUrl != null && !sUrl.isEmpty()) supabaseUrl = sUrl;
            if (sKey != null && !sKey.isEmpty()) supabaseKey = sKey;
            SharedPreferences.Editor ed = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit();
            ed.putString(EXTRA_DRIVER_ID, driverId);
            ed.putString(EXTRA_SUPABASE_URL, supabaseUrl);
            ed.putString(EXTRA_SUPABASE_KEY, supabaseKey);
            ed.putBoolean("on_duty", true);
            ed.putLong("duty_started_ts", System.currentTimeMillis());
            ed.apply();
        } else {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            if (!sp.getBoolean("on_duty", false)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            driverId = sp.getString(EXTRA_DRIVER_ID, "");
            supabaseUrl = sp.getString(EXTRA_SUPABASE_URL, "");
            supabaseKey = sp.getString(EXTRA_SUPABASE_KEY, "");
        }

        Notification notification = buildDutyNotification("Online • Customer + Hospital Alerts Active");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(DUTY_NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        } else {
            startForeground(DUTY_NOTIF_ID, notification);
        }

        if (!running) {
            running = true;
            acquireWakeLock();
            startLocationUpdates();
            handler.post(pollRunnable);
        }
        return START_STICKY;
    }

    private void createNotificationChannels() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel dutyChannel = new NotificationChannel(
                DUTY_CHANNEL_ID,
                "Driver On-Duty Status",
                NotificationManager.IMPORTANCE_LOW
        );
        dutyChannel.setDescription("Keeps GPS and incoming ambulance order alerts active while On Duty");
        nm.createNotificationChannel(dutyChannel);

        NotificationChannel alertChannel = new NotificationChannel(
                ALERT_CHANNEL_ID,
                "Urgent New Booking Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        alertChannel.setDescription("Loud alarm alerts for incoming Customer & Hospital ambulance orders");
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

    private Notification buildDutyNotification(String statusText) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, DutyForegroundService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
                this,
                1,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, DUTY_CHANNEL_ID)
                .setContentTitle("Sai Seva Driver • ON DUTY")
                .setContentText(statusText)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(true)
                .setContentIntent(contentPi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Go Off Duty", stopPi)
                .build();
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null && (wakeLock == null || !wakeLock.isHeld())) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SaiSevaDriver:DutyWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(12 * 60 * 60 * 1000L);
            }
        } catch (Exception e) {
            Log.w(TAG, "WakeLock failed", e);
        }
    }

    private void startLocationUpdates() {
        try {
            locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (locationManager == null) return;
            boolean hasFine = ActivityCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            boolean hasCoarse = ActivityCompat.checkSelfPermission(this, android.Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
            if (!hasFine && !hasCoarse) return;

            if (hasFine && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 10000L, 15f, this, Looper.getMainLooper());
            }
            if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 15000L, 25f, this, Looper.getMainLooper());
            }
        } catch (Exception e) {
            Log.w(TAG, "Location updates failed", e);
        }
    }

    @Override
    public void onLocationChanged(@NonNull Location loc) {
        try {
            SharedPreferences.Editor ed = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit();
            ed.putString("last_lat", String.valueOf(loc.getLatitude()));
            ed.putString("last_lng", String.valueOf(loc.getLongitude()));
            ed.putLong("last_gps_ts", System.currentTimeMillis());
            ed.apply();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onStatusChanged(String provider, int status, Bundle extras) {}

    private long parseUpdatedAtMs(String iso) {
        try {
            if (iso == null || iso.isEmpty()) return 0L;
            return Instant.parse(iso).toEpochMilli();
        } catch (Exception e) {
            return 0L;
        }
    }

    private void checkPendingOrders() {
        // Strict Duty OFF guard: never wake driver if Off Duty
        if (!running || !getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean("on_duty", false)) {
            return;
        }
        HttpURLConnection conn = null;
        try {
            String endpoint = supabaseUrl + "/rest/v1/customer_bookings"
                    + "?select=id,status,stage,category,pickup,drop_location,fare,driver_id,updated_at"
                    + "&order=updated_at.desc&limit=12";
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + supabaseKey);

            int code = conn.getResponseCode();
            if (code != 200) return;

            BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = br.readLine()) != null) sb.append(line);
            br.close();

            JSONArray arr = new JSONArray(sb.toString());
            // Strict Driver 1-booking lock check
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String dId = o.optString("driver_id", "");
                String st = o.optString("status", "");
                if (!driverId.isEmpty() && driverId.equals(dId)
                        && ("Accepted".equalsIgnoreCase(st) || "Ongoing".equalsIgnoreCase(st) || "Arrived".equalsIgnoreCase(st))) {
                    return;
                }
            }

            long now = System.currentTimeMillis();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", "");
                if (id.isEmpty() || alertedOrderIds.contains(id) || id.startsWith("BED-")) continue;
                // Only wake for genuinely fresh Customer (AMB-*) or Hospital (HAMB-*) orders
                long updatedMs = parseUpdatedAtMs(o.optString("updated_at", ""));
                if (updatedMs > 0L && (now - updatedMs) > STALE_ORDER_MAX_AGE_MS) {
                    persistAlertedId(id); // Remember stale order so it never rings later
                    continue;
                }
                String st = o.optString("status", "");
                String stg = o.optString("stage", "");
                if (!("Pending Fare Offer".equalsIgnoreCase(st)
                        || "Pending".equalsIgnoreCase(st)
                        || "Searching".equalsIgnoreCase(st)
                        || "searching".equalsIgnoreCase(stg))) {
                    continue;
                }
                persistAlertedId(id);
                String pickup = o.optString("pickup", "Pickup Location");
                if (pickup == null || pickup.trim().isEmpty()) pickup = "Pickup Location";
                String drop = o.optString("drop_location", "");
                if (drop == null || drop.trim().isEmpty()) drop = "See order details in app";
                String fare = String.valueOf(o.optInt("fare", 0));
                showWakeOrderNotification(this, id, pickup, drop, fare);
                break;
            }
        } catch (Exception e) {
            Log.w(TAG, "Order poll failed: " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static void showWakeOrderNotification(Context ctx, String orderId, String pickup, String drop, String fare) {
        boolean isHospital = orderId != null && orderId.startsWith("HAMB-");
        String safePickup = (pickup != null && !pickup.trim().isEmpty()) ? pickup.trim() : "Pickup Location";
        String safeDrop = (drop != null && !drop.trim().isEmpty()) ? drop.trim() : "See order details";
        String title = (isHospital ? "HOSPITAL ORDER • ₹" : "NEW AMBULANCE ORDER • ₹") + fare;

        Intent openMainIntent = new Intent(ctx, MainActivity.class);
        openMainIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        openMainIntent.putExtra("openBooking", orderId);

        PendingIntent fullScreenPi = PendingIntent.getActivity(
                ctx,
                orderId.hashCode(),
                openMainIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(ctx, ALERT_CHANNEL_ID)
                .setContentTitle(title)
                .setContentText(safePickup + " -> " + safeDrop)
                .setStyle(new NotificationCompat.BigTextStyle()
                        .bigText("FROM: " + safePickup + "\nTO: " + safeDrop + "\nTap to Accept / Send Offer"))
                .setSmallIcon(android.R.drawable.ic_dialog_alert)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setFullScreenIntent(fullScreenPi, true)
                .setContentIntent(fullScreenPi)
                .build();

        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(ORDER_NOTIF_ID, notif);
        }

        // Play loud looping custom booking sound (order_alert.mp3) even when app is completely closed
        OrderWakeActivity.startAlarmSound(ctx);
    }

    private void stopDutyInternal() {
        running = false;
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean("on_duty", false).apply();
        if (handler != null) handler.removeCallbacks(pollRunnable);
        if (locationManager != null) {
            try {
                locationManager.removeUpdates(this);
            } catch (Exception ignored) {
            }
        }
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
        stopDutyInternal();
        if (executor != null) executor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
