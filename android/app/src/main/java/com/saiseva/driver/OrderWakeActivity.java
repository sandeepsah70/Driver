package com.saiseva.driver;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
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

/**
 * Trampoline & shared alarm audio helper.
 * Immediately opens MainActivity so the Driver ALWAYS sees the real React incoming booking popup
 * (with Accept ₹, Fare Amount input, Send Offer, Reject, and full order details) — never a plain native dialog.
 */
public class OrderWakeActivity extends Activity {
    public static final String EXTRA_ORDER_ID = "order_id";
    public static final String EXTRA_PICKUP = "pickup";
    public static final String EXTRA_DROP = "drop";
    public static final String EXTRA_FARE = "fare";

    private static MediaPlayer activePlayer;
    private static Vibrator activeVibrator;
    private static final Handler autoStopHandler = new Handler(Looper.getMainLooper());
    private static final Runnable autoStopRunnable = OrderWakeActivity::stopActiveAlarm;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String orderId = getIntent() != null ? getIntent().getStringExtra(EXTRA_ORDER_ID) : "";
        Intent main = new Intent(this, MainActivity.class);
        main.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (orderId != null && !orderId.isEmpty()) {
            main.putExtra("openBooking", orderId);
        }
        startActivity(main);
        finish();
    }

    public static synchronized void startAlarmSound(Context ctx) {
        stopActiveAlarm();
        try {
            Uri soundUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.order_alert);
            activePlayer = new MediaPlayer();
            activePlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            try {
                activePlayer.setDataSource(ctx, soundUri);
            } catch (Exception e) {
                Uri fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (fallback == null) fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                activePlayer.reset();
                activePlayer.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                activePlayer.setDataSource(ctx, fallback);
            }
            activePlayer.setLooping(true);
            activePlayer.setVolume(1.0f, 1.0f);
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
        // Safety auto-stop after 2 minutes
        autoStopHandler.removeCallbacks(autoStopRunnable);
        autoStopHandler.postDelayed(autoStopRunnable, 120_000L);
    }

    public static synchronized void stopActiveAlarm() {
        autoStopHandler.removeCallbacks(autoStopRunnable);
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
}
