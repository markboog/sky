package org.markboog.sky;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.util.*;
import org.json.*;

/** Stores opt-in alert toggles per event category and keeps AlarmManager in sync. */
final class Alerts {
    static final String PREFS="alerts";
    static final String[] CATEGORIES={"iss","starlink","planets","events","sun","moon"};
    private static final int MAX_ALARMS=40;
    private static final long PAST_GRACE_MS=30_000L;

    static final class Entry {
        final String category, key, label;
        final long time;
        Entry(String category,String key,String label,long time) {
            this.category=category; this.key=key; this.label=label; this.time=time;
        }
    }
    static final class Item {
        final String uri, category, title, text;
        final long eventTime, fireAt;
        Item(String uri,String category,String title,String text,long eventTime,long fireAt) {
            this.uri=uri; this.category=category; this.title=title; this.text=text;
            this.eventTime=eventTime; this.fireAt=fireAt;
        }
    }

    static String labelOf(String category) {
        switch (category) {
            case "iss": return "ISS pass";
            case "starlink": return "Starlink pass";
            case "planets": return "Planet tonight";
            case "events": return "Sky event";
            case "sun": return "Sunrise & sunset";
            case "moon": return "Moonrise & moonset";
            default: return "Sky & Weather";
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
    }

    static JSONObject defaultConfig() throws JSONException {
        JSONObject on=new JSONObject();
        for (String k:CATEGORIES) on.put(k,false);
        return new JSONObject().put("lead",10).put("on",on);
    }

    static JSONObject loadConfig(Context c) {
        try {
            JSONObject raw=new JSONObject(prefs(c).getString("config","{}"));
            return normalizeConfig(raw);
        } catch (JSONException e) {
            try { return defaultConfig(); } catch (JSONException never) { return new JSONObject(); }
        }
    }

    static JSONObject normalizeConfig(JSONObject raw) throws JSONException {
        int lead=raw.optInt("lead",10);
        if (lead!=0 && lead!=5 && lead!=10 && lead!=30) lead=10;
        JSONObject srcOn=raw.optJSONObject("on");
        JSONObject on=new JSONObject();
        for (String k:CATEGORIES) on.put(k,srcOn!=null && srcOn.optBoolean(k,false));
        return new JSONObject().put("lead",lead).put("on",on);
    }

    static boolean anyEnabled(JSONObject config) {
        JSONObject on=config.optJSONObject("on");
        if (on==null) return false;
        for (String k:CATEGORIES) if (on.optBoolean(k,false)) return true;
        return false;
    }

    static synchronized void saveConfig(Context c,JSONObject raw) {
        try {
            JSONObject cfg=normalizeConfig(raw);
            prefs(c).edit().putString("config",cfg.toString()).apply();
            sync(c);
        } catch (JSONException ignored) {}
    }

    static synchronized void updateSky(Context c,String skyJson) {
        try {
            JSONObject s=new JSONObject(skyJson);
            JSONObject events=loadEvents(c);
            JSONArray sun=new JSONArray(), moon=new JSONArray(), planets=new JSONArray(), skyEvents=new JSONArray();
            addRiseSet(sun,"sun","Sunrise",s.optLong("sunrise",0));
            addRiseSet(sun,"sun","Sunset",s.optLong("sunset",0));
            addRiseSet(moon,"moon","Moonrise",s.optLong("moonrise",0));
            addRiseSet(moon,"moon","Moonset",s.optLong("moonset",0));
            JSONArray plist=s.optJSONArray("planets");
            if (plist!=null) for (int i=0;i<plist.length();i++) {
                JSONObject p=plist.optJSONObject(i);
                if (p==null) continue;
                long from=p.optLong("from",0);
                String body=p.optString("body",""), dir=p.optString("direction","");
                if (from<=0 || body.isEmpty()) continue;
                String key=body+":"+Math.round(from/600_000.0);
                planets.put(new JSONObject().put("key",key).put("label",dir.isEmpty()?body:body+" · "+dir).put("time",from));
            }
            JSONArray elist=s.optJSONArray("events");
            if (elist!=null) for (int i=0;i<elist.length();i++) {
                JSONObject e=elist.optJSONObject(i);
                if (e==null) continue;
                long when=e.optLong("time",0);
                String name=e.optString("name","");
                if (when<=0 || name.isEmpty()) continue;
                String stem=name.replaceAll(" · .*|\\s*\\(poor visibility\\)","");
                String key=stem+":"+Math.round(when/3_600_000.0);
                skyEvents.put(new JSONObject().put("key",key).put("label",name).put("time",when));
            }
            events.put("sun",sun).put("moon",moon).put("planets",planets).put("events",skyEvents);
            prefs(c).edit().putString("events",events.toString()).apply();
            sync(c);
        } catch (JSONException ignored) {}
    }

    private static void addRiseSet(JSONArray out,String prefix,String name,long time) throws JSONException {
        if (time<=0) return;
        String key=prefix+":"+name+":"+Math.round(time/300_000.0);
        out.put(new JSONObject().put("key",key).put("label",name).put("time",time));
    }

    static synchronized void updatePasses(Context c,String group,String passesJson) {
        String category="ISS".equals(group)?"iss":"Starlink".equals(group)?"starlink":null;
        if (category==null) return;
        try {
            JSONArray raw=new JSONArray(passesJson), clean=new JSONArray();
            for (int i=0;i<raw.length();i++) {
                JSONObject p=raw.optJSONObject(i);
                if (p==null) continue;
                long start=p.optLong("start",0);
                String label=p.optString("label","");
                if (start<=0 || label.isEmpty()) continue;
                String key=group+":"+Math.round(start/300_000.0);
                clean.put(new JSONObject().put("key",key).put("label",label).put("time",start));
            }
            JSONObject events=loadEvents(c);
            events.put(category,clean);
            prefs(c).edit().putString("events",events.toString()).apply();
            sync(c);
        } catch (JSONException ignored) {}
    }

    static synchronized void clearPasses(Context c) {
        try {
            JSONObject events=loadEvents(c);
            events.put("iss",new JSONArray()).put("starlink",new JSONArray());
            prefs(c).edit().putString("events",events.toString()).apply();
            sync(c);
        } catch (JSONException ignored) {}
    }

    private static JSONObject loadEvents(Context c) {
        try { return new JSONObject(prefs(c).getString("events","{}")); }
        catch (JSONException e) { return new JSONObject(); }
    }

    /** Pure planning function so desktop unit tests can verify filtering, dedupe, lead time, and caps without Android stubs. */
    static List<Item> planEntries(Set<String> enabled,int lead,List<Entry> entries,long now) {
        if (lead!=0 && lead!=5 && lead!=10 && lead!=30) lead=10;
        if (enabled==null || enabled.isEmpty() || entries==null) return Collections.emptyList();
        long leadMs=lead*60_000L;
        Map<String,Item> byUri=new LinkedHashMap<>();
        for (Entry e:entries) {
            if (e==null || !enabled.contains(e.category)) continue;
            if (e.time<=now || e.key==null || e.key.isEmpty() || e.label==null || e.label.isEmpty()) continue;
            long fireAt=e.time-leadMs;
            if (fireAt<=now-PAST_GRACE_MS) continue;
            String safeKey=e.key.replaceAll("[^A-Za-z0-9._:-]","_");
            String uri="sky://alert/"+e.category+"/"+safeKey+"/"+lead;
            String text=lead==0 ? e.label+" · starting now" : e.label+" (in "+lead+" min)";
            long scheduled=Math.max(fireAt,now+1000L);
            byUri.put(uri,new Item(uri,e.category,labelOf(e.category),text,e.time,scheduled));
        }
        List<Item> items=new ArrayList<>(byUri.values());
        items.sort(Comparator.comparingLong(a -> a.fireAt));
        return items.size()>MAX_ALARMS ? items.subList(0,MAX_ALARMS) : items;
    }

    static List<Item> plan(JSONObject config,JSONObject events,long now) {
        int lead=config.optInt("lead",10);
        JSONObject on=config.optJSONObject("on");
        if (on==null) return Collections.emptyList();
        Set<String> enabled=new HashSet<>();
        List<Entry> entries=new ArrayList<>();
        for (String cat:CATEGORIES) {
            if (!on.optBoolean(cat,false)) continue;
            enabled.add(cat);
            JSONArray list=events.optJSONArray(cat);
            if (list==null) continue;
            for (int i=0;i<list.length();i++) {
                JSONObject e=list.optJSONObject(i);
                if (e==null) continue;
                entries.add(new Entry(cat,e.optString("key",""),e.optString("label",""),e.optLong("time",0)));
            }
        }
        return planEntries(enabled,lead,entries,now);
    }

    static synchronized void sync(Context c) {
        NotificationManager nm=c.getSystemService(NotificationManager.class);
        AlarmManager am=c.getSystemService(AlarmManager.class);
        SharedPreferences p=prefs(c);
        JSONArray prev;
        try { prev=new JSONArray(p.getString("scheduled","[]")); }
        catch (JSONException e) { prev=new JSONArray(); }

        boolean allowed=nm!=null && nm.areNotificationsEnabled();
        List<Item> wanted=allowed ? plan(loadConfig(c),loadEvents(c),System.currentTimeMillis()) : Collections.emptyList();
        Set<String> keep=new HashSet<>();
        for (Item it:wanted) keep.add(it.uri);

        // Cancel previously scheduled auto-alerts that are no longer wanted.
        for (int i=0;i<prev.length();i++) {
            String oldUri=prev.optString(i,"");
            if (!oldUri.isEmpty() && !keep.contains(oldUri)) Reminder.cancel(c,oldUri);
        }

        // Schedule desired alerts (never touches manual sky://reminder/* alarms).
        JSONArray next=new JSONArray();
        if (am!=null) for (Item it:wanted) {
            Intent intent=new Intent(c,Reminder.class).setData(Uri.parse(it.uri));
            intent.putExtra("title",it.title).putExtra("name",it.text);
            PendingIntent pi=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,it.fireAt,pi);
            next.put(it.uri);
        }
        p.edit().putString("scheduled",next.toString()).apply();
    }

    static JSONObject state(Context c,boolean denied) {
        try {
            JSONObject cfg=loadConfig(c);
            NotificationManager nm=c.getSystemService(NotificationManager.class);
            boolean allowed=nm!=null && nm.areNotificationsEnabled();
            List<Item> items=allowed ? plan(cfg,loadEvents(c),System.currentTimeMillis()) : Collections.emptyList();
            JSONObject out=new JSONObject()
                .put("config",cfg)
                .put("allowed",allowed)
                .put("denied",denied)
                .put("count",items.size());
            if (!items.isEmpty()) {
                Item first=items.get(0);
                out.put("nextTime",first.fireAt).put("nextLabel",first.text);
            }
            return out;
        } catch (JSONException e) {
            return new JSONObject();
        }
    }
}
