import React,{useState} from 'react';
import {BookOpen,Paperclip,MessageCircle,GraduationCap,Bell} from 'lucide-react';
import {Progress,metrics,Today,today,date} from './Progress';
import StudyPlanner from './StudyPlanner';
import {Alerts} from './Updates';

const states={planned:'Planlandı',done:'Tamamlandı',postponed:'Ertelendi',cancelled:'İptal',pending:'Bekliyor',partial:'Eksik',missing:'Yapılmadı'};
const money=n=>n.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
const stamp=n=>new Date(n).toLocaleString('tr-TR');
function read(file){
  return new Promise((ok,fail)=>{
    if(file.size>4194304)return fail(Error('En fazla 4 MB dosya seçin.'));
    const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('Dosya okunamadı.'));reader.readAsDataURL(file);
  });
}
async function avatar(file){
  const img=new Image();img.src=await read(file);await img.decode();
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const size=Math.min(img.width,img.height);
  canvas.getContext('2d').drawImage(img,(img.width-size)/2,(img.height-size)/2,size,size,0,0,256,256);
  return canvas.toDataURL('image/jpeg',.85);
}
function Form({submit,children,label='Kaydet',reset=true}){
  const [busy,set]=useState(false),[status,say]=useState('');
  return <form className="studio-form" onSubmit={async e=>{
    e.preventDefault();const form=e.currentTarget,values=Object.fromEntries(new FormData(form));set(true);say('');
    try{
      if(values.upload?.size){values.file=values.photo?await avatar(values.upload):await read(values.upload);values.filename=values.upload.name}
      delete values.upload;
      if(await submit(values)!==false){if(reset)form.reset();say('Kaydedildi.')}
    }catch(err){say(err.message)}finally{set(false)}
  }}>{children}<button className="btn primary" disabled={busy}>{busy?'Kaydediliyor…':label}</button>{status&&<small role="status">{status}</small>}</form>
}
function Upload({required=false,photo=false}){
  return <label><Paperclip size={15}/> {photo?'Profil fotoğrafı':'Fotoğraf veya PDF'} · en fazla 4 MB
    <input name="upload" type="file" required={required} accept={'image/jpeg,image/png,image/webp'+(photo?'':',application/pdf')}/></label>
}
function Profile({profile,post,teacher=false,child=false}){
  return <section className="card"><h2>{child?'Sınav ve öğrenci profili':'Profilim'}</h2>
    {profile?.photo&&<img className="face" src={profile.photo} alt="Profil"/>}
    <Form reset={false} submit={p=>post({...p,kind:'profile',file:p.file||profile?.photo})}>
      <input type="hidden" name="photo" value="1"/>
      {teacher?<><label>Ad soyad<input name="name" defaultValue={profile?.name} maxLength={80}/></label><label>Branş<input name="branch" defaultValue={profile?.branch} maxLength={80}/></label></>:<label>Sınav tarihi<input type="date" name="exam" defaultValue={profile?.exam}/></label>}
      <Upload photo/>
    </Form>
  </section>;
}
function Records({data,s,post,request,refresh,teacher=false,parent=false,tab}){
  const [error,say]=useState(''),[image,setImage]=useState('');
  const {events,exams}=metrics(data,s);
  const homework=data.homework.filter(h=>h.studentId===s.id);
  const chat=tab==='Mesajlar',exam=tab==='Denemeler';
  const list=exam?exams:events.filter(e=>chat?e.kind==='message':['submission','material'].includes(e.kind));
  async function openFile(r){
    try{
      const {file}=await request('learning/'+r.id);
      if(file.startsWith('data:image/'))return setImage(file);
      if(window.DersLink)return window.DersLink.pdf(file.split(',')[1]);
      const link=document.createElement('a');link.download='ders-'+r.id+'.pdf';link.href=file;link.click();
    }catch(e){say(e.message)}
  }
  async function action(path,method,body){
    try{await request(path,method,body);await refresh()}catch(e){say(e.message)}
  }
  return <div className="studio-grid">
    {exam&&teacher&&<section className="card"><h2>Deneme sonucu ekle</h2><Form submit={v=>post({...v,kind:'exam'})}>
      <label>Deneme adı / ders<input required name="title"/></label><label>Tarih<input type="date" name="date" required defaultValue={today()}/></label>
      <div className="split">{['correct','wrong'].map((k,i)=><label key={k}>{i?'Yanlış':'Doğru'}<input name={k} type="number" required min="0" max="1000"/></label>)}</div>
      <label>Net hesabı<select name="divisor"><option value="4">4 yanlış 1 doğru</option><option value="3">3 yanlış 1 doğru</option></select></label>
    </Form></section>}
    {!exam&&<section className="card"><h2>{chat?teacher?'Öğrenciye yaz':'Öğretmenine sor':teacher?'Materyal paylaş':'Ödev teslim et'}</h2>
      <Form label="Gönder" submit={v=>post({...v,kind:chat?'message':teacher?'material':'submission'})}>
        {!chat&&<label>Ödev<select name="task" required={!teacher}><option value="">{teacher?'Genel ders materyali':'Ödev seç'}</option>{homework.map(h=><option key={h.id} value={h.id}>{h.title} · {date(h.due)}</option>)}</select></label>}
        <label>{chat?'Mesaj':'Açıklama'}<textarea name="body" rows={3} maxLength={1500}/></label>
        <Upload required={!chat&&!teacher}/>
      </Form>
    </section>}
    <section className={'card '+(exam&&!teacher?'full':'')}><h2>{exam?'Deneme sonuçları':chat?'Yazışmalar':'Dosyalar ve teslimler'}</h2>
      {error&&<p role="alert">{error}</p>}
      {!list.length&&<p>Henüz kayıt yok.</p>}
      {image&&<div><button className="btn" onClick={()=>setImage('')}>Görseli kapat</button><img src={image} alt="Gönderilen dosya"/></div>}
      {[...list].reverse().map(r=><article key={r.id} className={'bubble '+r.author}>
        {exam?<><b>{r.title} · {r.net} net</b><p>{date(r.date)} · {r.correct} doğru, {r.wrong} yanlış</p></>:<>
          <small>{r.author==='teacher'?'Öğretmen':'Öğrenci'} · {stamp(r.created)}</small>
          {!!r.task&&<b>{homework.find(h=>h.id===r.task)?.title}</b>}<p className="multiline">{r.body}</p>
          {r.hasFile&&<button className="btn" onClick={()=>openFile(r)}><Paperclip size={14}/>{r.filename||'Dosyayı aç'}</button>}
          {teacher&&r.kind==='submission'&&<select aria-label="Teslimi değerlendir" value={homework.find(h=>h.id===r.task)?.status} onChange={e=>action('homework/'+r.task,'PUT',{status:e.target.value})}>{['pending','done','partial','missing'].map(k=><option key={k} value={k}>{states[k]}</option>)}</select>}
        </>}
        {teacher&&<button className="btn" onClick={()=>{if(confirm('Bu kayıt silinsin mi?'))action('learning/'+r.id,'DELETE')}}>Sil</button>}
      </article>)}
    </section>
  </div>
}

function Tabs({names,tab,select}){
  return <nav className="studio-tabs">{names.map(k=><button className="btn" key={k} aria-pressed={tab===k} onClick={()=>select(k)}>{k}</button>)}</nav>
}
function useSave(request,refresh,id){
  const [error,say]=useState('');
  const save=async(body,path='learning')=>{
    try{say('');await request(path,'POST',{studentId:id,...body});await refresh();return true}
    catch(e){say(e.message);return false}
  };
  return [save,error];
}
export function Coaching({data,request,refresh,open}){
  const [id,set]=useState(''),[tab,select]=useState('Gelişim');
  const s=data.students.find(s=>s.id===Number(id))||data.students[0];
  const [post,error]=useSave(request,refresh,s?.id);
  return <div className="studio"><header className="page-head"><h1>Öğrenci koçluğu</h1>
    <select aria-label="Koçluk öğrencisi" value={s?.id||''} onChange={e=>set(e.target.value)}>{data.students.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></header>
    {!s?<button className="btn primary" onClick={()=>open({type:'student'})}>Öğrenci ekle</button>:<>
      <Tabs {...{tab,select}} names={['Gelişim','Denemeler','Materyaller','Mesajlar','Profil']}/>
      {error&&<p role="alert">{error}</p>}
      <div key={s.id+tab}>{tab==='Gelişim'?<Progress {...{data,s}} teacher/>:tab==='Profil'?<Profile child post={post} profile={data.learning.find(e=>e.kind==='profile'&&e.studentId===s.id)}/>:<Records teacher {...{data,s,post,request,refresh,tab}}/>}</div>
    </>}
  </div>
}

export function Hub({data,request,refresh}){
  const [save,error]=useSave(request,refresh);
  const [all,toggle]=useState(false),[ids,pick]=useState([]);
  const students=data.students.filter(s=>s.active);
  const {tickets,announcements,rate,terms}=data.platform;
  const profile=data.learning.find(e=>e.kind==='profile'&&!e.studentId);
  return <div className="studio"><h1>Bildirim merkezi</h1>{error&&<p role="alert">{error}</p>}
    <div className="studio-grid">
      <section className="card"><h2><Bell/> Toplu bildirim</h2>
        <label className="check-row"><input type="checkbox" checked={all} onChange={e=>toggle(e.target.checked)}/>Tüm aktif öğrenciler ({students.length})</label>
        {!all&&<div className="choices">{students.map(s=><label className="check-row" key={s.id}><input type="checkbox" checked={ids.includes(s.id)} onChange={e=>pick(e.target.checked?[...ids,s.id]:ids.filter(i=>i!==s.id))}/>{s.name}</label>)}</div>}
        <Form label="Bildirimi gönder" submit={v=>save({...v,ids:students.filter(s=>all||ids.includes(s.id)).map(s=>s.id)},'broadcast')}><textarea name="body" placeholder="Ödevlerinizi teslim etmeyi unutmayın." required maxLength={500}/></Form>
      </section>
      <Profile teacher profile={profile} post={p=>save({...p,studentId:null})}/>
      <section className="card"><h2>Duyurular ve mesajlar</h2>
        <p>Komisyon oranı %{rate}{terms.trialEnd?' · Ücretsiz dönem sonu '+date(terms.trialEnd):''}</p>
        {announcements.map(a=><article key={a.id} className="bubble"><small>{stamp(a.created)} · Duyuru</small><p>{a.body}</p></article>)}
        {data.learning.filter(r=>r.author==='student'&&['message','submission'].includes(r.kind)).reverse().slice(0,20).map(r=><article className="bubble" key={r.id}><small>{stamp(r.created)} · {data.students.find(s=>s.id===r.studentId)?.name}</small><p>{r.body||r.filename}</p></article>)}
        <a className="btn" href="#coaching">Koçluk ekranına git</a>
      </section>
      <section className="card"><h2>Destek ve şikâyet</h2><Form label="Talep aç" submit={v=>save(v,'support')}><select name="category"><option>Destek</option><option>Şikâyet</option></select><textarea required name="body" maxLength={1000} placeholder="Talebini yaz"/></Form>
        {tickets.map(r=><article key={r.id} className="bubble"><small>{r.category} · {r.closed?'Kapalı':'Açık'}</small><p>{r.body}</p><b>{r.reply}</b></article>)}
      </section>
    </div>
  </div>
}

export function FamilyView({data,logout,failure,request,refresh,parent=false}){
  const s=data.students[0],total=data.totals[0];
  const grade=Number(s.level.match(/\d+/)?.[0]);
  const stage=(grade<=4||/ilkokul/i.test(s.level))?'primary':grade>=9||/YKS|lise/i.test(s.level)?'high':'middle';
  const [tab,select]=useState(parent?'Gelişim':'Bugün');
  const [post,error]=useSave(request,refresh,s.id);
  const profile=data.learning.find(e=>e.studentId===s.id&&e.kind==='profile');
  const teacher=data.learning.find(e=>!e.studentId&&e.kind==='profile');
  const groups={Dersler:data.lessons,Ödevler:data.homework,Ödemeler:data.payments};
  const names=parent?['Gelişim','Denemeler','Dersler','Ödevler','Ödemeler']:['Bugün','Çizelgem','Gelişim','Denemeler','Dersler','Ödevler','Dosyalar','Mesajlar','Ödemeler','Profil'];
  return <main className={'studio pupil '+(parent?'parent':stage)}>
    <header className="page-head"><div className="identity">{profile?.photo&&<img className="face" src={profile.photo} alt=""/>}<div>
      <small>{parent?'Veli paneli':stage==='primary'?'★ Başarı günlüğüm':stage==='high'?'Sınav merkezi':'Çalışma merkezim'}{s.level?' · '+s.level:''}</small><h1>{s.name}</h1>
      {teacher&&<div className="identity">{teacher.photo&&<img className="mini-face" src={teacher.photo} alt=""/>}{teacher.name} · {teacher.branch}</div>}
    </div></div><button className="btn" onClick={logout}>Çıkış</button></header>
    {(failure||error)&&<p role="alert">{failure||error}</p>}
    {!parent&&<Alerts {...{data,request,refresh}} student/>}
    <small>{data.routines[0]?.summary}</small>
    <Tabs {...{names,tab,select}}/>
    {!parent&&tab==='Bugün'&&<StageHome {...{data,s,stage,select}}/>}
    {!parent&&<div hidden={tab!=='Bugün'}><Today {...{data,s,post}}/></div>}
    <div key={tab}>
      {tab==='Çizelgem'&&<StudyPlanner id={s.id} teacher={false} stage={stage}/>}
      {tab==='Gelişim'&&<Progress {...{data,s}}/>}
      {tab==='Profil'&&<Profile {...{profile,post}}/>}
      {['Denemeler','Dosyalar','Mesajlar'].includes(tab)&&<Records {...{data,s,post,request,refresh,parent,tab}}/>}
      {groups[tab]&&<section className="card">
        {tab==='Ödemeler'&&<strong>Kalan borç {money(total.balance)} · Ders hakkı {total.credits}</strong>}
        {!groups[tab].length&&<p>Henüz kayıt yok.</p>}
        {[...groups[tab]].sort((a,b)=>(b.date||b.due).localeCompare(a.date||a.due)).map(r=><article key={r.id}><small>{date(r.date||r.due)} {r.start&&r.start+' – '+r.end}</small><h2>{r.subject||r.title||money(r.amount)}</h2>{r.topic} {states[r.status]||(r.method==='cash'?'Nakit':'Havale / EFT')} {r.rating>0&&' · '+r.rating+'/5'}</article>)}
        {tab==='Ödevler'&&!parent&&<button className="btn" onClick={()=>select('Dosyalar')}>Ödev teslim et</button>}
      </section>}
    </div>
  </main>
}


function StageHome({data,s,stage,select}){
  const {badges,exams,pages,week}=metrics(data,s);
  const pending=data.homework.filter(t=>t.status==='pending').sort((a,b)=>a.due.localeCompare(b.due));
  if(stage==='primary')return <section className="stage-home stars"><div><small>Yıldızlarım</small><h2>{badges.map(([ok],i)=><span key={i}>{ok?'★':'☆'}</span>)}</h2><p>{pages} sayfa okudun.</p></div><button className="btn" onClick={()=>select('Ödevler')}>Ödevlerime git</button></section>;
  if(stage==='high')return <section className="stage-home"><div><small>Son deneme</small><h2>{exams.length?exams.at(-1).net+' net':'Henüz sonuç yok'}</h2></div><div><small>7 gün · Odak</small><h2>{week.reduce((t,r)=>t+r.Dakika,0)} dk</h2></div><button className="btn" onClick={()=>select('Denemeler')}>Netlerim</button></section>;
  return <section className="stage-home"><div><small>Ödev takibi · {pending.length} bekleyen</small><h2>{pending.length?pending[0].title:'Bekleyen ödev yok'}</h2>{pending.length>0&&<small>Teslim · {date(pending[0].due)}</small>}</div><button className="btn" onClick={()=>select('Dosyalar')}>Dosyalarım</button></section>;
}
