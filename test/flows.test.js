import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDB} from '../server/db.js';
import {api} from '../server/start.js';
import {seed} from '../server/seed.js';

test('Yerel API: CRUD, çakışma, ders sonu, paket ve yedek',async t=>{
  const db=openDB(':memory:');const server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();db.close();});
  const prefix='http://127.0.0.1:'+server.address().port+'/api/';
  const setup=await fetch(prefix+'admin/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'demo@example.test',password:'deneme-test'})});
  const cookie=setup.headers.get('set-cookie').split(';')[0];
  async function req(path,method='GET',body,expected=200){
    const res=await fetch(prefix+path,{method,headers:{cookie,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    const out=await res.json();assert.equal(res.status,expected,JSON.stringify(out));return out;
  }
  const student=await req('students','POST',{name:'Deniz',rate:600},201);
  const sid=student.id;
  const p={studentId:sid,date:'2026-12-08',start:'17:00',end:'18:30',subject:'Matematik'};
  const one=await req('lessons','POST',p,201);
  await req('lessons','POST',{...p,date:'2026-12-01',weeks:4,days:[2,4]},400);
  assert.equal((await req('lessons')).length,1);
  const recurring=await req('lessons','POST',{...p,date:'2027-01-05',weeks:4,days:[2,4]},201);
  assert.equal(recurring.ids.length,8);
  const lid=one.ids[0];const lesson='lessons/'+lid;
  await req(lesson,'PUT',{status:'postponed',date:'2026-12-09'});
  await req(lesson+'/complete','POST',{topic:'Denklemler',rating:5,title:'Sayfa 12',due:'2026-12-15'});
  await req(lesson+'/complete','POST',{topic:'Denklemler',rating:5});
  assert.equal((await req('homework')).length,1);
  assert.equal((await req('data')).totals[0].balance,600);
  const task=(await req('homework'))[0];
  await req('homework/'+task.id,'PUT',{status:'partial'});
  const pay=await req('payments','POST',{studentId:sid,date:p.date,amount:250,method:'eft'},201);
  assert.equal((await req('data')).totals[0].balance,350);
  await req('payments/'+pay.id,'PUT',{amount:300});
  await req('students/'+sid,'PUT',{model:'package',rate:4000,packageSize:8});
  await req('payments','POST',{studentId:sid,date:p.date,amount:4000,method:'cash',credits:8},201);
  const next=(await req('lessons','POST',{...p,date:'2026-12-16'},201)).ids[0];
  await req('lessons/'+next+'/complete','POST',{topic:'Kesirler',rating:4,previousId:task.id,previousStatus:'done'});
  const summary=(await req('data')).totals[0];
  assert.equal(summary.credits,7);assert.equal(summary.balance,300);assert.equal(summary.earned,1100);
  assert.equal((await req('homework/'+task.id)).status,'done');
  const backup=await req('backup');
  const damaged=structuredClone(backup);damaged.data.payments[0].studentId=999;
  await req('restore','POST',damaged,400);assert.deepEqual((await req('backup')).data,backup.data);
  await req('homework/'+task.id,'DELETE');await req('payments/'+pay.id,'DELETE');await req(lesson,'DELETE');
  await req('students/'+sid,'DELETE');assert.equal((await req('lessons')).length,0);
  await req('restore','POST',backup);assert.deepEqual((await req('backup')).data,backup.data);
});
test('İlk açılış örnekleri tekrar eklenmez',()=>{
  const db=openDB(':memory:');seed(db);seed(db);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM Students').get().n,5);db.close();
});

