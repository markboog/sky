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
            p.edit().putString("phase",sky.getString("phase"))
                .putString("planets",names.isEmpty()?"No bright planets tonight":String.join(" · ",names)).apply();
            show(c);
        } catch (JSONException ignored) {}
    }
    static void show(Context c) {
        SharedPreferences p = prefs(c);
        RemoteViews view = new RemoteViews(c.getPackageName(),R.layout.widget);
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
        JobInfo job = new JobInfo.Builder(JOB,new ComponentName(c,Refresh.class))
            .setMinimumLatency(0).setOverrideDeadline(30000).build();
        c.getSystemService(JobScheduler.class).schedule(job);
    }
    @Override public void onUpdate(Context c,AppWidgetManager manager,int[] ids) {
        show(c);
        schedule(c);
    }
    @Override public void onDisabled(Context c) {
        c.getSystemService(JobScheduler.class).cancel(JOB);
    }
}
