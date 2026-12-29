package org.markboog.sky;

import android.Manifest;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract.Instances;
import android.provider.CalendarContract.Events;
import java.io.*;
import java.time.*;
import java.util.*;
import org.json.*;
import org.mozilla.javascript.Scriptable;

final class CalendarData {
    private static final String[] COLUMNS = {Instances.BEGIN,Instances.END,Instances.ALL_DAY,
        Instances.TITLE,Instances.CALENDAR_DISPLAY_NAME,Instances.STATUS,Instances.CALENDAR_ID};

    static boolean permitted(Context c) {
        return c.checkSelfPermission(Manifest.permission.READ_CALENDAR)==PackageManager.PERMISSION_GRANTED;
    }
    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("calendar",Context.MODE_PRIVATE);
    }
    private static String key(String title) {
        return title.trim().toLowerCase(Locale.ROOT);
    }
    static synchronized Set<String> aliases(Context c) {
        SharedPreferences prefs=store(c);
        if (!prefs.contains("aliases")) {
            Set<String> defaults=new HashSet<>();
            try (BufferedReader r=new BufferedReader(new InputStreamReader(c.getAssets().open("aliases.json"),"UTF-8"))) {
                JSONArray values=new JSONArray(r.readLine());
                for (int i=0;i<values.length();i++) defaults.add(key(values.getString(i)));
            } catch (IOException | JSONException ignored) {}
            prefs.edit().putStringSet("aliases",defaults).apply();
        }
        return new HashSet<>(prefs.getStringSet("aliases",Collections.emptySet()));
    }
    static synchronized int changeAlias(Context c,String title,boolean add) {
        Set<String> names=aliases(c);
        String normalized=key(title);
        if (!normalized.isEmpty()) {
            if (add) names.add(normalized);
            else names.remove(normalized);
            store(c).edit().putStringSet("aliases",names).remove("state").apply();
        }
        return names.size();
    }
    private static long millis(LocalDate day,ZoneId zone) {
        return day.atStartOfDay(zone).toInstant().toEpochMilli();
    }
    private static Cursor instances(Context c,LocalDate from,LocalDate to) {
        Uri.Builder uri=Instances.CONTENT_URI.buildUpon();
        ContentUris.appendId(uri,millis(from.minusDays(1),ZoneOffset.UTC));
        ContentUris.appendId(uri,millis(to.plusDays(1),ZoneOffset.UTC));
        return c.getContentResolver().query(uri.build(),COLUMNS,null,null,Instances.BEGIN+" ASC");
    }
    private static LocalDate startDay(Cursor row) {
        ZoneId zone=row.getInt(2)==1 ? ZoneOffset.UTC : ZoneId.systemDefault();
        return Instant.ofEpochMilli(row.getLong(0)).atZone(zone).toLocalDate();
    }
    private static boolean matches(Cursor row,Set<String> aliases) {
        return row.getString(3)!=null && aliases.contains(key(row.getString(3)));
    }
    static JSONArray week(Context c,long firstDay) throws JSONException {
        JSONArray events=new JSONArray();
        LocalDate start=LocalDate.ofEpochDay(firstDay);
        LocalDate end=start.plusDays(7);
        Set<String> aliases=aliases(c);
        Set<Long> hidden=Calendars.hidden(c);
        try (Cursor row=instances(c,start,end)) {
            if (row==null) throw new IllegalStateException();
            while (row.moveToNext()) {
                if (row.getInt(5)==Events.STATUS_CANCELED || hidden.contains(row.getLong(6)) || matches(row,aliases)) continue;
                boolean allDay=row.getInt(2)==1;
                long begin=row.getLong(0),finish=row.getLong(1);
                if (allDay) {
                    begin=millis(startDay(row),ZoneId.systemDefault());
                    finish=millis(Instant.ofEpochMilli(finish).atZone(ZoneOffset.UTC).toLocalDate(),ZoneId.systemDefault());
                }
                if (begin>=millis(end,ZoneId.systemDefault()) || finish<millis(start,ZoneId.systemDefault())) continue;
                events.put(new JSONObject().put("start",begin).put("end",finish).put("allDay",allDay)
                    .put("title",row.isNull(3)?"Untitled":row.getString(3))
                    .put("calendar",row.isNull(4)?"":row.getString(4)));
            }
        }
        return events;
    }

    static synchronized JSONObject redMoon(Context c,boolean background) throws Exception {
        LocalDate today=LocalDate.now();
        LocalDate from=today.minusYears(3),to=today.plusMonths(6).plusDays(1);
        Set<Long> days=Feed.days(c,from.toEpochDay(),to.toEpochDay());
        boolean known=permitted(c) || !days.isEmpty();
        SharedPreferences prefs=store(c);
        if (permitted(c)) {
            Set<String> aliases=aliases(c);
            try (Cursor row=instances(c,from,to)) {
                if (row==null) throw new IllegalStateException();
                while (row.moveToNext()) {
                    if (row.getInt(5)==Events.STATUS_CANCELED || !matches(row,aliases)) continue;
                    LocalDate start=startDay(row);
                    if (!start.isBefore(from) && start.isBefore(to)) days.add(start.toEpochDay());
                }
            }
        } else if (!known && background && prefs.contains("state")) {
            JSONObject state=new JSONObject(prefs.getString("state","{}"));
            long target=state.getLong("target");
            if (target>=today.toEpochDay()) {
                state.put("days",state.getInt("days")-(today.toEpochDay()-prefs.getLong("computed",today.toEpochDay())));
                return state;
            }
        }
        org.mozilla.javascript.Context js=org.mozilla.javascript.Context.enter();
        try {
            js.setOptimizationLevel(-1);
            js.setLanguageVersion(org.mozilla.javascript.Context.VERSION_ES6);
            Scriptable scope=js.initSafeStandardObjects();
            try (Reader reader=new InputStreamReader(c.getAssets().open("red-moon.js"),"UTF-8")) {
                js.evaluateReader(scope,reader,"red-moon.js",1,null);
            }
            String expr="JSON.stringify(redMoonState("+today.toEpochDay()+","+new JSONArray(days)+"))";
            JSONObject state=new JSONObject(js.evaluateString(scope,expr,"state",1,null).toString());
            if (known) prefs.edit().putString("state",state.toString()).putLong("computed",today.toEpochDay()).apply();
            return state;
        } finally { org.mozilla.javascript.Context.exit(); }
    }
}
