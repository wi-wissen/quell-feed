package de.quellfeed;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Tells Android that this app is reading aloud. It plays nothing itself, the player lives in
 * the WebView; but as long as this service runs, Android neither freezes the app nor lets the
 * processor sleep while the next paragraph is still being fetched.
 *
 * Its notification is the media card of {@link MediaControlPlugin}.
 */
public class ReadAloudService extends Service {

    private static final int NOTIFICATION_ID = 41;
    /** Should a stop ever get lost, the processor may sleep again after this. */
    private static final long AWAKE_AT_MOST_MS = 3 * 60 * 60 * 1000L;

    private static ReadAloudService running;
    private static Notification notification;
    private static boolean playing;

    private PowerManager.WakeLock wakeLock;

    /** Starts the service, or gives a running one the new card. On the main thread only. */
    static void show(Context context, Notification card, boolean isPlaying) {
        notification = card;
        playing = isPlaying;
        if (running != null) {
            running.apply();
            return;
        }
        try {
            ContextCompat.startForegroundService(context, new Intent(context, ReadAloudService.class));
        } catch (IllegalStateException ignored) {
            // The app is in the background already, where nothing may start. Reading goes on as
            // long as Android lets it.
        }
    }

    static void hide(Context context) {
        notification = null;
        context.stopService(new Intent(context, ReadAloudService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        running = this;
        if (notification == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        apply();
        return START_NOT_STICKY;
    }

    private void apply() {
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        if (playing) {
            if (wakeLock == null) {
                PowerManager power = getSystemService(PowerManager.class);
                wakeLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "quellfeed:read-aloud");
                wakeLock.setReferenceCounted(false);
            }
            wakeLock.acquire(AWAKE_AT_MOST_MS);
        } else {
            letSleep();
        }
    }

    private void letSleep() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Swiped away: the player is gone, so there is nothing left to control.
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = null;
        letSleep();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
