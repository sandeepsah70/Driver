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
    private static final String ALERT_CHANNEL_ID = "sai_seva_urgent_order_channel";
    private static final int DUTY_NOTIF_ID = 7001;
    private static final int ORDER_NOTIF_ID = 7002;
    private static final String PREFS_NAME = "sai_seva_duty_prefs";
    private static final long POLL_INTERVAL_MS = 8000L;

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
        createNotificationChannels();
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
            ed.apply();
        } else {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            driverId = sp.getString(EXTRA_DRIVER_ID, "");
            supabaseUrl = sp.getString(EXTRA_SUPABASE_URL, "");
            supabaseKey = sp.getString(EXTRA_SUPABASE_KEY, "");
        }

        Notification notification = buildDutyNotification("Online • Live GPS & Order Alerts Active");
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
        alertChannel.setDescription("High-priority wake alerts for incoming ambulance orders");
        alertChannel.enableVibration(true);
        alertChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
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
                wakeLock.acquire(12 * 60 * 60 * 1000L); // up to 12h shift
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

    private void checkPendingOrders() {
        HttpURLConnection conn = null;
        try {
            String endpoint = supabaseUrl + "/rest/v1/customer_bookings"
                    + "?select=id,status,stage,category,pickup,drop_location,fare,driver_id,updated_at"
                    + "&order=updated_at.desc&limit=10";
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
            // Check if this driver is already locked on an active booking
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String dId = o.optString("driver_id", "");
                String st = o.optString("status", "");
                if (!driverId.isEmpty() && driverId.equals(dId)
                        && ("Accepted".equalsIgnoreCase(st) || "Ongoing".equalsIgnoreCase(st) || "Arrived".equalsIgnoreCase(st))) {
                    return; // Driver strictly locked on 1 active booking
                }
            }

            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String id = o.optString("id", "");
                if (id.isEmpty() || alertedOrderIds.contains(id) || id.startsWith("BED-")) continue;
                String st = o.optString("status", "");
                String stg = o.optString("stage", "");
                if (!("Pending Fare Offer".equalsIgnoreCase(st)
                        || "Pending".equalsIgnoreCase(st)
                        || "Searching".equalsIgnoreCase(st)
                        || "searching".equalsIgnoreCase(stg))) {
                    continue;
                }
                alertedOrderIds.add(id);
                if (alertedOrderIds.size() > 150) {
                    alertedOrderIds.clear();
                    alertedOrderIds.add(id);
                }
                String pickup = o.optString("pickup", "Pickup Location");
                String drop = o.optString("drop_location", "Destination");
                String fare = String.valueOf(o.optInt("fare", 0));
                showWakeOrderNotification(this, id, pickup, drop, fare);
                break; // Alert one order at a time
            }
        } catch (Exception e) {
            Log.w(TAG, "Order poll failed: " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    public static void showWakeOrderNotification(Context ctx, String orderId, String pickup, String drop, String fare) {
        Intent wakeIntent = new Intent(ctx, OrderWakeActivity.class);
        wakeIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        wakeIntent.putExtra(OrderWakeActivity.EXTRA_ORDER_ID, orderId);
        wakeIntent.putExtra(OrderWakeActivity.EXTRA_PICKUP, pickup);
        wakeIntent.putExtra(OrderWakeActivity.EXTRA_DROP, drop);
        wakeIntent.putExtra(OrderWakeActivity.EXTRA_FARE, fare);

        PendingIntent fullScreenPi = PendingIntent.getActivity(
                ctx,
                orderId.hashCode(),
                wakeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notif = new NotificationCompat.Builder(ctx, ALERT_CHANNEL_ID)
                .setContentTitle("NEW AMBULANCE ORDER • ₹" + fare)
                .setContentText(pickup + " → " + drop)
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

        try {
            ctx.startActivity(wakeIntent);
        } catch (Exception ignored) {
            // Android 14+ may rely on fullScreenIntent when backgrounded
        }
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
