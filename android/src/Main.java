package org.markboog.sky;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.webkit.*;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public class Main extends Activity {
    private WebView page;
    private final ExecutorService pool = Executors.newFixedThreadPool(2);
    private CancellationSignal locationRequest;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        page = new WebView(this);
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.setBackgroundColor(0xff101c30);
        root.addView(page, new android.widget.FrameLayout.LayoutParams(-1,-1));
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((view,insets) -> {
                int bars = android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout();
                android.graphics.Insets safe = insets.getInsetsIgnoringVisibility(bars);
                int keyboard = insets.getInsets(android.view.WindowInsets.Type.ime()).bottom;
                view.setPadding(safe.left,safe.top,safe.right,Math.max(safe.bottom,keyboard));
                return android.view.WindowInsets.CONSUMED;
            });
        } else {
            root.setFitsSystemWindows(true);
        }
        setContentView(root);
        root.requestApplyInsets();
        WebSettings settings = page.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        page.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<android.net.Uri[]> callback,FileChooserParams params) {
                if (fileCallback!=null) fileCallback.onReceiveValue(null);
                fileCallback=callback;
                startActivityForResult(params.createIntent(),3);
                return true;
            }
        });
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }
        });
        page.addJavascriptInterface(new Bridge(), "SkyAndroid");
        page.loadUrl("file:///android_asset/index.html");
    }

    static String download(String address) throws IOException {
        URL url = new URL(address);
        boolean orbital = "celestrak.org".equals(url.getHost()) && "/NORAD/elements/gp.php".equals(url.getPath());
        if (!"https".equals(url.getProtocol()) ||
            !(orbital || "api.open-meteo.com".equals(url.getHost()) || "geocoding-api.open-meteo.com".equals(url.getHost())))
            throw new IOException("Unexpected host");
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(10000);
        c.setReadTimeout(12000);
        try {
            if (c.getResponseCode()!=200) throw new IOException("Request failed");
            try (BufferedReader reader = new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))) {
                StringBuilder out = new StringBuilder();
                String line;
                while ((line=reader.readLine())!=null) {
                    out.append(line);
                    if (orbital) out.append('\n');
                    if (out.length()>(orbital?3500000:1000000)) throw new IOException("Too large");
                }
                return out.toString();
            }
        } finally { c.disconnect(); }
    }

    private void send(String script) {
        runOnUiThread(() -> { if (!isDestroyed()) page.evaluateJavascript(script,null); });
    }

    private void readRedMoon() {
        pool.execute(() -> {
            try {
                JSONObject state=CalendarData.redMoon(this,false);
                int count=state.getInt("futureCount");
                send("showRedMoon("+state.getInt("days")+","+(count>0)+")");
                if (CalendarData.permitted(this)) android.util.Log.i("Sky","Future matches: "+count+", basis: "+(count>0?"entry":"projection"));
            } catch (Exception e) { send("redMoon(new Date())"); }
        });
    }

    @Override public void onResume() {
        super.onResume();
        if (page!=null && page.getUrl()!=null) readRedMoon();
    }

    private long weekStart;
    private void readWeek() {
        long start=weekStart;
        pool.execute(() -> {
            try {
                String data=CalendarData.week(this,start).toString();
                send("receiveWeek("+start+",JSON.parse("+JSONObject.quote(data)+"))");
            } catch (Exception e) { send("receiveWeek("+start+",null)"); }
        });
    }

    public class Bridge {
        @JavascriptInterface public void orbits(String group,int id) {
            if (!"ISS".equals(group) && !"Starlink".equals(group)) return;
            String query="ISS".equals(group)?"CATNR=25544":"GROUP=starlink";
            pool.execute(() -> {
                try {
                    String source=download("https://celestrak.org/NORAD/elements/gp.php?"+query+"&FORMAT=TLE");
                    send("receive("+id+","+JSONObject.quote(source)+")");
                } catch (IOException e) { send("receive("+id+",null)"); }
            });
        }
        @JavascriptInterface public void remind(String name,long when) {
            runOnUiThread(() -> {
                pendingReminder=()->Reminder.schedule(Main.this,name,when);
                if (android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},4);
                } else finishReminder();
            });
        }
        @JavascriptInterface public void redMoon() { readRedMoon(); }
        @JavascriptInterface public void week(long firstDay) {
            runOnUiThread(() -> {
                weekStart=firstDay;
                if (CalendarData.permitted(Main.this)) readWeek();
                else requestPermissions(new String[]{Manifest.permission.READ_CALENDAR},2);
            });
        }
        @JavascriptInterface public int alias(String title,boolean add) {
            int count=CalendarData.changeAlias(Main.this,title,add);
            readRedMoon();
            return count;
        }
        @JavascriptInterface public boolean isAlias(String title) {
            return CalendarData.aliases(Main.this).contains(title.trim().toLowerCase(java.util.Locale.ROOT));
        }
        @JavascriptInterface public void fetch(String url, int id) {
            pool.execute(() -> {
                String result;
                try { result = new JSONObject(download(url)).toString(); }
                catch (Exception e) { result = "null"; android.util.Log.w("Sky","Network: "+e.getClass().getSimpleName()); }
                send("receive("+id+",JSON.parse("+JSONObject.quote(result)+"))");
            });
        }
        @JavascriptInterface public void select(double lat, double lon) {
            Widget.select(Main.this,lat,lon);
        }
        @JavascriptInterface public void sky(double lat,double lon,String data) { Widget.sky(Main.this,lat+","+lon,data); android.util.Log.i("Sky","Sky calculated"); }
        @JavascriptInterface public void weather(double lat, double lon, String current) {
            Widget.weather(Main.this,lat,lon,current);
            android.util.Log.i("Sky","Weather received");
        }
        @JavascriptInterface public void pin() {
            runOnUiThread(() -> {
                android.appwidget.AppWidgetManager manager = android.appwidget.AppWidgetManager.getInstance(Main.this);
                if (!manager.isRequestPinAppWidgetSupported() ||
                    !manager.requestPinAppWidget(new android.content.ComponentName(Main.this,Widget.class),null,null)) {
                    android.widget.Toast.makeText(Main.this,"Use your launcher's widget picker",android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void locate() {
            runOnUiThread(() -> {
                if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED)
                    getLocation();
                else requestPermissions(new String[]{Manifest.permission.ACCESS_COARSE_LOCATION,Manifest.permission.ACCESS_FINE_LOCATION},1);
            });
        }
    }

    private Runnable pendingReminder;
    private void finishReminder() {
        boolean allowed=getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        if (allowed && pendingReminder!=null) pendingReminder.run();
        pendingReminder=null;
        send("reminderStatus("+allowed+")");
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) {
        if (code==4) { finishReminder(); return; }
        if (code==2) {
            if (CalendarData.permitted(this)) { readWeek(); readRedMoon(); }
            else send("receiveWeek("+weekStart+",null)");
            return;
        }
        if (code==1 && grants.length>0 && grants[0]==PackageManager.PERMISSION_GRANTED) getLocation();
        else send("located(null)");
    }

    private ValueCallback<android.net.Uri[]> fileCallback;
    @Override protected void onActivityResult(int code,int result,android.content.Intent data) {
        super.onActivityResult(code,result,data);
        if (code==3 && fileCallback!=null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));
            fileCallback=null;
        }
    }

    private void getLocation() {
        LocationManager manager = getSystemService(LocationManager.class);
        if (locationRequest!=null) locationRequest.cancel();
        locationRequest = new CancellationSignal();
        try {
            String provider = manager.isProviderEnabled("fused") ? "fused" : LocationManager.NETWORK_PROVIDER;
            manager.getCurrentLocation(provider,locationRequest,getMainExecutor(),this::located);
        } catch (RuntimeException e) { located(null); }
    }

    private void located(Location location) {
        if (location==null) send("located(null)");
        else send("located("+location.getLatitude()+","+location.getLongitude()+")");
    }

    @Override protected void onDestroy() {
        if (locationRequest!=null) locationRequest.cancel();
        pool.shutdownNow();
        page.destroy();
        super.onDestroy();
    }
}

