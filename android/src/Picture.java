package org.markboog.sky;

import java.io.IOException;
import java.util.Base64;

/** Fetches a picture as data the page can show. */
final class Picture {
    static byte[] bytes(String link) throws IOException { return Web.get(link,6_000_000,"image/(jpeg|png|webp|gif)(;.*)?"); }
    static String get(String link) throws IOException {
        byte[] data=bytes(link);
        String type=data.length>3 && data[0]==(byte)0x89 ? "png" : data.length>3 && data[0]=='G' ? "gif" : data.length>3 && data[0]=='R' ? "webp" : "jpeg";
        return "data:image/"+type+";base64,"+Base64.getEncoder().encodeToString(data);
    }
}
