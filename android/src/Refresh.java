package org.markboog.sky;

import android.app.job.*;
import java.io.*;
import org.json.JSONObject;
import org.mozilla.javascript.*;

public class Refresh extends JobService {
    private Thread worker;
    private String asset(String name) throws IOException {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(getAssets().open(name),"UTF-8"))) {
            StringBuilder code = new StringBuilder();
            String line;
            while ((line=r.readLine())!=null) code.append(line).append('\n');
            return code.toString();
        }
    }
    @Override public boolean onStartJob(JobParameters params) {
        String place = Widget.prefs(this).getString("place","");
        if (place.isEmpty()) return false;
        String[] coords = place.split(",");
        worker = new Thread(() -> {
            boolean retry = false;
            try {
                Context js = Context.enter();
                js.setOptimizationLevel(-1);
                js.setLanguageVersion(Context.VERSION_ES6);
                Scriptable scope = js.initSafeStandardObjects();
                js.evaluateString(scope,"var window=this;","init",1,null);
                for (String name : new String[]{"astronomy.js","sky.js"})
                    js.evaluateString(scope,asset(name),name,1,null);
                String result = (String) js.evaluateString(scope,"JSON.stringify(sky("+place+",Date.now()))","calculate",1,null);
                Widget.sky(this,place,result);
                Alerts.updateSky(this,result);
                try { CalendarData.redMoon(this,true); }
                catch (Exception ignored) {}
                String url = Context.toString(scope.get("forecastUrl",scope));
                JSONObject data = new JSONObject(Main.download(url+"&latitude="+coords[0]+"&longitude="+coords[1]));
                Widget.weather(this,Double.parseDouble(coords[0]),Double.parseDouble(coords[1]),data.getJSONObject("current").toString());
                android.util.Log.i("Sky","Widget weather updated, job "+params.getJobId());
            } catch (IOException e) {
                retry = true;
                android.util.Log.w("Sky","Widget network retry, job "+params.getJobId()+": "+e.getClass().getSimpleName());
            } catch (Exception e) {
                android.util.Log.w("Sky","Refresh failed: "+e.getClass().getSimpleName());
            } finally {
                Context.exit();
                jobFinished(params,retry);
            }
        });
        worker.start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters params) {
        worker.interrupt();
        return false;
    }
}
