'use strict';
const el=id=>document.getElementById(id);
const view=el('view'),dialog=el('dialog'),form=el('form');
let session={},data={},studentId=0,section='lessons',submit=null,timer,pendingFile=false;
const states={planned:'Planlandı',done:'Tamamlandı',cancelled:'İptal',postponed:'Ertelendi',pending:'Bekliyor',partial:'Eksik',missing:'Yapılmadı'};
const lira=n=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY'}).format(n);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const dateLabel=d=>String(d||'').split('-').reverse().join('.');
function node(tag,text,cls){const item=document.createElement(tag);if(text!==undefined)item.textContent=text;if(cls)item.className=cls;return item;}
function button(title,action,cls){const b=node('button',title,cls);b.type='button';b.onclick=()=>{try{action()}catch(e){say(e.message)}};return b;}
function say(text){clearTimeout(timer);el('message').textContent=text;timer=setTimeout(()=>el('message').textContent='',4800);}
function api(action,obj={}){const r=JSON.parse(Defter.call(action,JSON.stringify(obj)));if(!r.ok)throw Error(r.error);return r.value;}
function panel(title){const a=node('article');a.append(node('h2',title));view.append(a);return a;}
function actions(parent){const a=node('div',undefined,'actions');parent.append(a);return a;}
function field(key,label,type='text',value='',options=null){return {key,label,type,value,options};}
const userField=()=>field('login','E-posta veya eski kullanıcı adı');
const passField=(key='password',label='Parola (en az 8 karakter)')=>field(key,label,'password');
function edit(title,fields,onSave,save='Kaydet'){
  el('title').textContent=title;el('problem').textContent='';el('fields').replaceChildren();
  for(const f of fields){
    const label=node('label',f.label),input=document.createElement(f.options?'select':'input');input.name=f.key;
    if(f.options)for(const [v,t] of f.options){const o=node('option',t);o.value=v;input.append(o);}
    else input.type=f.type;
    input.required=true;input.value=f.value;
    if(f.type==='number'){input.min='0';input.step=['fee','rate','amount'].includes(f.key)?'0.01':'1';}
    if(f.type==='password'){input.minLength=8;input.maxLength=256;}
    if(f.key==='login'){input.autocapitalize='none';input.spellcheck=false;input.placeholder='E-posta veya eski kullanıcı adı';}
    label.append(input);el('fields').append(label);
  }
  form.querySelector('.primary').textContent=save;submit=onSave;dialog.showModal();
}
form.onsubmit=e=>{e.preventDefault();try{submit(Object.fromEntries(new FormData(form)));dialog.close();refresh();}catch(err){el('problem').textContent=err.message;}};
el('cancel').onclick=()=>dialog.close();
el('exit').onclick=()=>{api('logout');studentId=0;refresh();};
function auth(role){
  edit(role==='teacher'?'Öğretmen girişi':'Öğrenci girişi',[userField(),passField()],p=>{api('login',{...p,role});studentId=0;if(role==='student')section='planner';},'Giriş yap');
}
function chooseFile(action,p){api(action,p);pendingFile=true;}
function receive(first){edit(first?'Öğrenci dosyasını aç':'Derslerimi güncelle',[
  passField('transfer','Öğretmenin verdiği aktarım parolası'),...(first?[userField(),passField('password','Bu telefondaki giriş parolan')]:[])
],p=>chooseFile('receive',p),'Dosya seç');}
function welcome(){
  view.append(node('h1','Ders Defteri’ne giriş'));
  const student=panel('Öğrenci ve veli girişi');
  student.append(node('p','Öğretmeninden aldığın Android davetini gir. Bu telefon seni hatırlar.'),button('Kodla giriş yap',()=>edit('Öğrenci veya veli girişi',[field('code','Android daveti')],p=>api('connect',p),'Bağlan'),'primary'));
  const linked=panel('Öğretmen girişi');
  linked.append(node('p','Bilgisayardaki dersleri ve çizelgeyi canlı kullan. Telefondaki çevrimdışı kayıtlar ayrı kalır.'),button('Bilgisayara bağlan',()=>edit('Bilgisayara bağlan',[field('code','Yönetim Paneli → Android bağlantısı kodu')],p=>api('connect',p),'Bağlan'),'primary'));
  if(!session.mode){
    const t=panel('Çevrimdışı defter');t.append(node('p','Yalnızca bu telefonda çalışır. Öğrenci davetleri için bilgisayara bağlan.'),button('Çevrimdışı öğretmen kaydı',()=>edit('Çevrimdışı öğretmen kaydı',[field('login','E-posta','email'),passField()],p=>api('setup',p))));
  }else{
    if(session.mode==='teacher'){const t=panel('Öğretmen');t.append(button('Öğretmen girişi',()=>auth('teacher'),'primary'));}
    const s=panel('Öğrenci');s.append(node('p','Kendi derslerini, ödevlerini ve hesap özetini görüntüle.'),button('Öğrenci girişi',()=>auth('student'),'primary'));
  }
}
const levels=Array.from({length:12},(_,i)=>{const label=(i+1)+'. sınıf';return [label,label];});
function grade(level){
  const match=String(level||'').match(/(?:^|[^0-9])(1[0-2]|[1-9])(?=\s*(?:\.|\/|[A-ZÇĞİÖŞÜ]|sınıf|$))/iu);
  return Number(match?.[1]||0);
}
function stage(level){
  const g=grade(level);
  if(g)return g<=4?'primary':g<=8?'middle':'high';
  const normalized=String(level||'').toLocaleLowerCase('tr');
  return /ilkokul/.test(normalized)?'primary':/lise|yks|tyt|ayt/.test(normalized)?'high':/ortaokul|lgs/.test(normalized)?'middle':'';
}
function classField(level){const g=grade(level);return field('level','Sınıf','select',g?g+'. sınıf':'',[['','Sınıf seç'],...levels]);}
function addStudent(){edit('Öğrenci ekle',[field('name','Ad soyad'),classField(),field('model','Ücretlendirme','text','single',[['single','Ders başı'],['package','Paket']]),field('rate','Ders veya paket ücreti (₺)','number','0'),field('packageSize','Paketteki ders sayısı','number','8')],p=>api('student',p));}
function teachHome(){
  view.append(node('h1','Öğretmen paneli'));const a=actions(view);a.append(button('Öğrenci ekle',addStudent,'primary'));
  if(!data.students.length)a.append(button('Masaüstü yedeğini al',()=>chooseFile('desktop',{})));
  const list=panel('Öğrencilerim');const search=node('input');search.placeholder='Adla ara';search.setAttribute('aria-label','Öğrenci ara');list.append(search);
  const items=node('div');list.append(items);function fill(){items.replaceChildren();
    const matches=data.students.filter(s=>s.name.toLocaleLowerCase('tr').includes(search.value.toLocaleLowerCase('tr')));
    if(!matches.length)items.append(node('p','Öğrenci bulunamadı.'));
    for(const s of matches)items.append(button(s.name+(s.level?' · '+s.level:''),()=>{studentId=s.id;section='lessons';refresh()},'person'));
  }search.oninput=fill;fill();
}
function entries(type){return (data[type]||[]).filter(r=>r.studentId===studentId);}
function addRecord(type,s){
  if(type==='lessons')edit('Ders planla',[field('subject','Ders'),field('date','Tarih','date',today()),field('start','Başlangıç','time','17:00'),field('end','Bitiş','time','18:00')],p=>api(type,{...p,studentId}));
  if(type==='homework')edit('Ödev ver',[field('title','Ödev'),field('due','Teslim tarihi','date',today())],p=>api(type,{...p,studentId}));
  if(type==='payments')edit('Tahsilat ekle',[field('date','Tarih','date',today()),field('amount','Tutar (₺)','number',s.rate||''),field('credits','Satın alınan ders hakkı','number',s.model==='package'?s.packageSize:0),field('method','Yöntem','text','cash',[['cash','Nakit'],['eft','Havale / EFT']])],p=>api(type,{...p,studentId}));
}
function profile(){
  const teach=session.role==='teacher';
  const s=data.students.find(x=>x.id===studentId);if(!s)return;
  if(teach)view.append(button('Öğrencilere dön',()=>{studentId=0;refresh()}));
  const band=stage(s.level);
  const stageNames={primary:'İlkokul',middle:'Ortaokul',high:'Lise'};
  if(band)document.body.dataset.stage=band;
  const intro=node('div',undefined,'student-intro');view.append(intro);
  if(s.level)intro.append(node('p',[stageNames[band],grade(s.level)?grade(s.level)+'. sınıf':''].filter(Boolean).join(' · ')||s.level,'student-level'));
  intro.append(node('h1',s.name));
  const ls=entries('lessons'),ps=entries('payments'),done=ls.filter(l=>l.status==='done');
  const balance=done.filter(l=>l.model==='single').reduce((n,l)=>n+Math.round(l.fee*100),0)-ps.filter(p=>!p.credits).reduce((n,p)=>n+Math.round(p.amount*100),0);
  const credits=ps.reduce((n,p)=>n+(p.credits||0),0)-done.filter(l=>l.model==='package').length;
  const metrics=node('div',undefined,'metrics');view.append(metrics);
  for(const [label,value] of [[balance<0?'Fazla ödeme':'Kalan borç',lira(Math.abs(balance)/100)],['Paket hakkı',credits]]){const span=node('span',label);span.append(node('b',value));metrics.append(span);}
  if(teach){const ops=actions(view);ops.append(button('Sınıfı düzenle',()=>edit('Öğrenci sınıfı',[classField(s.level)],p=>api('level',{...p,studentId}))),
    button('Öğrenci dosyası ver',()=>edit('Bu öğrenci için dosya hazırla',[passField('transfer','Öğrenciye ileteceğin aktarım parolası')],p=>chooseFile('share',{...p,studentId}),'Dosyayı kaydet')));}
  else if(session.mode==='student')actions(view).append(button('Dosyadan güncelle',()=>receive(false)));
  const tabs=actions(view);tabs.classList.add('profile-tabs');
  for(const [k,title] of [['planner',band==='primary'?'Çalışma planım':'Çalışma çizelgesi'],['lessons','Dersler'],['homework','Ödevler'],['payments','Ödemeler']]){
    const tab=button(title,()=>{section=k;refresh()},section===k?'selected':'');
    tab.setAttribute('aria-pressed',String(section===k));tabs.append(tab);
  }
  if(section==='planner'){
    const wrap=node('div');view.append(wrap);
    globalThis.mountDersPlan(wrap,s.planner||{},(item,before)=>{
      const updated=api('planner',{studentId,item,before});s.planner=updated;return updated;
    },teach,band);
    if(teach||session.mode==='student'){
      const files=actions(view);files.append(button(teach?'Öğrenci ilerlemesini al':'İlerlememi dosyaya kaydet',()=>edit(teach?'Öğrenci ilerlemesini al':'İlerlememi kaydet',[passField('transfer','İlerleme dosyasının aktarım parolası')],p=>chooseFile(teach?'readProgress':'shareProgress',{...p,studentId}),teach?'Dosya seç':'Dosyayı kaydet')));
    }
    return;
  }
  const list=panel({lessons:'Ders programı',homework:'Ödev takibi',payments:'Ödeme geçmişi'}[section]);
  if(teach)list.append(button({lessons:'Ders planla',homework:'Ödev ver',payments:'Tahsilat ekle'}[section],()=>addRecord(section,s),'primary'));
  const records=entries(section).sort((a,b)=>String(b.date||b.due).localeCompare(String(a.date||a.due))||String(a.start).localeCompare(String(b.start)));
  if(!records.length)list.append(node('p','Henüz kayıt yok.'));
  for(const r of records){
    const card=node('article');list.append(card);
    if(section==='lessons'){
      card.append(node('h2',r.subject),node('p',dateLabel(r.date)+' · '+r.start+'–'+r.end+' · '+states[r.status]));
      if(r.topic)card.append(node('p','İşlenen konu: '+r.topic+(r.rating?' · '+r.rating+'/5':'')));
      if(teach&&['planned','postponed'].includes(r.status)){const a=actions(card);a.append(button('Tamamla',()=>edit('Dersi tamamla',[field('topic','İşlenen konu'),field('rating','Performans','text','3',[1,2,3,4,5].map(n=>[n,n+' / 5']))],p=>api('complete',{...p,id:r.id}))),button('İptal et',()=>edit('Ders iptal edilsin mi?',[],()=>api('cancel',{id:r.id}),'İptal et')));}
    }else if(section==='homework'){
      card.append(node('h2',r.title),node('p',dateLabel(r.due)+' · '+states[r.status]));
      if(teach)card.append(button('Durum değiştir',()=>edit('Ödev durumu',[field('status','Durum','text',r.status,[['pending','Bekliyor'],['done','Yapıldı'],['partial','Eksik'],['missing','Yapılmadı']])],p=>api('mark',{...p,id:r.id}))));
    }else card.append(node('h2',lira(r.amount)),node('p',dateLabel(r.date)+' · '+(r.method==='cash'?'Nakit':'Havale / EFT')+(r.credits?' · '+r.credits+' ders':'')));
  }
}
function refresh(){
  session=api('session');view.replaceChildren();el('exit').hidden=!session.role;delete document.body.dataset.stage;
  if(!session.role)return welcome();
  data=api('data');if(session.role==='student')studentId=session.owner;
  if(session.role==='teacher'&&!studentId)teachHome();else profile();
}
window.fileResult=result=>{pendingFile=false;if(result.ok&&result.value?.role==='student'&&!session.role)section='planner';refresh();if(!result.cancelled)say(result.ok?'Dosya işlemi tamamlandı.':result.error);};
window.lockScreen=()=>{if(dialog.open)dialog.close();studentId=0;data={};refresh();};
window.backPage=()=>{const sub=document.querySelector('dialog.plan-dialog[open]');if(sub){sub.close();return true;}if(dialog.open){dialog.close();return true;}if(session.role==='teacher'&&studentId){studentId=0;refresh();return true;}if(session.role){api('logout');studentId=0;refresh();return true;}return false;};
refresh();

