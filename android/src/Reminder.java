package org.markboog.sky;

import android.app.*;
import android.content.*;
import android.net.Uri;

public class Reminder extends BroadcastReceiver {
    static final String CHANNEL="observing";
    static void schedule(Context c,String name,long time) {
        Intent intent=new Intent(c,Reminder.class).setData(Uri.parse("sky://reminder/"+time+"/"+name.hashCode()));
        intent.putExtra("title","Sky & Weather").putExtra("name",name);
        PendingIntent alarm=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,time,alarm);
    }
    static void cancel(Context c,String uri) {
        Intent intent=new Intent(c,Reminder.class).setData(Uri.parse(uri));
        PendingIntent alarm=PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
        if (alarm!=null) {
            c.getSystemService(AlarmManager.class).cancel(alarm);
            alarm.cancel();
        }
    }
    @Override public void onReceive(Context c,Intent intent) {
        String action=intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Alerts.sync(c);
            return;
        }
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Sky reminders",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,Main.class),PendingIntent.FLAG_IMMUTABLE);
        String title=intent.getStringExtra("title");
        Notification note=new Notification.Builder(c,CHANNEL)
            .setSmallIcon(R.drawable.icon).setContentTitle(title==null || title.isEmpty() ? "Sky & Weather" : title)
            .setContentText(intent.getStringExtra("name")).setContentIntent(open)
            .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build();
        manager.notify(intent.getData()==null ? 0 : intent.getData().toString().hashCode(),note);
    }
}
