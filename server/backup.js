import Database from 'better-sqlite3';
import Parser from 'stream-json/Parser.js';
import Assembler from 'stream-json/Assembler.js';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {localDate,restore} from './db.js';

// Keep the existing version 1 JSON format. Account, invitation and device tables
// never enter this allowlist. An empty SQLite filename creates an automatically
// removed temporary database with a disk-backed page cache.
const tables={
  students:'SELECT s.*,p.data AS planner FROM Students s LEFT JOIN StudyPlan p ON p.studentId=s.id ORDER BY s.id',
  lessons:'SELECT * FROM Lessons ORDER BY id',
  payments:'SELECT * FROM Payments ORDER BY id',
  homework:'SELECT * FROM Homework ORDER BY id',
  dues:'SELECT * FROM Dues ORDER BY due,studentId',
  notices:'SELECT * FROM Notices ORDER BY id',
  routines:'SELECT * FROM Routines ORDER BY studentId',
  learning:'SELECT * FROM Learning ORDER BY id'
};

async function withSpool(run){
  const tmp=new Database('');
  try{
    tmp.exec('CREATE TABLE records(section TEXT, json TEXT); CREATE INDEX sections ON records(section)');
    const put=tmp.prepare('INSERT INTO records VALUES(?,?)');
    const read=tmp.prepare('SELECT json FROM records WHERE section=? ORDER BY rowid').pluck();
    await run({
      add:(key,row)=>put.run(key,JSON.stringify(row)),
      rows:key=>read.iterate(key)
    });
  }catch(error){
    if(error.code==='SQLITE_FULL')throw Error('Yedek için bilgisayarda yeterli boş alan yok.');
    throw error;
  }finally{
    tmp.close();
  }
}

function* encode(rows){
  yield '{"app":"ders-defteri","version":1,"data":{';
  let comma='';
  for(const key of Object.keys(tables)){
    yield comma+JSON.stringify(key)+':[';
    comma=',';
    let first=true;
    for(const json of rows(key)){
      if(!first)yield ',';
      yield json;
      first=false;
    }
    yield ']';
  }
  yield '}}';
}

export function downloadBackup(req,res){
  return withSpool(async({add,rows})=>{
    // Snapshot one teacher atomically, then release the live DB before sending.
    req.db.transaction(()=>{
      for(const [key,sql] of Object.entries(tables)){
        for(const row of req.db.prepare(sql).iterate()){
          if(key==='students')row.planner=row.planner?JSON.parse(row.planner):undefined;
          if(key==='learning')row.details=JSON.parse(row.details);
          add(key,row);
        }
      }
    })();
    res.attachment('ders-defteri-yedek-'+localDate()+'.json');
    try{
      await pipeline(Readable.from(encode(rows),{objectMode:false}),res);
    }catch(error){
      if(error.code!=='ERR_STREAM_PREMATURE_CLOSE')throw error;
    }
  });
}

async function parseBackup(req,add){
  const parser=new Parser(),doc=new Assembler();
  const invalid=()=>{throw Error('Geçerli bir Ders Defteri JSON yedeği seçin.')};
  const abort=()=>parser.destroy(Error('Yedek okuma kesildi.'));
  req.once('aborted',abort);
  req.once('error',abort);
  req.pipe(parser);
  try{
    // Pop each record as soon as it is complete. Only the envelope, empty
    // arrays and the current record remain in the assembler.
    let size=0;
    for await(const token of parser){
      const {name,value}=token;
      // Guard a single corrupt row, never the whole file. The largest supported
      // attachment is 5.6 million base64 characters. Count packed strings only once.
      size+=name.endsWith('Chunk')?value.length:1;
      if(size>64*1024*1024||doc.depth>64)throw Error('Yedekteki tek bir kayıt çok büyük veya çok derin.');
      if(name==='keyValue'){
        if(value==='__proto__'||Object.hasOwn(doc.current,value))invalid();
        if(doc.depth===1&&!['app','version','data'].includes(value))invalid();
        if(doc.depth===2&&!Object.hasOwn(tables,value)&&value!=='totals')invalid();
      }
      doc.consume(token);
      if(doc.depth===3&&Array.isArray(doc.current)&&doc.current.length){
        const row=doc.current.pop();
        if(!row||typeof row!=='object'||Array.isArray(row))invalid();
        const [parent,key]=doc.path;
        if(parent!=='data')invalid();
        if(key!=='totals')add(key,row);
        size=0;
      }
    }
    const backup=doc.current;
    if(!doc.done||!backup?.data||typeof backup.data!=='object'||Array.isArray(backup.data)||
       Object.values(backup.data).some(value=>!Array.isArray(value)))invalid();
    return backup;
  }catch(error){
    if(error.message.startsWith('Parser '))invalid();
    throw error;
  }finally{
    req.off('aborted',abort);
    req.off('error',abort);
    req.unpipe(parser);
    req.resume();
  }
}

export function restoreBackup(req,res){
  return withSpool(async({add,rows})=>{
    const backup=await parseBackup(req,add);
    if(req.aborted||res.destroyed)return;
    restore(req.db,backup,function* (key){
      for(const json of rows(key))yield JSON.parse(json);
    });
    res.json({ok:true});
  });
}
