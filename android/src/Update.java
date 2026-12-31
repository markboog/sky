package org.markboog.sky;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.*;
import java.net.*;
import java.security.MessageDigest;
import org.json.*;

/**
 * Over-the-air web updates: checks the hosted version.json, downloads the
 * listed web files, verifies size + SHA-256 for each, then swaps them in
 * atomically. Any failure leaves the last good copy (or the bundled assets)
 * untouched, so the app always works offline. Native (APK) changes cannot
 * install silently on Android; those only prompt with a download link.
 */
public class Update {
    static final String BASE = "https://markboog.github.io/sky/";
    private static final long CHECK_EVERY_MS = 15 * 60 * 1000L;
    private static final long MAX_TOTAL_BYTES = 12L * 1024 * 1024;

    public static class Result {
        boolean webUpdated; int currentBuild, remoteBuild, nativeCode;
        String error = "", nativeName = "", apkUrl = "";
    }
    public interface Done { void result(Result r); }

    /** Toast + cache-busting reload, kept here so Main stays cohesive. */
    static void report(android.app.Activity a, android.webkit.WebView page, boolean manual, Result r) {
        boolean failed = r.error != null && !r.error.isEmpty();
        if (r.webUpdated) { reload(page, r.remoteBuild); toast(a, "Sky updated to web build " + r.remoteBuild); return; }
        if (failed) { toast(a, "Sky update check failed: " + r.error + " (web build " + r.currentBuild + ")"); return; }
        if (!manual) return;
        reload(page, r.currentBuild); // repair a stuck cache even when current
        toast(a, "Sky is up to date (web build " + r.currentBuild + ")");
    }
    private static void reload(android.webkit.WebView page, int build) {
        page.clearCache(true);
        page.loadUrl("file:///android_asset/index.html?build=" + build);
    }
    private static void toast(android.app.Activity a, String words) {
        android.widget.Toast.makeText(a, words, android.widget.Toast.LENGTH_LONG).show();
    }

    static int currentBuild(Context c) {
        SharedPreferences prefs = c.getSharedPreferences("ota", Context.MODE_PRIVATE);
        int applied = Math.max(prefs.getInt("webBuild", 0), bundledBuild(c));
        // A recorded build with no downloaded files is not really applied
        // (e.g. an earlier swap was lost); fall back so it re-downloads.
        if (applied > bundledBuild(c) && override(c, "index.html") == null) return bundledBuild(c);
        return applied;
    }

    static File webDir(Context c) { return new File(c.getFilesDir(), "web"); }

    /** A downloaded replacement for a bundled asset, or null to use the bundle. */
    static File override(Context c, String name) {
        if (name == null || !name.matches("[A-Za-z0-9._-]+")) return null;
        File f = new File(webDir(c), name);
        return f.isFile() ? f : null;
    }

    private static int bundledBuild(Context c) {
        try (InputStream in = c.getAssets().open("version.json")) {
            return new JSONObject(readAll(in, 262144)).optInt("webBuild", 0);
        } catch (Exception e) { return 0; }
    }

    /**
     * Force (cold launch, manual button) always checks. Throttled calls
     * (resume, hourly) skip only if a check SUCCEEDED recently: the old
     * code stamped lastCheck before fetching and persisted it, so a
     * force-close/reopen inside 15 minutes silently did nothing, and a
     * failed check also consumed the whole window.
     */
    static void check(Context c, boolean force, Done done) {
        SharedPreferences prefs = c.getSharedPreferences("ota", Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (!force && now - prefs.getLong("lastCheck", 0) < CHECK_EVERY_MS) return;
        new Thread(() -> {
            Result r = new Result();
            int applied = currentBuild(c);
            try {
                JSONObject remote = new JSONObject(fetch(BASE + "version.json?t=" + now, 262144));
                r.nativeCode = remote.optInt("nativeVersionCode", 0);
                r.nativeName = remote.optString("nativeVersionName", "");
                r.apkUrl = remote.optString("apkUrl", "");
                r.remoteBuild = remote.optInt("webBuild", 0);
                if (r.remoteBuild > applied) {
                    download(c, remote.getJSONArray("files"), r.remoteBuild);
                    prefs.edit().putInt("webBuild", r.remoteBuild).apply();
                    r.webUpdated = true;
                }
                prefs.edit().putLong("lastCheck", System.currentTimeMillis()).apply();
            } catch (Exception e) {
                r.error = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                android.util.Log.i("Sky", "OTA check failed: " + r.error);
            }
            r.currentBuild = r.webUpdated ? r.remoteBuild : applied;
            done.result(r);
        }, "sky-ota").start();
    }

    private static void download(Context c, JSONArray files, int build) throws Exception {
        File tmp = new File(c.getFilesDir(), "web-tmp");
        delete(tmp); if (!tmp.mkdirs()) throw new IOException("mkdir");
        long total = 0;
        try {
            for (int i = 0; i < files.length(); i++) {
                JSONObject f = files.getJSONObject(i);
                String name = f.getString("name");
                if (!name.matches("[A-Za-z0-9._-]+")) throw new IOException("bad name");
                total += f.getLong("size");
                if (total > MAX_TOTAL_BYTES) throw new IOException("too large");
                byte[] data = fetchBytes(BASE + name + "?v=" + build, f.getLong("size"));
                if (data.length != f.getLong("size") || !sha256(data).equals(f.getString("sha256")))
                    throw new IOException("verify failed: " + name);
                try (FileOutputStream out = new FileOutputStream(new File(tmp, name))) { out.write(data); }
            }
            if (!new File(tmp, "index.html").isFile()) throw new IOException("no index");
        } catch (Exception e) { delete(tmp); throw e; }
        File live = webDir(c), old = new File(c.getFilesDir(), "web-old");
        delete(old);
        if (live.exists() && !live.renameTo(old)) { delete(tmp); throw new IOException("swap"); }
        if (!tmp.renameTo(live)) { old.renameTo(live); throw new IOException("swap"); }
        delete(old);
    }

    private static String fetch(String url, int cap) throws IOException {
        return new String(fetchBytes(url, cap), "UTF-8");
    }
    private static byte[] fetchBytes(String url, long cap) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setInstanceFollowRedirects(false);
        conn.setConnectTimeout(10000); conn.setReadTimeout(20000);
        conn.setRequestProperty("User-Agent", "SkyWeather OTA");
        try {
            if (conn.getResponseCode() != 200) throw new IOException("http " + conn.getResponseCode() + " " + url);
            try (InputStream in = conn.getInputStream()) { return readBytes(in, cap); }
        } finally { conn.disconnect(); }
    }
    private static String readAll(InputStream in, int cap) throws IOException {
        return new String(readBytes(in, cap), "UTF-8");
    }
    private static byte[] readBytes(InputStream in, long cap) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] part = new byte[16384];
        for (int n; (n = in.read(part)) > 0;) {
            out.write(part, 0, n);
            if (out.size() > cap) throw new IOException("too large");
        }
        return out.toByteArray();
    }
    private static String sha256(byte[] data) throws Exception {
        StringBuilder hex = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(data))
            hex.append(String.format("%02x", b));
        return hex.toString();
    }
    private static void delete(File f) {
        if (f.isDirectory()) { File[] kids = f.listFiles(); if (kids != null) for (File k : kids) delete(k); }
        f.delete();
    }
}
