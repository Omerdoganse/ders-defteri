import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../server/start.js';
import {openDB} from '../server/db.js';

test('Yönetici kurulumu, oturum, yetki ve parola değişimi',async t=>{
  const db=openDB(':memory:'),server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();db.close()});
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const call=(url,method,body,cookie='')=>fetch(base+url,{method,headers:{'Content-Type':'application/json',cookie},body:JSON.stringify(body)});
  const password='gecici-test-938',body={email:'demo@example.test',password};
  assert.equal((await call('admin/session','GET').then(r=>r.json())).configured,false);
  const setup=await call('admin/setup','POST',body);assert.equal(setup.status,200);
  const cookie=setup.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('admin/setup','POST',body)).status,409);
  assert.equal((await call('restore','POST',{})).status,403);
  assert.equal((await call('admin/login','POST',{...body,password:'yanlış'})).status,401);
  const student=await call('students','POST',{name:'Test',rate:10},cookie).then(r=>r.json());
  assert.equal((await call('admin/students/'+student.id,'PUT',{active:0})).status,403);
  assert.equal((await call('admin/students/'+student.id,'PUT',{active:0},cookie)).status,200);
  assert.equal((await call('students/'+student.id,'GET',undefined,cookie).then(r=>r.json())).active,0);
  const change=await call('admin/password','POST',{current:password,password:'yeni-test-456'},cookie);
  assert.equal(change.status,200);
  assert.equal((await call('admin/session','GET',undefined,cookie).then(r=>r.json())).authenticated,false);
  const login=await call('admin/login','POST',{...body,password:'yeni-test-456'});
  const renewed=login.headers.get('set-cookie').split(';')[0];
  await call('admin/logout','POST',{},renewed);
  assert.equal((await call('admin/session','GET',undefined,renewed).then(r=>r.json())).authenticated,false);
});
