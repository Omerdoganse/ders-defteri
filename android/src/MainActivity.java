package tr.dersdefteri.mobil;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.webkit.*;
import android.view.WindowManager;
import android.graphics.Color;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public class MainActivity extends Activity {
    private WebView browser;
    private Register register;
    private JSONObject transfer;
    private String operation="";
    private byte[] exportBytes;
    private long stoppedAt;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(71,67,41));
        getWindow().setNavigationBarColor(Color.rgb(71,67,41));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        register=new Register(openOrCreateDatabase("dersler.db",MODE_PRIVATE,null));
        browser=new WebView(this);browser.getSettings().setJavaScriptEnabled(true);
        browser.getSettings().setAllowFileAccess(false);browser.getSettings().setAllowContentAccess(false);
        browser.getSettings().setBlockNetworkLoads(true);
        browser.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return true;}
        });
        browser.addJavascriptInterface(new Bridge(),"Defter");setContentView(browser);
        browser.loadUrl("file:///android_asset/index.html");
        String remembered=getSharedPreferences("linked",MODE_PRIVATE).getString("code","");
        if(state==null&&LinkedActivity.valid(remembered))startActivity(new Intent(this,LinkedActivity.class).putExtra("code",remembered));
    }
    private String reply(JSONObject value)throws Exception{return new JSONObject().put("ok",true).put("value",value).toString();}
    private String error(Exception e){JSONObject value=new JSONObject();try{value.put("ok",false).put("error",e.getMessage()==null?"İşlem tamamlanamadı.":e.getMessage());}catch(Exception ignored){}return value.toString();}
    public class Bridge {
        @JavascriptInterface public String call(String action,String json){
            synchronized(register){try{
                JSONObject p=new JSONObject(json);
                if(action.equals("connect")){
                    String code=p.getString("code").trim().toUpperCase(java.util.Locale.ROOT);
                    String[] parts=code.split("/",-1);
                    Register.check(LinkedActivity.valid(parts[0])&&(parts.length==1||(parts.length==2&&parts[1].matches("P?[0-9]{1,9}[A-F0-9]{12}"))),"Android davetini veya bilgisayar bağlantı kodunu eksiksiz gir.");
                    runOnUiThread(()->startActivity(new Intent(MainActivity.this,LinkedActivity.class).putExtra("code",code)));
                    return reply(new JSONObject());
                }
                if(action.equals("share")||action.equals("receive")||action.equals("desktop")||action.equals("shareProgress")||action.equals("readProgress")){
                    Register.check(operation.isEmpty(),"Dosya seçimi zaten açık.");
                    if(action.equals("desktop"))register.teacher();
                    if(action.equals("share"))exportBytes=register.share(p.getLong("studentId"),p.getString("transfer")).toString().getBytes(StandardCharsets.UTF_8);
                    if(action.equals("shareProgress"))exportBytes=register.shareProgress(p.getString("transfer")).toString().getBytes(StandardCharsets.UTF_8);
                    if(action.equals("readProgress"))register.teacher();
                    transfer=p;operation=action;
                    runOnUiThread(()->{
                        try{
                            boolean save=operation.equals("share")||operation.equals("shareProgress");
                            Intent intent=new Intent(save?Intent.ACTION_CREATE_DOCUMENT:Intent.ACTION_OPEN_DOCUMENT);
                            intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType(save?"application/json":"*/*");
                            if(save)intent.putExtra(Intent.EXTRA_TITLE,operation.equals("share")?"ders-defteri-ogrenci.json":"ders-defteri-ilerleme.json");
                            startActivityForResult(intent,42);
                        }catch(Exception e){finishTransfer(error(e));}
                    });return reply(new JSONObject().put("pending",true));
                }
                register.db.beginTransaction();
                try{JSONObject value=register.dispatch(action,p);register.db.setTransactionSuccessful();return reply(value);}
                finally{register.db.endTransaction();}
            }catch(Exception e){return error(e);}}
        }
    }
    @Override protected void onActivityResult(int req,int result,Intent intent){
        super.onActivityResult(req,result,intent);if(req!=42)return;
        if(result!=RESULT_OK||intent==null||intent.getData()==null){finishTransfer("{\"ok\":true,\"cancelled\":true}");return;}
        new Thread(()->{String resultText;
            synchronized(register){try{
                if(operation.equals("share")||operation.equals("shareProgress")){
                    try(OutputStream out=getContentResolver().openOutputStream(intent.getData(),"wt")){if(out==null)throw new IOException("Dosya açılamadı.");out.write(exportBytes);}
                }else{
                    ByteArrayOutputStream bytes=new ByteArrayOutputStream();try(InputStream in=getContentResolver().openInputStream(intent.getData())){
                        byte[] block=new byte[8192];int n;while((n=in.read(block))!=-1){if(bytes.size()+n>16*1024*1024)throw new IOException("Dosya 16 MB sınırını aşıyor.");bytes.write(block,0,n);}
                    }
                    register.db.beginTransaction();try{
                        JSONObject file=new JSONObject(bytes.toString("UTF-8"));
                        if(operation.equals("readProgress"))register.readProgress(file,transfer);
                        else register.receive(file,transfer,operation.equals("desktop"));
                        register.db.setTransactionSuccessful();
                    }finally{register.db.endTransaction();}
                }resultText=reply(register.session());
            }catch(Exception e){resultText=error(e);}}
            final String out=resultText;runOnUiThread(()->finishTransfer(out));
        }).start();
    }
    private void finishTransfer(String result){
        synchronized(register){operation="";transfer=null;exportBytes=null;}
        if(!isDestroyed())browser.evaluateJavascript("window.fileResult("+result+")",null);
    }
    @Override protected void onStop(){super.onStop();stoppedAt=System.currentTimeMillis();}
    @Override protected void onResume(){super.onResume();if(stoppedAt>0&&System.currentTimeMillis()-stoppedAt>300000&&operation.isEmpty()){
        synchronized(register){register.logout();}browser.evaluateJavascript("window.lockScreen()",null);
    }stoppedAt=0;}
    @Override public void onBackPressed(){browser.evaluateJavascript("window.backPage()",v->{if("false".equals(v))super.onBackPressed();});}
}

