package id.solmar.sunsplit;

import android.content.Context;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;
import java.util.Set;

/**
 * The phone's own speech for the characters. A WebView has no speechSynthesis, so the page speaks through here and hears
 * back "start", "word" (with the letter reached), "done" or "fail". Nothing leaves the phone: only installed voices are offered.
 */
final class Voice extends UtteranceProgressListener implements TextToSpeech.OnInitListener {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final TextToSpeech tts;
    private final WebView web;
    private volatile boolean ready;
    private volatile String known = "";

    Voice(Context c, WebView web) {
        this.web = web;
        tts = new TextToSpeech(c.getApplicationContext(), this);
    }

    @Override
    public void onInit(int status) {
        if (status != TextToSpeech.SUCCESS) return;
        tts.setOnUtteranceProgressListener(this);
        ready = true;
    }

    /** The installed voices as JSON, empty while the engine is still waking up. */
    @JavascriptInterface
    public String voices() {
        if (!ready) return "";
        if (!known.isEmpty()) return known;
        JSONArray out = new JSONArray();
        try {
            Set<android.speech.tts.Voice> all = tts.getVoices();
            if (all != null) for (android.speech.tts.Voice v : all) {
                if (v.isNetworkConnectionRequired() || v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                String lang = v.getLocale().getLanguage();
                // Old engines write Indonesian the old way
                if (lang.equals("in") || lang.equals("ind")) lang = "id";
                if (lang.equals("eng")) lang = "en";
                if (!lang.equals("id") && !lang.equals("en")) continue;
                out.put(new JSONObject().put("name", v.getName()).put("lang", lang + "-" + v.getLocale().getCountry()).put("quality", v.getQuality()));
            }
            // Engines that list no voices may still speak the language
            if (out.length() == 0) for (String l : new String[] {"id", "en"})
                if (tts.isLanguageAvailable(new Locale(l)) >= TextToSpeech.LANG_AVAILABLE) out.put(new JSONObject().put("name", "").put("lang", l).put("quality", 0));
        } catch (JSONException | RuntimeException e) {
            return "[]";
        }
        known = out.toString();
        return known;
    }

    @JavascriptInterface
    public boolean speak(String id, String text, String name, String lang, float pitch, float rate, float volume) {
        if (!ready) return false;
        try {
            boolean set = false;
            if (!name.isEmpty()) for (android.speech.tts.Voice v : tts.getVoices()) if (v.getName().equals(name)) { set = tts.setVoice(v) == TextToSpeech.SUCCESS; break; }
            if (!set && tts.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) return false;
            tts.setPitch(pitch);
            tts.setSpeechRate(rate);
            Bundle b = new Bundle();
            b.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume);
            return tts.speak(text, TextToSpeech.QUEUE_FLUSH, b, id) == TextToSpeech.SUCCESS;
        } catch (RuntimeException e) {
            return false;
        }
    }

    @JavascriptInterface
    public void stop() { if (ready) tts.stop(); }

    void close() { ready = false; tts.stop(); tts.shutdown(); }

    private void tell(final String what, final String id, final int at) {
        main.post(new Runnable() { @Override public void run() {
            web.evaluateJavascript("window.__solmarVoice&&window.__solmarVoice('" + what + "'," + JSONObject.quote(id) + "," + at + ")", null);
        } });
    }

    @Override public void onStart(String id) { tell("start", id, 0); }
    @Override public void onDone(String id) { tell("done", id, 0); }
    @Override @Deprecated public void onError(String id) { tell("fail", id, 0); }
    @Override public void onError(String id, int code) { tell("fail", id, code); }
    @Override public void onRangeStart(String id, int start, int end, int frame) { tell("word", id, start); }
}
