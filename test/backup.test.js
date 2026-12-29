import {test} from 'node:test';
import {request} from 'node:http';
import assert from 'node:assert/strict';
import {api} from '../server/start.js';
import {openDB,storeRow} from '../server/db.js';

async function fixture(t){
  const db=openDB(''); // SQLite deletes this temporary database when the test ends.
  const server=api(db).listen(0,'127.0.0.1');
  await new Promise(ok=>server.once('listening',ok));
  t.after(()=>{server.close();db.close()});
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  const setup=await fetch(base+'admin/setup',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email:'backup@example.test',password:'temporary-testing'})});
  const cookie=setup.headers.get('set-cookie').split(';')[0];
  const get=()=>fetch(base+'backup',{headers:{cookie}});
  const restore=(body,session=cookie)=>fetch(base+'restore',{method:'POST',headers:{cookie:session,'Content-Type':'application/json'},body,duplex:'half'});
  const id=storeRow(db,'Students',{name:'Örnek Öğrenci',rate:300});
  return {db,get,restore,id,base,cookie};
}

test('Yedek yüklemede yetki, geçersiz JSON, işlem bütünlüğü ve eski JSON biçimi',async t=>{
  const {db,get,restore}=await fixture(t);
  const original=await (await get()).json();
  assert.equal((await restore('{','')).status,403);
  for(const content of ['{','null',JSON.stringify(original).slice(0,-1),JSON.stringify(original)+'{}',
    JSON.stringify(original).replace('"data":','"data":{},"data":')]){
    assert.equal((await restore(content)).status,400);
  }
  const bad=structuredClone(original);
  bad.data.students[0].name='Kaydedilmemeli';
  bad.data.learning.push({kind:'invalid'});
  assert.equal((await restore(JSON.stringify(bad))).status,400);
  assert.deepEqual(await (await get()).json(),original);
  db.exec('DELETE FROM Students');
  delete original.data.learning;
  const bytes=Buffer.from(JSON.stringify(original));
  async function* split(){ for(const byte of bytes)yield Buffer.from([byte]); }
  assert.equal((await restore(split())).status,200);
  assert.deepEqual((await (await get()).json()).data.students,original.data.students);
});

test('Yarım kalan yükleme defteri değiştirmez ve sunucu sonraki isteği işler',async t=>{
  const {base,cookie,get}=await fixture(t);
  const original=await (await get()).json();
  const req=request(base+'restore',{method:'POST',headers:{cookie,'Content-Type':'application/json'}});
  req.on('error',err=>assert.equal(err.code,'ECONNRESET'));
  await new Promise(resolve=>req.write(JSON.stringify(original).slice(0,-1),resolve));
  await new Promise(resolve=>{req.once('close',resolve);req.destroy()});
  assert.deepEqual(await (await get()).json(),original);
});

test('Ekli JSON yedeği, canlı defter değişse bile tam ve tutarlı geri yüklenir',async t=>{
  const {db,get,restore,id}=await fixture(t);
  // Set DERS_LARGE_BACKUP_TEST=1 to exercise the historical 192 MiB boundary.
  const large=process.env.DERS_LARGE_BACKUP_TEST==='1';
  const count=large?39:3;
  const file='data:application/pdf;base64,JVBERi0xLjQK'+'A'.repeat(large?5300000:120000);
  const put=db.prepare('INSERT INTO Learning(studentId,kind,author,created,details,attachment) VALUES(?,?,?,?,?,?)');
  for(let i=0;i<count;i++)put.run(id,'material','teacher',Date.now(),JSON.stringify({body:'Belge '+i,filename:'ödev.pdf'}),file);
  const response=await get();
  assert.equal(response.status,200);
  db.exec('DELETE FROM Students');
  let total=0;
  async function* chunks(){
    for await(const chunk of response.body){total+=chunk.length;yield chunk}
  }
  const result=await restore(chunks());
  assert.equal(result.status,200,await result.text());
  if(large)assert.ok(total>192*1024*1024);
  assert.equal(db.prepare('SELECT COUNT(*) FROM Learning WHERE studentId=? AND attachment=?').pluck().get(id,file),count);
});
