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
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    /** Feeds have their own few threads, so a long update never holds up the weather. */
    private final ExecutorService reading = Executors.newFixedThreadPool(3);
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
        // OTA files are served by intercept below; a WebView cache hit
        // would bypass it and keep showing the previous build forever.
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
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
            /** Serve OTA-downloaded web files over the bundled copies. */
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                android.net.Uri uri = request.getUrl();
                if ("file".equals(uri.getScheme()) && uri.getPath() != null
                        && uri.getPath().startsWith("/android_asset/")) {
                    String name = uri.getPath().substring("/android_asset/".length());
                    java.io.File f = Update.override(Main.this, name);
                    if (f != null) {
                        try {
                            String mime = name.endsWith(".html") ? "text/html"
                                : name.endsWith(".js") ? "text/javascript"
                                : name.endsWith(".css") ? "text/css"
                                : name.endsWith(".json") || name.endsWith(".webmanifest") ? "application/json"
                                : name.endsWith(".png") ? "image/png"
                                : name.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
                            return new WebResourceResponse(mime, "UTF-8", new java.io.FileInputStream(f));
                        } catch (java.io.IOException ignored) { }
                    }
                }
                return null;
            }
        });
        page.addJavascriptInterface(new Bridge(), "SkyAndroid");
        page.loadUrl("file:///android_asset/index.html");
        checkForUpdates(true, false); // cold launch always checks
        later.postDelayed(hourlyUpdate, 3600000);
    }

    static String download(String address) throws IOException {
        URL url = new URL(address);
        boolean orbital = "celestrak.org".equals(url.getHost()) &&
            ("/NORAD/elements/gp.php".equals(url.getPath()) || "/NORAD/elements/supplemental/sup-gp.php".equals(url.getPath()));
        boolean orbitMirror = "tle.ivanstanojevic.me".equals(url.getHost()) && "/api/tle/".equals(url.getPath());
        boolean history = "api.wikimedia.org".equals(url.getHost()) && url.getPath().startsWith("/feed/v1/wikipedia/en/onthisday/");
        boolean prices = "query1.finance.yahoo.com".equals(url.getHost()) && "/v8/finance/spark".equals(url.getPath());
        boolean airQuality = "air-quality-api.open-meteo.com".equals(url.getHost()) && "/v1/air-quality".equals(url.getPath());
        boolean launches = "ll.thespacedevs.com".equals(url.getHost()) && "/2.2.0/launch/upcoming/".equals(url.getPath());
        boolean aurora = "services.swpc.noaa.gov".equals(url.getHost()) && "/products/noaa-planetary-k-index.json".equals(url.getPath());
        if (!"https".equals(url.getProtocol()) ||
            !(orbital || orbitMirror || history || prices || airQuality || launches || aurora || "api.open-meteo.com".equals(url.getHost()) || "geocoding-api.open-meteo.com".equals(url.getHost())))
            throw new IOException("Unexpected host");
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(10000);
        c.setReadTimeout(orbital ? 25000 : 12000);
        c.setRequestProperty("User-Agent", (orbital || orbitMirror) ? "SkyWeather/1.9 (+https://github.com/markboog/sky)" : "Mozilla/5.0 (Android) SkyWeather/1.9");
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
        if (page!=null && page.getUrl()!=null) { readRedMoon(); keepCalendars(); sendAlerts(false); checkForUpdates(false, false); }
    }

    private final Runnable hourlyUpdate = new Runnable() {
        @Override public void run() { checkForUpdates(false, false); later.postDelayed(this, 3600000); }
    };

    /** Web changes apply themselves; a newer APK only prompts (Android
        does not allow silent installs outside an app store). */
    private void checkForUpdates(boolean force, boolean manual) {
        if (manual) android.widget.Toast.makeText(this, "Checking for updates…", android.widget.Toast.LENGTH_SHORT).show();
        Update.check(this, force, (webUpdated, currentBuild, remoteBuild, error, nativeCode, nativeName, apkUrl) -> runOnUiThread(() -> {
            if (isDestroyed() || isFinishing()) return;
            if (webUpdated) {
                page.clearCache(true);
                page.loadUrl("file:///android_asset/index.html?build=" + remoteBuild);
                android.widget.Toast.makeText(this, "Sky updated to web build " + remoteBuild, android.widget.Toast.LENGTH_LONG).show();
            } else if (manual && error != null && !error.isEmpty()) {
                android.widget.Toast.makeText(this, "Update check failed: " + error + " (web build " + currentBuild + ")", android.widget.Toast.LENGTH_LONG).show();
            } else if (manual) {
                // Repair a stuck cache even when the build is already current.
                page.clearCache(true);
                page.loadUrl("file:///android_asset/index.html?build=" + currentBuild);
                android.widget.Toast.makeText(this, "Sky is up to date (web build " + currentBuild + ")", android.widget.Toast.LENGTH_LONG).show();
            } else if (error != null && !error.isEmpty()) {
                android.widget.Toast.makeText(this, "Sky update check failed: " + error, android.widget.Toast.LENGTH_LONG).show();
            }
            int mine = 0;
            try { mine = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
            catch (Exception ignored) { }
            android.content.SharedPreferences prefs = getSharedPreferences("ota", MODE_PRIVATE);
            if (nativeCode > mine && nativeCode != prefs.getInt("promptedNative", 0)
                    && apkUrl != null && apkUrl.startsWith("https://github.com/markboog/sky/")) {
                prefs.edit().putInt("promptedNative", nativeCode).apply();
                new android.app.AlertDialog.Builder(this)
                    .setTitle("Sky update available")
                    .setMessage("Version " + nativeName + " changes the Android app itself, so it needs a one-tap install. Web-only changes already update automatically.")
                    .setPositiveButton("Download", (d, w) -> {
                        try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(apkUrl))); }
                        catch (android.content.ActivityNotFoundException ignored) { }
                    })
                    .setNegativeButton("Later", null).show();
            }
        }));
    }

    /** Runs when Sky is opened and when its calendar is opened, not on every change, so it can never argue with Google's app in a loop. */
    private void keepCalendars() {
        pool.execute(() -> {
            int repaired=0;
            try { repaired=Calendars.repair(this); }
            catch (RuntimeException e) { android.util.Log.w("Sky","Calendars: "+e.getClass().getSimpleName()); }
            if (repaired>0) android.util.Log.i("Sky","Calendars turned back on: "+repaired);
            sendCalendars(repaired);
        });
    }
    private void sendCalendars(int repaired) {
        try { send("receiveCalendars(JSON.parse("+JSONObject.quote(Calendars.state(this,repaired).toString())+"))"); }
        catch (org.json.JSONException | RuntimeException e) { android.util.Log.w("Sky","Calendars: "+e.getClass().getSimpleName()); }
    }

    private volatile long weekStart;
    // Events arrive some time after a calendar is turned on, so the open week is read again when the phone's calendar changes.
    private final android.os.Handler later=new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable reread=() -> { if (weekStart!=0 && CalendarData.permitted(this)) { readWeek(); readRedMoon(); } };
    private final android.database.ContentObserver changes=new android.database.ContentObserver(later) {
        @Override public void onChange(boolean self) {
            later.removeCallbacks(reread);
            later.postDelayed(reread,1000);
        }
    };
    private boolean watching;
    private void watch() {
        if (watching || !CalendarData.permitted(this)) return;
        getContentResolver().registerContentObserver(android.provider.CalendarContract.CONTENT_URI,true,changes);
        watching=true;
    }
    @Override protected void onStart() { super.onStart(); watch(); }
    @Override protected void onStop() {
        if (watching) getContentResolver().unregisterContentObserver(changes);
        watching=false;
        later.removeCallbacks(reread);
        super.onStop();
    }
    private void askCalendars() {
        android.util.Log.i("Sky","Asking to keep calendars on");
        requestPermissions(new String[]{Manifest.permission.READ_CALENDAR,Manifest.permission.WRITE_CALENDAR},2);
    }

    private void readWeek() {
        long start=weekStart;
        pool.execute(() -> {
            try {
                String data=CalendarData.week(this,start).toString();
                send("receiveWeek("+start+",JSON.parse("+JSONObject.quote(data)+"))");
            } catch (Exception e) { send("receiveWeek("+start+",null)"); }
        });
    }

    private void sendFeed(String problem) {
        try { send("receiveFeed(JSON.parse("+JSONObject.quote(Feed.state(this,problem).toString())+"))"); }
        catch (org.json.JSONException e) { android.util.Log.w("Sky","Subscription: "+e.getClass().getSimpleName()); }
    }
    private void readFeed() {
        pool.execute(() -> {
            sendFeed(null);
            if (!Feed.stale(this)) return;
            String problem=null;
            try { Feed.refresh(this); }
            catch (IOException e) { problem="Could not update the subscription."; }
            sendFeed(problem);
        });
    }
    private void changeFeed(String pasted) {
        pool.execute(() -> {
            String problem=null;
            try {
                if (pasted==null) Feed.remove(this);
                else Feed.save(this,pasted);
            } catch (IOException e) { problem="That link did not return a calendar. Nothing was changed."; }
            sendFeed(problem);
        });
    }
    /** A native box, so the link never enters the web page. */
    private void askFeed() {
        android.widget.EditText field=new android.widget.EditText(this);
        field.setHint("https://…");
        field.setSingleLine();
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_URI|android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        field.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING|android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        android.widget.FrameLayout box=new android.widget.FrameLayout(this);
        int pad=Math.round(20*getResources().getDisplayMetrics().density);
        box.setPadding(pad,0,pad,0);
        box.addView(field);
        android.app.AlertDialog.Builder dialog=new android.app.AlertDialog.Builder(this)
            .setTitle("iCal subscription")
            .setMessage(Feed.saved(this)?"A subscription is saved. Paste a link to replace it, or remove it.":"Paste the calendar's iCal link. Sky saves it only on this phone.")
            .setView(box)
            .setPositiveButton("Save",(d,which) -> { send("feedChecking()"); changeFeed(field.getText().toString()); })
            .setNegativeButton("Cancel",null);
        if (Feed.saved(this)) dialog.setNeutralButton("Remove",(d,which) -> changeFeed(null));
        feedDialog=dialog.show();
    }
    private android.app.AlertDialog feedDialog;

    public class Bridge {
        @JavascriptInterface public void feed() { readFeed(); }
        @JavascriptInterface public void feedSettings() { runOnUiThread(() -> { if (!isFinishing()) askFeed(); }); }
        @JavascriptInterface public void feedDays(String days) {
            try { if (Feed.keepDays(Main.this,new org.json.JSONArray(days))) readRedMoon(); }
            catch (org.json.JSONException e) { android.util.Log.w("Sky","Subscription: "+e.getClass().getSimpleName()); }
        }
        @JavascriptInterface public void orbits(String group,int id) {
            if (!"ISS".equals(group) && !"Starlink".equals(group)) return;
            pool.execute(() -> {
                try {
                    String source=Orbits.fetch(getFilesDir(),group);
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
        @JavascriptInterface public void alerts() { sendAlerts(false); }
        @JavascriptInterface public void checkUpdates() { runOnUiThread(() -> checkForUpdates(true, true)); }
        @JavascriptInterface public void setAlerts(String configJson) {
            runOnUiThread(() -> {
                try {
                    JSONObject cfg=Alerts.normalizeConfig(new JSONObject(configJson));
                    boolean wants=Alerts.anyEnabled(cfg);
                    boolean enabledNow=getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
                    if (wants && android.os.Build.VERSION.SDK_INT>=33 && !enabledNow
                        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) {
                        pendingAlerts=cfg;
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},5);
                        return;
                    }
                    if (wants && !enabledNow) {
                        Alerts.saveConfig(Main.this,Alerts.defaultConfig());
                        sendAlerts(true);
                        return;
                    }
                    Alerts.saveConfig(Main.this,cfg);
                    sendAlerts(false);
                } catch (org.json.JSONException e) { sendAlerts(false); }
            });
        }
        @JavascriptInterface public void savePasses(String group,String passesJson) {
            pool.execute(() -> {
                Alerts.updatePasses(Main.this,group,passesJson);
                sendAlerts(false);
            });
        }
        @JavascriptInterface public void redMoon() { readRedMoon(); }
        @JavascriptInterface public void week(long firstDay) {
            runOnUiThread(() -> {
                weekStart=firstDay;
                if (CalendarData.permitted(Main.this)) readWeek();
                // Ask once without being told to; after that, the button at the top of the calendar asks.
                android.content.SharedPreferences asked=getSharedPreferences("asked",MODE_PRIVATE);
                boolean first=!Calendars.writable(Main.this) && !asked.getBoolean("calendars",false);
                if (first) asked.edit().putBoolean("calendars",true).apply();
                if (first || !CalendarData.permitted(Main.this)) askCalendars();
            });
        }
        /** The writers this copy of the app starts with. They are private, so the public code has none. */
        @JavascriptInterface public String starters() {
            try (InputStream in=getAssets().open("writers.json")) { 
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                byte[] part=new byte[16384];
                for (int n;(n=in.read(part))>0;) out.write(part,0,n);
                return out.toString("UTF-8");
            }
            catch (IOException e) { return "[]"; }
        }
        @JavascriptInterface public void article(String feed,String link,boolean keep,int id) { answer(id,pool,() -> Writers.article(getFilesDir(),feed,link,keep)); }
        @JavascriptInterface public void outline(String link,int minutes,int id) { answer(id,reading,() -> Writers.outline(Writers.feed(getFilesDir(),link,minutes*60000L))); }
        @JavascriptInterface public void findFeed(String site,int id) { answer(id,reading,() -> Writers.find(site)); }
        @JavascriptInterface public void texts(String link,String wanted,int limit,int id) {
            answer(id,reading,() -> Writers.texts(getFilesDir(),link,new org.json.JSONArray(wanted),limit));
        }
        /** Offers the text to an app the person picks. */
        @JavascriptInterface public void shareText(String words) {
            android.content.Intent share=new android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain").putExtra(android.content.Intent.EXTRA_TEXT,words);
            runOnUiThread(() -> startActivity(android.content.Intent.createChooser(share,"Summarize with")));
        }
        @JavascriptInterface public void copyText(String words) {
            runOnUiThread(() -> getSystemService(android.content.ClipboardManager.class).setPrimaryClip(android.content.ClipData.newPlainText("Articles",words)));
        }
        @JavascriptInterface public void findWriters(String words,int id) { answer(id,pool,() -> Writers.search(words)); }
        @JavascriptInterface public void genres(int id) { answer(id,pool,Writers::genres); }
        @JavascriptInterface public void genre(int genre,int id) { answer(id,pool,() -> Writers.genre(genre)); }
        @JavascriptInterface public void likes(String host,double publication,int id) { answer(id,pool,() -> Writers.likes(host,(long) publication)); }
        @JavascriptInterface public void toKindle(String article,String kindle,int id) {
            answer(id,pool,() -> {
                java.util.List<android.content.pm.ActivityInfo> apps=Article.emailApps(Main.this);
                if (apps.isEmpty()) return "none";
                JSONObject a=new JSONObject(article);
                android.content.Intent email=Article.email(Article.make(getCacheDir(),a),kindle,a.optString("title"));
                String usual=getSharedPreferences("kindle",MODE_PRIVATE).getString("app","");
                android.content.pm.ActivityInfo known=apps.size()==1 ? apps.get(0) : null;
                for (android.content.pm.ActivityInfo app:apps) if (app.packageName.equals(usual)) known=app;
                android.content.pm.ActivityInfo chosen=known;
                runOnUiThread(() -> { if (chosen!=null) openEmail(email,chosen); else chooseEmail(email,apps); });
                return chosen!=null ? "ready" : "choose";
            });
        }
        /** Asks again which email app to use. */
        @JavascriptInterface public void forgetEmailApp() { getSharedPreferences("kindle",MODE_PRIVATE).edit().clear().apply(); }
        /** Opens a page in the phone's browser. */
        @JavascriptInterface public void open(String link) {
            android.net.Uri uri=android.net.Uri.parse(link);
            if (!"https".equals(uri.getScheme()) || uri.getHost()==null) return;
            runOnUiThread(() -> {
                try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,uri)); }
                catch (android.content.ActivityNotFoundException e) {
                    android.widget.Toast.makeText(Main.this,"No browser found",android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
        @JavascriptInterface public void picture(String link,String id) {
            if (!id.matches("[\\w-]{1,60}")) return;
            pool.execute(() -> {
                try { send("receivePicture("+JSONObject.quote(id)+","+JSONObject.quote(Picture.get(link))+")"); }
                catch (IOException e) { android.util.Log.w("Sky","Picture: "+e.getClass().getSimpleName()); }
            });
        }
        @JavascriptInterface public void calendars() { keepCalendars(); }
        @JavascriptInterface public void allowCalendars() { runOnUiThread(Main.this::askCalendars); }
        @JavascriptInterface public void keepCalendar(double id,boolean on) {
            pool.execute(() -> {
                try { Calendars.choose(Main.this,(long)id,on); }
                catch (RuntimeException e) { android.util.Log.w("Sky","Calendars: "+e.getClass().getSimpleName()); }
                sendCalendars(0);
                if (weekStart!=0) readWeek();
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
                try {
                    String body = download(url).trim();
                    result = body.startsWith("[") ? new org.json.JSONArray(body).toString() : new JSONObject(body).toString();
                } catch (Exception e) { result = "null"; android.util.Log.w("Sky","Network: "+e.getClass().getSimpleName()); }
                send("receive("+id+",JSON.parse("+JSONObject.quote(result)+"))");
            });
        }
        @JavascriptInterface public void select(double lat, double lon) {
            String next=lat+","+lon;
            String prev=Widget.prefs(Main.this).getString("place","");
            Widget.select(Main.this,lat,lon);
            if (!prev.isEmpty() && !prev.equals(next)) Alerts.clearPasses(Main.this);
        }
        @JavascriptInterface public void sky(double lat,double lon,String data) {
            Widget.sky(Main.this,lat+","+lon,data);
            Alerts.updateSky(Main.this,data);
            android.util.Log.i("Sky","Sky calculated");
        }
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
    private JSONObject pendingAlerts;
    private void sendAlerts(boolean denied) {
        send("receiveAlerts(JSON.parse("+JSONObject.quote(Alerts.state(Main.this,denied).toString())+"))");
    }
    private void finishReminder() {
        boolean allowed=getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        if (allowed && pendingReminder!=null) pendingReminder.run();
        pendingReminder=null;
        send("reminderStatus("+allowed+")");
    }
    private void finishAlerts() {
        boolean allowed=getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        if (allowed && pendingAlerts!=null) Alerts.saveConfig(Main.this,pendingAlerts);
        else if (pendingAlerts!=null) try { Alerts.saveConfig(Main.this,Alerts.defaultConfig()); } catch (org.json.JSONException ignored) {}
        pendingAlerts=null;
        sendAlerts(!allowed);
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants) {
        if (code==4) { finishReminder(); return; }
        if (code==5) { finishAlerts(); return; }
        if (code==2) {
            watch();
            keepCalendars();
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

    /** Back closes an open article or window first, then leaves the app. */
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        page.evaluateJavascript("goBack()",closed -> { if (!"true".equals(closed)) super.onBackPressed(); });
    }
    private interface Question { Object ask() throws Exception; }
    /** Answers the page as {data} or {problem}. */
    private void openEmail(android.content.Intent email,android.content.pm.ActivityInfo app) {
        try { startActivity(email.setClassName(app.packageName,app.name)); }
        catch (android.content.ActivityNotFoundException | SecurityException e) {
            android.widget.Toast.makeText(this,"The email app did not open",android.widget.Toast.LENGTH_LONG).show();
        }
    }
    private void chooseEmail(android.content.Intent email,java.util.List<android.content.pm.ActivityInfo> apps) {
        if (isFinishing()) return;
        CharSequence[] names=new CharSequence[apps.size()];
        for (int i=0;i<names.length;i++) names[i]=apps.get(i).applicationInfo.loadLabel(getPackageManager());
        new android.app.AlertDialog.Builder(this,android.R.style.Theme_DeviceDefault_Dialog_Alert).setTitle("Send with").setItems(names,(d,i) -> {
            getSharedPreferences("kindle",MODE_PRIVATE).edit().putString("app",apps.get(i).packageName).apply();
            openEmail(email,apps.get(i));
        }).setNegativeButton("Cancel",null).show();
    }
    private void answer(int id,ExecutorService on,Question question) {
        on.execute(() -> {
            JSONObject out=new JSONObject();
            try {
                try { out.put("data",question.ask()); }
                catch (Web.Busy e) { out.put("problem","busy"); }
                catch (Exception e) { out.put("problem","offline"); android.util.Log.w("Sky","Reading: "+e.getClass().getSimpleName()); }
            } catch (org.json.JSONException e) { return; }
            send("receive("+id+",JSON.parse("+JSONObject.quote(out.toString())+"))");
        });
    }
    @Override protected void onDestroy() {
        if (locationRequest!=null) locationRequest.cancel();
        if (feedDialog!=null) feedDialog.dismiss();
        pool.shutdownNow();
        reading.shutdownNow();
        page.destroy();
        super.onDestroy();
    }
}

