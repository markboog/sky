package org.markboog.sky;

import java.io.*;
import java.net.*;

/** Fetches public pages. Only https, and never an address on the phone or the home network. */
final class Web {
    static final class Busy extends IOException { Busy() { super("Busy"); } }

    static URL check(String link) throws IOException {
        URL url;
        try { url=new URL(link); url.toURI(); }
        catch (MalformedURLException | URISyntaxException e) { throw new IOException("Not a link"); }
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getHost().isEmpty() || url.getUserInfo()!=null || (url.getPort()!=-1 && url.getPort()!=443))
            throw new IOException("Not a secure link");
        return url;
    }
    static boolean isPublic(InetAddress a) {
        byte[] b=a.getAddress();
        boolean local=a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress() || a.isMulticastAddress();
        if (b.length==4) return !local && !(b[0]==100 && (b[1]&0xc0)==64);
        return !local && (b[0]&0xfe)!=0xfc;
    }
    static byte[] get(String link,int limit,String types) throws IOException {
        URL url=check(link);
        for (int hop=0;hop<5;hop++) {
            for (InetAddress a:InetAddress.getAllByName(url.getHost())) if (!isPublic(a)) throw new IOException("Not a public address");
            HttpURLConnection c=(HttpURLConnection) url.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(10000);
            c.setReadTimeout(20000);
            c.setRequestProperty("User-Agent","Mozilla/5.0 (Android) SkyWeather/1.6");
            try {
                int code=c.getResponseCode();
                if (code==301 || code==302 || code==303 || code==307 || code==308) {
                    String next=c.getHeaderField("Location");
                    if (next==null) throw new IOException("Bad redirect");
                    url=check(new URL(url,next).toString());
                    continue;
                }
                if (code==429) throw new Busy();
                String type=String.valueOf(c.getContentType()).toLowerCase(java.util.Locale.ROOT);
                if (code!=200 || (types!=null && !type.matches(types))) throw new IOException("Request failed");
                ByteArrayOutputStream out=new ByteArrayOutputStream();
                byte[] part=new byte[16384];
                try (InputStream in=unpacked(c.getInputStream())) {
                    for (int n;(n=in.read(part))>0;) {
                        out.write(part,0,n);
                        if (out.size()>limit) throw new IOException("Too large");
                    }
                }
                return out.toByteArray();
            } finally { c.disconnect(); }
        }
        throw new IOException("Too many redirects");
    }
    /** Some sites send compressed pages without being asked to. */
    static InputStream unpacked(InputStream from) throws IOException {
        PushbackInputStream in=new PushbackInputStream(from,2);
        byte[] start=new byte[2];
        int n=0;
        for (int got;n<2 && (got=in.read(start,n,2-n))>0;) n+=got;
        if (n>0) in.unread(start,0,n);
        return n==2 && start[0]==0x1f && start[1]==(byte)0x8b ? new java.util.zip.GZIPInputStream(in) : in;
    }
}
