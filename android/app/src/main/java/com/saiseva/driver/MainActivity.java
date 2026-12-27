package com.saiseva.driver;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int REQ_RUNTIME_PERMS = 9101;
    private static final String PREFS_NAME = "sai_seva_duty_prefs";

    @SuppressLint("JavascriptInterface")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        // Apply clean safe-area insets for ALL phones + notify WebView when soft keyboard opens/closes (zero double-pan/squish!)
        View contentRoot = findViewById(android.R.id.content);
        if (contentRoot != null) {
            contentRoot.setBackgroundColor(Color.WHITE);
            ViewCompat.setOnApplyWindowInsetsListener(contentRoot, (v, windowInsets) -> {
                Insets sysBars = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                                | WindowInsetsCompat.Type.displayCutout()
                );
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                boolean imeVisible = windowInsets.isVisible(WindowInsetsCompat.Type.ime()) && imeInsets.bottom > sysBars.bottom;
                int bottomPad = Math.max(sysBars.bottom, imeInsets.bottom);
                v.setPadding(sysBars.left, sysBars.top, sysBars.right, bottomPad);
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv != null) {
                    final String js = "document.body && document.body.classList.toggle('kb-open'," + (imeVisible ? "true" : "false") + ");";
                    wv.post(() -> wv.evaluateJavascript(js, null));
                }
                return WindowInsetsCompat.CONSUMED;
            });
        }

        // Stop any background alarm sound immediately when user opens the app
        OrderWakeActivity.stopActiveAlarm();

        requestEssentialPermissions();

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setSupportZoom(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setTextZoom(100);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.addJavascriptInterface(new SaiSevaNativeBridge(), "SaiSevaNative");
            if ("com.saiseva.customer".equals(getPackageName())) {
                webView.post(() -> {
                    String current = webView.getUrl();
                    if (current == null || !current.contains("/customer/")) {
                        webView.loadUrl("https://localhost/customer/index.html");
                    }
                });
            } else if ("com.saiseva.hospital".equals(getPackageName())) {
                webView.post(() -> {
                    String current = webView.getUrl();
                    if (current == null || !current.contains("/hosptial/")) {
                        webView.loadUrl("https://localhost/customer/admin/hosptial/index.html");
                    }
                });
            }
        }

        // Route Android hardware / gesture Back button into the React Driver App back stack first
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                    return;
                }
                wv.evaluateJavascript(
                        "(function(){ return window.__saiSevaHandleNativeBack ? window.__saiSevaHandleNativeBack() : false; })()",
                        value -> {
                            if (!"true".equals(value)) {
                                if (wv.canGoBack()) {
                                    wv.goBack();
                                } else {
                                    moveTaskToBack(true);
                                }
                            }
                        }
                );
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        OrderWakeActivity.stopActiveAlarm();
    }

    @Override
    public void onResume() {
        super.onResume();
        OrderWakeActivity.stopActiveAlarm();
    }

    private void requestEssentialPermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_RUNTIME_PERMS);
        }
    }

    public class SaiSevaNativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public void startDutyService(String driverId, String supabaseUrl, String supabaseKey) {
            Intent svc = new Intent(MainActivity.this, DutyForegroundService.class);
            svc.setAction(DutyForegroundService.ACTION_START);
            svc.putExtra(DutyForegroundService.EXTRA_DRIVER_ID, driverId != null ? driverId : "");
            svc.putExtra(DutyForegroundService.EXTRA_SUPABASE_URL, supabaseUrl != null ? supabaseUrl : "");
            svc.putExtra(DutyForegroundService.EXTRA_SUPABASE_KEY, supabaseKey != null ? supabaseKey : "");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
        }

        @JavascriptInterface
        public void stopDutyService() {
            Intent svc = new Intent(MainActivity.this, DutyForegroundService.class);
            svc.setAction(DutyForegroundService.ACTION_STOP);
            startService(svc);
        }

        @JavascriptInterface
        public void startHospitalService(String hospitalId, String supabaseUrl, String supabaseKey) {
            Intent svc = new Intent(MainActivity.this, HospitalForegroundService.class);
            svc.setAction(HospitalForegroundService.ACTION_START);
            svc.putExtra(HospitalForegroundService.EXTRA_HOSPITAL_ID, hospitalId != null ? hospitalId : "");
            svc.putExtra(HospitalForegroundService.EXTRA_SUPABASE_URL, supabaseUrl != null ? supabaseUrl : "");
            svc.putExtra(HospitalForegroundService.EXTRA_SUPABASE_KEY, supabaseKey != null ? supabaseKey : "");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc);
            } else {
                startService(svc);
            }
        }

        @JavascriptInterface
        public void stopHospitalService() {
            Intent svc = new Intent(MainActivity.this, HospitalForegroundService.class);
            svc.setAction(HospitalForegroundService.ACTION_STOP);
            startService(svc);
        }

        @JavascriptInterface
        public void triggerOrderAlarm(String orderId, String pickup, String drop, String fare) {
            DutyForegroundService.showWakeOrderNotification(
                    MainActivity.this,
                    orderId != null ? orderId : "NEW",
                    pickup != null ? pickup : "Pickup",
                    drop != null ? drop : "Drop",
                    fare != null ? fare : "0"
            );
        }

        @JavascriptInterface
        public void stopOrderAlarm() {
            OrderWakeActivity.stopActiveAlarm();
        }

        @JavascriptInterface
        public String getLastNativeLocation() {
            SharedPreferences sp = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
            String lat = sp.getString("last_lat", "");
            String lng = sp.getString("last_lng", "");
            long ts = sp.getLong("last_gps_ts", 0L);
            if (lat.isEmpty() || lng.isEmpty()) return "";
            return "{\"lat\":" + lat + ",\"lng\":" + lng + ",\"ts\":" + ts + "}";
        }

        @JavascriptInterface
        public void requestBatteryOptimizationExemption() {
            try {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    i.setData(Uri.parse("package:" + getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                }
            } catch (Exception ignored) {
            }
        }
    }
}
