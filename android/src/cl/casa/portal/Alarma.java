package cl.casa.portal;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/** Hace sonar la alarma hasta que la paren, o por tres minutos. */
public class Alarma extends Service {
    private final Handler reloj = new Handler(Looper.getMainLooper());
    private final Runnable parar = new Runnable() {
        public void run() { stopSelf(); }
    };
    private MediaPlayer sonido;

    static Intent cocina(Context c) {
        return new Intent(c, Principal.class).putExtra("pagina", "cocina.html").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    }

    @Override
    public int onStartCommand(Intent i, int marcas, int id) {
        String nombre = i == null ? null : i.getStringExtra("nombre");
        PendingIntent ver = PendingIntent.getActivity(this, 0, cocina(this), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder n;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel("cocina", "Temporizadores de cocina", NotificationManager.IMPORTANCE_HIGH);
            canal.setSound(null, null); // el sonido lo pone este servicio
            getSystemService(NotificationManager.class).createNotificationChannel(canal);
            n = new Notification.Builder(this, "cocina");
        } else {
            n = new Notification.Builder(this).setPriority(Notification.PRIORITY_MAX);
        }
        startForeground(1, n.setSmallIcon(R.drawable.campana).setContentTitle("¡Listo!").setContentText(nombre)
                .setCategory(Notification.CATEGORY_ALARM).setContentIntent(ver).setFullScreenIntent(ver, true).build());
        try { startActivity(cocina(this)); } catch (RuntimeException e) { /* queda el aviso con sonido */ }
        sonar();
        reloj.removeCallbacks(parar);
        reloj.postDelayed(parar, 180000);
        return START_NOT_STICKY;
    }

    private void sonar() {
        if (sonido != null) return;
        try {
            sonido = new MediaPlayer();
            sonido.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            sonido.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            AssetFileDescriptor a = getResources().openRawResourceFd(R.raw.alarma);
            sonido.setDataSource(a.getFileDescriptor(), a.getStartOffset(), a.getLength());
            a.close();
            sonido.setLooping(true);
            sonido.prepare();
            sonido.start();
        } catch (java.io.IOException e) {
            stopSelf();
        }
    }

    @Override
    public void onDestroy() {
        reloj.removeCallbacks(parar);
        if (sonido != null) sonido.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
