import {test} from 'node:test';
import assert from 'node:assert/strict';
import {api} from '../server/start.js';
import {openDB,storeRow} from '../server/db.js';
import {share} from '../server/sync.js';
import https from 'node:https';

test('Öğrenci gizliliği, iki yönlü çizelge ve erişim iptali',async t=>{
  const db=openDB(':memory:'),app=api(db),server=app.listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();db.close()});
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const call=(cookie,path,method='GET',body)=>fetch(base+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const auth=async(path,body)=>(await call('',path,'POST',body)).headers.get('set-cookie').split(';')[0];
  const teacher=await auth('admin/setup',{email:'demo@example.test',password:'test-password'});
  const a=storeRow(db,'Students',{name:'Deniz',notes:'Özel not'}),b=storeRow(db,'Students',{name:'Ela'});
  const invite=await call(teacher,'admin/invites/'+a,'PUT',{}).then(r=>r.json());
  const credentials={role:'student',code:invite.code};
  const student=await auth('admin/login',credentials);
  const second=await auth('admin/setup',{email:'two@example.test',password:'test-password'});
  assert.equal((await call(second,'data').then(r=>r.json())).students.length,0);
  assert.equal((await call(second,'students/'+a)).status,400);
  assert.equal((await call(second,'students','POST',{name:'Test'})).status,201);
  assert.equal((await call(second,'admin/invites').then(r=>r.json())).invites.length,0);
  assert.equal((await call(student,'admin/invites')).status,403);
  const data=await call(student,'data').then(r=>r.json());
  assert.deepEqual(data.students,[{id:a,name:'Deniz',level:''}]);
  for(const path of ['backup','students','lessons','payments','homework','planner/'+b,'admin/access'])
    assert.equal((await call(student,path)).status,403);
  assert.equal((await call('','data')).status,403);
  const path='planner/'+a;
  const study={before:0,item:{type:'study',id:'abc',date:'2026-12-04',source:'Matematik',topic:'Test',book:'Kitap',start:'17:00',end:'18:00',target:20,changed:1}};
  assert.equal((await call(student,path,'PUT',study)).status,403);
  assert.equal((await call(teacher,path,'PUT',study)).status,200);
  const log={before:0,item:{type:'log',id:'log:abc',ref:'abc',pages:19,changed:2}};
  assert.equal((await call(student,path,'PUT',log)).status,200);
  assert.equal((await call(teacher,path).then(r=>r.json()))['log:abc'].pages,19);
  assert.equal((await call(student,path,'PUT',log)).status,400);
  const renewed=await call(teacher,'admin/invites/'+a,'PUT',{}).then(r=>r.json());
  assert.equal((await call('','admin/login','POST',credentials)).status,401);
  const client=await auth('admin/login',{role:'student',code:renewed.code});
  await call(teacher,'admin/invites/'+a,'DELETE');
  assert.equal((await call(client,'data')).status,403);
  assert.equal((await call(student,'data')).status,403);
});

test('Yerel HTTPS bağlantısı ve mobil oturum',async t=>{
  const db=openDB(':memory:'),app=api(db);
  const link=await share(app,'127.0.0.1');t.after(()=>{link.stop();db.close()});
  const request=(path,body,token='')=>new Promise((resolve,reject)=>{
    const req=https.request('https://127.0.0.1:3443/api/'+path,{method:body?'POST':'GET',agent:false,rejectUnauthorized:false,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token}},r=>{
      let data='';r.on('data',chunk=>data+=chunk);r.on('end',()=>resolve({status:r.statusCode,data}));
    });
    req.on('error',reject);
    req.on('socket',socket=>socket.on('secureConnect',()=>assert.equal(socket.getPeerCertificate().fingerprint256.replaceAll(':','').slice(0,32),link.code.split('-')[1])));
    req.end(JSON.stringify(body));
  });
  assert.equal((await request('admin/setup',{email:'demo@example.test',password:'test-password'})).status,403);
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>server.close());
  await fetch('http://127.0.0.1:'+server.address().port+'/api/admin/setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'demo@example.test',password:'test-password'})});
  const {token}=JSON.parse((await request('admin/login',{email:'demo@example.test',password:'test-password'})).data);
  assert.ok(token);
  assert.equal((await request('data',null,token)).status,200);
  assert.equal((await request('backup',null,token)).status,403);
  await request('admin/logout',{},token);
  assert.equal((await request('data',null,token)).status,403);
});


test('Eski defter yalnızca mevcut parolayla bağlanır ve öğrenci oturumu sunucu yeniden açıldığında korunur',async t=>{
  const db=openDB(':memory:');
  const {scryptSync}=await import('node:crypto');
  db.prepare("INSERT INTO Meta VALUES('admin-password',?)").run('salt:'+scryptSync('old-password','salt',32).toString('hex'));
  const sid=storeRow(db,'Students',{name:'Eski kayıt'});
  let server;
  async function start(){
    server=api(db).listen(0,'127.0.0.1');
    await new Promise(r=>server.once('listening',r));
  }
  await start();t.after(()=>{server.close();db.close()});
  const call=(path,body,cookie='',method=body?'POST':'GET')=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const auth=async body=>(await call('admin/login',body)).headers.get('set-cookie').split(';')[0];
  const email='teacher@example.test';
  assert.equal((await call('admin/login',{email,password:'not-old-password'})).status,401);
  const teacher=await auth({email,password:'old-password'});
  const {code}=await call('admin/invites/'+sid,{},teacher,'PUT').then(r=>r.json());
  const student=await auth({role:'student',code});
  await new Promise(r=>server.close(r));await start();
  assert.equal((await call('data',undefined,student).then(r=>r.json())).students[0].name,'Eski kayıt');
  assert.equal((await call('data',undefined,teacher)).status,403);
  const again=await auth({email,password:'old-password'});
  await call('students/'+sid,{active:0},again,'PUT');
  assert.equal((await call('data',undefined,student)).status,403);
});

test('Öğrenci programı, çakışma, vade, özel mesaj ve çevrimiçi durum',async t=>{
  const db=openDB(':memory:'),server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();db.close()});
  const call=(cookie,path,body,method=body?'POST':'GET')=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const auth=async(path,body)=>(await call('',path,body)).headers.get('set-cookie').split(';')[0];
  const teacher=await auth('admin/setup',{email:'demo@example.test',password:'test-password'});
  const schedule={date:'2026-12-07',start:'10:00',end:'11:00',weeks:8,interval:2,days:[1,3],subject:'Matematik'};
  const info={name:'Test',nextPayment:'2024-01-01',schedule};
  const {id,ids}=await call(teacher,'students',info).then(r=>r.json());
  assert.equal(ids.length,8);
  assert.equal((await call(teacher,'students',info)).status,400);
  assert.equal((await call(teacher,'students').then(r=>r.json())).length,1);
  const {code}=await call(teacher,'admin/invites/'+id,{},'PUT').then(r=>r.json());
  const student=await auth('admin/login',{role:'student',code});
  const other=storeRow(db,'Students',{name:'Diğer'});
  await call(student,'presence',{active:true});
  const post={studentId:id,body:'Ödev zamanı'};
  assert.equal((await call(student,'notices',post)).status,403);
  await call(teacher,'notices',post);
  await call(teacher,'notices',{...post,studentId:other});
  const data=async cookie=>call(cookie,'data').then(r=>r.json());
  assert.equal((await data(student)).notices.length,1);
  assert.equal((await data(teacher)).online[id],'web');
  assert.equal((await call(student,'notices/2',{})).status,400);
  await call(student,'notices/1',{});
  assert.equal((await data(teacher)).notices[0].seen,1);
  await call(student,'presence',{active:false});
  assert.equal((await data(teacher)).online[id],undefined);
  const payment={studentId:id,amount:250,date:'2024-01-01',dueFor:info.nextPayment};
  await call(teacher,'dues/'+id,{due:info.nextPayment});
  assert.equal((await data(teacher)).dues[0].paymentId,null);
  const receipt=await call(teacher,'payments',payment).then(r=>r.json());
  assert.equal((await call(teacher,'payments',payment)).status,400);
  assert.equal((await data(teacher)).payments.length,1);
  const backup=await call(teacher,'backup').then(r=>r.json());
  assert.equal((await call(teacher,'restore',backup)).status,200);
  assert.equal((await data(teacher)).dues[0].paymentId,receipt.id);
  await call(teacher,'payments/'+receipt.id,undefined,'DELETE');
  assert.equal((await data(teacher)).dues.length,0);
});

test('Sahip girişi, kullanım sayıları, öğretmen durdurma ve etkinleştirme',async t=>{
  const {hash}=await import('../server/admin.js');
  const db=openDB(':memory:'),server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));t.after(()=>{server.close();db.close()});
  const call=(cookie,path,body,method=body?'POST':'GET')=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const cookie=r=>r.headers.get('set-cookie').split(';')[0];
  const account={email:'owner@example.test',password:'test-password',role:'teacher'};
  db.prepare('INSERT INTO Owner(id,email,hash) VALUES(1,?,?)').run(account.email,hash(account.password));
  const login=await call('','admin/login',account),owner=cookie(login);
  assert.equal((await login.json()).role,'owner');
  assert.equal((await call('','admin/setup',account)).status,409);
  assert.equal((await call(owner,'data')).status,403);
  const info={email:'other@example.test',password:'test-password'};
  const teacher=cookie(await call('','admin/setup',info));
  assert.equal((await call(teacher,'owner')).status,403);
  assert.equal((await call(teacher,'owner/1',{enabled:false},'PUT')).status,403);
  storeRow(db,'Students',{name:'Hidden'});
  const {code}=await call(teacher,'admin/invites/1',{},'PUT').then(r=>r.json());
  const student=cookie(await call('','admin/login',{role:'student',code}));
  const stats=await call(owner,'owner').then(r=>r.json());
  assert.equal(stats.teachers[0].students,1);
  assert.ok(!JSON.stringify(stats).includes('Hidden'));
  await call(teacher,'students/1',{rate:500.10},'PUT');
  for(const day of ['2026-12-01','2026-12-31','2027-01-01','2027-01-02','2027-01-03']){
    const {ids}=await call(teacher,'lessons',{studentId:1,date:day,start:'10:00',end:'11:00',subject:'Test'}).then(r=>r.json());
    if(day<='2027-01-01')await call(teacher,'lessons/'+ids[0]+'/complete',{topic:'Test',rating:4});
    if(day==='2027-01-03')await call(teacher,'lessons/'+ids[0],{status:'cancelled'},'PUT');
  }
  await call(teacher,'payments',{studentId:1,amount:400,date:'2027-01-01'});
  const income=async period=>(await call(owner,'owner/'+period).then(r=>r.json())).teachers[0].income;
  assert.deepEqual(await income('202612'),{gross:100020,commission:5002,net:95018,monthLessons:2,collected:0});
  assert.deepEqual(await income('202701'),{gross:50010,commission:2501,net:47509,monthLessons:1,collected:40000});
  assert.equal((await call(teacher,'owner/202701')).status,403);
  assert.equal((await call(owner,'owner/202713')).status,400);
  assert.equal((await call(owner,'owner/1',{enabled:false},'PUT')).status,200);
  for(const c of [teacher,student])assert.equal((await call(c,'data')).status,403);
  assert.equal((await call('','admin/login',info)).status,403);
  await call(owner,'owner/1',{enabled:true},'PUT');
  assert.equal((await call('','admin/login',info)).status,200);
  assert.equal((await call(owner,'owner/password',{current:account.password,password:'changed-test'})).status,200);
  assert.equal((await call(owner,'owner')).status,403);
});
