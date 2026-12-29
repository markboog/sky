package org.markboog.sky;

import android.content.*;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** One iCal subscription. The link and the last good copy stay in the app's private storage. */
final class Feed {
    private static final long FRESH=60*60*1000;
    private static int change; // Counts saves and removals, so a slower, older download never undoes a newer choice.

    private static SharedPreferences store(Context c) {
        return c.getSharedPreferences("feed",Context.MODE_PRIVATE);
    }
    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getFilesDir(),"feed.ics"));
    }
    private static void keep(Context c,String link,Download d) throws IOException {
        AtomicFile file=file(c);
        FileOutputStream out=file.startWrite();
        try {
            out.write(d.text.getBytes(StandardCharsets.UTF_8));
            file.finishWrite(out);
        } catch (IOException e) { file.failWrite(out); throw e; }
        store(c).edit().putString("link",link).putString("tag",d.tag).putLong("updated",System.currentTimeMillis()).apply();
    }
    // Downloads run outside the lock: the page waits on it when it calls keepDays.
    /** Replaces the subscription only once the new link has returned a calendar. */
    static void save(Context c,String pasted) throws IOException {
        int mine;
        synchronized (Feed.class) { mine=++change; }
        String link=Download.address(pasted);
        Download d=Download.get(link,null);
        synchronized (Feed.class) { if (mine==change) keep(c,link,d); }
    }
    static synchronized void remove(Context c) {
        change++;
        store(c).edit().remove("link").remove("tag").remove("updated").apply(); // keepDays clears the days next.
        file(c).delete();
    }
    static boolean saved(Context c) { return store(c).contains("link"); }
    static boolean stale(Context c) {
        long age=System.currentTimeMillis()-store(c).getLong("updated",0);
        return saved(c) && (age<0 || age>FRESH);
    }
    static void refresh(Context c) throws IOException {
        SharedPreferences p=store(c);
        String link,tag;
        int mine;
        synchronized (Feed.class) {
            if (!stale(c)) return;
            mine=change;
            link=p.getString("link","");
            tag=file(c).getBaseFile().exists()?p.getString("tag",null):null;
        }
        Download d=Download.get(link,tag);
        synchronized (Feed.class) {
            if (mine!=change) return;
            if (d==null) p.edit().putLong("updated",System.currentTimeMillis()).apply();
            else keep(c,link,d);
        }
    }
    /** What the page needs. The link itself is never included. */
    static synchronized JSONObject state(Context c,String problem) throws JSONException {
        String source=null;
        if (saved(c)) {
            try { source=new String(file(c).readFully(),StandardCharsets.UTF_8); }
            catch (IOException e) { store(c).edit().remove("updated").remove("tag").apply(); }
        }
        return new JSONObject().put("saved",saved(c)).put("source",source==null?JSONObject.NULL:source)
            .put("updated",store(c).getLong("updated",0)).put("problem",problem==null?JSONObject.NULL:problem);
    }
    /** Days the page matched for Red Moon. Returns true if they changed. */
    static synchronized boolean keepDays(Context c,JSONArray days) {
        String value=saved(c)?days.toString():"[]";
        if (store(c).getString("days","[]").equals(value)) return false;
        store(c).edit().putString("days",value).apply();
        return true;
    }
    static Set<Long> days(Context c,long from,long to) {
        Set<Long> days=new TreeSet<>();
        try {
            JSONArray saved=new JSONArray(store(c).getString("days","[]"));
            for (int i=0;i<saved.length();i++) if (saved.getLong(i)>=from && saved.getLong(i)<to) days.add(saved.getLong(i));
        } catch (JSONException ignored) {}
        return days;
    }
}
