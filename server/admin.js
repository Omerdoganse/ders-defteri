import {Router} from 'express';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {storeRow} from './db.js';

export function installAdmin(app,db){
  const router=Router();
  const getHash=()=>db.prepare("SELECT value FROM Meta WHERE key='admin-password'").get()?.value;
  const sessions=new Map();
  let failures=0, retryAfter=0;
  const token=req=>(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('ders_admin='))?.slice(11);
  const authorized=req=>(sessions.get(token(req))||0)>Date.now();
  const guard=(req,res,next)=>authorized(req)?next():res.status(403).json({error:'Önce Yönetim Paneli üzerinden giriş yapın.'});
  const verify=(password,encoded)=>{
    if(typeof password!=='string'||password.length>256||!encoded)return false;
    const [salt,key]=encoded.split(':');
    return timingSafeEqual(Buffer.from(key,'hex'),scryptSync(password,salt,32));
  };
  function storePassword(password){
    if(typeof password!=='string'||password.length<8||password.length>256)throw new Error('Parola 8–256 karakter olmalı.');
    const salt=randomBytes(16).toString('hex');
    db.prepare("INSERT OR REPLACE INTO Meta(key,value) VALUES ('admin-password',?)").run(salt+':'+scryptSync(password,salt,32).toString('hex'));
    sessions.clear();
  }
  function issue(res){
    const key=randomBytes(32).toString('hex'),ttl=8*60*60*1000;
    for(const [k,expires] of sessions)if(expires<=Date.now())sessions.delete(k);
    sessions.set(key,Date.now()+ttl);
    res.cookie('ders_admin',key,{httpOnly:true,sameSite:'strict',maxAge:ttl,path:'/api'});
    res.json({configured:true,authenticated:true});
  }
  router.get('/session',(req,res)=>res.json({configured:!!getHash(),authenticated:authorized(req)}));
  router.post('/setup',(req,res)=>{
    if(getHash())return res.status(409).json({error:'Yönetici hesabı zaten kurulu.'});
    storePassword(req.body.password);issue(res);
  });
  router.post('/login',(req,res)=>{
    if(retryAfter>Date.now())return res.status(429).json({error:'Bir dakika sonra tekrar deneyin.'});
    if(!verify(req.body.password,getHash())){
      if(++failures>=8){retryAfter=Date.now()+60000;failures=0;}
      return res.status(401).json({error:'Parola yanlış.'});
    }
    failures=0;issue(res);
  });
  router.post('/logout',(req,res)=>{
    sessions.delete(token(req));res.clearCookie('ders_admin',{path:'/api'}).json({configured:!!getHash(),authenticated:false});
  });
  router.post('/password',guard,(req,res)=>{
    if(!verify(req.body.current,getHash()))return res.status(400).json({error:'Mevcut parola yanlış.'});
    storePassword(req.body.password);issue(res);
  });
  router.put('/students/:id',guard,(req,res)=>{
    storeRow(db,'Students',{active:req.body.active},req.params.id);res.json({ok:true});
  });
  app.use('/api/admin',router);
  app.post('/api/restore',(req,res,next)=>getHash()?guard(req,res,next):next());
}
