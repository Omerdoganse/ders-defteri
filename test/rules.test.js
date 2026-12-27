import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDB,storeRow,localDate,shift} from '../server/db.js';
import {api} from '../server/start.js';
import {hash} from '../server/admin.js';
import {stageOf} from '../src/rules.js';

const today=localDate(),yesterday=shift(today,-1),tomorrow=shift(today,1);
async function open(t){
  const db=openDB(':memory:'),server=api(db).listen(0,'127.0.0.1');
  await new Promise(ok=>server.once('listening',ok));
  t.after(()=>{server.close();db.close()});
  const call=async(cookie,path,body,method=body?'POST':'GET')=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],file:r.headers.get('content-disposition'),body:await r.json()};
  };
  const {cookie}=await call('','admin/setup',{email:'t@example.test',password:'temporary-testing'});
  const req=(...args)=>call(cookie,...args);
  const lesson=async(studentId,date,hour,more={})=>(await req('lessons',{studentId,date,start:hour+':00',end:hour+':50',subject:'Test',...more})).body.ids[0];
  const read=async path=>(await req(path)).body;
  return {db,call,req,read,lesson};
}

test('Yeni tarife tamamlanmamış derslere geçer, tamamlanan ders değişmez',async t=>{
  const {db,req,read,lesson}=await open(t);
  const sid=storeRow(db,'Students',{name:'Deniz',rate:500});
  const past=await lesson(sid,yesterday,'09');
  await req('lessons/'+past+'/complete',{topic:'Test',rating:4});
  const ids=[];for(const hour of ['10','11','12'])ids.push(await lesson(sid,today,hour));
  await req('students/'+sid,{rate:650},'PUT');
  assert.equal((await read('lessons/'+ids[0])).fee,650);
  assert.equal((await read('lessons/'+past)).fee,500);
  await req('students/'+sid,{model:'package',rate:4800,packageSize:8},'PUT');
  await req('payments',{studentId:sid,date:today,amount:4800,credits:8});
  for(const id of ids)assert.equal((await req('lessons/'+id+'/complete',{topic:'Test',rating:4})).status,200);
  const total=(await read('data')).totals[0];
  assert.equal(total.credits,5);assert.equal(total.balance,500);assert.equal(total.earned,2300);
});

test('Ders ücreti elle değişir, başka öğrenciye geçen ders onun ücretini alır',async t=>{
  const {db,req,read,lesson}=await open(t);
  const a=storeRow(db,'Students',{name:'Deniz',rate:500}),b=storeRow(db,'Students',{name:'Ela',rate:800});
  const id=await lesson(a,today,'10');
  await req('lessons/'+id,{fee:420},'PUT');
  assert.equal((await read('lessons/'+id)).fee,420);
  await req('lessons/'+id,{...await read('lessons/'+id),studentId:b},'PUT');
  assert.equal((await read('lessons/'+id)).fee,800);
  assert.equal((await req('lessons/'+id,{fee:-1},'PUT')).status,400);
});

test('Öğrencisi değişen dersin ödevi korunur ve yedek geri yüklenir',async t=>{
  const {db,req,read,lesson}=await open(t);
  const a=storeRow(db,'Students',{name:'Deniz'}),b=storeRow(db,'Students',{name:'Ela'});
  const id=await lesson(a,today,'10');
  const task=(await req('homework',{studentId:a,lessonId:id,title:'Sayfa 5',due:today})).body.id;
  assert.equal((await req('lessons/'+id,{studentId:b},'PUT')).status,200);
  const kept=await read('homework/'+task);
  assert.equal(kept.studentId,a);assert.equal(kept.lessonId,null);
  const backup=await read('backup');
  assert.equal((await req('restore',backup)).status,200);
  backup.data.homework[0].lessonId=id; // Düzeltmeden önce alınmış yedek
  assert.equal((await req('restore',backup)).status,200);
  assert.equal((await read('homework/'+task)).lessonId,null);
  await req('learning',{kind:'material',studentId:a,task,file:'data:application/pdf;base64,JVBERi0xLjQK'});
  assert.equal((await req('homework/'+task,{studentId:b},'PUT')).status,400);
  assert.equal((await read('data')).learning.length,1);
});

test('Pasife alınan öğrencinin gelecek dersleri iptal olur ve saatleri boşalır',async t=>{
  const {db,req,read,lesson}=await open(t);
  const a=storeRow(db,'Students',{name:'Deniz'}),b=storeRow(db,'Students',{name:'Ela'});
  const old=await lesson(a,yesterday,'10'),next=await lesson(a,tomorrow,'10');
  const slot={date:tomorrow,start:'10:00',end:'11:00',subject:'Test'};
  const clash=await req('lessons',{...slot,studentId:b});
  assert.equal(clash.status,400);
  assert.match(clash.body.error,new RegExp(tomorrow.split('-').reverse().join('\\.')+'.*Deniz'));
  await req('admin/students/'+a,{active:0},'PUT');
  assert.equal((await read('lessons/'+old)).status,'planned');
  assert.equal((await read('lessons/'+next)).status,'cancelled');
  assert.equal((await req('lessons',{...slot,studentId:a})).status,400);
  assert.equal((await req('lessons/'+next,{status:'planned'},'PUT')).status,400);
  assert.equal((await req('lessons',{...slot,studentId:b})).status,201);
  assert.equal((await req('lessons/'+old+'/complete',{topic:'Test',rating:3})).status,200);
});

test('Kısaltılan ücretsiz deneme bugünden itibaren geçerli olur',async t=>{
  const {db,call}=await open(t);
  const owner={email:'o@example.test',password:'temporary-testing'};
  db.prepare('INSERT INTO Owner(id,email,hash) VALUES(1,?,?)').run(owner.email,hash(owner.password));
  const {cookie}=await call('','admin/login',owner);
  db.prepare('INSERT INTO Trials VALUES(1,?,?)').run(shift(today,-5),shift(today,24));
  const set=days=>call(cookie,'owner/manage',{action:'terms',tid:1,rate:5,month:today.slice(0,7),days});
  const periods=()=>db.prepare('SELECT start,end FROM Trials WHERE tid=1 ORDER BY start').all();
  assert.equal((await set(1)).status,200);
  assert.deepEqual(periods(),[{start:shift(today,-5),end:yesterday},{start:today,end:today}]);
  await set(3);await set(0);
  assert.deepEqual(periods(),[{start:shift(today,-5),end:yesterday},{start:today,end:shift(today,2)}]);
});

test('Hata iletileri Türkçe ve role uygundur',async t=>{
  const {db,call,req,lesson}=await open(t);
  const sid=storeRow(db,'Students',{name:'Deniz'});
  assert.match((await call('','admin/login',{role:'parent',code:'P1ABCDEF123456'})).body.error,/^Veli kodu/);
  assert.match((await call('','admin/login',{role:'student',code:'1ABCDEF123456'})).body.error,/^Davet kodu/);
  const early=await req('lessons/'+await lesson(sid,tomorrow,'10')+'/complete',{topic:'Test',rating:3});
  assert.equal(early.status,400);assert.match(early.body.error,/henüz gelmedi/);
  const done=await lesson(sid,yesterday,'10');
  await req('lessons/'+done+'/complete',{topic:'Test',rating:3});
  assert.equal((await req('lessons/'+done,{date:shift(today,5)},'PUT')).status,400);
  assert.equal((await req('lessons/'+done,{note:'Düzeltildi'},'PUT')).status,200);
  for(const [path,body] of [['broadcast',{body:'Merhaba'}],['learning',{kind:'exam',studentId:sid,title:'TYT',date:'2026-13-45',correct:1,wrong:1,divisor:4}]]){
    const {status,body:out}=await req(path,body);
    assert.equal(status,400);assert.equal(out.error,'İstek okunamadı. Girilen bilgileri kontrol edin.');
  }
  assert.match((await req('backup')).file,new RegExp('ders-defteri-yedek-'+today+'\\.json'));
});

test('Sınıf yazımı doğru öğrenci ekranını açar',()=>{
  for(const level of ['İlkokul','İLKOKUL','3. sınıf','4-A'])assert.equal(stageOf(level),'primary',level);
  for(const level of ['LİSE','Lise 1','TYT','AYT','12. sınıf · YKS','10. sınıf','Mezun'])assert.equal(stageOf(level),'high',level);
  for(const level of ['LGS','8. sınıf','Ortaokul',''])assert.equal(stageOf(level),'middle',level);
});
