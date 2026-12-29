import {platform} from './platform.js';
import {existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {localDate,openDB,storeRow,row} from './db.js';
import {addresses,share} from './sync.js';

export function hash(password){
  if(typeof password!=='string'||password.length<8||password.length>256)throw Error('Parola 8–256 karakter olmalı.');
  const salt=randomBytes(16).toString('hex');
  return salt+':'+scryptSync(password,salt,32).toString('hex');
}
function verify(password,encoded){
  if(typeof password!=='string'||password.length>256||!encoded)return false;
  const [salt,key]=encoded.split(':');
  return timingSafeEqual(Buffer.from(key,'hex'),scryptSync(password,salt,32));
}
const digest=value=>createHash('sha256').update(value).digest('hex');
const cleanCode=code=>String(code||'').trim().toUpperCase().replace(/[\s-]/g,'');
const address=value=>{
  const email=String(value||'').trim().toLowerCase();
  if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.split('@').length!==2)throw Error('Geçerli bir e-posta girin.');
  return email;
};
export function installAdmin(app,db){
  db.exec('CREATE TABLE IF NOT EXISTS Teachers(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE,hash TEXT NOT NULL)');
  db.exec("CREATE TABLE IF NOT EXISTS Owner(id INTEGER PRIMARY KEY CHECK(id=1),email TEXT UNIQUE NOT NULL,hash TEXT NOT NULL,temporary INTEGER NOT NULL DEFAULT 1); CREATE TABLE IF NOT EXISTS Suspended(teacherId INTEGER PRIMARY KEY REFERENCES Teachers ON DELETE CASCADE)");
  const owner=()=>db.prepare('SELECT * FROM Owner WHERE id=1').get();
  const stopped=tid=>!!db.prepare('SELECT 1 FROM Suspended WHERE teacherId=?').get(tid);
  const old=db.prepare("SELECT value FROM Meta WHERE key='admin-password'").get();
  if(old)db.transaction(()=>{
    db.prepare('INSERT INTO Teachers(id,email,hash) VALUES(1,NULL,?)').run(old.value);
    db.prepare("DELETE FROM Meta WHERE key='admin-password'").run();
  })();
  const service=platform(db);
  const books=new Map([[1,db]]),sessions=new Map(),failures=new Map();
  function book(tid){
    if(!books.has(tid)){
      if(!db.prepare('SELECT 1 FROM Teachers WHERE id=?').get(tid))return;
      books.set(tid,openDB(db.memory?':memory:':db.name+'.teacher-'+tid+'.db'));
    }
    return books.get(tid);
  }
  let sync=null,starting=false;
  app.locals.shared=()=>!!sync;
  const token=req=>req.socket.encrypted?req.get('authorization')?.replace(/^Bearer /,''):(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('ders_admin='))?.slice(11);
  function forget(req){
    sessions.delete(token(req));
    if(req.user?.sid)req.db.prepare('DELETE FROM '+(req.user.parent?'FamilyDevices':'Devices')+' WHERE digest=?').run(digest(token(req)));
  }
  // Prototip ayarı: kayıt klasöründe sifresiz-giris.txt varsa bu bilgisayarda parola sorulmaz. Dosya silinince kapanır.
  const quick=req=>!req.socket.encrypted&&!db.memory&&existsSync(join(dirname(db.name),'sifresiz-giris.txt'));
  function info(user){
    if(user?.tid===0)return {configured:true,role:'owner',authenticated:true,email:owner().email,temporary:!!owner().temporary};
    const first=db.prepare('SELECT email FROM Teachers WHERE id=1').get();
    return {configured:!!first||!!owner(),legacy:!!first&&!first.email,authenticated:!!user,role:user?(user.sid?(user.parent?'parent':'student'):'teacher'):null,
      email:user&&!user.sid?db.prepare('SELECT email FROM Teachers WHERE id=?').get(user.tid).email:undefined};
  }
  function issue(req,res,tid,sid=0,parent=false){
    forget(req);
    const key=tid+'.'+randomBytes(32).toString('hex'),remote=!!req.socket.encrypted;
    const ttl=(sid?400*24:8)*3600000;
    if(tid&&!sid)db.prepare('UPDATE Terms SET lastLogin=? WHERE tid=?').run(Date.now(),tid);
    if(sid)book(tid).prepare('INSERT INTO '+(parent?'FamilyDevices':'Devices')+' VALUES(?,?,?)').run(digest(key),sid,Number(remote));
    else sessions.set(key,{tid,sid,remote,expires:Date.now()+ttl});
    if(!remote)res.cookie('ders_admin',key,{httpOnly:true,sameSite:'strict',maxAge:ttl,path:'/api'});
    res.set("X-Account",tid+"-"+sid+(parent?"p":""));
    res.json({...info({tid,sid,parent}),token:remote?key:undefined});
  }
  app.use('/api',(req,res,next)=>{
    const key=token(req),remote=!!req.socket.encrypted;
    for(const [k,s] of sessions)if(s.expires<=Date.now())sessions.delete(k);
    const session=sessions.get(key);
    if(session&&session.remote===remote)req.user=session;
    else if(/^\d{1,9}\.[a-f0-9]{64}$/.test(key)){
      const tid=Number(key.split('.')[0]);
      const device=book(tid)?.prepare('SELECT studentId,familyRole AS isFamily FROM (SELECT studentId,digest,remote,0 familyRole FROM Devices UNION ALL SELECT studentId,digest,remote,1 parent FROM FamilyDevices) JOIN Students ON Students.id=studentId WHERE digest=? AND remote=? AND active=1').get(digest(key),Number(remote));
      if(device){
        req.user={tid,sid:device.studentId,remote,parent:!!device.isFamily,device:digest(key)};
        if(!remote&&req.path==='/admin/session')res.cookie('ders_admin',key,{httpOnly:true,sameSite:'strict',maxAge:400*86400000,path:'/api'});
      }
    }
    if(req.user?.tid&&stopped(req.user.tid))delete req.user;
    if(req.user){
      if(req.user.tid)req.db=book(req.user.tid);
      const account=req.user.tid+'-'+req.user.sid+(req.user.parent?'p':'');
      res.set('X-Account',account);
      if(req.get('X-Account')&&req.get('X-Account')!==account)return res.status(409).json({error:'Oturum değişti.'});
    }
    next();
  });
  app.get('/api/admin/session',(req,res)=>res.json({...info(req.user),quick:quick(req)}));
  app.post('/api/admin/quick',(req,res)=>{
    if(!quick(req))return res.status(403).json({error:'Şifresiz giriş kapalı.'});
    const {role}=req.body;
    if(role==='owner'){
      if(!owner())throw Error('Sahip hesabı henüz oluşturulmadı.');
      return issue(req,res,0);
    }
    if(!['teacher','student'].includes(role))throw Error('Giriş türü geçersiz.');
    // En son giriş yapan öğretmenin defteri açılır.
    const teacher=db.prepare('SELECT id FROM Teachers JOIN Terms ON tid=id WHERE pending=0 AND id NOT IN (SELECT teacherId FROM Suspended) ORDER BY COALESCE(lastLogin,0) DESC,id LIMIT 1').get();
    if(!teacher)throw Error('Önce öğretmen hesabı oluşturun.');
    if(role==='teacher')return issue(req,res,teacher.id);
    const records=book(teacher.id),students=records.prepare('SELECT id,name FROM Students WHERE active=1 ORDER BY name').all();
    if(!students.length)throw Error('Önce öğretmen girişinden bir öğrenci ekleyin.');
    if(students.length>1&&!req.body.id)return res.json({students});
    const student=req.body.id?students.find(s=>s.id===req.body.id):students[0];
    if(!student)throw Error('Aktif öğrenci seçin.');
    // Öğrenci oturumu davete bağlıdır. Davet yoksa oluşturulur, varsa kodu değişmez.
    records.prepare('INSERT OR IGNORE INTO Invitations(studentId,code) VALUES(?,?)').run(student.id,teacher.id+randomBytes(6).toString('hex').toUpperCase());
    issue(req,res,teacher.id,student.id);
  });
  app.post('/api/admin/setup',(req,res)=>{
    if(req.socket.encrypted)return res.sendStatus(403);
    const email=address(req.body.email);
    if(owner()?.email===email||db.prepare('SELECT 1 FROM Teachers WHERE email=?').get(email))return res.status(409).json({error:'Bu e-posta zaten kayıtlı.'});
    const {lastInsertRowid}=db.prepare('INSERT INTO Teachers(email,hash) VALUES(?,?)').run(email,hash(req.body.password));
    const pending=!!owner()&&service.policy();
    db.prepare('INSERT INTO Terms(tid,pending) VALUES(?,?)').run(lastInsertRowid,Number(pending));
    if(pending)return res.status(202).json({pending:true});
    issue(req,res,lastInsertRowid);
  });
  app.post('/api/admin/login',(req,res)=>{
    const ip=req.socket.remoteAddress,now=Date.now();
    for(const [k,v] of failures)if(v.until<=now)failures.delete(k);
    const attempt=failures.get(ip)||{count:0,until:now+60000};
    if(attempt.count>=8)return res.status(429).json({error:'Bir dakika sonra tekrar deneyin.'});
    if(['student','parent'].includes(req.body.role)){
      const parent=req.body.role==='parent';
      const code=cleanCode(req.body.code).replace(parent?/^P/:/^$/,'');
      if(/^[1-9]\d{0,8}[A-F0-9]{12}$/.test(code)){
        const tid=Number(code.slice(0,-12));
        const invitation=book(tid)?.prepare('SELECT studentId FROM '+(parent?'Family':'Invitations')+' JOIN Students ON Students.id=studentId WHERE code=? AND active=1').get(parent?'P'+code:code);
        if(invitation&&!stopped(tid)){failures.delete(ip);return issue(req,res,tid,invitation.studentId,parent)}
      }
    }else{
      const email=address(req.body.email);
      const seller=owner();
      if(seller?.email===email){
        if(verify(req.body.password,seller.hash)){
          failures.delete(ip);return issue(req,res,0);
        }
        attempt.count++;failures.set(ip,attempt);
        return res.status(401).json({error:'E-posta veya parola hatalı.'});
      }
      let teacher=db.prepare('SELECT * FROM Teachers WHERE email=?').get(email);
      if(!teacher&&!req.socket.encrypted)teacher=db.prepare('SELECT * FROM Teachers WHERE id=1 AND email IS NULL').get();
      if(teacher&&verify(req.body.password,teacher.hash)){
        if(service.terms(teacher.id).pending)return res.status(403).json({error:'Hesap sahip onayı bekliyor.'});
        if(stopped(teacher.id))return res.status(403).json({error:'Öğretmen hesabı durduruldu.'});
        if(!teacher.email)db.prepare('UPDATE Teachers SET email=? WHERE id=1').run(email);
        failures.delete(ip);return issue(req,res,teacher.id);
      }
    }
    attempt.count++;failures.set(ip,attempt);
    const denied={student:'Davet kodu geçersiz veya öğrenci pasif.',parent:'Veli kodu geçersiz veya öğrenci pasif.'};
    res.status(401).json({error:denied[req.body.role]||'E-posta veya parola hatalı.'});
  });
  app.post('/api/admin/logout',(req,res)=>{
    forget(req);res.clearCookie('ders_admin',{path:'/api'}).json(info(null));
  });
  app.use('/api',(req,res,next)=>{
    const deny=()=>res.status(403).json({error:'Bu işlem için öğretmen girişi gerekli.'});
    if(!req.user)return deny();
    if(req.user.tid===0)return /^\/owner(\/manage|\/password|\/\d+)?$/.test(req.path)?next():deny();
    if(req.path.toLowerCase().startsWith('/owner'))return deny();

    if(req.socket.encrypted&&!/^\/(admin\/invites|support|learning|family|broadcast|notices|presence|dues|data|planner\/\d+|students|lessons|homework|payments)(\/\d+(\/complete)?)?$/.test(req.path))return deny();
    const sid=req.user.sid;
    if(!sid){req.platform=service;return next();}
    if(req.method==='GET'&&req.path==='/data')return next();
    if(req.user.parent)return deny();
    if(req.method==='POST'&&req.path==='/learning'||req.method==='GET'&&/^\/learning\/\d+$/.test(req.path))return next();
    if(req.method==='POST'&&(req.path==='/presence'||/^\/notices\/\d+$/.test(req.path)))return next();
    if(req.path!=='/planner/'+sid)return deny();
    if(req.method==='GET')return next();
    const r=req.body?.item;
    if(req.method!=='PUT'||!['log','mark','issue'].includes(r?.type)||typeof r.ref!=='string'||typeof r.id!=='string'||r.changed<=req.body.before)return deny();
    req.body.item={id:r.id,type:r.type,ref:r.ref,changed:r.changed,...(r.type==='mark'?{done:r.done}:r.type==='log'?{pages:r.pages}:{what:r.what,reason:r.reason})};
    next();
  });
  const onlyOwner=(req,res,next)=>req.user?.tid===0?next():res.status(403).json({error:'Sahip yetkisi gerekli.'});
  service.routes(app,onlyOwner);
  app.get(['/api/owner','/api/owner/:period'],onlyOwner,(req,res)=>{
    const period=req.params.period??localDate().slice(0,7).replace('-','');
    if(!/^\d{4}(0[1-9]|1[0-2])$/.test(period))throw Error('Ay seçimi geçersiz.');
    const month=period.slice(0,4)+'-'+period.slice(4);
    const teachers=db.prepare('SELECT id,email FROM Teachers ORDER BY id DESC').all().map(t=>{
      const counts=book(t.id).prepare("SELECT (SELECT COUNT(*) FROM Students) students,(SELECT COUNT(*) FROM Lessons) lessons,(SELECT COUNT(*) FROM Lessons WHERE status='done') completed,(SELECT COUNT(*) FROM Invitations) invites,(SELECT COUNT(*) FROM Devices) devices").get();
      return {...t,...counts,...service.terms(t.id),...service.summary(t.id,book(t.id),month),enabled:!stopped(t.id)};
    });
    res.json({teachers,month,...service.stats(teachers,month,book)});
  });
  app.put('/api/owner/:id',onlyOwner,(req,res)=>{
    const tid=Number(req.params.id);
    if(!Number.isSafeInteger(tid)||tid<1||!book(tid)||typeof req.body.enabled!=='boolean')throw Error('Öğretmen seçimi geçersiz.');
    if(req.body.enabled)db.prepare('DELETE FROM Suspended WHERE teacherId=?').run(tid);
    else{
      db.prepare('INSERT OR IGNORE INTO Suspended VALUES(?)').run(tid);
      for(const [k,v] of sessions)if(v.tid===tid)sessions.delete(k);
      book(tid).exec('DELETE FROM Devices; DELETE FROM FamilyDevices');
    }
    res.json({ok:true});
  });
  app.post('/api/owner/password',onlyOwner,(req,res)=>{
    if(!verify(req.body.current,owner().hash)||req.body.current===req.body.password)throw Error('Mevcut parolayı kontrol edin ve farklı bir yeni parola seçin.');
    db.prepare('UPDATE Owner SET hash=?,temporary=0 WHERE id=1').run(hash(req.body.password));
    for(const [k,v] of sessions)if(v.tid===0)sessions.delete(k);
    issue(req,res,0);
  });
  app.get('/api/admin/invites',(req,res)=>{
    const invites=req.db.prepare('SELECT studentId,code,(SELECT count(*) FROM Devices d WHERE d.studentId=i.studentId) AS devices FROM Invitations i').all();
    res.json({invites,family:req.db.prepare('SELECT * FROM Family').all(),connection:sync?.code});
  });
  app.put('/api/admin/invites/:id',(req,res)=>{
    const {id,active}=row(req.db,'Students',req.params.id);
    if(!active)throw Error('Önce öğrenciyi aktifleştirin.');
    const code=req.user.tid+randomBytes(6).toString('hex').toUpperCase();
    req.db.prepare('INSERT OR REPLACE INTO Invitations(studentId,code) VALUES(?,?)').run(id,code);
    res.json({code});
  });
  app.delete('/api/admin/invites/:id',(req,res)=>{
    req.db.prepare('DELETE FROM Invitations WHERE studentId=?').run(req.params.id);
    res.json({ok:true});
  });
  app.get('/api/admin/access',(req,res)=>res.json({addresses:addresses(),code:sync?.code}));
  app.post('/api/admin/sync',async(req,res)=>{
    if(starting)throw Error('Bağlantı hazırlanıyor.');
    if(!req.body.address){
      sync?.stop();sync=null;
      for(const [k,v] of sessions)if(v.remote)sessions.delete(k);
    }else{
      if(sync||!addresses().includes(req.body.address))throw Error('Yerel ağ adresini kontrol edin.');
      starting=true;
      try{sync=await share(app,req.body.address,db)}finally{starting=false}
    }
    res.json({code:sync?.code});
  });
  app.post('/api/admin/password',(req,res)=>{
    const {tid}=req.user;
    if(!verify(req.body.current,db.prepare('SELECT hash FROM Teachers WHERE id=?').get(tid).hash))return res.status(400).json({error:'Mevcut parola yanlış.'});
    db.prepare('UPDATE Teachers SET hash=? WHERE id=?').run(hash(req.body.password),tid);
    for(const [k,v] of sessions)if(v.tid===tid)sessions.delete(k);
    issue(req,res,tid);
  });
  app.put('/api/admin/students/:id',(req,res)=>{
    req.db.transaction(()=>storeRow(req.db,'Students',{active:req.body.active},req.params.id))();
    res.json({ok:true});
  });
}
