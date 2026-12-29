package org.markboog.sky;

import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** Lets the chosen email app read the one PDF it was given, and nothing else. */
public final class Attachments extends ContentProvider {
    private File file(Uri uri) throws FileNotFoundException {
        String name=uri.getLastPathSegment();
        if (name==null || uri.getPathSegments().size()!=1 || !name.endsWith(".pdf") || name.contains("/") || name.contains("..")) throw new FileNotFoundException();
        File file=new File(new File(getContext().getCacheDir(),"send"),name);
        if (!file.isFile()) throw new FileNotFoundException();
        return file;
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return "application/pdf"; }
    @Override public ParcelFileDescriptor openFile(Uri uri,String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri uri,String[] columns,String where,String[] args,String order) {
        try {
            File file=file(uri);
            String[] wanted=columns==null ? new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE} : columns;
            Object[] row=new Object[wanted.length];
            for (int i=0;i<wanted.length;i++) row[i]=OpenableColumns.DISPLAY_NAME.equals(wanted[i]) ? file.getName() : OpenableColumns.SIZE.equals(wanted[i]) ? (Object) file.length() : null;
            MatrixCursor out=new MatrixCursor(wanted,1);
            out.addRow(row);
            return out;
        } catch (FileNotFoundException e) { return null; }
    }
    @Override public Uri insert(Uri uri,ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri,String where,String[] args) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri,ContentValues values,String where,String[] args) { throw new UnsupportedOperationException(); }
}
