package org.markboog.sky;

import java.io.*;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import org.json.*;

/** Newsletter feeds, and finding new writers on Substack. */
final class Writers {
    private static final int FEWEST=10, MOST=30, PLENTY=1_500_000;
    private static final long GAP=1500;
    private static long last;

    /** The newest articles of a feed. A copy is kept, so reading works offline. */
    static String feed(File cache,String link,long fresh) throws IOException {
        Web.check(link);
        File dir=new File(cache,"feeds"), file=new File(dir,name(link));
        if (file.exists() && System.currentTimeMillis()-file.lastModified()<fresh) return read(file);
        try {
            String xml=shorten(new String(Web.get(link,12_000_000,null),StandardCharsets.UTF_8));
            dir.mkdirs();
            File part=File.createTempFile("feed",".part",dir);
            Files.write(part.toPath(),xml.getBytes(StandardCharsets.UTF_8));
            Files.move(part.toPath(),file.toPath(),StandardCopyOption.REPLACE_EXISTING);
            return xml;
        } catch (IOException e) {
            if (file.exists()) return read(file);
            throw e;
        }
    }
    private static String read(File file) throws IOException { return new String(Files.readAllBytes(file.toPath()),StandardCharsets.UTF_8); }
    static String name(String link) throws IOException {
        try {
            StringBuilder out=new StringBuilder();
            for (byte b:java.security.MessageDigest.getInstance("SHA-256").digest(link.getBytes(StandardCharsets.UTF_8))) out.append(String.format("%02x",b));
            return out.substring(0,32)+".xml";
        } catch (java.security.NoSuchAlgorithmException e) { throw new IOException(e); }
    }
    /** Keeps the first articles only. Some feeds are many megabytes long. */
    static String shorten(String xml) throws IOException {
        boolean rdf=xml.contains("</rdf:RDF>"), rss=rdf || xml.contains("</channel>");
        if (!rss && !xml.contains("</feed>")) throw new IOException("Not a feed");
        String close=rss?"</item>":"</entry>";
        int at=-1;
        for (int i=0;i<MOST && (i<FEWEST || at<PLENTY);i++) {
            int next=xml.indexOf(close,at<0?0:at);
            if (next<0) return xml;
            at=next+close.length();
        }
        return xml.substring(0,at)+(rdf?"</rdf:RDF>":rss?"</channel></rss>":"</feed>");
    }

    /** The feed addresses that a website lists for itself. */
    static JSONArray find(String site) throws IOException {
        return new JSONArray(feeds(new String(Web.get(site,6_000_000,"text/html.*"),StandardCharsets.UTF_8),site));
    }
    static java.util.List<String> feeds(String html,String site) throws IOException {
        java.util.List<String> out=new java.util.ArrayList<>();
        java.util.regex.Matcher tag=java.util.regex.Pattern.compile("(?i)<link\\b[^>]*>").matcher(html);
        while (tag.find() && out.size()<5) {
            String t=tag.group();
            if (!t.matches("(?is).*type=[\"']?application/(rss|atom)\\+xml.*") || t.toLowerCase(java.util.Locale.ROOT).contains("comments")) continue;
            java.util.regex.Matcher link=java.util.regex.Pattern.compile("(?i)href=[\"']([^\"']+)").matcher(t);
            if (link.find()) try { out.add(Web.check(new java.net.URL(new java.net.URL(site),decode(link.group(1))).toString()).toString()); } catch (IOException e) { /* Not a usable address. */ }
        }
        return out;
    }

    /** Swaps each article's text for its length, first picture and whether it stops at a paywall. Whole feeds are too much work for the page. */
    static String outline(String xml) {
        for (String tag:new String[]{"content:encoded","content"}) {
            StringBuilder out=new StringBuilder();
            int from=0;
            while (true) {
                int open=xml.indexOf("<"+tag,from), start=open<0?-1:xml.indexOf('>',open), end=start<0?-1:xml.indexOf("</"+tag+">",start);
                if (end<0) break;
                char after=xml.charAt(open+tag.length()+1);
                if (after!='>' && !Character.isWhitespace(after)) { out.append(xml,from,start+1); from=start+1; continue; }
                String html=xml.substring(start+1,end);
                if (!html.contains("<![CDATA[")) html=html.replace("&lt;","<").replace("&gt;",">").replace("&quot;","\"").replace("&amp;","&");
                String words=html.replaceAll("<[^>]*>"," ").replace("]]>"," ").replaceAll("(\\s|&nbsp;|&#160;)+"," ").trim();
                java.util.regex.Matcher image=java.util.regex.Pattern.compile("<img[^>]*\\ssrc=\"(https://[^\"<>]+)\"").matcher(html);
                out.append(xml,from,open).append("<skywords>").append(words.isEmpty()?0:words.split(" ").length).append("</skywords>");
                if (words.toLowerCase(java.util.Locale.ROOT).endsWith("read more")) out.append("<skypaid>1</skypaid>");
                if (image.find()) out.append("<skycover>").append(image.group(1).replace("&amp;","&").replace("&","&amp;")).append("</skycover>");
                from=end+tag.length()+3;
            }
            xml=out.append(xml,from,xml.length()).toString();
        }
        return xml;
    }

    /** A feed holding one article only, or null if it is not there. */
    static String single(String xml,String link) {
        String[] parts=xml.split("(?=<item[ >])|(?=<entry[ >])");
        for (int i=1;i<parts.length;i++) if (has(parts[i],link)) {
            String close=parts[i].startsWith("<item")?"</item>":"</entry>";
            int end=parts[i].indexOf(close);
            if (end<0) return null;
            boolean rdf=xml.contains("</rdf:RDF>");
            return parts[0]+parts[i].substring(0,end+close.length())+(rdf?"</rdf:RDF>":close.equals("</item>")?"</channel></rss>":"</feed>");
        }
        return null;
    }
    private static boolean has(String part,String link) {
        java.util.regex.Matcher own=java.util.regex.Pattern.compile("<link[^>]*?(?:href=\"([^\"]*)\"|>\\s*(?:<!\\[CDATA\\[)?([^<\\]]*))").matcher(part);
        while (own.find()) {
            String at=(own.group(1)!=null ? own.group(1) : own.group(2)).trim();
            if (at.equals(link) || at.equals(link.replace("&","&amp;"))) return true;
        }
        return false;
    }
    /** One article. With keep, a copy stays on the phone after the feed has moved on. */
    static String article(File files,String feed,String link,boolean keep) throws IOException {
        File dir=new File(files,"kept"), file=new File(dir,name(link));
        if (file.exists()) return read(file);
        String found=single(feed(files,feed,60000000000L),link);
        if (found==null) found=single(feed(files,feed,300000),link);
        if (found==null) throw new IOException("Gone");
        if (keep) {
            dir.mkdirs();
            File part=File.createTempFile("article",".part",dir);
            Files.write(part.toPath(),found.getBytes(StandardCharsets.UTF_8));
            Files.move(part.toPath(),file.toPath(),StandardCopyOption.REPLACE_EXISTING);
        }
        return found;
    }

    /** The plain words of the wanted articles, each cut at a sentence once it is long enough. */
    static JSONObject texts(File files,String feed,JSONArray links,int limit) throws IOException, JSONException {
        String xml=feed(files,feed,60000000000L);
        JSONObject out=new JSONObject();
        for (int i=0;i<links.length();i++) {
            String link=links.getString(i), words=plain(xml,link,limit);
            File kept=new File(new File(files,"kept"),name(link));
            if (words.isEmpty() && kept.exists()) words=plain(read(kept),link,limit);
            if (!words.isEmpty()) out.put(links.getString(i),words);
        }
        return out;
    }
    static String plain(String xml,String link,int limit) {
        for (String part:xml.split("(?=<item[ >])|(?=<entry[ >])")) {
            if (!part.startsWith("<item") && !part.startsWith("<entry")) continue;
            if (!has(part,link)) continue;
            for (String tag:new String[]{"content:encoded","content","description","summary"}) {
                java.util.regex.Matcher open=java.util.regex.Pattern.compile("<"+tag+"(\\s[^>]*)?>").matcher(part);
                if (!open.find()) continue;
                int end=part.indexOf("</"+tag+">",open.end());
                if (end<0) continue;
                String html=part.substring(open.end(),end);
                html=html.contains("<![CDATA[") ? html.replace("<![CDATA[","").replace("]]>","") : decode(html);
                String words=decode(html.replaceAll("(?is)<(script|style)[^>]*>.*?</\\1>"," ").replaceAll("(?i)</(p|h\\d|li|blockquote|div)>","\n").replaceAll("<[^>]*>"," "))
                    .replaceAll("[ \\t\\x0B\\f\\r\u00a0]+"," ").replaceAll(" ?\n[ \n]*","\n").trim();
                if (words.isEmpty()) continue;
                if (words.length()<=limit) return words;
                int stop=words.lastIndexOf(". ",limit);
                return words.substring(0,stop>limit/2?stop+1:limit)+" […]";
            }
        }
        return "";
    }
    private static String decode(String s) {
        java.util.regex.Matcher m=java.util.regex.Pattern.compile("&#(x?)([0-9a-fA-F]{1,6});").matcher(s);
        StringBuffer out=new StringBuffer();
        while (m.find()) {
            int code;
            try { code=Integer.parseInt(m.group(2),m.group(1).isEmpty()?10:16); } catch (NumberFormatException e) { code=' '; }
            m.appendReplacement(out,java.util.regex.Matcher.quoteReplacement(Character.isValidCodePoint(code) ? new String(Character.toChars(code)) : " "));
        }
        return m.appendTail(out).toString().replace("&nbsp;"," ").replace("&lt;","<").replace("&gt;",">").replace("&quot;","\"").replace("&apos;","'").replace("&amp;","&");
    }

    /** One request at a time with a pause between, because Substack turns away apps that ask too fast. */
    private static synchronized String ask(String link,int limit) throws IOException {
        long wait=last+GAP-System.currentTimeMillis();
        try { if (wait>0) Thread.sleep(wait); } catch (InterruptedException e) { throw new InterruptedIOException(); }
        try { return new String(Web.get(link,limit,"application/json.*"),StandardCharsets.UTF_8); }
        finally { last=System.currentTimeMillis(); }
    }
    static JSONArray search(String words) throws IOException, JSONException {
        JSONArray found=new JSONObject(ask("https://substack.com/api/v1/profile/search?page=0&query="+URLEncoder.encode(words,"UTF-8"),12_000_000)).getJSONArray("results"), out=new JSONArray();
        for (int i=0;i<found.length();i++) {
            JSONObject person=found.getJSONObject(i), publication=person.optJSONObject("primaryPublication");
            if (publication==null) continue;
            JSONObject w=writer(publication);
            w.put("author",text(person,"name")).put("bio",text(person,"bio")).put("photo",text(person,"photo_url")).put("readers",text(person,"subscriberCountString"));
            out.put(w);
        }
        return out;
    }
    static JSONArray genres() throws IOException, JSONException {
        JSONArray found=new JSONArray(ask("https://substack.com/api/v1/categories",3_000_000)), out=new JSONArray();
        for (int i=0;i<found.length();i++) out.put(new JSONObject().put("id",found.getJSONObject(i).get("id")).put("name",text(found.getJSONObject(i),"name")));
        return out;
    }
    static JSONArray genre(int id) throws IOException, JSONException {
        JSONArray found=new JSONObject(ask("https://substack.com/api/v1/category/public/"+id+"/all?page=0",12_000_000)).getJSONArray("publications"), out=new JSONArray();
        for (int i=0;i<found.length();i++) out.put(writer(found.getJSONObject(i)));
        return out;
    }
    /** The newsletters that this one recommends to its readers. */
    static JSONArray likes(String host,long id) throws IOException, JSONException {
        if (!host.matches("[a-zA-Z0-9.-]{4,120}")) throw new IOException("Not a site");
        String site="https://"+host+"/api/v1/";
        if (id<=0) id=new JSONObject(ask(site+"archive?sort=new&limit=1",3_000_000)).getJSONArray("posts").getJSONObject(0).getLong("publication_id");
        JSONArray found=new JSONArray(ask(site+"recommendations/from/"+id,6_000_000)), out=new JSONArray();
        for (int i=0;i<found.length();i++) {
            JSONObject p=found.getJSONObject(i).optJSONObject("recommendedPublication");
            if (p!=null) out.put(writer(p));
        }
        return out;
    }
    private static JSONObject writer(JSONObject p) throws JSONException {
        String host=text(p,"custom_domain"), photo=text(p,"author_photo_url");
        JSONObject author=p.optJSONObject("author");
        String name=text(p,"author_name"), bio=text(p,"author_bio");
        if (author!=null) {
            if (name.isEmpty()) name=text(author,"name");
            if (photo.isEmpty()) photo=text(author,"photo_url");
            if (bio.trim().isEmpty()) bio=text(author,"bio");
        }
        return new JSONObject().put("id",p.optLong("id")).put("host",host.isEmpty() ? text(p,"subdomain")+".substack.com" : host).put("title",text(p,"name"))
            .put("about",text(p,"hero_text")).put("author",name).put("bio",bio).put("photo",photo.isEmpty() ? text(p,"logo_url") : photo);
    }
    private static String text(JSONObject from,String key) { return from.isNull(key) ? "" : from.optString(key); }
}
