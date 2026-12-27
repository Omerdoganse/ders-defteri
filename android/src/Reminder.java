package tr.dersdefteri.mobil;

import android.app.*;
import android.content.*;
import android.os.Build;
import org.json.*;

public class Reminder extends BroadcastReceiver {
    private static final String CHANNEL="dersler";
    private static SharedPreferences state(Context c){return c.getSharedPreferences("reminders",Context.MODE_PRIVATE);}
    private static PendingIntent alarm(Context c,int i){
        Intent intent=new Intent(c,Reminder.class).putExtra("index",i);
        return PendingIntent.getBroadcast(c,i,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    public static synchronized void clear(Context c){
        plan(c,"[]");
        c.getSystemService(NotificationManager.class).cancelAll();
        state(c).edit().clear().apply();
    }
    public static synchronized void plan(Context c,String source){
        try{
            SharedPreferences prefs=state(c);
            if(source.equals(prefs.getString("list",""))&&prefs.getInt("boot",-1)==android.provider.Settings.Global.getInt(c.getContentResolver(),"boot_count",0))return;
            JSONArray list=new JSONArray(source);
            AlarmManager manager=c.getSystemService(AlarmManager.class);
            int old=prefs.getInt("count",0);
            for(int i=0;i<old;i++)manager.cancel(alarm(c,i));
            for(int i=0;i<list.length();i++){
                long when=list.getJSONObject(i).getLong("start")-3600000;
                if(when>System.currentTimeMillis())manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,when,alarm(c,i));
            }
            prefs.edit().putString("list",source).putInt("count",list.length()).putInt("boot",android.provider.Settings.Global.getInt(c.getContentResolver(),"boot_count",0)).apply();
        }catch(Exception e){android.util.Log.w("Ders","Hatırlatmalar planlanamadı",e);}
    }
    public static synchronized void show(Context c,String key,String text){
        if(Build.VERSION.SDK_INT>=33&&c.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)return;
        NotificationManager manager=c.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Ders ve ödev hatırlatmaları",NotificationManager.IMPORTANCE_HIGH));
        if(!manager.areNotificationsEnabled()||state(c).contains(key))return;
        PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE);
        Notification n=new Notification.Builder(c,CHANNEL).setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Ders Defteri").setContentText(text).setStyle(new Notification.BigTextStyle().bigText(text))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(open).setAutoCancel(true).build();
        manager.notify(key,1,n);
        state(c).edit().putBoolean(key,true).apply();
    }
    @Override public void onReceive(Context c,Intent intent){
        // Telefon yeniden başlayınca sistem alarmları siler. Kayıtlı liste yeniden kurulur.
        if(Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())){plan(c,state(c).getString("list","[]"));return;}
        try{
            JSONObject item=new JSONArray(state(c).getString("list","[]")).getJSONObject(intent.getIntExtra("index",-1));
            long left=item.getLong("start")-System.currentTimeMillis();
            if(left>0&&left<=3600000)show(c,item.getString("key"),item.getString("text"));
        }catch(JSONException ignored){}
    }
}

