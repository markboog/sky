package org.markboog.sky;

import android.content.Context;
import android.graphics.*;
import java.io.IOException;
import java.io.InputStream;

final class Moon {
    private static final int SIZE = 144;
    private static Bitmap photo;

    static synchronized Bitmap render(Context context, float angle) {
        if (photo == null) {
            try (InputStream in = context.getAssets().open("Moon.jpg")) {
                BitmapFactory.Options options = new BitmapFactory.Options();
                options.inSampleSize = 4;
                photo = BitmapFactory.decodeStream(in,null,options);
            } catch (IOException e) {
                return null;
            }
        }
        if (photo == null) return null;
        Bitmap disk = Bitmap.createBitmap(SIZE,SIZE,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(disk);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        float radius = SIZE/2f;
        canvas.drawCircle(radius,radius,radius,paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_IN));
        canvas.drawBitmap(photo,null,new Rect(0,0,SIZE,SIZE),paint);
        paint.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP));
        paint.setColor(0xDD071426);
        // A waxing moon is lit on the right, a waning moon on the left.
        boolean growing = angle < 180;
        double curve = Math.cos(Math.toRadians(angle));
        Path shadow = new Path();
        shadow.moveTo(growing ? 0 : SIZE,0);
        for (int y=0; y<=SIZE; y++) {
            double edge = Math.sqrt(radius*radius-(y-radius)*(y-radius));
            shadow.lineTo((float)(radius+(growing ? 1 : -1)*curve*edge),y);
        }
        shadow.lineTo(growing ? 0 : SIZE,SIZE);
        shadow.close();
        canvas.drawPath(shadow,paint);
        return disk;
    }
}
