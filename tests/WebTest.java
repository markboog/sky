package org.markboog.sky;

import java.io.IOException;
import java.net.InetAddress;

/** Checks which addresses the reading list may contact, and that long feeds are cut cleanly. */
public final class WebTest {
    private static int count;
    private static void check(boolean ok,String what) { if (!ok) throw new AssertionError(what); count++; }
    private static boolean refused(String link) { try { Web.check(link); return false; } catch (IOException e) { return true; } }
    public static void main(String[] args) throws Exception {
        check(!refused("https://example.com/feed"),"https");
        for (String bad:new String[]{"http://example.com/feed","file:///etc/hosts","https://user:x@example.com/","https://example.com:8443/","nonsense","https:///x"}) check(refused(bad),bad);
        for (String home:new String[]{"127.0.0.1","10.1.2.3","192.168.1.1","172.16.0.9","169.254.1.1","100.64.0.1","0.0.0.0","::1","fe80::1","fd00::1"}) check(!Web.isPublic(InetAddress.getByName(home)),home);
        for (String far:new String[]{"1.1.1.1","100.128.0.1","2606:4700::1111"}) check(Web.isPublic(InetAddress.getByName(far)),far);
        try { Web.get("https://127.0.0.1/",100,null); check(false,"home address"); } catch (IOException e) { check(e.getMessage().contains("public"),"home address"); }
        StringBuilder feed=new StringBuilder("<rss><channel>");
        for (int i=0;i<45;i++) feed.append("<item>").append(i).append("</item>");
        String cut=Writers.shorten(feed+"</channel></rss>");
        check(cut.split("<item>").length==31 && cut.endsWith("<item>29</item></channel></rss>"),"long feed");
        String heavy=("<item>"+"x".repeat(400000)+"</item>").repeat(20);
        check(Writers.shorten("<rss><channel>"+heavy+"</channel></rss>").split("<item>").length==11,"heavy feed");
        check(Writers.shorten("<rdf:RDF><channel></channel>"+"<item>1</item>".repeat(40)+"</rdf:RDF>").endsWith("</item></rdf:RDF>"),"RDF feed");
        check(Writers.feeds("<link rel=alternate type=\"application/rss+xml\" href=\"/feed?a=1&amp;b=2\"><link type='application/rss+xml' href='/comments/feed'><link rel=stylesheet href=x.css>","https://x.com/news").toString().equals("[https://x.com/feed?a=1&b=2]"),"feeds listed by a site");
        String small="<feed><entry>1</entry></feed>";
        check(Writers.shorten(small).equals(small),"short feed");
        try { Writers.shorten("<html></html>"); check(false,"web page"); } catch (IOException e) { check(true,"web page"); }
        check(!Writers.name("https://a.com/feed").equals(Writers.name("https://b.com/feed")),"names");
        String text="<item><title>T</title><content:encoded><![CDATA[<p>One two three</p><img class=\"a\" src=\"https://x.com/a.png?b=1&amp;c=2\"><p><a href=\"#\"> Read more </a></p>]]></content:encoded></item>", brief=Writers.outline(text);
        check(brief.equals("<item><title>T</title><skywords>5</skywords><skypaid>1</skypaid><skycover>https://x.com/a.png?b=1&amp;c=2</skycover></item>"),"outline "+brief);
        check(Writers.outline("<entry><content type=\"html\">&lt;p&gt;Hi there&lt;/p&gt;</content></entry>").equals("<entry><skywords>2</skywords></entry>"),"outline of an Atom feed");
        check(Writers.outline("<item><contents>x</contents></item>").equals("<item><contents>x</contents></item>"),"other tags");
        String two="<rss><item><link>https://x.com/a?b=1&amp;c=2</link><description>short</description><content:encoded><![CDATA[<style>p{}</style><p>It&#8217;s one. Two &amp; three.</p><p>Four</p>]]></content:encoded></item><item><link>https://x.com/b</link><description>&lt;b&gt;Only&lt;/b&gt; a summary</description></item></rss>";
        check(Writers.plain(two,"https://x.com/a?b=1&c=2",500).equals("It\u2019s one. Two & three.\nFour"),"plain words "+Writers.plain(two,"https://x.com/a?b=1&c=2",500));
        check(Writers.plain(two,"https://x.com/b",500).equals("Only a summary"),"summary only");
        check(Writers.plain(two,"https://x.com/none",500).isEmpty(),"missing article");
        check(Writers.plain(two,"https://x.com/a?b=1&c=2",12).equals("It\u2019s one. […]"),"cut at a sentence");
        String one=Writers.single(two.replace("</rss>","</channel></rss>").replace("<rss>","<rss><channel>"),"https://x.com/b");
        check(one.equals("<rss><channel><item><link>https://x.com/b</link><description>&lt;b&gt;Only&lt;/b&gt; a summary</description></item></channel></rss>"),"one article "+one);
        check(Writers.single(two,"https://x.com/none")==null,"no such article");
        java.io.ByteArrayOutputStream packed=new java.io.ByteArrayOutputStream();
        try (java.util.zip.GZIPOutputStream z=new java.util.zip.GZIPOutputStream(packed)) { z.write("hello".getBytes()); }
        check(new String(Web.unpacked(new java.io.ByteArrayInputStream(packed.toByteArray())).readAllBytes()).equals("hello"),"compressed page");
        check(new String(Web.unpacked(new java.io.ByteArrayInputStream("h".getBytes())).readAllBytes()).equals("h"),"one letter page");
        System.out.println(count+" checks passed");
    }
}
