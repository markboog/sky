package org.markboog.sky;

import android.app.PendingIntent;
import android.app.job.*;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.util.*;
import org.json.*;

public class Widget extends AppWidgetProvider {
    static final int JOB = 7;
    static final int PERIODIC = 8;
    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("widget",Context.MODE_PRIVATE);
    }
    static synchronized void select(Context c, double lat, double lon) {
        String place = lat+","+lon;
        SharedPreferences p = prefs(c);
        if (!place.equals(p.getString("place",""))) {
            p.edit().clear().putString("place",place).apply();
            show(c);
            schedule(c);
        }
    }
    static synchronized void weather(Context c,double lat,double lon,String data) {
        SharedPreferences p = prefs(c);
        if (!p.getString("place","").equals(lat+","+lon)) return;
        try {
            JSONObject w = new JSONObject(data);
            p.edit().putInt("temp",(int)Math.round(w.getDouble("temperature_2m")))
                .putLong("updated",w.getLong("time")*1000).apply();
            show(c);
        } catch (JSONException ignored) {}
    }
    static synchronized void sky(Context c,String place,String data) {
        SharedPreferences p = prefs(c);
        if (!place.equals(p.getString("place",""))) return;
        try {
            JSONObject sky = new JSONObject(data);
            JSONArray planets = sky.getJSONArray("planets");
            List<String> names = new ArrayList<>();
            for(int i=0;i<planets.length();i++) names.add(planets.getJSONObject(i).getString("body"));
            p.edit().putFloat("angle",(float)sky.optDouble("angle",180))
                .putString("phase",sky.getString("phase"))
                .putString("planets",names.isEmpty()?"No bright planets tonight":String.join(" · ",names)).apply();
            show(c);
        } catch (JSONException ignored) {}
    }
    static void show(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews view = new RemoteViews(c.getPackageName(),R.layout.widget);
        view.setImageViewBitmap(R.id.moon,Moon.render(c,p.getFloat("angle",180)));
        view.setTextViewText(R.id.phase,p.getString("phase","Sky & Weather"));
        view.setTextViewText(R.id.planets,p.getString("planets","Tap to open"));
        boolean fresh = System.currentTimeMillis()-p.getLong("updated",0)<7200000;
        view.setTextViewText(R.id.temp,fresh?p.getInt("temp",0)+"°F":"—");
        view.setOnClickPendingIntent(R.id.panel,PendingIntent.getActivity(c,0,new Intent(c,Main.class),PendingIntent.FLAG_IMMUTABLE));
        AppWidgetManager.getInstance(c).updateAppWidget(new ComponentName(c,Widget.class),view);
    }
    static void schedule(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m.getAppWidgetIds(new ComponentName(c,Widget.class)).length==0) return;
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        ComponentName service = new ComponentName(c,Refresh.class);
        if (scheduler.getPendingJob(PERIODIC)==null) {
            scheduler.schedule(new JobInfo.Builder(PERIODIC,service)
                .setPeriodic(30*60*1000,5*60*1000)
                .setPersisted(true)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .build());
        }
        scheduler.schedule(new JobInfo.Builder(JOB,service)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setBackoffCriteria(60000,JobInfo.BACKOFF_POLICY_EXPONENTIAL)
            .build());
    }
    @Override public void onReceive(Context c,Intent intent) {
        super.onReceive(c,intent);
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            show(c);
            schedule(c);
        }
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids) {
        show(c);
        schedule(c);
    }
    @Override public void onDisabled(Context c) {
        c.getSystemService(JobScheduler.class).cancel(JOB);
        c.getSystemService(JobScheduler.class).cancel(PERIODIC);
    }
}
