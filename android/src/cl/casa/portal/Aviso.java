package cl.casa.portal;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** Recibe el fin de un temporizador y hace sonar la alarma. */
public class Aviso extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Intent s = new Intent(c, Alarma.class).putExtra("nombre", i.getStringExtra("nombre"));
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s);
        else c.startService(s);
    }
}
