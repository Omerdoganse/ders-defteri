import React,{useEffect,useState} from 'react';
import {Sparkles,ClipboardCheck} from 'lucide-react';

const date=d=>d.split('-').reverse().join('.');
export const waitingWork=data=>{
  const tasks=new Map(data.homework.filter(h=>h.status==='pending').map(h=>[h.id,h])),latest=new Map();
  for(const r of data.learning)if(r.kind==='submission'&&tasks.has(r.task))latest.set(r.task,{task:tasks.get(r.task),created:r.created});
  return [...latest.values()].sort((a,b)=>a.created-b.created);
};
// Yanıt ekran değişince kaybolmasın diye gün boyunca bellekte kalır.
let kept={};

export function DayPlan({data,todayKey,request}){
  const lessons=data.lessons.filter(l=>l.date===todayKey&&l.status!=='cancelled').sort((a,b)=>a.start.localeCompare(b.start));
  const waiting=waitingWork(data).length,due=data.homework.filter(h=>h.status==='pending'&&h.due<=todayKey).length;
  const [ready,setReady]=useState(null),[busy,setBusy]=useState(false),[error,say]=useState(''),[plan,show]=useState(kept.day===todayKey?kept.plan:null);
  // Anahtar bilgisayarda durur; telefondan bağlanınca yalnızca kayıtlardan çıkan özet görünür.
  useEffect(()=>{if(!window.DersLink)request('assistant').then(r=>setReady(r.ready)).catch(()=>{})},[]);
  async function prepare(){
    setBusy(true);say('');
    try{const next=await request('assistant','POST',{again:!!plan});kept={day:todayKey,plan:next};show(next)}
    catch(e){say(e.message)}finally{setBusy(false)}
  }
  return <section className="ov-card day-plan"><div className="ov-section-title"><h2><Sparkles size={20}/>Bugün ne yapacağız?</h2>
      {ready&&<button className="ov-btn primary" disabled={busy} onClick={prepare}>{busy?'Hazırlanıyor…':plan?'Planı yenile':'Gemini ile planla'}</button>}</div>
    <p>{lessons.length?'Bugün '+lessons.length+' ders var. İlk ders '+lessons[0].start+', son dersin bitişi '+lessons.reduce((m,l)=>l.end>m?l.end:m,'')+'.':'Bugün ders yok.'}
      {waiting?' '+waiting+' ödev teslimi değerlendirme bekliyor.':''}{due?' '+due+' ödevin süresi doldu ya da bugün doluyor.':''}</p>
    {error&&<p role="alert" className="ov-cancel">{error}</p>}
    {plan&&<div aria-live="polite"><p><strong>{plan.summary}</strong></p><ol>{plan.steps.map((s,i)=><li key={i}><span className="ov-time">{s.time||'•'}</span><span>{s.text}</span></li>)}</ol>
      <small>Gemini hazırladı, hata yapabilir. Öğrenci adları Google’a gönderilmez.</small></div>}
    {ready===false&&<small>Yapay zekâ planı için Gemini anahtarı eklenmemiş. Nasıl ekleneceği README dosyasında yazıyor.</small>}
  </section>;
}

export function IncomingWork({data,todayKey,open,go}){
  const name=id=>data.students.find(s=>s.id===id)?.name;
  const waiting=waitingWork(data),sent=new Set(waiting.map(w=>w.task.id));
  const due=data.homework.filter(h=>h.status==='pending'&&h.due<=todayKey&&!sent.has(h.id)).sort((a,b)=>a.due.localeCompare(b.due));
  return <section className="ov-card"><div className="ov-section-title"><h2><ClipboardCheck size={20}/>Gelen ödevler</h2><button className="ov-link" onClick={()=>go('coaching')}>Koçluğu aç</button></div>
    {!waiting.length&&!due.length&&<p className="ov-empty">Bekleyen teslim ya da süresi dolan ödev yok.</p>}
    {waiting.map(({task,created})=><button className="ov-alert-row" key={task.id} onClick={()=>open({type:'homework',item:task})}><span className="ov-agenda-info"><strong>{name(task.studentId)}</strong><small>{task.title} · {new Date(created).toLocaleString('tr-TR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</small></span><span className="ov-pill">Teslim edildi</span></button>)}
    {due.slice(0,8).map(task=><button className="ov-alert-row" key={task.id} onClick={()=>open({type:'homework',item:task})}><span className="ov-agenda-info"><strong>{name(task.studentId)}</strong><small>{task.title}</small></span><span className="ov-amount">{task.due<todayKey?'Gecikti · '+date(task.due):'Bugün'}</span></button>)}
    {due.length>8&&<p className="ov-muted">ve {due.length-8} ödev daha</p>}
  </section>;
}
