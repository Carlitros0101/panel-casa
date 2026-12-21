package cl.casa.portal;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Muestra las páginas de la casa a pantalla completa. Las mejoras de las páginas llegan solas. */
public class Principal extends Activity {
    static final String SERVIDOR = "carlitros0101.github.io", CARPETA = "/panel-casa/";
    private WebView web;
    private String actual = "tactil.html";

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 20, 48));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Navegacion());
        web.addJavascriptInterface(new Puente(), "CasaApp");
        setContentView(web);
        abrir(pagina(getIntent()));
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.hasExtra("pagina") && !pagina(i).equals(actual)) abrir(pagina(i));
    }

    private static String pagina(Intent i) {
        return "cocina.html".equals(i.getStringExtra("pagina")) ? "cocina.html" : "tactil.html";
    }

    private void abrir(String p) {
        actual = p;
        ConnectivityManager c = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkInfo n = c.getActiveNetworkInfo();
        // Sin internet usa la última copia guardada, para que la cocina siga funcionando.
        web.getSettings().setCacheMode(n != null && n.isConnected() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        web.loadUrl("https://" + SERVIDOR + CARPETA + p);
    }

    private static boolean propia(Uri u) {
        return "https".equals(u.getScheme()) && SERVIDOR.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(CARPETA);
    }

    private class Navegacion extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !propia(r.getUrl()); // no sale nunca de las páginas de la casa
        }

        @Override
        public void onPageStarted(WebView v, String url, android.graphics.Bitmap icono) {
            Uri u = Uri.parse(url);
            if (propia(u) && u.getLastPathSegment() != null) actual = u.getLastPathSegment();
            mantenerEncendida(false);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (!r.isForMainFrame()) return;
            v.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='background:#0b1430;color:#fff;font:24px sans-serif;text-align:center;padding-top:25vh'>"
                    + "<p>Sin conexión a internet.</p><button style='font:inherit;padding:16px 32px;border:0;border-radius:14px;background:#ffd98a' onclick='CasaApp.reintentar()'>Reintentar</button>",
                    "text/html; charset=utf-8", "utf-8", null);
        }
    }

    private void mantenerEncendida(boolean si) {
        if (si) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private PendingIntent aviso(int id, String nombre) {
        return PendingIntent.getBroadcast(this, id, new Intent(this, Aviso.class).putExtra("nombre", nombre),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Lo que las páginas pueden pedirle a Android. */
    private class Puente {
        @JavascriptInterface
        public void programar(int id, String fin, String nombre) {
            PendingIntent ver = PendingIntent.getActivity(Principal.this, 0, Alarma.cocina(Principal.this), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            ((AlarmManager) getSystemService(ALARM_SERVICE)).setAlarmClock(new AlarmManager.AlarmClockInfo(Long.parseLong(fin), ver), aviso(id, nombre));
        }

        @JavascriptInterface
        public void cancelar(int id) {
            ((AlarmManager) getSystemService(ALARM_SERVICE)).cancel(aviso(id, ""));
        }

        @JavascriptInterface
        public void callar() {
            stopService(new Intent(Principal.this, Alarma.class));
        }

        @JavascriptInterface
        public void mantener(final boolean si) {
            runOnUiThread(new Runnable() {
                public void run() { mantenerEncendida(si); }
            });
        }

        @JavascriptInterface
        public void reintentar() {
            runOnUiThread(new Runnable() {
                public void run() { abrir(actual); }
            });
        }
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); }

    @Override
    protected void onPause() { web.onPause(); super.onPause(); }

    @Override
    protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
