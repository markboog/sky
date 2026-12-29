package org.markboog.sky;

import android.Manifest;
import android.accounts.Account;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.os.Bundle;
import android.provider.CalendarContract;
import java.util.*;
import org.json.*;

/**
 * Keeps the chosen phone calendars switched on. Google's app can show a calendar while Android's copy is off,
 * and then no other app gets its events. This is the only code that writes to the calendar store, and it
 * writes two switches of a calendar, never an event.
 */
final class Calendars {
    private static final String[] COLUMNS={CalendarContract.Calendars._ID,CalendarContract.Calendars.ACCOUNT_NAME,
        CalendarContract.Calendars.ACCOUNT_TYPE,CalendarContract.Calendars.OWNER_ACCOUNT,
        CalendarContract.Calendars.CALENDAR_DISPLAY_NAME,CalendarContract.Calendars.SYNC_EVENTS,CalendarContract.Calendars.VISIBLE};

    private static final class Row {
        long id;
        String account,type,owner,name;
        boolean on;
        /** Survives the phone numbering its calendars afresh. */
        String key() { return type+"\n"+account+"\n"+owner; }
    }
    static boolean writable(Context c) {
        return CalendarData.permitted(c) && c.checkSelfPermission(Manifest.permission.WRITE_CALENDAR)==PackageManager.PERMISSION_GRANTED;
    }
    /** Calendar key to true (keep on) or false (leave alone and hide in Sky). */
    private static SharedPreferences choices(Context c) {
        return c.getSharedPreferences("calendars",Context.MODE_PRIVATE);
    }
    private static List<Row> rows(Context c) {
        List<Row> rows=new ArrayList<>();
        try (Cursor q=c.getContentResolver().query(CalendarContract.Calendars.CONTENT_URI,COLUMNS,null,null,
                CalendarContract.Calendars.CALENDAR_DISPLAY_NAME+" COLLATE NOCASE")) {
            while (q!=null && q.moveToNext()) {
                Row r=new Row();
                r.id=q.getLong(0); r.account=q.getString(1); r.type=q.getString(2); r.owner=q.getString(3);
                r.name=q.isNull(4)?"Untitled":q.getString(4);
                r.on=q.getInt(5)==1 && q.getInt(6)==1;
                rows.add(r);
            }
        }
        return rows;
    }
    private static boolean turnOn(Context c,Row r) {
        ContentValues v=new ContentValues();
        v.put(CalendarContract.Calendars.SYNC_EVENTS,1);
        v.put(CalendarContract.Calendars.VISIBLE,1);
        if (c.getContentResolver().update(ContentUris.withAppendedId(CalendarContract.Calendars.CONTENT_URI,r.id),v,null,null)==0) return false;
        if (!CalendarContract.ACCOUNT_TYPE_LOCAL.equals(r.type)) {
            Bundle now=new Bundle();
            now.putBoolean(ContentResolver.SYNC_EXTRAS_MANUAL,true);
            now.putBoolean(ContentResolver.SYNC_EXTRAS_EXPEDITED,true);
            ContentResolver.requestSync(new Account(r.account,r.type),CalendarContract.AUTHORITY,now);
        }
        return true;
    }
    /** Calendars that are on now are kept on from then on, unless unticked in Sky. Returns how many had to be turned back on. */
    static synchronized int repair(Context c) {
        if (!writable(c)) return 0;
        SharedPreferences chosen=choices(c);
        SharedPreferences.Editor learn=chosen.edit();
        int repaired=0;
        for (Row r:rows(c)) {
            if (r.on) { if (!chosen.contains(r.key())) learn.putBoolean(r.key(),true); }
            else if (chosen.getBoolean(r.key(),false) && turnOn(c,r)) repaired++;
        }
        learn.apply();
        return repaired;
    }
    static synchronized boolean choose(Context c,long id,boolean on) {
        if (!writable(c)) return false;
        for (Row r:rows(c)) if (r.id==id) {
            choices(c).edit().putBoolean(r.key(),on).apply();
            return !on || r.on || turnOn(c,r);
        }
        return false;
    }
    static Set<Long> hidden(Context c) {
        SharedPreferences chosen=choices(c);
        Set<Long> ids=new HashSet<>();
        for (Row r:rows(c)) if (!chosen.getBoolean(r.key(),true)) ids.add(r.id);
        return ids;
    }
    static JSONObject state(Context c,int repaired) throws JSONException {
        JSONArray list=new JSONArray();
        SharedPreferences chosen=choices(c);
        if (CalendarData.permitted(c)) for (Row r:rows(c))
            list.put(new JSONObject().put("id",r.id).put("name",r.name).put("account",r.account).put("on",chosen.getBoolean(r.key(),r.on)));
        return new JSONObject().put("allowed",writable(c)).put("repaired",repaired).put("list",list);
    }
}
