package id.solmar.sunsplit;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/** Full-screen shell round the game. Every file is read from inside the app, so it plays without a network. */
public class MainActivity extends Activity {
    /** Reserved by Google for in-app content; a fixed https origin keeps the saves in one place. */
    private static final String HOST = "appassets.androidplatform.net";
    /** Oldest WebView that knows the CSS and scripting the game uses. */
    private static final int OLDEST_WEBVIEW = 111;
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[][] t = {{"html", "text/html"}, {"js", "text/javascript"}, {"css", "text/css"}, {"wasm", "application/wasm"}, {"json", "application/json"},
            {"woff2", "font/woff2"}, {"png", "image/png"}, {"jpg", "image/jpeg"}, {"webp", "image/webp"}, {"svg", "image/svg+xml"}, {"mp3", "audio/mpeg"}, {"ogg", "audio/ogg"}, {"glb", "model/gltf-binary"}};
        for (String[] p : t) TYPES.put(p[0], p[1]);
    }

    private WebView web;
    private Voice voice;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, new OnBackInvokedCallback() { @Override public void onBackInvoked() { back(); } });
        }
        if (tooOld()) { askForUpdate(); return; }
        open();
    }

    private void open() {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(0x16, 0x14, 0x12));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.setOnLongClickListener(new View.OnLongClickListener() { @Override public boolean onLongClick(View v) { return true; } });
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setWebViewClient(new Client());
        // Only the game's own pages ever load here, see Client
        voice = new Voice(this, web);
        web.addJavascriptInterface(voice, "SolmarVoice");
        // Volume keys turn the game down, also in a silent moment
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl("https://" + HOST + "/index.html");
        hideBars();
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null;
            String path = u.getPath();
            if (HOST.equals(u.getHost()) && path != null) {
                if (path.equals("/")) path = "/index.html";
                String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
                try {
                    boolean text = type != null && (type.startsWith("text/") || type.endsWith("json"));
                    return new WebResourceResponse(type == null ? "application/octet-stream" : type, text ? "utf-8" : null, getAssets().open("www" + path));
                } catch (IOException missing) {
                    // Falls through to "not found"
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Android took the memory back: start again from the title screen, saves are intact
            hush();
            ((ViewGroup) view.getParent()).removeView(view);
            view.destroy();
            web = null;
            recreate();
            return true;
        }
    }

    /** Back closes the open window as Escape does; on the bare title screen it leaves the app. */
    private void back() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("(function(){var b=document.documentElement.dataset.back;"
            + "if(b==='leave')return b;"
            + "(document.activeElement&&document.activeElement.tagName==='INPUT')&&document.activeElement.blur();"
            + "document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));return b||'leave';})()",
            new ValueCallback<String>() { @Override public void onReceiveValue(String r) { if ("\"leave\"".equals(r)) moveTaskToBack(true); } });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() { back(); }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.hide(WindowInsets.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @Override
    protected void onPause() {
        // The page hears "hidden": it saves the campaign and stops the sound
        if (voice != null) voice.stop();
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        hush();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private void hush() { if (voice != null) voice.close(); voice = null; }

    private static boolean tooOld() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null) return false;
        try { return Integer.parseInt(p.versionName.split("\\.")[0]) < OLDEST_WEBVIEW; } catch (NumberFormatException e) { return false; }
    }

    private void askForUpdate() {
        new AlertDialog.Builder(this).setTitle("Solmar").setCancelable(false)
            .setMessage("Perbarui \"Android System WebView\" (atau Chrome) di Play Store, lalu buka Solmar lagi.\n\nPlease update Android System WebView (or Chrome), then open Solmar again.")
            .setPositiveButton("Play Store", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) {
                PackageInfo p = WebView.getCurrentWebViewPackage();
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + (p == null ? "com.google.android.webview" : p.packageName)))); } catch (RuntimeException e) { /* no store on this phone */ }
                finish();
            } }).setNegativeButton("Tutup / Close", new DialogInterface.OnClickListener() { @Override public void onClick(DialogInterface d, int w) { finish(); } }).show();
    }
}
