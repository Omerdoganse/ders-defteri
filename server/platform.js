import {textField} from './learning.js';
import {localDate,shift} from './db.js';

export function platform(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS Terms(tid INTEGER PRIMARY KEY REFERENCES Teachers ON DELETE CASCADE,pending INTEGER DEFAULT 0,lastLogin INTEGER,trialStart TEXT,trialEnd TEXT);
    CREATE TABLE IF NOT EXISTS Rates(tid INTEGER REFERENCES Teachers ON DELETE CASCADE,month TEXT,points INTEGER,PRIMARY KEY(tid,month));
    CREATE TABLE IF NOT EXISTS Trials(tid INTEGER REFERENCES Teachers ON DELETE CASCADE,start TEXT,end TEXT,PRIMARY KEY(tid,start));
    CREATE TABLE IF NOT EXISTS Bulletin(id INTEGER PRIMARY KEY,body TEXT,created INTEGER);
    CREATE TABLE IF NOT EXISTS Tickets(id INTEGER PRIMARY KEY,tid INTEGER REFERENCES Teachers ON DELETE CASCADE,category TEXT,body TEXT,created INTEGER,reply TEXT DEFAULT '',closed INTEGER DEFAULT 0);
    INSERT OR IGNORE INTO Terms(tid) SELECT id FROM Teachers;
  `);
  const policy=()=>db.prepare("SELECT value FROM Meta WHERE key='approval'").get()?.value==='1';
  const terms=id=>db.prepare('SELECT * FROM Terms WHERE tid=?').get(id)||{};
  const rate=(tid,month)=>db.prepare('SELECT points FROM Rates WHERE tid=? AND month<=? ORDER BY month DESC LIMIT 1').get(tid,month)?.points??500;
  function summary(tid,book,month){
    const points=rate(tid,month);
    const trials=db.prepare('SELECT start,end FROM Trials WHERE tid=? AND start<=? AND end>=?').all(tid,month+'-31',month+'-01');
    const {monthly,monthLessons,gross,commission,collected}=book.prepare(`
      WITH done AS (SELECT date,CAST(ROUND(fee*100) AS INTEGER) AS cents FROM Lessons WHERE status='done' AND date BETWEEN @first AND @last)
      SELECT @points AS monthly, COUNT(*) AS monthLessons, COALESCE(SUM(cents),0) AS gross,
      COALESCE(SUM(CASE WHEN EXISTS(SELECT 1 FROM json_each(@periods) WHERE date BETWEEN json_extract(value,'$.start') AND json_extract(value,'$.end')) THEN 0 ELSE CAST((cents*@points+5000)/10000 AS INTEGER) END),0) AS commission,
      (SELECT COALESCE(SUM(CAST(ROUND(amount*100) AS INTEGER)),0) FROM Payments WHERE date BETWEEN @first AND @last) AS collected FROM done
    `).get({points,first:month+'-01',last:month+'-31',periods:JSON.stringify(trials)});
    return {rate:monthly/100,income:{monthLessons,gross,commission,collected,net:gross-commission}};
  }
  function stats(teachers,month,book){
    const history=Array.from({length:6},(_,i)=>{
      const d=new Date(month+'-01T12:00:00');d.setMonth(d.getMonth()+i-5);
      const m=localDate(d).slice(0,7);
      const point={month:m,gross:0,commission:0};
      for(const t of teachers.filter(t=>t.email)){
        const income=m===month?t.income:summary(t.id,book(t.id),m).income;
        point.gross+=income.gross;point.commission+=income.commission;
      }
      return point;
    });
    return {history,approval:policy(),announcements:bulletins(),tickets:db.prepare('SELECT Tickets.*,email FROM Tickets JOIN Teachers ON Teachers.id=tid ORDER BY closed,created DESC').all()};
  }
  const bulletins=()=>db.prepare('SELECT * FROM Bulletin ORDER BY id DESC').all();
  const staff=tid=>({announcements:bulletins(),tickets:db.prepare('SELECT * FROM Tickets WHERE tid=? ORDER BY created DESC').all(tid),terms:terms(tid),rate:rate(tid,localDate().slice(0,7))/100});
  function routes(app,guard){
    app.post('/api/owner/manage',guard,(req,res)=>{
      const p=req.body,tid=Number(p.tid);
      switch(p.action){
        case 'approval':db.prepare("INSERT OR REPLACE INTO Meta VALUES('approval',?)").run(p.enabled?'1':'0');break;
        case 'approve':db.prepare('UPDATE Terms SET pending=0 WHERE tid=?').run(tid);break;
        case 'terms':{
          const points=Math.round(Number(p.rate)*100),days=Number(p.days);
          if(p.rate===''||!Number.isInteger(points)||points<0||points>10000||!Number.isInteger(days)||days<0||days>365||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p.month))throw Error('Ay, komisyon oranı ve gün sayısını kontrol edin.');
          db.transaction(()=>{
            db.prepare('INSERT OR REPLACE INTO Rates VALUES(?,?,?)').run(tid,p.month,points);
            if(!days)return;
            // Süren deneme bugünden itibaren yenisiyle değişir. Geçmiş ücretsiz günler korunur.
            const start=localDate(),end=shift(start,days-1);
            db.prepare('DELETE FROM Trials WHERE tid=? AND start>=?').run(tid,start);
            db.prepare('UPDATE Trials SET end=? WHERE tid=? AND end>=?').run(shift(start,-1),tid,start);
            db.prepare('INSERT INTO Trials VALUES(?,?,?)').run(tid,start,end);
            db.prepare('UPDATE Terms SET trialStart=?,trialEnd=? WHERE tid=?').run(start,end,tid);
          })();break;
        }
        case 'announce':db.prepare('INSERT INTO Bulletin(body,created) VALUES(?,?)').run(textField(p.body),Date.now());break;
        case 'withdraw':db.prepare('DELETE FROM Bulletin WHERE id=?').run(p.id);break;
        case 'reply':db.prepare('UPDATE Tickets SET reply=?,closed=? WHERE id=?').run(textField(p.reply),p.closed?1:0,p.id);break;
        default:throw Error('İşlem geçersiz.');
      }
      res.json({ok:true});
    });
    app.post('/api/support',(req,res)=>{
      const {category,body}=req.body;
      db.prepare('INSERT INTO Tickets(tid,category,body,created) VALUES(?,?,?,?)').run(req.user.tid,category==='Şikâyet'?category:'Destek',textField(body),Date.now());
      res.json({ok:true});
    });
  }
  return {policy,terms,summary,stats,staff,routes};
}

