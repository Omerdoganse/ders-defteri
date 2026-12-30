import {downloadBackup,restoreBackup} from './backup.js';
import {installLearning,feed} from './learning.js';
import express from 'express';
import {existsSync, readdirSync, statSync} from 'node:fs';
import {openDB,entities,storeRow,createRecord,setDue,complete,snapshot,row,changePlan} from './db.js';
import {seed} from './seed.js';
import {installAdmin} from './admin.js';
import {installAssistant} from './assistant.js';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function api(db) {
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    if(req.socket.encrypted){
      if(req.headers.origin||!req.path.startsWith('/api/'))return res.sendStatus(403);
      return next();
    }
    let origin;
    try { origin=req.headers.origin && new URL(req.headers.origin).host; } catch { return res.sendStatus(403); }
    if(!['127.0.0.1','localhost','[::1]'].includes(req.hostname) || (origin && origin!==req.headers.host)) return res.sendStatus(403);
    next();
  });
  const parse=express.json({limit:'32mb'});
  app.use('/api',(req,res,next)=>/^\/restore\/?$/i.test(req.path)?next():parse(req,res,next),(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(['POST','PUT'].includes(req.method) && !req.is('application/json')) return res.status(415).json({error:'JSON isteği gerekli.'});
    next();
  });
  app.post('/api/bye',(req,res)=>{app.emit('bye');res.json({ok:true})});
  installAdmin(app,db);
  installLearning(app);
  installAssistant(app,db);
  app.get('/api/planner/:id',(req,res)=>{
    row(req.db,'Students',req.params.id);
    res.json(JSON.parse(req.db.prepare('SELECT data FROM StudyPlan WHERE studentId=?').get(req.params.id)?.data||'{}'));
  });
  app.put('/api/planner/:id',(req,res)=>res.json(changePlan(req.db,req.params.id,req.body)));
  const active=new Map();
  app.post('/api/presence',(req,res)=>{
    if(!req.user.sid)return res.sendStatus(403);
    const {device,remote}=req.user;
    if(req.body.active)active.set(device,{time:Date.now(),remote});
    else active.delete(device);
    res.json({ok:true});
  });
  app.post('/api/notices',(req,res)=>{
    const {id,active}=row(req.db,'Students',req.body.studentId);
    const text=String(req.body.body||'').trim();
    if(!active||!text||text.length>500)throw Error('Aktif öğrenci seç ve en fazla 500 karakterlik bir mesaj yaz.');
    req.db.prepare('INSERT INTO Notices(studentId,body,sent) VALUES(?,?,?)').run(id,text,Date.now());
    res.status(201).json({ok:true});
  });
  app.post('/api/notices/:id',(req,res)=>{
    const result=req.db.prepare('UPDATE Notices SET seen=1 WHERE studentId=? AND id=?').run(req.user.sid,req.params.id);
    if(!result.changes)throw Error('Bildirim bulunamadı.');
    res.json({ok:true});
  });
  app.post('/api/dues/:id',(req,res)=>{
    setDue(req.db,req.params.id,req.body.due,req.body.paymentId??null);
    res.json({ok:true});
  });
  app.get('/api/data',(req,res)=>{
    const data=snapshot(req.db),sid=req.user.sid;
    const learning=feed(req.db,req.user);
    if(!sid){
      for(const [key,v] of active)if(Date.now()-v.time>20000)active.delete(key);
      const online={};
      for(const {digest,studentId} of req.db.prepare('SELECT digest,studentId FROM Devices').all()){
        const live=active.get(digest);
        if(live)online[studentId]=live.remote?'phone':online[studentId]||'web';
      }
      return res.json({...data,online,learning,platform:req.platform.staff(req.user.tid)});
    }
    const {name,level,planner}=data.students.find(s=>s.id===sid);
    const own=k=>data[k].filter(r=>r.studentId===sid);
    const clean=({note,...r})=>r;
    res.json({learning,notices:req.user.parent?[]:own('notices'),routines:own('routines'),students:[{id:sid,name,level,planner}],lessons:own('lessons').map(clean),payments:own('payments').map(clean),homework:own('homework'),totals:own('totals')});
  });
  app.get('/api/backup',downloadBackup);
  app.post('/api/restore',restoreBackup);
  app.post('/api/lessons/:id/complete',(req,res)=>res.json({id:req.db.transaction(()=>complete(req.db,req.params.id,req.body))()}));
  for(const table of Object.values(entities)) {
    const path='/api/'+table.toLowerCase();
    app.get(path,(req,res)=>res.json(req.db.prepare('SELECT * FROM '+table+' ORDER BY id').all()));
    app.get(path+'/:id',(req,res)=>res.json(row(req.db,table,req.params.id)));
    app.post(path,(req,res)=>res.status(201).json(req.db.transaction(()=>createRecord(req.db,table,req.body))()));
    app.put(path+'/:id',(req,res)=>{
      const {completing,...input}=req.body;
      res.json({id:req.db.transaction(()=>storeRow(req.db,table,input,req.params.id))()});
    });
    app.delete(path+'/:id',(req,res)=>{
      row(req.db,table,req.params.id); req.db.prepare('DELETE FROM '+table+' WHERE id=?').run(req.params.id); res.json({ok:true});
    });
  }
  app.use('/api',(_req,res)=>res.status(404).json({error:'Adres bulunamadı.'}));
  app.use((error,req,res,next)=>{
    if(res.headersSent) return next(error);
    const text=error.code?.startsWith('SQLITE_')?'Veriler kaydedilemedi. Kayıt ilişkilerini ve kimliklerini kontrol edin.'
      :error.type==='entity.too.large'?'Gönderilen dosya çok büyük.'
      :error.syscall?'Bağlantı açılamadı. Portu başka bir program kullanıyor olabilir.'
      :error.status||error.name!=='Error'?'İstek okunamadı. Girilen bilgileri kontrol edin.'
      :error.message;
    res.status(error.status||400).json({error:text});
  });
  return app;
}
// Windows başlatıcısında hazır dosyaları kullan. Kaynak daha yeniyse eski arayüzü açma.
export async function serveClient(app, desktop) {
  const root=fileURLToPath(new URL('../',import.meta.url));
  const dist=resolve(root,'dist'), index=resolve(dist,'index.html');
  if(desktop && existsSync(index) && existsSync(resolve(dist,'assets'))){
    const built=statSync(index).mtimeMs;
    // setup.exe ile kurulan sürümde kaynak klasörü yoktur, yalnızca derlenmiş arayüz bulunur.
    const inputs=!existsSync(resolve(root,'src'))?[]:['index.html','package-lock.json','tailwind.config.js','postcss.config.js',
      ...readdirSync(resolve(root,'src'),{recursive:true}).map(file=>'src/'+file),
      ...['planner-core.js','planner-ui.js','planner.css'].map(file=>'android/assets/'+file)];
    if(inputs.every(file=>statSync(resolve(root,file),{throwIfNoEntry:false})?.mtimeMs<=built)){
      app.use('/assets',express.static(resolve(dist,'assets'),{maxAge:'1y',immutable:true}));
      app.get(['/','/index.html'],(_req,res)=>res.set('Cache-Control','no-cache').sendFile(index));
      return;
    }
  }
  const {createServer}=await import('vite');
  const vite=await createServer({root,server:{middlewareMode:true,hmr:false,fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/data/**','**/*.db','**/*.db-*']}},appType:'spa'});
  app.use(vite.middlewares);
}

if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)) {
  const db=openDB(); seed(db);
  const app=api(db);
  await serveClient(app,Number(process.env.DERS_OTO_KAPAT)>0);
  const port=Number(process.env.PORT||3000);
  const server=app.listen(port,'127.0.0.1',()=>console.log('Ders Defteri • http://localhost:'+port));
  // The loopback service also accepts large teacher backups. The separate LAN service never allows restores.
  server.requestTimeout=30*60*1000;
  server.on('error',err=>{console.error(err.message);process.exit(1)});
  // Windows başlatıcısı bekleme süresini (saniye) verir: son pencere kapanınca, ağ paylaşımı da kapalıysa sunucu durur.
  const idle=Number(process.env.DERS_OTO_KAPAT);
  if(idle){
    let timer;
    app.on('bye',()=>{clearTimeout(timer);timer=setTimeout(()=>{if(!app.locals.shared())process.exit(0)},idle*1000)});
    server.on('request',req=>{if(req.url!=='/api/bye')clearTimeout(timer)});
  }
}

