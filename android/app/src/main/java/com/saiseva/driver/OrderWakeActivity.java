package com.saiseva.driver;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

public class OrderWakeActivity extends Activity {
    public static final String EXTRA_ORDER_ID = "order_id";
    public static final String EXTRA_PICKUP = "pickup";
    public static final String EXTRA_DROP = "drop";
    public static final String EXTRA_FARE = "fare";

    private static MediaPlayer activePlayer;
    private static Vibrator activeVibrator;
    private final Handler autoStopHandler = new Handler(Looper.getMainLooper());
    private int remainingSec = 120;
    private TextView timerView;

    private final Runnable countdownRunnable = new Runnable() {
        @Override
        public void run() {
            remainingSec = Math.max(0, remainingSec - 1);
            if (timerView != null) {
                int mm = remainingSec / 60;
                int ss = remainingSec % 60;
                timerView.setText(String.format("Auto-close in %02d:%02d", mm, ss));
            }
            if (remainingSec <= 0) {
                stopActiveAlarm();
                finish();
                return;
            }
            autoStopHandler.postDelayed(this, 1000L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        String orderId = getIntent().getStringExtra(EXTRA_ORDER_ID);
        String pickup = getIntent().getStringExtra(EXTRA_PICKUP);
        String drop = getIntent().getStringExtra(EXTRA_DROP);
        String fare = getIntent().getStringExtra(EXTRA_FARE);
        if (orderId == null) orderId = "NEW ORDER";
        if (pickup == null) pickup = "Pickup Location";
        if (drop == null) drop = "Destination Location";
        if (fare == null) fare = "0";

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0F172A"));
        int pad = dp(24);
        root.setPadding(pad, pad, pad, pad);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.WHITE);
        cardBg.setCornerRadius(dp(24));
        card.setBackground(cardBg);
        card.setPadding(dp(20), dp(24), dp(20), dp(20));

        boolean isHospitalOrder = orderId.startsWith("HAMB-");
        TextView badge = new TextView(this);
        badge.setText(isHospitalOrder ? "HOSPITAL AMBULANCE ORDER" : "CUSTOMER AMBULANCE ORDER");
        badge.setTextColor(Color.WHITE);
        badge.setTextSize(12);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(Color.parseColor(isHospitalOrder ? "#1D4ED8" : "#DC2626"));
        badgeBg.setCornerRadius(dp(99));
        badge.setBackground(badgeBg);
        badge.setPadding(dp(12), dp(6), dp(12), dp(6));
        card.addView(badge);

        timerView = new TextView(this);
        timerView.setText("Auto-close in 02:00");
        timerView.setTextColor(Color.parseColor("#334155"));
        timerView.setTextSize(14);
        timerView.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        timerView.setGravity(Gravity.CENTER);
        timerView.setPadding(0, dp(12), 0, dp(4));
        card.addView(timerView);

        TextView fareTv = new TextView(this);
        fareTv.setText("₹" + fare + "  •  " + orderId);
        fareTv.setTextColor(Color.parseColor("#15803D"));
        fareTv.setTextSize(26);
        fareTv.setTypeface(Typeface.DEFAULT_BOLD);
        fareTv.setGravity(Gravity.CENTER);
        fareTv.setPadding(0, dp(6), 0, dp(12));
        card.addView(fareTv);

        TextView pickupTv = new TextView(this);
        pickupTv.setText("FROM: " + pickup);
        pickupTv.setTextColor(Color.parseColor("#0F172A"));
        pickupTv.setTextSize(14);
        pickupTv.setTypeface(Typeface.DEFAULT_BOLD);
        pickupTv.setPadding(0, dp(4), 0, dp(8));
        card.addView(pickupTv);

        TextView dropTv = new TextView(this);
        dropTv.setText("TO: " + drop);
        dropTv.setTextColor(Color.parseColor("#991B1B"));
        dropTv.setTextSize(14);
        dropTv.setTypeface(Typeface.DEFAULT_BOLD);
        dropTv.setPadding(0, 0, 0, dp(20));
        card.addView(dropTv);

        final String finalOrderId = orderId;
        Button openBtn = new Button(this);
        openBtn.setText("ACCEPT / OPEN ORDER");
        openBtn.setTextColor(Color.WHITE);
        openBtn.setTextSize(15);
        openBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable openBg = new GradientDrawable();
        openBg.setColor(Color.parseColor("#16A34A"));
        openBg.setCornerRadius(dp(14));
        openBtn.setBackground(openBg);
        openBtn.setPadding(0, dp(14), 0, dp(14));
        openBtn.setOnClickListener(v -> {
            stopActiveAlarm();
            Intent main = new Intent(this, MainActivity.class);
            main.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            main.putExtra("openBooking", finalOrderId);
            startActivity(main);
            finish();
        });
        card.addView(openBtn);

        TextView spacer = new TextView(this);
        spacer.setHeight(dp(10));
        card.addView(spacer);

        Button dismissBtn = new Button(this);
        dismissBtn.setText("DISMISS ALARM");
        dismissBtn.setTextColor(Color.parseColor("#DC2626"));
        dismissBtn.setTextSize(14);
        dismissBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable disBg = new GradientDrawable();
        disBg.setColor(Color.parseColor("#FEF2F2"));
        disBg.setStroke(dp(2), Color.parseColor("#FCA5A5"));
        disBg.setCornerRadius(dp(14));
        dismissBtn.setBackground(disBg);
        dismissBtn.setPadding(0, dp(12), 0, dp(12));
        dismissBtn.setOnClickListener(v -> {
            stopActiveAlarm();
            finish();
        });
        card.addView(dismissBtn);

        root.addView(card, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        ));
        setContentView(root);

        startAlarmSound(this);
        autoStopHandler.postDelayed(countdownRunnable, 1000L);
    }

    private int dp(int val) {
        return Math.round(val * getResources().getDisplayMetrics().density);
    }

    public static synchronized void startAlarmSound(Context ctx) {
        stopActiveAlarm();
        try {
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmUri == null) alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            activePlayer = new MediaPlayer();
            activePlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            activePlayer.setDataSource(ctx, alarmUri);
            activePlayer.setLooping(true);
            activePlayer.prepare();
            activePlayer.start();
        } catch (Exception ignored) {
        }
        try {
            activeVibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (activeVibrator != null) {
                long[] pattern = new long[]{0, 600, 400, 600, 400};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    activeVibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    activeVibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {
        }
    }

    public static synchronized void stopActiveAlarm() {
        try {
            if (activePlayer != null) {
                if (activePlayer.isPlaying()) activePlayer.stop();
                activePlayer.release();
            }
        } catch (Exception ignored) {
        } finally {
            activePlayer = null;
        }
        try {
            if (activeVibrator != null) activeVibrator.cancel();
        } catch (Exception ignored) {
        } finally {
            activeVibrator = null;
        }
    }

    @Override
    protected void onDestroy() {
        autoStopHandler.removeCallbacks(countdownRunnable);
        stopActiveAlarm();
        super.onDestroy();
    }
}
