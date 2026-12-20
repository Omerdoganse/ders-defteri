import {randomBytes} from 'node:crypto';

export function initLearning(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS Family(studentId INTEGER PRIMARY KEY REFERENCES Students ON DELETE CASCADE,code TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS FamilyDevices(digest TEXT PRIMARY KEY,studentId INTEGER REFERENCES Family(studentId) ON DELETE CASCADE,remote INTEGER);
    CREATE TRIGGER IF NOT EXISTS stopFamily AFTER UPDATE OF active ON Students WHEN NEW.active=0 BEGIN DELETE FROM Family WHERE studentId=NEW.id; END;
    CREATE TABLE IF NOT EXISTS Learning(id INTEGER PRIMARY KEY AUTOINCREMENT,studentId INTEGER REFERENCES Students ON DELETE CASCADE,kind TEXT,author TEXT,created INTEGER,details TEXT,attachment TEXT,task INTEGER REFERENCES Homework ON DELETE CASCADE);
    CREATE INDEX IF NOT EXISTS learning_student ON Learning(studentId,kind);
    CREATE TRIGGER IF NOT EXISTS moveTask AFTER UPDATE OF studentId ON Homework WHEN NEW.studentId<>OLD.studentId BEGIN DELETE FROM Learning WHERE task=OLD.id; END;
  `);
}
const check=(ok,msg='Geçersiz bilgi.')=>{if(!ok)throw Error(msg)};
export function textField(value,max=1000,optional=false){
  const v=String(value??'').trim();
  check(v.length<=max&&(optional||v.length),'Metni kontrol edin. En fazla '+max+' karakter girebilirsiniz.');
  return v;
}
function fileData(file,photo=false){
  if(!file)return '';
  check(typeof file==='string'&&file.length<=(photo?400000:5600000),'Profil resmi 290 KB, diğer dosyalar 4 MB sınırını aşamaz.');
  const parts=/^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+=*)$/.exec(file);
  check(parts&&(!photo||parts[1].startsWith('image/')),'PNG, JPEG, WebP veya PDF seçin.');
  const b=Buffer.from(parts[2].slice(0,32),'base64');
  const prefix={'image/png':'89504e470d0a1a0a','image/jpeg':'ffd8ff','image/webp':'52494646','application/pdf':'25504446'};
  check(b.toString('hex').startsWith(prefix[parts[1]]),'Dosya türü doğrulanamadı.');
  return file;
}
const day=d=>{check(/^\d{4}-\d\d-\d\d$/.test(d)&&new Date(d+'T00:00Z').toISOString().startsWith(d),'Tarihi kontrol edin.');return d};
function details(kind,p){
  if(kind==='profile')return {name:textField(p.name,80,true),branch:textField(p.branch,80,true),exam:p.exam?day(p.exam):''};
  if(kind==='exam'){
    const correct=Number(p.correct),wrong=Number(p.wrong),divisor=Number(p.divisor);
    check([3,4].includes(divisor)&&[correct,wrong].every(n=>Number.isInteger(n)&&n>=0&&n<=1000),'Doğru ve yanlış sayılarını kontrol edin.');
    return {date:day(p.date),title:textField(p.title,100),correct,wrong,divisor,net:Math.round((correct-wrong/divisor)*100)/100};
  }
  if(kind==='focus')return {date:day(p.date),minutes:25};
  if(kind==='check')return {date:day(p.date),ref:textField(p.ref,120),done:!!p.done};
  check(['message','material','submission'].includes(kind));
  return {body:textField(p.body,1500,!!p.file),filename:textField(p.filename,150,true)};
}
function insert(db,{id,studentId,kind,author,created,details:payload,attachment,task}){
  const file=fileData(attachment,kind==='profile');
  check(['student','teacher'].includes(author)&&Number.isSafeInteger(created));
  if(task)check(db.prepare('SELECT 1 FROM Homework WHERE id=? AND studentId=?').get(task,studentId),'Ödev bu öğrenciye ait değil.');
  const d=details(kind,{...payload,file});
  if(kind==='submission')check(task&&file,'Ödev ve dosya seçin.');
  if(kind==='profile')db.prepare("DELETE FROM Learning WHERE kind='profile' AND studentId IS ?").run(studentId);
  if(kind==='check')db.prepare("DELETE FROM Learning WHERE kind='check' AND studentId=? AND json_extract(details,'$.ref')=?").run(studentId,d.ref);
  return db.prepare('INSERT INTO Learning VALUES(?,?,?,?,?,?,?,?)').run(id??null,studentId,kind,author,created,JSON.stringify(d),file,task||null).lastInsertRowid;
}
export function exportLearning(db){
  return db.prepare('SELECT * FROM Learning ORDER BY id').all().map(r=>({...r,details:JSON.parse(r.details)}));
}
export function importLearning(db,items=[]){
  db.exec('DELETE FROM Learning');
  for(const r of items)insert(db,r);
}
export function feed(db,user){
  const list=db.prepare("SELECT id,studentId,kind,author,created,details,task,length(attachment)>0 AS hasFile,CASE WHEN kind='profile' THEN attachment END AS photo FROM Learning WHERE (?=0 OR studentId=? OR studentId IS NULL) ORDER BY id").all(user.sid,user.sid);
  return list.filter(r=>!user.parent||['profile','exam','check','focus'].includes(r.kind)).map(({details,...r})=>({...r,...JSON.parse(details)}));
}
export function installLearning(app){
  const student=(db,id)=>{check(db.prepare('SELECT 1 FROM Students WHERE id=? AND active=1').get(id),'Aktif öğrenci seçin.');return Number(id)};
  app.put('/api/family/:id',(req,res)=>{
    const sid=student(req.db,req.params.id);
    const code='P'+req.user.tid+randomBytes(6).toString('hex').toUpperCase();
    req.db.prepare('INSERT OR REPLACE INTO Family VALUES(?,?)').run(sid,code);res.json({code});
  });
  app.delete('/api/family/:id',(req,res)=>{
    req.db.prepare('DELETE FROM Family WHERE studentId=?').run(req.params.id);res.json({ok:true});
  });
  app.post('/api/broadcast',(req,res)=>{
    const {db,body}=req,ids=[...new Set(body.ids.map(Number))];
    check(ids.length,'En az bir öğrenci seçin.');
    const message=textField(body.body,500);
    db.transaction(()=>{for(const id of ids)db.prepare('INSERT INTO Notices(studentId,body,sent) VALUES(?,?,?)').run(student(db,id),message,Date.now())})();
    res.json({ok:true});
  });
  app.post('/api/learning',(req,res)=>{
    const {db,user,body:p}=req;
    const sid=p.kind==='profile'&&!user.sid&&!p.studentId?null:student(db,user.sid||p.studentId);
    if(user.sid){
      check(!p.studentId||Number(p.studentId)===sid);
      check(['message','submission','focus','check','profile'].includes(p.kind),'Bu işlem öğretmene aittir.');
    }
    const task=p.task?Number(p.task):null;
    if(p.kind==='check'){
      const plan=JSON.parse(db.prepare('SELECT data FROM StudyPlan WHERE studentId=?').get(sid)?.data||'{}');
      check(plan[p.ref]?.type==='study'&&!plan[p.ref].deleted&&plan[p.ref].date===p.date,'Çalışma bulunamadı.');
    }
    const id=db.transaction(()=>insert(db,{studentId:sid,kind:p.kind,author:user.sid?'student':'teacher',created:Date.now(),details:p,attachment:p.file,task}))();
    res.json({id});
  });
  app.get('/api/learning/:id',(req,res)=>{
    const r=req.db.prepare('SELECT studentId,attachment FROM Learning WHERE id=?').get(req.params.id);
    check(r?.attachment&&(!req.user.sid||req.user.sid===r.studentId),'Dosya bulunamadı.');
    res.json({file:r.attachment});
  });
  app.delete('/api/learning/:id',(req,res)=>{
    req.db.prepare('DELETE FROM Learning WHERE id=?').run(req.params.id);res.json({ok:true});
  });
}

