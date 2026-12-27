package tr.dersdefteri.mobil;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowManager;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.*;
import java.util.concurrent.*;
import javax.net.ssl.*;
import org.json.JSONObject;

public class LinkedActivity extends Activity {
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private WebView browser;
    private ValueCallback<Uri[]> choose;
    private byte[] export;
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(code==41&&choose!=null){
            choose.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);
            choose=null;
        }else if(code==42){
            byte[] bytes=export;export=null;
            if(uri!=null&&bytes!=null)worker.execute(()->{
                try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){out.write(bytes);}
                catch(Exception e){runOnUiThread(()->Toast.makeText(this,"Dosya kaydedilemedi.",Toast.LENGTH_SHORT).show());}
            });
        }
    }
    private String origin,token="",connection,invitation="";
    private android.content.SharedPreferences memory;
    private SSLSocketFactory sockets;
    private long stopped;
    public static boolean valid(String code){
        return code.matches("(10[.][0-9]{1,3}|192[.]168|172[.](1[6-9]|2[0-9]|3[01]))[.][0-9]{1,3}[.][0-9]{1,3}-[A-F0-9]{32}");
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        String code=getIntent().getStringExtra("code");
        if(code==null){finish();return;}
        String[] parts=code.split("/");
        code=parts[0];
        if(!valid(code)){finish();return;}
        connection=code;
        memory=getSharedPreferences("linked",MODE_PRIVATE);
        if(parts.length==2)invitation=parts[1];
        else if(code.equals(memory.getString("code","")))token=memory.getString("device","");
        origin="https://"+code.split("-")[0]+":3443";
        final String pin=code.split("-")[1];
        try{
            SSLContext tls=SSLContext.getInstance("TLS");
            tls.init(null,new TrustManager[]{new X509TrustManager(){
                public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
                public void checkClientTrusted(X509Certificate[] chain,String auth)throws CertificateException{throw new CertificateException();}
                public void checkServerTrusted(X509Certificate[] chain,String auth)throws CertificateException{
                    chain[0].checkValidity();
                    try{
                        byte[] hash=MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                        for(int i=0;i<16;i++)if((hash[i]&255)!=Integer.parseInt(pin.substring(i*2,i*2+2),16))throw new CertificateException();
                    }catch(Exception e){throw new CertificateException(e);}
                }
            }},null);
            sockets=tls.getSocketFactory();
        }catch(Exception e){finish();return;}
        if(android.os.Build.VERSION.SDK_INT>=33&&checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},71);
        browser=new WebView(this);
        WebSettings settings=browser.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);settings.setAllowContentAccess(true);settings.setBlockNetworkLoads(true);
        browser.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(choose!=null)choose.onReceiveValue(null);
                choose=callback;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp","application/pdf"});
                startActivityForResult(pick,41);return true;
            }
        });
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
        });
        browser.addJavascriptInterface(new Link(),"DersLink");
        setContentView(browser);
        browser.loadUrl("file:///android_asset/linked/index.html");
    }
    public class Link {
        @JavascriptInterface public void whatsapp(String url){
            if(!url.startsWith("https://wa.me/"))return;
            runOnUiThread(()->{
                try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
                catch(Exception e){Toast.makeText(LinkedActivity.this,"Bağlantı açılamadı.",Toast.LENGTH_SHORT).show();}
            });
        }
        @JavascriptInterface public void pdf(String base64){
            if(base64.length()>5600000||!base64.startsWith("JVBERi0"))return;
            export=android.util.Base64.decode(base64,android.util.Base64.DEFAULT);
            runOnUiThread(()->startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE,"ders.pdf"),42));
        }
        @JavascriptInterface public void schedule(String list){Reminder.plan(LinkedActivity.this,list);}
        @JavascriptInterface public void notify(String key,String text){Reminder.show(LinkedActivity.this,key,text);}
        @JavascriptInterface public String invitation(){
            String value=invitation;invitation="";return value;
        }
        @JavascriptInterface public void close(){runOnUiThread(()->finish());}
        @JavascriptInterface public void send(int id,String path,String method,String body){
            worker.execute(()->{
                HttpsURLConnection c=null;
                try{
                    if(!path.matches("/api/[a-z0-9/]+")||!method.matches("GET|POST|PUT|DELETE"))throw new IOException();
                    c=(HttpsURLConnection)new URL(origin+path).openConnection();
                    c.setSSLSocketFactory(sockets);c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(5000);c.setReadTimeout(8000);c.setRequestMethod(method);
                    c.setRequestProperty("Content-Type","application/json");
                    if(!token.isEmpty())c.setRequestProperty("Authorization","Bearer "+token);
                    if(!body.isEmpty()){
                        c.setDoOutput(true);
                        try(OutputStream out=c.getOutputStream()){out.write(body.getBytes(StandardCharsets.UTF_8));}
                    }
                    int status=c.getResponseCode();
                    ByteArrayOutputStream result=new ByteArrayOutputStream();
                    try(InputStream in=status>=400?c.getErrorStream():c.getInputStream()){
                        byte[] buf=new byte[8192];int n;
                        while((n=in.read(buf))!=-1)result.write(buf,0,n);
                    }
                    String data=result.toString("UTF-8");
                    if(path.equals("/api/admin/login")&&status==200){
                        JSONObject auth=new JSONObject(data);token=auth.getString("token");auth.remove("token");data=auth.toString();
                        if("student".equals(auth.optString("role"))||"parent".equals(auth.optString("role")))memory.edit().putString("code",connection).putString("device",token).apply();
                    }
                    if(path.equals("/api/admin/logout")||(path.equals("/api/admin/session")&&status==200&&!new JSONObject(data).optBoolean("authenticated"))){
                        if(connection.equals(memory.getString("code","")))memory.edit().clear().apply();
                        Reminder.clear(LinkedActivity.this);token="";
                    }
                    reply(id,status,data);
                }catch(Exception e){reply(id,0,"");}finally{if(c!=null)c.disconnect();}
            });
        }
    }
    private void reply(int id,int status,String data){
        runOnUiThread(()->{if(!isDestroyed())browser.evaluateJavascript("window.linkReply("+id+","+status+","+JSONObject.quote(data)+")",null);});
    }
    @Override protected void onStop(){super.onStop();stopped=System.currentTimeMillis();}
    @Override protected void onResume(){
        super.onResume();
        // Öğretmen oturumu 5 dakika arka planda kalınca kapanır. Öğrenci ve veli bu cihazda hatırlanır.
        boolean remembered=connection!=null&&connection.equals(memory.getString("code",""));
        if(stopped>0&&System.currentTimeMillis()-stopped>300000&&!remembered)finish();
    }
    @Override protected void onDestroy(){worker.shutdownNow();if(browser!=null)browser.destroy();super.onDestroy();}
}

