import {Chart,date} from './Progress';
import React,{useEffect,useRef,useState} from 'react';
import {ShieldCheck,LogOut,UsersRound,NotebookTabs,GraduationCap,CalendarCheck2,Search} from 'lucide-react';

const lira=cents=>(cents/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
const currentMonth=()=>new Date().toLocaleDateString('sv-SE').slice(0,7);
export default function Owner({session,request,setSession}){
  const [rows,setRows]=useState(null),[message,setMessage]=useState(''),[query,setQuery]=useState(''),[busy,setBusy]=useState(false);
  const [month,setMonth]=useState(currentMonth);
  const [tools,update]=useState(null);
  const latest=useRef(0);
  async function manage(action,body,form){
    setBusy(true);
    try{
      await request('owner/manage','POST',{action,...body});
      await load();setMessage('Değişiklik kaydedildi.');form?.reset();
    }catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  const submit=(action,extra={},reset=false)=>e=>{
    e.preventDefault();const form=e.currentTarget;
    manage(action,{...Object.fromEntries(new FormData(form)),...extra},reset?form:null);
  };
  async function load(){
    const id=++latest.current;
    try{
      const result=await request('owner/'+month.replace('-',''));
      if(latest.current===id){setRows(result.teachers);update(result)}
    }
    catch(e){setMessage(e.message);if(!(await request('admin/session')).authenticated)location.reload()}
  }
  useEffect(()=>{load();const timer=setInterval(()=>{if(!document.hidden)load()},15000);return()=>{clearInterval(timer);latest.current++}},[month]);
  const teachers=rows||[];
  const incomeRows=teachers.filter(t=>t.email);
  const incomeTotal=key=>incomeRows.reduce((sum,t)=>sum+t.income[key],0);
  const total=key=>teachers.reduce((sum,t)=>sum+t[key],0);
  const cards=[[UsersRound,'Öğretmen',teachers.length],[ShieldCheck,'Aktif hesap',teachers.filter(t=>t.enabled).length],[GraduationCap,'Öğrenci',total('students')],[CalendarCheck2,'Tamamlanan ders',total('completed')]];
  const label=t=>t.email||'Eski defter · E-posta tanımlanmadı';
  async function change(t){
    if(t.enabled&&!confirm(label(t)+' hesabı durdurulsun mu? Öğretmen ve öğrencilerin oturumları kapanacak. Kayıtları korunacak.'))return;
    setBusy(true);
    try{await request('owner/'+t.id,'PUT',{enabled:!t.enabled});await load();setMessage(t.enabled?'Hesap durduruldu.':'Hesap yeniden açıldı.')}
    catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  async function password(e){
    e.preventDefault();const form=e.currentTarget;
    setBusy(true);
    try{setSession(await request('owner/password','POST',Object.fromEntries(new FormData(form))));form.reset();form.closest('details').open=false;setMessage('Sahip parolası değiştirildi.')}
    catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  return <main className="owner-shell">
    <header><div><span><NotebookTabs size={19}/> Ders Defteri</span><h1>Sahip paneli</h1><small>{session.email}</small></div>
      <button onClick={async()=>{await request('admin/logout','POST',{});location.reload()}}><LogOut size={17}/> Çıkış</button></header>
    <section className="owner-earn">
      <div className="period"><h2>Aylık kazanç</h2><input aria-label="Kazanç ayı" type="month" min="1000-01" max="9999-12" value={month} onChange={e=>{const value=e.target.value;if(value.length===7&&value!==month){setRows(null);setMonth(value)}}}/></div>
      <div className="money-grid">{[['commission','Benim payım'],['gross','Ders geliri'],['net','Öğretmenlere kalan'],['collected','Öğrenci tahsilatları']].map(([key,title])=><article key={key}><span>{title}</span><strong>{rows?lira(incomeTotal(key)):'…'}</strong></article>)}</div>
      <small>{rows?incomeTotal('monthLessons')+' tamamlanan ders · ':''}Her ders için öğretmenin o aydaki oranı uygulanır. Komisyon tahsilatı yapılmaz.</small>
      {teachers.some(t=>!t.email)&&<small>E-postası henüz tanımlanmamış eski defter aylık toplamlara dahil değil.</small>}
    </section>
    {tools&&rows&&<section className="owner-list">
      <h2>Son 6 ay · ₺</h2>
      <Chart line rows={tools.history.map(h=>({day:h.month.split('-').reverse().join('.'),Payım:h.commission/100,Gelir:h.gross/100}))} keys={['Payım','Gelir']}/>
      <div className="chip-row">{['commission','gross'].map(k=>{
        const prior=tools.history.at(-2)[k],diff=incomeTotal(k)-prior;
        return <span className="medal" key={k}>{k==='gross'?'Ders geliri':'Payım'} · Önceki aya göre {diff===0?'aynı':lira(Math.abs(diff))+(diff>0?' arttı':' azaldı')}{prior>0&&diff!==0?' (%'+Math.abs(diff*100/prior).toFixed(1)+')':''}</span>
      })}</div>
    </section>}
    <section className="owner-stats">{cards.map(([Icon,title,value])=><article key={title}><Icon size={20}/><strong>{rows?value:'…'}</strong>{title}</article>)}</section>
    {message&&<p role="status">{message}</p>}
    <details open={session.temporary}><summary>{session.temporary?'Geçici parolanı değiştir':'Sahip parolasını değiştir'}</summary>
      <form onSubmit={password}><label>Mevcut parola<input name="current" type="password" autoComplete="current-password" required/></label><label>Yeni parola<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={256} required/></label><button disabled={busy}>Kaydet</button></form>
    </details>
    {tools&&<>
      <details><summary>Kayıt onayı ve duyurular</summary>
        <label className="check-row"><input type="checkbox" checked={tools.approval} disabled={busy} onChange={e=>manage('approval',{enabled:e.target.checked})}/> Yeni öğretmenler onayımı beklesin</label>
        <form onSubmit={submit('announce',{},true)}><textarea required name="body" maxLength={1000} placeholder="Tüm öğretmenlere duyuru"/><button disabled={busy}>Yayınla</button></form>
        {tools.announcements.map(a=><div className="split" key={a.id}><p>{a.body}</p><button disabled={busy} onClick={()=>manage('withdraw',{id:a.id})}>Kaldır</button></div>)}
      </details>
      <details><summary>Destek ve şikâyetler · {tools.tickets.filter(r=>!r.closed).length} açık</summary>
        {!tools.tickets.length&&<p>Henüz talep yok.</p>}
        {tools.tickets.map(r=><article className="bubble" key={r.id}><b>{r.email} · {r.category} · {r.closed?'Kapalı':'Açık'}</b><p>{r.body}</p>
          <form onSubmit={submit('reply',{id:r.id})}><textarea name="reply" required defaultValue={r.reply} maxLength={1000} placeholder="Yanıt yaz"/><label className="check-row"><input type="checkbox" name="closed" defaultChecked={!!r.closed}/> Kapat</label><button disabled={busy}>Yanıtla</button></form></article>)}
      </details>
    </>}
    <section className="owner-list"><div><h2>Öğretmen hesapları</h2><label><Search size={17}/><input aria-label="Öğretmen ara" type="search" placeholder="E-posta ile ara" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
    {!rows?'Yükleniyor…':teachers.filter(t=>label(t).toLowerCase().includes(query.trim().toLowerCase())).map(t=><article key={t.id}>
      <div><strong>{label(t)}</strong><small className={t.enabled?'enabled':''}>{t.pending?'Onay bekliyor':t.enabled?'● Aktif':'● Durduruldu'}</small><small>Son giriş · {t.lastLogin?new Date(t.lastLogin).toLocaleString('tr-TR'):'Kayıt yok'}</small></div>
      <div className="counts">{[['Öğrenci',t.students],['Ders',t.lessons],['Tamamlanan',t.completed],['Davet',t.invites],['Öğrenci oturumu',t.devices]].map(([key,n])=><span key={key}><b>{n}</b>{key}</span>)}</div>
      {!!t.pending&&<button disabled={busy} onClick={()=>manage('approve',{tid:t.id})}>Onayla</button>}
      <button className={t.enabled?'pause':''} disabled={busy} onClick={()=>change(t)}>{t.enabled?'Durdur':'Aktifleştir'}</button>
      <div className="owner-breakdown">{[['monthLessons','Seçili ayda ders'],['gross','Ders geliri'],['net','Öğretmene kalan'],['commission','Payım · %'+t.rate],['collected','Tahsilat']].map(([k,text])=><span key={k}>{text}<b>{k==='monthLessons'?t.income[k]:lira(t.income[k])}</b></span>)}</div>
      <details className="terms" key={month+'-'+t.rate}><summary>Komisyon ve ücretsiz deneme</summary>
        {t.trialEnd&&<p>Ücretsiz dönem · {date(t.trialStart)} – {date(t.trialEnd)}</p>}
        <form onSubmit={submit('terms',{tid:t.id,month},true)}><label>{month} itibarıyla oran (%)<input type="number" min="0" max="100" step="0.01" defaultValue={t.rate} required name="rate"/></label>
        <label>Bugünden itibaren ücretsiz gün<input type="number" min="0" max="365" name="days" defaultValue="0" required/></label><button disabled={busy}>Uygula</button></form><small>0 gün, mevcut denemeyi değiştirmez. Deneme günlerinde komisyon alınmaz.</small>
      </details>
    </article>)}
    {rows&&!teachers.some(t=>label(t).toLowerCase().includes(query.trim().toLowerCase()))&&<p>Öğretmen bulunamadı.</p>}
    </section>
  </main>;
}

