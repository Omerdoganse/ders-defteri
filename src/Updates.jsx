import React,{useEffect,useState} from 'react';
import {Bell,Send,Clock3} from 'lucide-react';

const fmt=d=>d.split('-').reverse().join('.');
const today=()=>new Date().toLocaleDateString('sv-SE');
export function Dues({data,open,request,refresh,studentId}){
  const [error,setError]=useState('');
  const rows=data.students.filter(s=>s.nextPayment&&(!studentId||s.id===Number(studentId))).sort((a,b)=>a.nextPayment.localeCompare(b.nextPayment));
  async function mark(s,paymentId=null){
    try{setError('');await request('dues/'+s.id,'POST',{due:s.nextPayment,paymentId});await refresh()}catch(e){setError(e.message)}
  }
  return <section className="card fin-section"><div className="fin-heading"><h2>Ödeme günleri</h2><span>{fmt(today())}</span></div>
    {!rows.length&&<p className="empty">Öğrenci profilinden sonraki ödeme tarihini belirleyebilirsin.</p>}
    {rows.map(s=>{
      const due=data.dues.find(d=>d.studentId===s.id&&d.due===s.nextPayment);
      const paid=data.payments.find(p=>p.id===due?.paymentId);
      const ready=s.nextPayment<=today();
      const available=data.payments.filter(p=>p.studentId===s.id&&!data.dues.some(d=>d.paymentId===p.id));
      const balance=data.totals.find(t=>t.studentId===s.id)?.balance;
      return <div className="due-row" key={s.id}>
        <div><b>{s.name}</b><p>{fmt(s.nextPayment)} · {paid?'Ödendi · '+paid.amount.toLocaleString('tr-TR')+' ₺':due?'Ödenmedi':!ready?'Yaklaşıyor':s.nextPayment===today()?'Bugün':'Gecikti'}</p></div>
        <div className="fin-actions">
          {ready&&!paid&&<>
            <button className="btn primary" onClick={()=>open({type:'payment',studentId:s.id,dueFor:s.nextPayment,amount:s.model==='package'?s.rate:balance>0?balance:s.rate})}>Ödendi</button>
            {!due&&<button className="btn" onClick={()=>mark(s)}>Ödenmedi</button>}
            {!!available.length&&<select aria-label="Mevcut tahsilatı bağla" value="" onChange={e=>{if(e.target.value)mark(s,Number(e.target.value))}}><option value="">Kayıtlı tahsilatı seç</option>{available.map(p=><option value={p.id} key={p.id}>{fmt(p.date)} · {p.amount} ₺ · #{p.id}</option>)}</select>}
          </>}
          <button className="btn" onClick={()=>open({type:'student',item:s})}>{paid?'Yeni vade':'Tarihi düzenle'}</button>
        </div>
      </div>;
    })}
    {error&&<p role="alert">{error}</p>}
  </section>
}

export function Message({student,data,request,refresh}){
  const [body,setBody]=useState('Ödevini yapmayı unutma.'),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
  const last=data.notices.filter(n=>n.studentId===student.id).at(-1);
  return <details className="send-box"><summary><Send size={15}/> Bildirim gönder</summary>
    <form onSubmit={async e=>{
      e.preventDefault();setBusy(true);
      try{await request('notices','POST',{studentId:student.id,body});setNotice('Bildirim kaydedildi.');await refresh()}
      catch(e){setNotice(e.message)}finally{setBusy(false)}
    }}>
      <label>{student.name} için mesaj<textarea required rows={3} maxLength={500} value={body} onChange={e=>{setBody(e.target.value);setNotice('')}}/></label>
      <button className="btn primary" disabled={busy||!body.trim()}>Gönder</button>
      <small role="status">{notice}</small>
      {last&&<small>Son bildirim · {last.seen?'Okundu':'Henüz okunmadı'} · {last.body}</small>}
    </form>
  </details>
}

export function Alerts({data,student=false,request,refresh}){
  const [now,setNow]=useState(Date.now),[error,setError]=useState(''),[archive,setArchive]=useState(false);
  const [permission,setPermission]=useState(()=>window.Notification?.permission);
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(t)},[]);
  const planned=data.lessons.filter(l=>['planned','postponed'].includes(l.status)).map(l=>{
    const start=new Date(l.date+'T'+l.start).getTime();
    const name=student?'':data.students.find(s=>s.id===l.studentId)?.name+' · ';
    return {start,key:'lesson-'+l.id+'-'+start,text:name+l.subject+' dersi saat '+l.start+'’te'};
  }).filter(l=>l.start>now).sort((a,b)=>a.start-b.start);
  const soon=planned.filter(l=>l.start-now<=3600000);
  const messages=student?[...data.notices].reverse():[];
  const unread=messages.filter(n=>!n.seen);
  useEffect(()=>{
    if(window.DersLink?.schedule)window.DersLink.schedule(JSON.stringify(planned.slice(0,40)));
  },[data.lessons]);
  useEffect(()=>{
    for(const a of [...soon,...unread.map(n=>({key:'notice-'+n.id+'-'+n.sent,text:n.body}))]){
      const key='ders-alert-'+(student?'s':'t')+a.key;
      if(localStorage.getItem(key))continue;
      if(window.DersLink?.notify)window.DersLink.notify(a.key,a.text);
      else if(permission==='granted'){
        try{new Notification('Ders Defteri',{body:a.text,tag:key})}catch{continue}
      }else continue;
      localStorage.setItem(key,'1');
    }
  },[data,now,permission]);
  return <div className="notice-wrap">
    {soon.map(l=><div className="notice-line" key={l.key}><Clock3 size={18}/><b>{l.text}</b> · {Math.ceil((l.start-now)/60000)} dk kaldı</div>)}
    {student&&<button className="btn" onClick={()=>setArchive(!archive)}><Bell size={16}/> {archive?'Bildirimleri daralt':'Bildirimler'} ({unread.length})</button>}
    {permission==='default'&&!window.DersLink&&<button className="btn" onClick={async()=>setPermission(await Notification.requestPermission())}>Ders bildirimlerini aç</button>}
    {archive&&!messages.length&&<small>Henüz bildirim yok.</small>}
    {(archive?messages:unread).map(n=><div className="notice-line" key={n.id}>
      <div><small>{new Date(n.sent).toLocaleString('tr-TR')}</small><p>{n.body}</p></div>
      {!n.seen&&<button className="btn" onClick={async()=>{try{await request('notices/'+n.id,'POST',{});await refresh()}catch(e){setError(e.message)}}}>Okudum</button>}
    </div>)}
    {error&&<p role="alert">{error}</p>}
  </div>
}

