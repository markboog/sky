package org.markboog.sky;

import com.sun.net.httpserver.*;
import java.io.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.net.ssl.*;

/** Runs Download against a secure server on this computer. Arguments: test keystore, its password. */
public class DownloadTest {
    static int failures;
    interface Step { Object run() throws Exception; }
    static void check(String name,Object want,Step step) {
        Object got;
        try { got=step.run(); } catch (Exception e) { got=e.getMessage(); }
        boolean ok=want.equals(got);
        if (!ok) failures++;
        System.out.println((ok?"ok   ":"FAIL ")+name+(ok?"":": wanted "+want+", got "+got));
    }
    static void reply(HttpExchange x,int code,String body,String... headers) throws IOException {
        for (int i=0;i<headers.length;i+=2) x.getResponseHeaders().set(headers[i],headers[i+1]);
        byte[] b=body.getBytes(StandardCharsets.UTF_8);
        x.sendResponseHeaders(code,b.length==0?-1:b.length);
        if (b.length>0) try { x.getResponseBody().write(b); } catch (IOException ignored) {}
        x.close();
    }
    public static void main(String[] args) throws Exception {
        KeyStore keys=KeyStore.getInstance(new File(args[0]),args[1].toCharArray());
        KeyManagerFactory own=KeyManagerFactory.getInstance("SunX509"); own.init(keys,args[1].toCharArray());
        TrustManagerFactory trust=TrustManagerFactory.getInstance("PKIX"); trust.init(keys);
        SSLContext tls=SSLContext.getInstance("TLS"); tls.init(own.getKeyManagers(),trust.getTrustManagers(),null);
        HttpsURLConnection.setDefaultSSLSocketFactory(tls.getSocketFactory());
        HttpsServer server=HttpsServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.setHttpsConfigurator(new HttpsConfigurator(tls));
        String cal="BEGIN:VCALENDAR\r\nX-WR-CALNAME:Caf\u00e9\r\nEND:VCALENDAR";
        server.createContext("/good",x -> {
            if ("\"v1\"".equals(x.getRequestHeaders().getFirst("If-None-Match"))) reply(x,304,"");
            else reply(x,200,"\uFEFF"+cal+"\r\n","ETag","\"v1\"");
        });
        server.createContext("/moved",x -> reply(x,302,"","Location","/good"));
        server.createContext("/loop",x -> reply(x,302,"","Location","/loop"));
        server.createContext("/plain",x -> reply(x,302,"","Location","http://127.0.0.1/good"));
        server.createContext("/page",x -> reply(x,200,"<html>Sign in</html>"));
        server.createContext("/half",x -> reply(x,200,"BEGIN:VCALENDAR\r\nBEGIN:VEVENT"));
        server.createContext("/gone",x -> reply(x,404,"no"));
        server.createContext("/huge",x -> reply(x,200,"BEGIN:VCALENDAR"+"x".repeat(Download.LIMIT)+"END:VCALENDAR"));
        server.start();
        String at="https://localhost:"+server.getAddress().getPort();
        try {
            check("reads a calendar",cal,() -> Download.get(at+"/good",null).text);
            check("keeps its version tag","\"v1\"",() -> Download.get(at+"/good",null).tag);
            check("notices nothing changed",true,() -> Download.get(at+"/good","\"v1\"")==null);
            check("follows a secure redirect",cal,() -> Download.get(at+"/moved",null).text);
            check("stops a redirect loop","Too many redirects",() -> Download.get(at+"/loop",null).text);
            check("refuses an unsecured redirect","Not a secure link",() -> Download.get(at+"/plain",null).text);
            check("refuses a web page","Not a calendar",() -> Download.get(at+"/page",null).text);
            check("refuses half a calendar","Not a calendar",() -> Download.get(at+"/half",null).text);
            check("reports a missing calendar","Request failed",() -> Download.get(at+"/gone",null).text);
            check("refuses an oversized file","Too large",() -> Download.get(at+"/huge",null).text);
            check("turns webcal into https","https://example.com/a.ics",() -> Download.address("  WebCal://example.com/a.ics\n"));
            for (String bad:new String[]{"http://example.com/a.ics","file:///sdcard/a.ics","https://me:secret@example.com/a.ics"})
                check("refuses "+bad.split(":")[0]+" link","Not a secure link",() -> Download.address(bad));
            check("refuses other text","Not a link",() -> Download.address("my calendar"));
        } finally { server.stop(0); }
        System.out.println(failures==0?"All passed":failures+" failed");
        System.exit(failures==0?0:1);
    }
}
