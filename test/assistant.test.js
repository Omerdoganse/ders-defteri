import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localDate,openDB,shift,storeRow} from '../server/db.js';
import {daily} from '../server/assistant.js';
import {api} from '../server/start.js';

const today=localDate();
function fill(db){
  const add=(name,parent)=>storeRow(db,'Students',{name,parent,phone:'0555 123 45 67',notes:'gizli not',rate:500});
  const ada=add('İpek Işık','Şule Işık'),can=add('Can Er','');
  storeRow(db,'Lessons',{studentId:ada,date:shift(today,-1),start:'10:00',end:'11:00',subject:'Kimya',status:'done',topic:'Asitler, IŞIK ile tekrar',rating:3,completing:true});
  storeRow(db,'Lessons',{studentId:ada,date:today,start:'14:00',end:'15:00',subject:'Kimya'});
  storeRow(db,'Lessons',{studentId:can,date:today,start:'09:00',end:'10:00',subject:'Canlılar'});
  storeRow(db,'Lessons',{studentId:can,date:today,start:'11:00',end:'12:00',subject:'İptal dersi',status:'cancelled'});
  const work=storeRow(db,'Homework',{studentId:can,title:'ipek ile ortak test, 0555 123 45 67',due:shift(today,-2)});
  storeRow(db,'Homework',{studentId:ada,title:'Uzak ödev',due:shift(today,9)});
  db.prepare("INSERT INTO Learning(studentId,kind,author,created,details,attachment,task) VALUES(?,'submission','student',?,'{}','x',?)").run(can,Date.now(),work);
  return {ada,can};
}

test('Gemini metni saat sırasındadır ve kişisel bilgi içermez',()=>{
  const db=openDB(':memory:');fill(db);
  const {text,restore}=daily(db);
  assert.ok(text.indexOf('09:00-10:00 [Ö2] Canlılar')<text.indexOf('14:00-15:00 [Ö1] Kimya'));
  assert.ok(text.includes('09:00-10:00 [Ö2]'));
  assert.match(text,/son konu: Asitler, \[Ö1\] ile tekrar \(puan 3\/5\)/);
  assert.match(text,/\[Ö2\] \[Ö1\] ile ortak test, \[gizli\], teslim .* \(gecikti\)/);
  assert.doesNotMatch(text,/İpek|ipek|Işık|IŞIK|Şule|Can Er|0555|gizli not|İptal dersi|Uzak ödev/);
  assert.equal(restore('[Ö1] ve [Ö2], [Ö9]'),'İpek Işık ve Can Er, öğrenci');
  db.close();
});

test('Günün planı yalnızca öğretmene açıktır, anahtarı sızdırmaz ve hatayı açıklar',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'ders-')),db=openDB(join(folder,'dersler.db')),real=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  const {ada}=fill(db),server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  const sent=[];let status=200,busy=0,answer=JSON.stringify({ozet:'[Ö1] ile Kimya',adimlar:[{saat:'14:00',is:'[Ö1] dersi'}]});
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://generativelanguage.googleapis.com/'))return real(url,options);
    sent.push({url,options});
    if(busy-->0)return new Response('{}',{status:503});
    return new Response(JSON.stringify(status===200?{candidates:[{content:{parts:[{text:answer}]}}]}:{error:{message:'ANAHTAR-SIZINTISI'}}),{status});
  };
  const call=async(path,body,cookie='')=>{
    const r=await real('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
    return {status:r.status,data:await r.json(),cookie:r.headers.getSetCookie()[0]?.split(';')[0]};
  };
  try{
    assert.equal((await call('assistant',{})).status,403);
    const teacher=(await call('admin/setup',{email:'a@ornek.test',password:'uzun-parola'})).cookie;
    assert.deepEqual((await call('assistant',null,teacher)).data,{ready:false});
    assert.match((await call('assistant',{},teacher)).data.error,/anahtarı eklenmemiş/);
    writeFileSync(join(folder,'gemini-anahtari.txt'),'\uFEFFdeneme-anahtar\r\n');
    assert.deepEqual((await call('assistant',null,teacher)).data,{ready:true});
    const plan=await call('assistant',{},teacher);
    assert.deepEqual(plan.data,{summary:'İpek Işık ile Kimya',steps:[{time:'14:00',text:'İpek Işık dersi'}]});
    assert.equal(sent[0].options.headers['x-goog-api-key'],'deneme-anahtar');
    assert.ok(!sent[0].url.includes('deneme-anahtar')&&!sent[0].options.body.includes('İpek'));
    await call('assistant',{},teacher);assert.equal(sent.length,1);
    await call('assistant',{again:true},teacher);assert.equal(sent.length,2);
    busy=1;assert.equal((await call('assistant',{again:true},teacher)).status,200);assert.equal(sent.length,4);
    status=429;const limited=await call('assistant',{again:true},teacher);
    assert.match(limited.data.error,/kullanım sınırına/);assert.ok(!JSON.stringify(limited.data).includes('SIZINTI'));
    status=200;answer='bozuk';assert.match((await call('assistant',{again:true},teacher)).data.error,/uygun bir plan/);
    db.prepare('INSERT INTO Invitations(studentId,code) VALUES(?,?)').run(ada,'1ABCDEF123456');
    const student=(await call('admin/login',{role:'student',code:'1ABCDEF123456'})).cookie;
    assert.equal((await call('assistant',{},student)).status,403);
    assert.equal((await call('assistant',null,student)).status,403);
  }finally{globalThis.fetch=real;if(oldKey!==undefined)process.env.GEMINI_API_KEY=oldKey;server.closeAllConnections();server.close();db.close();rmSync(folder,{recursive:true,force:true})}
});
