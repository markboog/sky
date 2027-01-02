package org.markboog.sky;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Fetches a private iCal link the user pasted into a native dialog (never web
 * content). Https only, no userinfo, redirects re-validated the same way, size
 * capped, and the body is only ever parsed as a calendar. Hosts are not
 * allowlisted or private-IP blocked: the subscription is user-configured and
 * may legitimately be self-hosted; see .snyk. Web.java, which fetches URLs
 * from web content, does block non-public addresses.
 * Fetches a private iCal link. Never put the address in a log or an error message: anyone who has it can read the calendar. */
final class Download {
    static final int LIMIT=5_000_000;
    final String text,tag;
    private Download(String text,String tag) { this.text=text; this.tag=tag; }

    /** Turns a pasted link into an https address, or throws. */
    static String address(String pasted) throws IOException {
        String link=pasted.trim();
        if (link.toLowerCase(Locale.ROOT).startsWith("webcal://")) link="https://"+link.substring(9);
        return check(link).toString();
    }
    private static URL check(String link) throws IOException {
        URL url;
        try {
            url=new URL(link);
            url.toURI();
        } catch (MalformedURLException | URISyntaxException e) { throw new IOException("Not a link"); }
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getHost().isEmpty() || url.getUserInfo()!=null)
            throw new IOException("Not a secure link");
        return url;
    }

    /** Returns the calendar, or null if it has not changed since the copy marked with this tag. */
    static Download get(String link,String tag) throws IOException {
        URL url=check(link);
        for (int hop=0;hop<5;hop++) {
            HttpURLConnection c=(HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            if (tag!=null) c.setRequestProperty("If-None-Match",tag);
            try {
                int code=c.getResponseCode();
                if (code==304 && tag!=null) return null;
                if (code==301 || code==302 || code==303 || code==307 || code==308) {
                    String next=c.getHeaderField("Location");
                    if (next==null) throw new IOException("Bad redirect");
                    try { url=check(new URL(url,next).toString()); }
                    catch (MalformedURLException e) { throw new IOException("Bad redirect"); }
                    continue;
                }
                if (code!=200) throw new IOException("Request failed");
                return new Download(calendar(c.getInputStream()),c.getHeaderField("ETag"));
            } finally { c.disconnect(); }
        }
        throw new IOException("Too many redirects");
    }
    private static String calendar(InputStream in) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] part=new byte[16384];
        for (int n;(n=in.read(part))>0;) {
            out.write(part,0,n);
            if (out.size()>LIMIT) throw new IOException("Too large");
        }
        String text=new String(out.toByteArray(),StandardCharsets.UTF_8).replace("\uFEFF","").trim();
        // The ending is checked too, so half a download never replaces a good copy.
        String upper=text.toUpperCase(Locale.ROOT);
        if (!upper.startsWith("BEGIN:VCALENDAR") || !upper.endsWith("END:VCALENDAR")) throw new IOException("Not a calendar");
        return text;
    }
}
