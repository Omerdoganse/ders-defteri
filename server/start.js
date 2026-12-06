import express from 'express';
import {createServer as createVite} from 'vite';
import {openDB,entities,storeRow,createLessons,complete,restore,snapshot,row,changePlan} from './db.js';
import {seed} from './seed.js';
import {installAdmin} from './admin.js';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

export function api(db) {
  const app=express();
  app.disable('x-powered-by');
  app.use((req,res,next)=>{
    let origin;
    try { origin=req.headers.origin && new URL(req.headers.origin).host; } catch { return res.sendStatus(403); }
    if(!['127.0.0.1','localhost','[::1]'].includes(req.hostname) || (origin && origin!==req.headers.host)) return res.sendStatus(403);
    next();
  });
  app.use('/api',express.json({limit:'32mb'}),(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(['POST','PUT'].includes(req.method) && !req.is('application/json')) return res.status(415).json({error:'JSON isteği gerekli.'});
    next();
  });
  installAdmin(app,db);
  app.get('/api/planner/:id',(req,res)=>{
    row(db,'Students',req.params.id);
    res.json(JSON.parse(db.prepare('SELECT data FROM StudyPlan WHERE studentId=?').get(req.params.id)?.data||'{}'));
  });
  app.put('/api/planner/:id',(req,res)=>res.json(changePlan(db,req.params.id,req.body)));
  app.get('/api/data',(_req,res)=>res.json(snapshot(db)));
  app.get('/api/backup',(_req,res)=>{
    const {totals,...data}=snapshot(db);
    res.attachment('ders-defteri.json').json({app:'ders-defteri',version:1,data});
  });
  app.post('/api/restore',(req,res)=>{ restore(db,req.body); res.json({ok:true}); });
  app.post('/api/lessons/:id/complete',(req,res)=>res.json({id:db.transaction(()=>complete(db,req.params.id,req.body))()}));
  for(const table of Object.values(entities)) {
    const path='/api/'+table.toLowerCase();
    app.get(path,(_req,res)=>res.json(db.prepare('SELECT * FROM '+table+' ORDER BY id').all()));
    app.get(path+'/:id',(req,res)=>res.json(row(db,table,req.params.id)));
    app.post(path,(req,res)=>res.status(201).json(db.transaction(()=>table==='Lessons'?{ids:createLessons(db,req.body)}:{id:storeRow(db,table,req.body)})()));
    app.put(path+'/:id',(req,res)=>{
      const {completing,...input}=req.body;
      res.json({id:storeRow(db,table,input,req.params.id)});
    });
    app.delete(path+'/:id',(req,res)=>{
      row(db,table,req.params.id); db.prepare('DELETE FROM '+table+' WHERE id=?').run(req.params.id); res.json({ok:true});
    });
  }
  app.use('/api',(_req,res)=>res.status(404).json({error:'Adres bulunamadı.'}));
  app.use((error,req,res,next)=>{
    if(res.headersSent) return next(error);
    res.status(error.status||400).json({error:error.code?.startsWith('SQLITE_')?'Veriler kaydedilemedi. Kayıt ilişkilerini ve kimliklerini kontrol edin.':error.message});
  });
  return app;
}
if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)) {
  const db=openDB(); seed(db);
  const app=api(db);
  const vite=await createVite({server:{middlewareMode:true,hmr:false,fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/data/**','**/*.db','**/*.db-*']}},appType:'spa'});
  app.use(vite.middlewares);
  const port=Number(process.env.PORT||3000);
  const server=app.listen(port,'127.0.0.1',()=>console.log('Ders Defteri • http://localhost:'+port));
  server.on('error',err=>{console.error(err.message);process.exit(1)});
}

