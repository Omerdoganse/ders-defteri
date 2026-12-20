import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDB,storeRow,localDate,complete} from '../server/db.js';
import {api} from '../server/start.js';
import {hash} from '../server/admin.js';

async function environment(t){
  const db=openDB(':memory:'),server=api(db).listen(0,'127.0.0.1');
  await new Promise(ok=>server.once('listening',ok));
  t.after(()=>{server.close();db.close()});
  const password='temporary-testing';
  db.prepare('INSERT INTO Owner(id,email,hash) VALUES(1,?,?)').run('o@example.test',hash(password));
  const call=(cookie,path,body,method=body?'POST':'GET')=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const sign=async(body,path='admin/login')=>{
    const r=await call('',path,body);assert.equal(r.status,200);
    return r.headers.get('set-cookie').split(';')[0];
  };
  const teacher=await sign({email:'t@example.test',password},'admin/setup');
  const owner=await sign({email:'o@example.test',password});
  const sid=storeRow(db,'Students',{name:'Test A',notes:'Özel',rate:500});
  const sid2=storeRow(db,'Students',{name:'Test B'});
  const code=async(path,id)=>(await call(teacher,path+'/'+id,{},'PUT').then(r=>r.json())).code;
  const student=await sign({role:'student',code:await code('admin/invites',sid)});
  const parent=await sign({role:'parent',code:await code('family',sid)});
  const data=c=>call(c,'data').then(r=>r.json());
  return {teacher,owner,sid,sid2,db,call,parent,student,data,sign,password,code};
}

test('Veli yalnızca çocuk özetini okur, öğrenci dosyaları ve yazışmalar ayrıdır',async t=>{
  const {teacher,sid,sid2,db,call,parent,student,data,sign,code}=await environment(t);
  const other=await sign({role:'student',code:await code('admin/invites',sid2)});
  const task=storeRow(db,'Homework',{studentId:sid,title:'Kesirler',due:localDate()});
  const file='data:application/pdf;base64,JVBERi0xLjQK';
  const submission={kind:'submission',task,file,filename:'odev.pdf'};
  const {id}=await call(student,'learning',submission).then(r=>r.json());
  assert.ok(id);
  assert.equal((await call(other,'learning',submission)).status,400);
  assert.equal((await call(other,'learning/'+id)).status,400);
  assert.equal((await call(teacher,'learning/'+id).then(r=>r.json())).file,file);
  await call(student,'learning',{kind:'message',body:'Gizli soru'});
  await call(teacher,'learning',{kind:'exam',studentId:sid,title:'TYT',date:localDate(),correct:30,wrong:4,divisor:4});
  await call(teacher,'broadcast',{ids:[sid,sid2],body:'Bugün tekrar'});
  assert.equal((await data(other)).notices.length,1);
  assert.equal((await data(other)).learning.length,0);
  const result=await data(parent);
  assert.equal(result.students.length,1);
  assert.equal(result.learning.length,1);
  assert.equal(result.learning[0].net,29);
  assert.equal(result.notices.length,0);
  assert.doesNotMatch(JSON.stringify(result),/Gizli soru|Özel|Test B/);
  assert.equal((await call(parent,'learning/'+id)).status,403);
  assert.equal((await call(parent,'learning',submission)).status,403);
  assert.equal((await call(parent,'planner/'+sid)).status,403);
  assert.equal((await call(student,'support',{body:'Test'})).status,403);
  await code('family',sid);
  assert.equal((await call(parent,'data')).status,403);
  assert.equal((await call(student,'data')).status,200);
  const backup=await call(teacher,'backup').then(r=>r.json());
  assert.equal((await call(teacher,'restore',backup)).status,200);
  assert.equal((await call(teacher,'learning/'+id).then(r=>r.json())).file,file);
});

test('Onay, duyuru, destek, dönemsel oran ve ücretsiz günler',async t=>{
  const {teacher,owner,sid,db,call,data,sign,password}=await environment(t);
  const change=async body=>assert.equal((await call(owner,'owner/manage',body)).status,200);
  await change({action:'approval',enabled:true});
  const newAccount={email:'new@example.test',password};
  assert.equal((await call('','admin/setup',newAccount)).status,202);
  assert.equal((await call('','admin/login',newAccount)).status,403);
  await change({action:'approve',tid:2});
  const second=await sign(newAccount);
  await change({action:'announce',body:'Merhaba'});
  assert.equal((await data(second)).platform.announcements.length,1);
  await call(teacher,'support',{category:'Şikâyet',body:'Özel istek'});
  await change({action:'reply',id:1,closed:true,reply:'Çözüldü'});
  assert.equal((await data(teacher)).platform.tickets[0].closed,1);
  assert.equal((await data(second)).platform.tickets.length,0);
  const id=storeRow(db,'Lessons',{studentId:sid,date:localDate(),start:'12:00',end:'13:00',subject:'Türkçe'});
  complete(db,id,{topic:'Test',rating:4});
  const stats=async()=>call(owner,'owner').then(r=>r.json());
  const details=async()=>(await stats()).teachers.find(t=>t.id===1);
  assert.equal((await details()).income.commission,2500);
  const terms={action:'terms',tid:1,rate:7.5,month:localDate().slice(0,7),days:0};
  await change(terms);
  assert.equal((await details()).income.commission,3750);
  await change({...terms,days:7});
  assert.equal((await details()).income.commission,0);
  assert.equal((await stats()).history.length,6);
});

