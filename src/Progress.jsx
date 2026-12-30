import '../android/assets/planner-core.js';
import React,{useState,useEffect,useRef} from 'react';
import {Plot} from './Plot';
import {Timer,Flame,Award,BookOpen,CalendarDays,Share2} from 'lucide-react';

const P=globalThis.DersPlan;
export const today=()=>new Date().toLocaleDateString('sv-SE');
export const date=d=>d?.split('-').reverse().join('.');
const avg=rows=>rows.length?(rows.reduce((s,x)=>s+x.rating,0)/rows.length).toFixed(1):'—';
export function metrics(data,s){
  const own=k=>data[k].filter(r=>r.studentId===s.id);
  const events=own('learning'),plan=s.planner||{},now=today();
  const done=own('lessons').filter(l=>l.status==='done').sort((a,b)=>a.date.localeCompare(b.date));
  const exams=events.filter(e=>e.kind==='exam').sort((a,b)=>a.date.localeCompare(b.date));
  const tasks=P.list(plan,'study').map(t=>({...t,pages:plan['log:'+t.id]?.pages||0,done:events.some(e=>e.kind==='check'&&e.ref===t.id&&e.done)}));
  const active=new Set(tasks.filter(t=>t.done||t.pages).map(t=>t.date));
  for(const e of events)if(e.kind==='focus')active.add(e.date);
  let streak=0,d=active.has(now)?now:P.plus(now,-1);
  while(active.has(d)){streak++;d=P.plus(d,-1)}
  const daily=tasks.filter(t=>t.date===now);
  const percent=daily.length?Math.round(daily.filter(t=>t.done).length*100/daily.length):0;
  const week=Array.from({length:7},(_,i)=>{
    const day=P.plus(now,i-6),list=tasks.filter(t=>t.date===day);
    return {day:date(day).slice(0,5),Görev:list.filter(t=>t.done).length,Sayfa:list.reduce((n,t)=>n+t.pages,0),Dakika:events.filter(e=>e.kind==='focus'&&e.date===day).length*25};
  });
  const books=new Map();
  for(const t of tasks)if(t.book)books.set(t.book,(books.get(t.book)||0)+t.pages);
  const pages=tasks.reduce((n,t)=>n+t.pages,0);
  const homework=own('homework'),completed=homework.filter(h=>h.status==='done').length;
  const badges=[[active.size>0,'İlk adım'],[streak>=3,'3 gün üst üste'],[pages>=100,'100 sayfa'],[completed>=5,'5 ödev'],[exams.length>=3,'3 deneme']];
  const recent=done.slice(-5),topics=[...new Set(recent.map(l=>l.topic).filter(Boolean))].join(', ');
  const summary=[s.name+' · '+date(now)+' gelişim raporu',done.length?done.length+' ders tamamlandı. Son '+recent.length+' dersin performansı '+avg(recent)+'/5.':'Henüz tamamlanan ders yok.',topics&&'Son konular: '+topics,completed+'/'+homework.length+' ödev tamamlandı. '+pages+' sayfa okundu.',exams.length?'Son deneme: '+exams.at(-1).title+' · '+exams.at(-1).net+' net.':'',exams.length>1?'Önceki denemeye göre net farkı: '+Number((exams.at(-1).net-exams.at(-2).net).toFixed(2)):null].filter(Boolean).join('\n');
  return {events,tasks,done,exams,week,books,pages,streak,daily,percent,badges,summary};
}

export function Chart({rows,keys,line=false,max}){
  const [selected,set]=useState(keys[0]);
  const field=keys.includes(selected)?selected:keys[0];
  return <>{keys.length>1&&<div className="chip-row">{keys.map(k=><button key={k} className="btn" aria-pressed={k===field} onClick={()=>set(k)}>{k}</button>)}</div>}
  <div className="trend"><Plot rows={rows} label="day" series={[{field,type:line?'line':'bar',color:'#d63d82',max}]}/></div></>;
}

export function Progress({data,s,teacher=false}){
  const {done,week,books,pages,summary,exams,badges,streak}=metrics(data,s);
  function share(){
    const tel=s.phone.replace(/\D/g,'').replace(/^0/,'90');
    const recipient=tel.length===10?'90'+tel:tel;
    if(!recipient||!confirm('Rapor WhatsApp’ta '+recipient+' için hazırlansın mı? Göndermeden önce alıcıyı ve metni kontrol et.'))return;
    const url='https://wa.me/'+recipient+'?text='+encodeURIComponent(summary);
    if(window.DersLink)window.DersLink.whatsapp(url);else window.open(url,'_blank','noopener,noreferrer');
  }
  return <div className="studio-grid">
    <section className="card full"><h2>Gelişim raporu</h2><p className="multiline">{summary}</p>
      {teacher&&<div className="chip-row"><button className="btn primary" disabled={!s.phone} onClick={share}><Share2 size={16}/> WhatsApp ile paylaş</button>{!s.phone&&<small>Öğrenci profiline veli telefonu ekle.</small>}</div>}
    </section>
    <section className="card"><h2>Son 7 gün</h2><Chart rows={week} keys={['Görev','Sayfa','Dakika']}/></section>
    <section className="card"><h2>Ders performansı · 5 üzerinden</h2>{done.length?<Chart line max={5} rows={done.slice(-12).map(l=>({day:date(l.date).slice(0,5),Puan:l.rating}))} keys={['Puan']}/>:<p>İlk tamamlanan dersten sonra puanlar burada görünecek.</p>}</section>
    <section className="card"><h2><BookOpen/> Kitaplar · {pages} sayfa</h2>{Array.from(books,([name,n])=><div className="split" key={name}>{name}<b>{n} sayfa</b></div>)}{!books.size&&<p>Çizelgedeki okuma kayıtları burada toplanır.</p>}</section>
    <section className="card"><h2><Award/> Rozetler · {streak} günlük seri</h2><div className="chip-row">{badges.map(([ok,title])=><span className={'medal '+(ok?'won':'')} key={title}>{ok?'★':'☆'} {title}</span>)}</div></section>
    {!!exams.length&&<section className="card full"><h2>Deneme netleri</h2><Chart line rows={exams.map(e=>({day:date(e.date).slice(0,5),Net:e.net}))} keys={['Net']}/></section>}
  </div>;
}

export function Today({data,s,post}){
  const {daily,percent,streak,events}=metrics(data,s);
  const exam=events.find(e=>e.kind==='profile')?.exam;
  const days=exam?Math.round((Date.parse(exam)-Date.parse(today()))/86400000):null;
  const now=today(),lessons=data.lessons.filter(l=>l.date===now&&l.status!=='cancelled').sort((a,b)=>a.start.localeCompare(b.start));
  const homework=data.homework.filter(h=>h.status==='pending'&&h.due<=P.plus(now,2)).sort((a,b)=>a.due.localeCompare(b.due));
  return <div className="studio-grid"><section className="card full"><h2><CalendarDays/> Bugün ne yapacağım?</h2>
    {!lessons.length&&<p>Bugün dersin yok.</p>}
    {lessons.map(l=><div className="day-row" key={'l'+l.id}><b>{l.start} – {l.end}</b><span>{l.subject}{l.status==='done'?' · Tamamlandı':''}</span></div>)}
    {homework.map(h=><div className="day-row" key={'h'+h.id}><b>{h.due<now?'Gecikti':h.due===now?'Bugün teslim':date(h.due)}</b><span>{h.title}</span></div>)}
    {!homework.length&&<p>Teslimi yaklaşan ödevin yok.</p>}
  </section><section className="card"><h2>Bugünün görevleri · %{percent}</h2><progress max="100" value={percent}/>
    {!daily.length&&<p>Bugün planlanmış çalışma yok.</p>}
    {daily.map(t=><label className="check-row" key={t.id}><input type="checkbox" checked={t.done} onChange={()=>post({kind:'check',date:today(),ref:t.id,done:!t.done})}/>{t.start} · {t.topic} · {t.source}</label>)}
    <div className="chip-row"><span className="medal won"><Flame size={15}/> {streak} gün</span>{days!==null&&<span className="medal"><CalendarDays size={15}/> {days>0?'Sınava '+days+' gün':days===0?'Sınav bugün':'Sınav tarihi geçti'}</span>}</div>
  </section><Pomodoro post={post} count={events.filter(e=>e.kind==='focus'&&e.date===today()).length}/></div>
}
function Pomodoro({post,count}){
  const [seconds,set]=useState(1500),[end,until]=useState(0),[rest,pause]=useState(false);
  const saved=useRef(false);
  useEffect(()=>{
    if(!end)return;
    const timer=setInterval(()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000));set(left);
      if(!left&&!saved.current){saved.current=true;until(0);if(!rest)post({kind:'focus',date:today()});pause(!rest);set(rest?1500:300)}
    },500);return()=>clearInterval(timer);
  },[end,rest]);
  return <section className="card"><h2><Timer/> {rest?'Mola':'Odaklan'} · Bugün {count*25} dk</h2><strong className="timer">{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</strong>
    <div className="chip-row"><button className="btn primary" onClick={()=>{saved.current=false;until(end?0:Date.now()+seconds*1000)}}>{end?'Duraklat':'Başlat'}</button><button className="btn" onClick={()=>{until(0);set(1500);pause(false)}}>Sıfırla</button></div><small>25 dakika çalışma, 5 dakika mola. Sayfayı açık tut.</small>
  </section>;
}

