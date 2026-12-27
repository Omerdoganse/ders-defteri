import {localDatabase} from './local-database.js';
import {initLearning,importLearning} from './learning.js';
import Database from 'better-sqlite3';
import '../android/assets/planner-core.js';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const entities = { student: 'Students', lesson: 'Lessons', payment: 'Payments', homework: 'Homework' };
export const fields = {
  Students: ['name','level','school','parent','phone','model','rate','packageSize','notes','active','nextPayment'],
  Lessons: ['studentId','date','start','end','subject','status','topic','rating','note','fee','model'],
  Payments: ['studentId','date','amount','method','credits','note'],
  Homework: ['studentId','lessonId','title','due','status']
};
export function fail(message) { throw new Error(message); }
export function localDate(date = new Date()) {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function shift(day, offset) {
  const d = new Date(day+'T12:00:00'); d.setDate(d.getDate()+offset); return localDate(d);
}
function date(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || localDate(new Date(value+'T12:00:00')) !== value) fail('Geçerli bir tarih girin.');
  return value;
}
function time(value) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail('Saat geçersiz.');
  return value;
}
function str(value, required=false) {
  if (value != null && typeof value !== 'string') fail('Metin alanı geçersiz.');
  const s=(value??'').trim();
  if (s.length>5000 || (required && !s)) fail('Gerekli metin alanlarını doldurun.');
  return s;
}
function num(value,min,max,integer=false) {
  const n=Number(value);
  if (value==null || value==='' || !Number.isFinite(n) || n<min || n>max || (integer && !Number.isInteger(n))) fail('Sayı veya tutar geçersiz.');
  return integer ? n : Math.round(n*100)/100;
}
function one(value,options) { if(!options.includes(value)) fail('Geçersiz seçim.'); return value; }
const models=['single','package'];
const statuses=['planned','done','cancelled','postponed'];
const hwStatuses=['pending','done','partial','missing'];
const id=v=>num(v,1,Number.MAX_SAFE_INTEGER,true);
const waiting=['planned','postponed'];
const lessonFee=s=>s.model==='package'?Math.round(s.rate*100/s.packageSize)/100:s.rate;
export function openDB(path=process.env.DERS_DB || localDatabase()) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true});
  const db=new Database(path); db.pragma('foreign_keys=ON'); db.pragma('busy_timeout=5000');
  db.exec(`
  CREATE TABLE IF NOT EXISTS Students(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,level TEXT NOT NULL,school TEXT NOT NULL,parent TEXT NOT NULL,phone TEXT NOT NULL,model TEXT NOT NULL,rate REAL NOT NULL,packageSize INTEGER NOT NULL,notes TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,nextPayment TEXT NOT NULL DEFAULT '');
  CREATE TABLE IF NOT EXISTS Lessons(id INTEGER PRIMARY KEY AUTOINCREMENT,studentId INTEGER NOT NULL REFERENCES Students ON DELETE CASCADE,date TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,subject TEXT NOT NULL,status TEXT NOT NULL,topic TEXT NOT NULL,rating INTEGER NOT NULL,note TEXT NOT NULL,fee REAL NOT NULL,model TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS Payments(id INTEGER PRIMARY KEY AUTOINCREMENT,studentId INTEGER NOT NULL REFERENCES Students ON DELETE CASCADE,date TEXT NOT NULL,amount REAL NOT NULL,method TEXT NOT NULL,credits INTEGER NOT NULL,note TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS Homework(id INTEGER PRIMARY KEY AUTOINCREMENT,studentId INTEGER NOT NULL REFERENCES Students ON DELETE CASCADE,lessonId INTEGER REFERENCES Lessons ON DELETE CASCADE,title TEXT NOT NULL,due TEXT NOT NULL,status TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS lesson_schedule ON Lessons(date,start,end);
  CREATE INDEX IF NOT EXISTS homework_owner ON Homework(studentId,due);
  CREATE TABLE IF NOT EXISTS Meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS StudyPlan(studentId INTEGER PRIMARY KEY REFERENCES Students ON DELETE CASCADE, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS Invitations(studentId INTEGER PRIMARY KEY REFERENCES Students(id) ON DELETE CASCADE, code TEXT UNIQUE NOT NULL);
  CREATE TABLE IF NOT EXISTS Devices(digest TEXT PRIMARY KEY,studentId INTEGER REFERENCES Invitations(studentId) ON DELETE CASCADE,remote INTEGER);
  CREATE TRIGGER IF NOT EXISTS revokeInactive AFTER UPDATE OF active ON Students WHEN NEW.active=0 BEGIN DELETE FROM Invitations WHERE studentId=NEW.id; END;
  CREATE TABLE IF NOT EXISTS Dues(studentId INTEGER REFERENCES Students ON DELETE CASCADE,due TEXT NOT NULL,paymentId INTEGER UNIQUE REFERENCES Payments ON DELETE CASCADE,PRIMARY KEY(studentId,due));
  CREATE TRIGGER IF NOT EXISTS detachPayment AFTER UPDATE OF studentId ON Payments WHEN OLD.studentId<>NEW.studentId BEGIN DELETE FROM Dues WHERE paymentId=OLD.id; END;
  CREATE TABLE IF NOT EXISTS Notices(id INTEGER PRIMARY KEY AUTOINCREMENT,studentId INTEGER NOT NULL REFERENCES Students ON DELETE CASCADE,body TEXT NOT NULL,sent INTEGER NOT NULL,seen INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS Routines(studentId INTEGER PRIMARY KEY REFERENCES Students ON DELETE CASCADE,summary TEXT NOT NULL);
  PRAGMA user_version=3;`);
  initLearning(db);
  return db;
}
export function row(db,table,key) {
  const r=db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id(key));
  if(!r) fail('Kayıt bulunamadı.'); return r;
}
export function storeRow(db,table,input,key=null,restoring=false) {
  const old=key!==null && !restoring ? row(db,table,key) : {};
  const p={...old,...input}; let v;
  if(table==='Students') {
    v=[str(p.name,true),str(p.level),str(p.school),str(p.parent),str(p.phone),one(p.model??'single',models),num(p.rate??0,0,1e9),num(p.packageSize??8,1,10000,true),str(p.notes),num(p.active??1,0,1,true),p.nextPayment?date(p.nextPayment):''];
  } else {
    const sid=id(p.studentId), student=row(db,'Students',sid);
    if(table==='Lessons') {
      const day=date(p.date), start=time(p.start), end=time(p.end), status=one(p.status??'planned',statuses);
      if(end<=start) fail('Bitiş saati başlangıçtan sonra olmalı.');
      if(!restoring && status==='done' && old.status!=='done' && !p.completing) fail('Ders sonu formunu kullanın.');
      if(!restoring && old.status==='done' && (status!=='done'||sid!==old.studentId)) fail('Tamamlanan dersin öğrencisi ve yoklama durumu değiştirilemez.');
      if(!restoring && status==='done' && day>localDate() && (old.status!=='done'||day!==old.date)) fail('Bu dersin günü henüz gelmedi. Tamamlanan dersin tarihi bugünden sonra olamaz.');
      const clash=status!=='cancelled' && db.prepare("SELECT start,end,name FROM Lessons JOIN Students ON Students.id=studentId WHERE date=? AND start<? AND end>? AND status<>'cancelled' AND Lessons.id<>?").get(day,end,start,key??0);
      if(clash) fail(day.split('-').reverse().join('.')+' günü '+clash.start+'–'+clash.end+' saatinde '+clash.name+' ile başka bir ders var.');
      if(!restoring && !student.active && waiting.includes(status) && day>=localDate()) fail('Pasif öğrenciye ders planlanamaz. Önce öğrenciyi aktifleştirin.');
      const retained=old.studentId===sid;
      const model=restoring?one(p.model,models):retained?old.model:student.model;
      // Ücret öğrenciden gelir. Yalnızca elle değiştirilen tutar bunun yerine geçer.
      const typed=input.fee!==undefined && Number(input.fee)!==old.fee;
      const fee=restoring||typed?num(p.fee,0,1e9):retained?old.fee:lessonFee(student);
      v=[sid,day,start,end,str(p.subject,true),status,str(p.topic,status==='done'),num(p.rating??0,status==='done'?1:0,5,true),str(p.note),fee,model];
    } else if(table==='Payments') {
      v=[sid,date(p.date),num(p.amount,0.01,1e9),one(p.method??'cash',['cash','eft']),num(p.credits??0,0,10000,true),str(p.note)];
    } else {
      let lid=p.lessonId ? id(p.lessonId) : null;
      if(lid && row(db,'Lessons',lid).studentId!==sid) {
        if(!restoring) fail('Ödev ve ders aynı öğrenciye ait olmalı.');
        lid=null; // Eski yedeklerdeki uyuşmayan bağ kaldırılır, ödev korunur.
      }
      if(old.studentId && old.studentId!==sid && db.prepare('SELECT 1 FROM Learning WHERE task=?').get(key)) fail('Bu ödeve dosya eklenmiş. Öğrenciyi değiştirmek yerine yeni bir ödev ekleyin.');
      v=[sid,lid,str(p.title,true),date(p.due),one(p.status??'pending',hwStatuses)];
    }
  }
  const cols=fields[table];
  if(key!==null && !restoring) {
    db.prepare('UPDATE '+table+' SET '+cols.map(c=>c+'=?').join(',')+' WHERE id=?').run(...v,id(key));
    if(table==='Students') studentChanged(db,old,row(db,table,key));
    // Başka öğrenciye geçen dersin ödevi, eski öğrencide bağımsız ödev olarak kalır.
    if(table==='Lessons' && old.studentId!==v[0]) db.prepare('UPDATE Homework SET lessonId=NULL WHERE lessonId=?').run(old.id);
    return Number(key);
  }
  const names=restoring?['id',...cols]:cols;
  if(restoring) v.unshift(id(key));
  return Number(db.prepare('INSERT INTO '+table+' ('+names.join(',')+') VALUES ('+names.map(()=>'?').join(',')+')').run(...v).lastInsertRowid);
}
// Yeni tarife tamamlanmamış derslere geçer. Pasife alınan öğrencinin gelecek dersleri iptal olur ve saatleri boşalır.
function studentChanged(db,old,s) {
  if(old.model!==s.model || lessonFee(old)!==lessonFee(s)) db.prepare("UPDATE Lessons SET model=?,fee=? WHERE studentId=? AND status<>'done'").run(s.model,lessonFee(s),s.id);
  if(old.active && !s.active) db.prepare("UPDATE Lessons SET status='cancelled' WHERE studentId=? AND status IN ('planned','postponed') AND date>=?").run(s.id,localDate());
}
export function createLessons(db,p) {
  const weeks=num(p.weeks??1,1,12,true); one(weeks,[1,4,8,12]);
  const first=date(p.date),interval=one(Number(p.interval??1),[1,2,3,4]);
  const days=weeks===1?[]:(p.days??[]).map(x=>num(x,0,6,true));
  if(weeks>1 && !days.length) fail('Tekrar için en az bir gün seçin.');
  const ids=[];
  for(let i=0;i<(weeks===1?1:weeks*7);i++) {
    const day=shift(first,i);
    if(weeks===1 || Math.floor(i/7)%interval===0 && days.includes(new Date(day+'T12:00:00').getDay())) ids.push(storeRow(db,'Lessons',{...p,date:day,status:'planned'}));
  }
  return ids;
}
export function complete(db,key,p) {
  const lesson=row(db,'Lessons',key);
  if(lesson.status==='done') return lesson.id;
  if(lesson.status==='cancelled') fail('İptal edilen dersi önce yeniden planlayın.');
  storeRow(db,'Lessons',{topic:p.topic,rating:p.rating,note:p.note,status:'done',completing:true},key);
  if(p.previousId) {
    const prev=row(db,'Homework',p.previousId);
    if(prev.studentId!==lesson.studentId || prev.lessonId===lesson.id) fail('Önceki ödev seçimi geçersiz.');
    storeRow(db,'Homework',{status:one(p.previousStatus,['done','partial','missing'])},prev.id);
  }
  if(str(p.title)) storeRow(db,'Homework',{studentId:lesson.studentId,lessonId:lesson.id,title:p.title,due:p.due});
  return lesson.id;
}
export function snapshot(db) {
  const all=t=>db.prepare('SELECT * FROM '+t+' ORDER BY id').all();
  const students=all('Students'),lessons=all('Lessons'),payments=all('Payments'),homework=all('Homework');
  const plans=new Map(db.prepare('SELECT studentId,data FROM StudyPlan').all().map(r=>[r.studentId,JSON.parse(r.data)]));
  for(const student of students)if(plans.has(student.id))student.planner=plans.get(student.id);
  const totals=students.map(s=>{
    const done=lessons.filter(l=>l.studentId===s.id && l.status==='done');
    const receipts=payments.filter(p=>p.studentId===s.id);
    const sum=(arr,f)=>arr.reduce((a,b)=>a+Math.round(f(b)*100),0)/100;
    return {studentId:s.id,credits:receipts.reduce((a,p)=>a+p.credits,0)-done.filter(l=>l.model==='package').length,
      earned:sum(done,l=>l.fee),paid:sum(receipts,p=>p.amount),
      balance:Math.round((sum(done.filter(l=>l.model==='single'),l=>l.fee)-sum(receipts.filter(p=>!p.credits),p=>p.amount))*100)/100};
  });
  return {students,lessons,payments,homework,totals,dues:db.prepare('SELECT * FROM Dues ORDER BY due,studentId').all(),notices:all('Notices'),routines:db.prepare('SELECT * FROM Routines ORDER BY studentId').all()};
}
export function restore(db,backup) {
  if(backup?.version!==1 || backup.app!=='ders-defteri') fail('Ders Defteri sürüm 1 yedeği seçin.');
  const sets=[['Students','students'],['Lessons','lessons'],['Payments','payments'],['Homework','homework']];
  for(const [,key] of sets) if(!Array.isArray(backup.data?.[key])) fail('Yedekte eksik tablo var.');
  db.transaction(()=>{
    db.exec('DELETE FROM Students');
    for(const [table,key] of sets) for(const r of backup.data[key]) storeRow(db,table,r,r.id,true);
    importLearning(db,backup.data.learning);
    for(const r of backup.data.dues||[]){
      if(r.paymentId!=null&&row(db,'Payments',r.paymentId).studentId!==r.studentId)fail('Vade ve öğrenci eşleşmiyor.');
      db.prepare('INSERT INTO Dues VALUES(?,?,?)').run(id(r.studentId),date(r.due),r.paymentId??null);
    }
    for(const r of backup.data.notices||[])db.prepare('INSERT INTO Notices VALUES(?,?,?,?,?)').run(id(r.id),id(r.studentId),str(r.body,true),id(r.sent),r.seen?1:0);
    for(const r of backup.data.routines||[])db.prepare('INSERT INTO Routines VALUES(?,?)').run(id(r.studentId),str(r.summary,true));
    for(const s of backup.data.students)if(s.planner){
      if(typeof s.planner!=='object'||Array.isArray(s.planner))fail('Çizelge verisi geçersiz.');
      for(const [key,r] of Object.entries(s.planner)){
        if(r.id!==key)fail('Çizelge kaydı geçersiz.');
        if(!(['log','mark','issue'].includes(r.type)&&s.planner[r.ref]?.deleted))globalThis.DersPlan.validate(s.planner,r);
      }
      db.prepare('INSERT INTO StudyPlan VALUES(?,?)').run(s.id,JSON.stringify(s.planner));
    }
  })();
}

export function changePlan(db,id,body){
  return db.transaction(()=>{
    row(db,'Students',id);
    const records=JSON.parse(db.prepare('SELECT data FROM StudyPlan WHERE studentId=?').get(id)?.data||'{}');
    const r=globalThis.DersPlan.validate(records,body.item);
    if((records[r.id]?.changed||0)!==body.before)fail('Kayıt başka bir pencerede değişti. Çizelgeyi yeniden aç.');
    records[r.id]=r;
    db.prepare('INSERT OR REPLACE INTO StudyPlan VALUES(?,?)').run(id,JSON.stringify(records));
    return records;
  })();
}


export function setDue(db,sid,due,paymentId=null){
  const s=row(db,'Students',sid);
  if(!due||s.nextPayment!==date(due)||due>localDate())fail('Ödeme tarihi değişti veya henüz gelmedi.');
  if(paymentId!==null&&row(db,'Payments',paymentId).studentId!==s.id)fail('Öğrenci eşleşmiyor.');
  if(db.prepare('SELECT paymentId FROM Dues WHERE studentId=? AND due=?').get(s.id,due)?.paymentId)fail('Bu vade için tahsilat zaten kaydedilmiş.');
  db.prepare('INSERT INTO Dues VALUES(?,?,?) ON CONFLICT(studentId,due) DO UPDATE SET paymentId=excluded.paymentId').run(s.id,due,paymentId);
}
export function createRecord(db,table,input){
  if(table==='Lessons')return {ids:createLessons(db,input)};
  const key=storeRow(db,table,input);
  if(table==='Payments'&&input.dueFor)setDue(db,input.studentId,input.dueFor,key);
  if(table==='Students'&&input.schedule){
    const p=input.schedule;
    const ids=createLessons(db,{...p,studentId:key});
    const label=['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
    const days=[...new Set(ids.map(i=>label[new Date(row(db,'Lessons',i).date+'T12:00:00').getDay()]))];
    const frequency=Number(p.weeks)===1?'Tek ders':Number(p.interval)>1?p.interval+' haftada bir':'Her hafta';
    const summary=[p.subject.trim(),days.join(', '),p.start+'–'+p.end,frequency,ids.length+' ders'].join(' · ');
    db.prepare('INSERT INTO Routines VALUES(?,?)').run(key,summary);
    return {id:key,ids};
  }
  return {id:key};
}
