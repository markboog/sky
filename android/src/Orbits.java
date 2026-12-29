package org.markboog.sky;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import org.json.*;

/** Caches orbital TLEs politely on disk, trims Starlink to the latest launch, and falls back when CelesTrak throttles. */
final class Orbits {
    private static final long ISS_FRESH_MS=2*3600_000L;
    private static final long STARLINK_FRESH_MS=6*3600_000L;
    private static final long RETRY_GAP_MS=2*3600_000L;
    private static final long MAX_STALE_MS=5*86400_000L;
    private static final int MAX_SATS=40;

    /** Pure-Java helper: keeps the latest Starlink launch (plus previous if sparse), up to maxSats. */
    static String trimStarlink(String raw,int maxSats) {
        if (raw==null || raw.trim().isEmpty()) return "";
        String[] lines=raw.trim().split("\\r?\\n");
        TreeMap<String,List<String>> byLaunch=new TreeMap<>(Comparator.reverseOrder());
        for (int i=0;i+2<lines.length;i+=3) {
            String name=lines[i].trim(), l1=lines[i+1].trim(), l2=lines[i+2].trim();
            if (!name.startsWith("STARLINK") || !l1.startsWith("1 ") || !l2.startsWith("2 ") || l1.length()<14) continue;
            String launch=l1.substring(9,14);
            if (!launch.matches("\\d{5}")) continue;
            byLaunch.computeIfAbsent(launch,k -> new ArrayList<>()).add(name+"\n"+l1+"\n"+l2);
        }
        if (byLaunch.isEmpty()) return "";
        StringBuilder out=new StringBuilder();
        int added=0, groupsTaken=0;
        for (List<String> group:byLaunch.values()) {
            for (String entry:group) {
                if (added>=maxSats) break;
                if (out.length()>0) out.append('\n');
                out.append(entry);
                added++;
            }
            groupsTaken++;
            if (groupsTaken>=2 || added>=12 || added>=maxSats) break;
        }
        return out.toString();
    }

    static String fetch(File filesDir,String group) throws IOException {
        boolean starlink="Starlink".equals(group);
        if (!starlink && !"ISS".equals(group)) throw new IOException("Unknown group");
        File dir=new File(filesDir,"orbits");
        File cache=new File(dir,group+".tle");
        File attempt=new File(dir,group+".attempt");
        long now=System.currentTimeMillis();
        long freshMs=starlink ? STARLINK_FRESH_MS : ISS_FRESH_MS;
        if (cache.isFile() && now-cache.lastModified()<freshMs) {
            String cached=read(cache);
            if (!cached.isEmpty()) return cached;
        }
        // Respect CelesTrak's 2-hour repeat policy when a recent attempt happened.
        boolean celestrakAllowed=!attempt.isFile() || now-attempt.lastModified()>=RETRY_GAP_MS;
        String result="";
        if (starlink) {
            if (celestrakAllowed) {
                mark(dir,attempt);
                for (String url:new String[]{
                    "https://celestrak.org/NORAD/elements/supplemental/sup-gp.php?FILE=starlink&FORMAT=tle",
                    "https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=TLE"
                }) {
                    try {
                        result=trimStarlink(Main.download(url),MAX_SATS);
                        if (!result.isEmpty()) break;
                    } catch (IOException ignored) {}
                }
            }
            if (result.isEmpty()) {
                try { result=fromMirror(); }
                catch (IOException | JSONException ignored) {}
            }
        } else if (celestrakAllowed) {
            mark(dir,attempt);
            try { result=Main.download("https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE").trim(); }
            catch (IOException ignored) {}
        }
        if (!result.isEmpty()) {
            dir.mkdirs();
            File tmp=File.createTempFile(group,".part",dir);
            Files.write(tmp.toPath(),result.getBytes(StandardCharsets.UTF_8));
            Files.move(tmp.toPath(),cache.toPath(),StandardCopyOption.REPLACE_EXISTING);
            return result;
        }
        if (cache.isFile() && now-cache.lastModified()<MAX_STALE_MS) {
            String stale=read(cache);
            if (!stale.isEmpty()) return stale;
        }
        throw new IOException("Unavailable");
    }

    /** Fallback mirror when CelesTrak throttles an IP with HTTP 403. */
    private static String fromMirror() throws IOException, JSONException {
        StringBuilder raw=new StringBuilder();
        for (int page=1;page<=5;page++) {
            String url="https://tle.ivanstanojevic.me/api/tle/?search=STARLINK-38&page="+page+"&page_size=20";
            JSONObject doc=new JSONObject(Main.download(url));
            JSONArray members=doc.optJSONArray("member");
            if (members==null || members.length()==0) break;
            for (int i=0;i<members.length();i++) {
                JSONObject m=members.optJSONObject(i);
                if (m==null) continue;
                String name=m.optString("name",""), l1=m.optString("line1",""), l2=m.optString("line2","");
                if (!name.isEmpty() && l1.startsWith("1 ") && l2.startsWith("2 ")) {
                    if (raw.length()>0) raw.append('\n');
                    raw.append(name).append('\n').append(l1).append('\n').append(l2);
                }
            }
            if (members.length()<20) break;
            try { Thread.sleep(300); } catch (InterruptedException e) { break; }
        }
        return trimStarlink(raw.toString(),MAX_SATS);
    }

    private static void mark(File dir,File file) {
        try {
            dir.mkdirs();
            Files.write(file.toPath(),Long.toString(System.currentTimeMillis()).getBytes(StandardCharsets.UTF_8));
        } catch (IOException ignored) {}
    }

    private static String read(File file) throws IOException {
        return new String(Files.readAllBytes(file.toPath()),StandardCharsets.UTF_8).trim();
    }
}
