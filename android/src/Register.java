package tr.dersdefteri.mobil;

import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import org.json.*;
import java.util.*;
import java.time.LocalDate;
import java.math.BigDecimal;

final class Register {
    final SQLiteDatabase db;
    private String role="";
    private long owner=0;
    private static final String[] TYPES={"lessons","payments","homework"};
    Register(SQLiteDatabase db){
        this.db=db;db.setForeignKeyConstraintsEnabled(true);
        db.execSQL("CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS accounts(login TEXT PRIMARY KEY,hash TEXT NOT NULL,student INTEGER UNIQUE REFERENCES students(id) ON DELETE CASCADE)");
        db.execSQL("CREATE TABLE IF NOT EXISTS entries(kind TEXT,id INTEGER,student INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,data TEXT NOT NULL,PRIMARY KEY(kind,id))");
        db.execSQL("INSERT OR IGNORE INTO settings VALUES('device',?)",new Object[]{UUID.randomUUID().toString()});
    }
    String scalar(String sql,String...args){try(Cursor c=db.rawQuery(sql,args)){return c.moveToFirst()?c.getString(0):"";}}
    String mode(){return scalar("SELECT v FROM settings WHERE k='mode'");}
    void teacher()throws Exception{check("teacher".equals(role),"Öğretmen girişi gerekli.");}
    void logout(){role="";owner=0;}
    static void check(boolean test,String msg)throws Exception{if(!test)throw new Exception(msg);}
    static String login(String value)throws Exception{String key=value.trim().toLowerCase(Locale.ROOT);check(key.matches("[a-z0-9._-]{3,40}"),"Kullanıcı adı 3–40 karakter olmalı. İngilizce harf, rakam, nokta, tire kullanabilirsin.");return key;}
    static String needed(JSONObject p,String key)throws Exception{String v=p.optString(key,"").trim();check(!v.isEmpty()&&v.length()<=4000,"Zorunlu alan eksik veya çok uzun.");return v;}
    static double money(JSONObject p,String key)throws Exception{BigDecimal d=new BigDecimal(p.getString(key)).stripTrailingZeros();check(d.signum()>=0&&d.scale()<=2&&d.doubleValue()<=1e9,"Tutar geçersiz.");return d.doubleValue();}
    JSONObject session()throws Exception{return new JSONObject().put("role",role).put("mode",mode()).put("owner",owner);}
    JSONObject student(long id)throws Exception{String data=scalar("SELECT data FROM students WHERE id=?",String.valueOf(id));check(!data.isEmpty(),"Öğrenci bulunamadı.");return new JSONObject(data);}
    long next(String kind){return Long.parseLong(scalar("SELECT COALESCE(MAX(id),0)+1 FROM entries WHERE kind=?",kind));}
    void insert(String table,JSONObject p)throws Exception{
        if(table.equals("students"))db.execSQL("INSERT INTO students VALUES(?,?)",new Object[]{p.getLong("id"),p.toString()});
        else db.execSQL("INSERT INTO entries VALUES(?,?,?,?)",new Object[]{table,p.getLong("id"),p.getLong("studentId"),p.toString()});
    }
    void account(long sid,JSONObject p)throws Exception{
        String name=login(needed(p,"login"));String hash=Secrets.hash(p.getString("password"));
        check(scalar("SELECT login FROM accounts WHERE login=? AND (student IS NULL OR student<>?)",name,""+sid).isEmpty(),"Bu kullanıcı adı kullanımda.");
        db.execSQL("DELETE FROM accounts WHERE student=?",new Object[]{sid});
        db.execSQL("INSERT INTO accounts VALUES(?,?,?)",new Object[]{name,hash,sid});
    }
    JSONArray query(String sql,String...args)throws Exception{
        JSONArray arr=new JSONArray();try(Cursor c=db.rawQuery(sql,args)){while(c.moveToNext())arr.put(new JSONObject(c.getString(0)));}return arr;
    }
    JSONObject snapshot(long id)throws Exception{
        JSONObject result=new JSONObject();boolean all=id==0;
        JSONArray students=all?query("SELECT data FROM students ORDER BY id"):new JSONArray().put(student(id));
        if(!all){
            JSONObject s=students.getJSONObject(0),safe=new JSONObject();
            for(String key:new String[]{"id","name","level","model","packageSize","rate","planner"})if(s.has(key))safe.put(key,s.get(key));
            students=new JSONArray().put(safe);
        }
        result.put("students",students);
        for(String type:TYPES){
            JSONArray rows=all?query("SELECT data FROM entries WHERE kind=? ORDER BY id",type):query("SELECT data FROM entries WHERE kind=? AND student=? ORDER BY id",type,""+id);
            if(!all&&type.equals("lessons"))for(int i=0;i<rows.length();i++)rows.getJSONObject(i).remove("note");
            result.put(type,rows);
        }
        return result;
    }
    JSONObject dispatch(String action,JSONObject p)throws Exception{
        if(action.equals("session"))return session();
        if(action.equals("logout")){logout();return session();}
        if(action.equals("setup")){
            check(mode().isEmpty(),"Kurulum zaten yapıldı.");
            String name=login(needed(p,"login")),hash=Secrets.hash(p.getString("password"));
            db.execSQL("INSERT INTO accounts VALUES(?,?,NULL)",new Object[]{name,hash});
            db.execSQL("INSERT INTO settings VALUES('mode','teacher')");role="teacher";return session();
        }
        if(action.equals("login")){
            logout();String name=login(needed(p,"login")),requested=p.getString("role");
            try(Cursor c=db.rawQuery("SELECT hash,student FROM accounts WHERE login=?",new String[]{name})){
                check(c.moveToFirst(),"Giriş bilgileri hatalı.");String r=c.isNull(1)?"teacher":"student";
                check(r.equals(requested)&&Secrets.matches(p.getString("password"),c.getString(0)),"Giriş bilgileri hatalı.");
                owner=c.isNull(1)?0:c.getLong(1);role=r;
            }return session();
        }
        if(action.equals("data")){check(!role.isEmpty(),"Giriş yap.");return snapshot(owner);}
        if(action.equals("planner")){
            long sid=p.getLong("studentId");
            check(role.equals("teacher")||(role.equals("student")&&owner==sid),"Çizelgeye erişim yok.");
            JSONObject s=student(sid),records=plan(s),r=p.getJSONObject("item");
            String id=needed(r,"id"),type=needed(r,"type");
            check(id.matches("[a-zA-Z0-9:-]{1,100}")&&Arrays.asList("study","goal","log","mark","rest","review","issue").contains(type),"Kayıt türü geçersiz.");
            if(!role.equals("teacher"))checkProgress(records,r);
            JSONObject old=records.optJSONObject(id);
            check((old==null?0:old.optLong("changed"))==p.getLong("before"),"Çizelge değişti. Yeniden aç.");
            records.put(id,r);writePlan(sid,s,records);return records;
        }
        teacher();
        if(action.equals("student")){
            String name=needed(p,"name");long sid=Long.parseLong(scalar("SELECT COALESCE(MAX(id),0)+1 FROM students"));
            JSONObject s=new JSONObject().put("id",sid).put("name",name).put("level",p.optString("level")).put("model",p.optString("model","single")).put("packageSize",p.optInt("packageSize",8)).put("rate",money(p,"rate"));
            check(Arrays.asList("single","package").contains(s.getString("model"))&&s.getInt("packageSize")>0,"Ücret modeli geçersiz.");
            insert("students",s);account(sid,p);
        }else if(action.equals("access")){long sid=p.getLong("studentId");student(sid);account(sid,p);}
        else if(action.equals("level")){
            long sid=p.getLong("studentId");JSONObject s=student(sid);
            String level=needed(p,"level");
            check(level.matches("([1-9]|1[0-2])\\. sınıf"),"1 ile 12 arasında bir sınıf seç.");
            s.put("level",level);db.execSQL("UPDATE students SET data=? WHERE id=?",new Object[]{s.toString(),sid});
        }
        else if(action.equals("complete")||action.equals("cancel")){
            String id=p.getString("id");String text=scalar("SELECT data FROM entries WHERE kind='lessons' AND id=?",id);
            check(!text.isEmpty(),"Ders bulunamadı.");JSONObject l=new JSONObject(text);
            check(Arrays.asList("planned","postponed").contains(l.getString("status")),"Ders daha önce işlendi.");
            l.put("status",action.equals("complete")?"done":"cancelled");
            if(action.equals("complete")){l.put("topic",needed(p,"topic"));int r=p.getInt("rating");check(r>=1&&r<=5,"Puan geçersiz.");l.put("rating",r);}
            db.execSQL("UPDATE entries SET data=? WHERE kind='lessons' AND id=?",new Object[]{l.toString(),id});
        }else if(action.equals("mark")){
            String id=p.getString("id");JSONObject h=new JSONObject(scalar("SELECT data FROM entries WHERE kind='homework' AND id=?",id));
            String status=p.getString("status");check(Arrays.asList("done","partial","missing","pending").contains(status),"Durum geçersiz.");
            h.put("status",status);db.execSQL("UPDATE entries SET data=? WHERE kind='homework' AND id=?",new Object[]{h.toString(),id});
        }else if(Arrays.asList(TYPES).contains(action)){
            long sid=p.getLong("studentId");JSONObject s=student(sid);
            JSONObject record=new JSONObject().put("studentId",sid).put("id",next(action));
            if(action.equals("lessons")){
                String date=LocalDate.parse(needed(p,"date")).toString(),start=needed(p,"start"),end=needed(p,"end");
                check(start.matches("([01][0-9]|2[0-3]):[0-5][0-9]")&&end.matches("([01][0-9]|2[0-3]):[0-5][0-9]")&&start.compareTo(end)<0,"Ders saatleri geçersiz.");
                JSONArray existing=query("SELECT data FROM entries WHERE kind='lessons'");for(int i=0;i<existing.length();i++){JSONObject l=existing.getJSONObject(i);check(!date.equals(l.optString("date"))||"cancelled".equals(l.optString("status"))||l.optString("start").compareTo(end)>=0||l.optString("end").compareTo(start)<=0,"Bu saatlerde başka bir ders var.");}
                String model=s.optString("model","single");double fee=s.optDouble("rate",0);if(model.equals("package"))fee=Math.round(fee*100/Math.max(1,s.optInt("packageSize",8)))/100d;
                record.put("date",date).put("start",start).put("end",end).put("subject",needed(p,"subject")).put("status","planned").put("model",model).put("fee",fee);
            }else if(action.equals("payments")){
                double amount=money(p,"amount");int credits=p.optInt("credits",0);check(amount>0&&credits>=0,"Tutar ve ders hakkını kontrol et.");
                String method=p.getString("method");check(method.equals("cash")||method.equals("eft"),"Yöntem geçersiz.");
                record.put("date",LocalDate.parse(needed(p,"date")).toString()).put("amount",amount).put("credits",credits).put("method",method);
            }else record.put("title",needed(p,"title")).put("due",LocalDate.parse(needed(p,"due")).toString()).put("status","pending");
            insert(action,record);
        }else throw new Exception("Bilinmeyen işlem.");
        return new JSONObject().put("ok",true);
    }
    JSONObject share(long sid,String pass)throws Exception{
        teacher();return Secrets.seal(new JSONObject().put("source",scalar("SELECT v FROM settings WHERE k='device'")+":"+sid).put("data",snapshot(sid)),pass);
    }
    static JSONObject plan(JSONObject s){JSONObject r=s.optJSONObject("planner");return r==null?new JSONObject():r;}
    void writePlan(long sid,JSONObject s,JSONObject records)throws Exception{
        s.put("planner",records);db.execSQL("UPDATE students SET data=? WHERE id=?",new Object[]{s.toString(),sid});
    }
    static void checkProgress(JSONObject records,JSONObject r)throws Exception{
        String type=r.getString("type"),ref=r.getString("ref");JSONObject parent=records.optJSONObject(ref);
        String key=r.getString("id");
        check(parent!=null&&!parent.optBoolean("deleted")&&(type.equals("issue")?key.startsWith("issue:"+ref+":"):key.equals(type+":"+ref)),"İlerleme kaydı eşleşmiyor.");
        if(type.equals("issue")){
            check(parent.optString("type").equals("study")&&needed(r,"what").length()<=500&&needed(r,"reason").length()<=500,"Aksama ve nedeni gerekli.");return;
        }
        if(type.equals("log"))check(parent.optString("type").equals("study")&&r.getInt("pages")>=0&&r.getInt("pages")<=100000,"Sayfa kaydı geçersiz.");
        else check(type.equals("mark")&&parent.optString("type").equals("goal")&&r.get("done") instanceof Boolean,"Hedef kaydı geçersiz.");
    }
    JSONObject shareProgress(String pass)throws Exception{
        check(role.equals("student")&&mode().equals("student"),"Öğrenci oturumu gerekli.");
        JSONObject records=plan(student(owner)),updates=new JSONObject();
        for(Iterator<String> it=records.keys();it.hasNext();){String k=it.next();JSONObject r=records.getJSONObject(k);if(isProgressKey(k))updates.put(k,r);}
        return Secrets.seal(new JSONObject().put("source",scalar("SELECT v FROM settings WHERE k='source'")).put("progress",updates),pass);
    }
    static boolean isProgressKey(String key){return key.startsWith("log:")||key.startsWith("mark:")||key.startsWith("issue:");}
    static void mergeProgress(JSONObject records,JSONObject incoming)throws Exception{
        for(Iterator<String> it=incoming.keys();it.hasNext();){
            String k=it.next();if(!isProgressKey(k))continue;
            JSONObject r=incoming.getJSONObject(k),old=records.optJSONObject(k),parent=records.optJSONObject(r.optString("ref"));
            if(parent==null||parent.optBoolean("deleted")||(old!=null&&old.optLong("changed")>=r.optLong("changed")))continue;
            check(k.equals(r.getString("id")),"İlerleme kimliği eşleşmiyor.");checkProgress(records,r);records.put(k,r);
        }
    }
    void readProgress(JSONObject file,JSONObject p)throws Exception{
        teacher();long sid=p.getLong("studentId");JSONObject s=student(sid),records=plan(s),bundle=Secrets.unseal(file,p.getString("transfer"));
        check((scalar("SELECT v FROM settings WHERE k='device'")+":"+sid).equals(bundle.optString("source")),"Dosya bu öğrenciye ait değil.");
        mergeProgress(records,bundle.getJSONObject("progress"));writePlan(sid,s,records);
    }
    void receive(JSONObject file,JSONObject p,boolean desktop)throws Exception{
        if(desktop){
            teacher();check(scalar("SELECT COUNT(*) FROM students").equals("0"),"Masaüstü yedeği yalnızca boş öğretmen defterine alınabilir.");
            check("ders-defteri".equals(file.optString("app"))&&file.optInt("version")==1,"Ders Defteri JSON yedeğini seç.");
            importRows(file.getJSONObject("data"),0);return;
        }
        check(mode().isEmpty()||("student".equals(mode())&&"student".equals(role)),"Öğrenci dosyası için öğrenci cihazı veya açık öğrenci oturumu gerekli.");
        JSONObject bundle=Secrets.unseal(file,p.getString("transfer")),data=bundle.getJSONObject("data");
        check(data.getJSONArray("students").length()==1,"Tek öğrenci dosyası gerekli.");
        long sid=data.getJSONArray("students").getJSONObject(0).getLong("id");check(sid>0,"Öğrenci kimliği geçersiz.");
        String source=needed(bundle,"source");
        if(mode().isEmpty()){
            importRows(data,sid);account(sid,p);db.execSQL("INSERT INTO settings VALUES('source',?)",new Object[]{source});db.execSQL("INSERT INTO settings VALUES('mode','student')");
        }else{
            check(owner==sid && source.equals(scalar("SELECT v FROM settings WHERE k='source'")),"Dosya bu öğrenciye ait değil.");
            JSONObject updated=data.getJSONArray("students").getJSONObject(0),records=plan(updated);
            mergeProgress(records,plan(student(sid)));updated.put("planner",records);
            db.execSQL("DELETE FROM entries WHERE student=?",new Object[]{sid});db.execSQL("UPDATE students SET data=? WHERE id=?",new Object[]{updated.toString(),sid});
            importEntries(data,sid);
        }
        role="student";owner=sid;
    }
    void importRows(JSONObject data,long limit)throws Exception{
        JSONArray list=data.getJSONArray("students");for(int i=0;i<list.length();i++){JSONObject s=list.getJSONObject(i);needed(s,"name");check(s.getLong("id")>0,"Öğrenci kimliği geçersiz.");insert("students",s);}importEntries(data,limit);
    }
    void importEntries(JSONObject data,long limit)throws Exception{
        for(String type:TYPES){JSONArray arr=data.getJSONArray(type);for(int i=0;i<arr.length();i++){JSONObject r=arr.getJSONObject(i);check(r.getLong("id")>0 &&(limit==0||r.getLong("studentId")==limit),"Öğrenci eşleşmiyor.");insert(type,r);}}
    }
}

