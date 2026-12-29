import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDB,storeRow} from '../server/db.js';
import {hash} from '../server/admin.js';
import {api} from '../server/start.js';

test('Şifresiz giriş yalnızca ayar dosyası varken açılır',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'ders-')),flag=join(folder,'sifresiz-giris.txt');
  const db=openDB(join(folder,'dersler.db'));
  const server=api(db).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  const call=async(path,body,cookie='')=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:body&&JSON.stringify(body)});
    return {status:r.status,data:await r.json(),cookie:r.headers.getSetCookie()[0]?.split(';')[0]};
  };
  try{
    db.prepare('INSERT INTO Teachers(email,hash) VALUES(?,?)').run('a@ornek.test',hash('uzun-parola'));
    db.prepare('INSERT INTO Terms(tid) VALUES(1)').run();
    const add=name=>storeRow(db,'Students',{name,rate:1});
    const first=add('Ada');
    assert.equal((await call('admin/session')).data.quick,false);
    assert.equal((await call('admin/quick',{role:'teacher'})).status,403);
    writeFileSync(flag,'');
    assert.equal((await call('admin/session')).data.quick,true);
    assert.equal((await call('admin/quick',{role:'owner'})).status,400);
    db.prepare('INSERT INTO Owner(id,email,hash) VALUES(1,?,?)').run('s@ornek.test',hash('uzun-parola'));
    assert.equal((await call('admin/quick',{role:'owner'})).data.role,'owner');
    assert.equal((await call('admin/quick',{role:'teacher'})).data.role,'teacher');
    const student=await call('admin/quick',{role:'student'});
    assert.equal(student.data.role,'student');
    assert.deepEqual((await call('data',null,student.cookie)).data.students.map(s=>s.id),[first]);
    const code=()=>db.prepare('SELECT code FROM Invitations WHERE studentId=?').get(first).code,before=code();
    const second=add('Can');
    assert.equal((await call('admin/quick',{role:'student'})).data.students.length,2);
    assert.equal((await call('admin/quick',{role:'student',id:first})).data.role,'student');
    assert.equal(code(),before);
    storeRow(db,'Students',{active:0},second);
    assert.equal((await call('admin/quick',{role:'student',id:second})).status,400);
    assert.equal((await call('admin/quick',{role:'parent'})).status,400);
    db.prepare('INSERT INTO Suspended VALUES(1)').run();
    assert.equal((await call('admin/quick',{role:'teacher'})).status,400);
    rmSync(flag);
    assert.equal((await call('admin/quick',{role:'owner'})).status,403);
  }finally{server.closeAllConnections();server.close();db.close();rmSync(folder,{recursive:true,force:true})}
});
