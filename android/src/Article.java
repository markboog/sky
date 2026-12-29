package org.markboog.sky;

import android.content.*;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.text.*;
import java.io.*;
import org.json.*;

/** Turns an article into a PDF, and hands it to the email app addressed to a Kindle. */
final class Article {
    private static final int WIDTH=432, HEIGHT=576, MARGIN=30; // 6 by 8 inches, close to a Kindle's screen.
    private final PdfDocument pdf=new PdfDocument();
    private PdfDocument.Page page;
    private int number;
    private float y;

    private void next() {
        if (page!=null) pdf.finishPage(page);
        page=pdf.startPage(new PdfDocument.PageInfo.Builder(WIDTH,HEIGHT,++number).create());
        y=MARGIN;
    }
    private void words(CharSequence words,float size,boolean bold,int indent,float gap) {
        if (words.toString().trim().isEmpty()) return;
        TextPaint paint=new TextPaint(Paint.ANTI_ALIAS_FLAG);
        paint.setTypeface(Typeface.create(Typeface.SERIF,bold?Typeface.BOLD:Typeface.NORMAL));
        paint.setTextSize(size);
        paint.setColor(Color.BLACK);
        StaticLayout text=StaticLayout.Builder.obtain(words,0,words.length(),paint,WIDTH-2*MARGIN-indent)
            .setLineSpacing(0,1.3f).setHyphenationFrequency(Layout.HYPHENATION_FREQUENCY_NORMAL).build();
        for (int line=0;line<text.getLineCount();) {
            int first=line;
            float top=text.getLineTop(first), room=HEIGHT-MARGIN-y;
            // A heading takes at least two lines of the text under it to the same page.
            if (first==0 && bold && room<text.getHeight()+45 && y>MARGIN) { next(); continue; }
            while (line<text.getLineCount() && text.getLineBottom(line)-top<=room) line++;
            if (line==first) {
                if (y>MARGIN) { next(); continue; }
                line++;
            }
            float bottom=text.getLineBottom(line-1);
            Canvas canvas=page.getCanvas();
            canvas.save();
            canvas.translate(MARGIN+indent,y-top);
            canvas.clipRect(0,top,WIDTH,bottom);
            text.draw(canvas);
            canvas.restore();
            y+=bottom-top;
        }
        y+=gap;
    }
    private void picture(String link) {
        try {
            byte[] data=Picture.bytes(link);
            BitmapFactory.Options size=new BitmapFactory.Options();
            size.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(data,0,data.length,size);
            BitmapFactory.Options o=new BitmapFactory.Options();
            o.inSampleSize=Math.max(1,size.outWidth/1000);
            Bitmap image=BitmapFactory.decodeByteArray(data,0,data.length,o);
            if (image==null) return;
            // Drawn on white and as JPEG-friendly colour, so clear areas are not black on a Kindle.
            float scale=Math.min((WIDTH-2f*MARGIN)/image.getWidth(),(HEIGHT-2f*MARGIN)*.7f/image.getHeight()), w=image.getWidth()*scale, h=image.getHeight()*scale;
            if (y+h>HEIGHT-MARGIN) next();
            float left=(WIDTH-w)/2;
            page.getCanvas().drawBitmap(image,null,new RectF(left,y,left+w,y+h),new Paint(Paint.FILTER_BITMAP_FLAG));
            y+=h+12;
            image.recycle();
        } catch (IOException e) { /* The article reads fine without one picture. */ }
    }
    static File make(File cache,JSONObject article) throws IOException, JSONException {
        Article a=new Article();
        try {
            a.next();
            String title=article.getString("title");
            a.words(title,22,true,0,8);
            a.words(article.optString("byline"),11,false,0,16);
            JSONArray parts=article.getJSONArray("parts");
            for (int i=0;i<parts.length();i++) {
                JSONObject part=parts.getJSONObject(i);
                String kind=part.getString("kind"), html=part.optString("html");
                if ("picture".equals(kind)) a.picture(part.getString("link"));
                else {
                    CharSequence words=Html.fromHtml(html,Html.FROM_HTML_MODE_COMPACT);
                    if (words.length()>0 && words.charAt(words.length()-1)=='\n') words=words.subSequence(0,words.length()-1);
                    if ("heading".equals(kind)) a.words(words,15,true,0,6);
                    else if ("item".equals(kind)) a.words(TextUtils.concat("•  ",words),12.5f,false,12,5);
                    else a.words(words,12.5f,false,"quote".equals(kind)?18:0,9);
                }
            }
            a.words(article.optString("link"),9,false,0,0);
            a.pdf.finishPage(a.page);
            File dir=new File(cache,"send");
            dir.mkdirs();
            File[] old=dir.listFiles();
            if (old!=null) for (File f:old) if (System.currentTimeMillis()-f.lastModified()>86400000L) f.delete();
            String name=title.replaceAll("[^\\p{L}\\p{N} ,'-]"," ").replaceAll("\\s+"," ").trim();
            File file=new File(dir,(name.isEmpty()?"Article":name.substring(0,Math.min(80,name.length())).trim())+".pdf");
            try (OutputStream out=new FileOutputStream(file)) { a.pdf.writeTo(out); }
            return file;
        } finally { a.pdf.close(); }
    }
    /** Opens the email app with everything filled in. The person presses Send. */
    static Intent email(File file,String kindle,String title) {
        Uri uri=new Uri.Builder().scheme("content").authority("org.markboog.sky.files").appendPath(file.getName()).build();
        Intent send=new Intent(Intent.ACTION_SEND).setType("application/pdf")
            .putExtra(Intent.EXTRA_EMAIL,new String[]{kindle}).putExtra(Intent.EXTRA_SUBJECT,"convert")
            .putExtra(Intent.EXTRA_TEXT,title).putExtra(Intent.EXTRA_STREAM,uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(ClipData.newRawUri(title,uri));
        return send;
    }
    /** The email apps on this phone that can take a PDF. */
    static java.util.List<android.content.pm.ActivityInfo> emailApps(Context c) {
        java.util.Set<String> mail=new java.util.HashSet<>();
        for (android.content.pm.ResolveInfo r:c.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_SENDTO,Uri.parse("mailto:")),0)) mail.add(r.activityInfo.packageName);
        java.util.List<android.content.pm.ActivityInfo> out=new java.util.ArrayList<>();
        for (android.content.pm.ResolveInfo r:c.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_SEND).setType("application/pdf"),0))
            if (mail.remove(r.activityInfo.packageName)) out.add(r.activityInfo);
        return out;
    }
}
