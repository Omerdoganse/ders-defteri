(function(){
  'use strict';
  const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const day=d=>new Date(d+'T12:00:00');
  function plus(d,n){const v=day(d);v.setDate(v.getDate()+n);return key(v);}
  function anchor(d,scope){return scope==='month'?d.slice(0,7)+'-01':scope==='week'?plus(d,-((day(d).getDay()+6)%7)):d;}
  function step(d,scope,n){if(scope!=='month')return plus(d,n*(scope==='week'?7:1));const v=day(anchor(d,'month'));v.setMonth(v.getMonth()+n);return key(v);}
  function list(p,type){return Object.values(p).filter(x=>x.type===type&&!x.deleted);}
  function studies(p,date,scope){return list(p,'study').filter(x=>anchor(x.date,scope)===anchor(date,scope)).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));}
  const totals=(p,rows)=>rows.reduce((s,x)=>s+(p['log:'+x.id]?.pages||0),0);
  const rest=(p,d)=>p['rest:'+anchor(d,'week')]?.weekday??0;
  const scopes=['day','week','month'];
  const activities={listen:'Konu dinleme',study:'Konu çalışma',test:'Test çözme',exam:'Deneme sınavı'};
  const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&key(day(d))===d;
  const validText=(s,required=true)=>typeof s==='string'&&s.length<=500&&(!required||s.trim().length>0);
  function validate(p,r){
    const ok=(v,msg)=>{if(!v)throw Error(msg);};
    ok(r&&typeof r==='object'&&/^[a-zA-Z0-9:-]{1,100}$/.test(r.id)&&Number.isSafeInteger(r.changed),'Kayıt kimliği geçersiz.');
    const old=p[r.id];ok(!old||old.type===r.type,'Kayıt türü değiştirilemez.');
    if(r.type==='study'){
      ok(Object.hasOwn(activities,r.activity??'study'),'Etkinlik türü geçersiz.');
      ok(validDate(r.date)&&validText(r.source)&&validText(r.topic)&&validText(r.book,false),'Tarihi, kaynağı ve konuyu yaz.');
      const time=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
      ok(time(r.start)&&time(r.end)&&r.end>r.start,'Bitiş saati başlangıçtan sonra olmalı.');
      ok(Number.isInteger(r.target)&&r.target>=0&&r.target<=100000&&(!r.target||r.book.trim()),'Sayfa hedefi varsa okuma kitabını yaz.');
      if(!r.deleted){
        ok(day(r.date).getDay()!==rest(p,r.date),'Bu tarih haftanın boş günü. Önce boş günü değiştir veya başka tarih seç.');
        ok(!studies(p,r.date,'day').some(x=>x.id!==r.id&&x.start<r.end&&x.end>r.start),'Çalışma saatleri çakışıyor.');
      }
    }else if(r.type==='issue'){
      ok(p[r.ref]?.type==='study'&&!p[r.ref].deleted&&r.id.startsWith('issue:'+r.ref+':'),'Bağlı çalışma bulunamadı.');
      ok(validText(r.what)&&validText(r.reason),'Neyin aksadığını ve nedenini yaz.');
    }else if(r.type==='log'||r.type==='mark'){
      ok(r.id===(r.type+':'+r.ref)&&p[r.ref]&&!p[r.ref].deleted,'Bağlı kayıt bulunamadı.');
      if(r.type==='log')ok(p[r.ref].type==='study'&&Number.isInteger(r.pages)&&r.pages>=0&&r.pages<=100000,'Okunan sayfa sayısı geçersiz.');
      else ok(p[r.ref].type==='goal'&&typeof r.done==='boolean','Hedef durumu geçersiz.');
    }else if(r.type==='rest'){
      ok(validDate(r.date)&&r.date===anchor(r.date,'week')&&r.id==='rest:'+r.date&&Number.isInteger(r.weekday)&&r.weekday>=0&&r.weekday<=6,'Geçersiz boş gün.');
      ok(!studies(p,r.date,'week').some(x=>day(x.date).getDay()===r.weekday),'Seçtiğin günde çalışma var. Önce çalışmayı başka güne taşı.');
    }else if(r.type==='goal'||r.type==='review'){
      ok(scopes.includes(r.scope)&&validDate(r.date)&&r.date===anchor(r.date,r.scope)&&validText(r.text),'Dönemi ve açıklamayı kontrol et.');
      if(r.type==='goal')ok(Number.isInteger(r.target)&&r.target>0&&r.target<=100000,'Geçerli bir sayfa hedefi gir.');
      else ok(r.scope!=='day'&&r.id==='review:'+r.scope+':'+r.date,'Değerlendirme dönemi geçersiz.');
    }else throw Error('Bilinmeyen kayıt türü.');
    return r;
  }
  globalThis.DersPlan={key,day,plus,anchor,step,list,studies,totals,rest,validate,activities};
})();

