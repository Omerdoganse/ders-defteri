import React, { useState } from 'react';
import { AreaChart, Area, ResponsiveContainer, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, CalendarCheck2, CalendarClock, CircleDollarSign, Wallet, UsersRound, Plus, Check, X, CalendarSync, ChevronLeft, ChevronRight, Bell, ChartNoAxesCombined } from 'lucide-react';

const lira = value => new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:2}).format(value || 0);
const key = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const addDays = (date,n) => new Date(date.getFullYear(),date.getMonth(),date.getDate()+n,12);
const format = (date,opts) => date.toLocaleDateString('tr-TR',opts);
const numericDate = date => key(date).split('-').reverse().join('.');
const weekOf = date => addDays(date,-((date.getDay()+6)%7));
const dayNames = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
const states = {planned:'Planlandı',done:'Tamamlandı',cancelled:'İptal edildi',postponed:'Ertelendi'};
const pending = lesson => ['planned','postponed'].includes(lesson.status);
const byTime = (a,b) => a.start.localeCompare(b.start) || a.id-b.id;

function Header({title,subtitle,onPlan}) {
  return <header className="ov-head"><div><h1>{title}</h1><p className="ov-date-label">{subtitle}</p></div>
    <button className="ov-btn primary" onClick={onPlan}><Plus size={18}/>Ders planla</button></header>;
}

function Agenda({lessons,students,open,save}) {
  const [error,setError] = useState('');
  async function cancel(lesson) {
    try {setError(''); await save('lesson',{...lesson,status:'cancelled'},lesson.id);}
    catch(err) {setError(err.message);}
  }
  return <>{error && <p role="alert" className="ov-cancel">{error}</p>}
    {lessons.length === 0 && <p className="ov-empty">Bu gün için kayıtlı ders yok.</p>}
    {lessons.map(lesson => {
      const name = students.find(s => s.id===lesson.studentId)?.name;
      return <div key={lesson.id} className="ov-agenda-row">
        <span className="ov-time">{lesson.start}<small>{lesson.end}</small></span>
        <div className="ov-agenda-info"><strong>{name}</strong><small>{lesson.subject} · {states[lesson.status]}</small></div>
        {pending(lesson) ? <div className="ov-actions">
          <button type="button" className="ov-complete" title="Dersi tamamla" aria-label={name+' için dersi tamamla'} onClick={()=>open({type:'complete',item:lesson})}><Check size={15}/> Tamamla</button>
          <button type="button" title="Dersi ertele" aria-label={name+' için dersi ertele'} onClick={()=>open({type:'reschedule',item:lesson})}><CalendarSync size={15}/></button>
          <button type="button" title="Dersi iptal et" aria-label={name+' için dersi iptal et'} onClick={()=>cancel(lesson)}><X size={15}/></button>
        </div> : <button className="ov-btn" onClick={()=>open({type:'lesson',item:lesson})}>Ayrıntı</button>}
      </div>;
    })}
  </>;
}

function IncomeChart({payments,today}) {
  const values = Array.from({length:6},(_,i)=>{
    const date = new Date(today.getFullYear(),today.getMonth()-5+i,1,12);
    const prefix = key(date).slice(0,7);
    return {month:format(date,{month:'short'}),amount:payments.filter(p=>p.date.slice(0,7)===prefix).reduce((sum,p)=>sum+p.amount,0)};
  });
  return <div className="ov-card"><div className="ov-section-title"><h2><ChartNoAxesCombined size={20}/>Tahsilat eğilimi</h2><span>Son 6 ay</span></div>
    <div className="ov-chart" role="img" aria-label={'Aylık tahsilatlar. '+values.map(v=>v.month+' '+lira(v.amount)).join(', ')}>
      <ResponsiveContainer width="100%" height="100%"><AreaChart data={values} margin={{left:0,right:14,top:10,bottom:0}}>
        <defs><linearGradient id="ov-chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#399c80" stopOpacity=".48"/><stop offset="100%" stopColor="#399c80" stopOpacity="0"/></linearGradient></defs>
        <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 5"/>
        <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fontSize:12,fill:'var(--muted)'}}/>
        <YAxis width={48} tickFormatter={n=>new Intl.NumberFormat('tr-TR',{notation:'compact'}).format(n)} axisLine={false} tickLine={false} tick={{fontSize:12,fill:'var(--muted)'}}/>
        <Tooltip formatter={v=>[lira(v),'Tahsilat']} contentStyle={{background:'var(--solid)',borderColor:'var(--line)',borderRadius:10,color:'var(--ink)'}}/>
        <Area isAnimationActive={false} type="monotone" dataKey="amount" stroke="#27846a" strokeWidth={3} fill="url(#ov-chart-fill)"/>
      </AreaChart></ResponsiveContainer>
    </div></div>;
}

export function Dashboard({data,open,save,go}) {
  const today = new Date(), todayKey = key(today), monthKey = todayKey.slice(0,7);
  const {lessons,students,payments,totals} = data;
  const nowLessons = lessons.filter(l=>l.date===todayKey).sort(byTime);
  const monthDone = lessons.filter(l=>l.date.slice(0,7)===monthKey && l.status==='done').length;
  const active = students.filter(s=>s.active!==false && s.active!==0);
  const soon = key(addDays(today,7));
  const alerts = students.map(student=>({
    student, account:totals.find(t=>t.studentId===student.id) || {balance:0,credits:0},
    due:student.nextPayment && !data.dues.some(d=>d.studentId===student.id&&d.due===student.nextPayment&&d.paymentId) && student.nextPayment<=soon ? student.nextPayment : ''
  }))
    .filter(({student,account,due})=>due || account.balance>0 || (student.active!==0 && student.active!==false && student.model==='package' && account.credits<=1))
    .sort((a,b)=>(a.due || '9999').localeCompare(b.due || '9999') || b.account.balance-a.account.balance);
  const cards = [
    ['Bu ay tamamlanan',monthDone,CalendarCheck2,''],
    ['Bekleyen ders',lessons.filter(pending).length,CalendarClock,'violet'],
    ['Toplam tahsilat',lira(payments.reduce((a,p)=>a+p.amount,0)),CircleDollarSign,''],
    ['Bekleyen bakiye',lira(totals.reduce((a,t)=>a+Math.max(0,t.balance),0)),Wallet,'amber'],
    ['Aktif öğrenci',active.length,UsersRound,'violet']
  ];
  return <div className="ov-overview"><Header title="Genel bakış" subtitle={numericDate(today)+' · '+format(today,{weekday:'long'})} onPlan={()=>open({type:'lesson',date:todayKey})}/>
    <section aria-label="Ders ve finans özeti" className="ov-kpis">{cards.map(([label,value,Icon,color])=><article className="ov-card ov-stat" key={label}><span className={'ov-icon '+color}><Icon size={18}/></span><small>{label}</small><strong>{value}</strong></article>)}</section>
    <div className="ov-columns"><div className="ov-grid"><section className="ov-card"><div className="ov-section-title"><h2><CalendarDays size={20}/>Bugünün dersleri</h2><button className="ov-link" onClick={()=>go('calendar')}>Takvimi aç</button></div>
      <Agenda lessons={nowLessons} {...{students,open,save}}/></section><IncomeChart payments={payments} today={today}/></div>
      <section className="ov-card"><div className="ov-section-title"><h2><Bell size={19}/>Ödeme ve paket takibi</h2></div>
        {alerts.length===0 && <p className="ov-empty">Bekleyen bakiye veya bitmek üzere olan paket yok.</p>}
        {alerts.map(({student,account,due})=><button className="ov-alert-row" key={student.id} onClick={()=>open({type:'detail',item:student,studentId:student.id})}>
          <span className={'ov-avatar '+(account.balance>0?'amber':'violet')}>{student.name.trim().split(/\s+/).slice(0,2).map(n=>n[0]).join('')}</span>
          <span className="ov-agenda-info"><strong>{student.name}</strong>
            {due && <small>{due<todayKey?'Geciken ödeme':due===todayKey?'Bugün ödeme':'Yaklaşan ödeme'} · {due.split('-').reverse().join('.')}</small>}
            {student.model==='package' && account.credits<=1 ? <small>{account.credits<=0?'Paket hakkı tükendi':'Son paket dersi'}</small> : !due && <small>Ödeme bekleniyor</small>}
          </span>
          <span className="ov-amount">{account.balance>0?lira(account.balance):student.model==='package'?account.credits+' hak':''}</span>
        </button>)}
      </section></div></div>;
}

export function Calendar({data,open,save}) {
  const [mode,setMode] = useState('week'), [date,setDate] = useState(()=>new Date());
  const dayKey = key(date), today = key(new Date());
  const start = weekOf(mode==='month'?new Date(date.getFullYear(),date.getMonth(),1):date);
  const last = new Date(date.getFullYear(),date.getMonth()+1,0,12);
  const count = mode==='month'?Math.ceil((((new Date(date.getFullYear(),date.getMonth(),1).getDay()+6)%7)+last.getDate())/7)*7:7;
  const dates = Array.from({length:count},(_,i)=>addDays(start,i));
  const focusLessons = d=>data.lessons.filter(l=>l.date===key(d)).sort(byTime);
  const shift = n=>setDate(d=>mode==='month'?new Date(d.getFullYear(),d.getMonth()+n,1,12):addDays(d,n*(mode==='week'?7:1)));
  const title = mode==='month'?format(date,{month:'long',year:'numeric'}):mode==='day'?numericDate(date):
    numericDate(start)+' – '+numericDate(addDays(start,6));
  return <div><Header title="Ders programı" subtitle="Ders saatleri ve yoklama" onPlan={()=>open({type:'lesson',date:dayKey})}/>
    <section className="ov-card"><div className="ov-cal-toolbar"><div className="ov-cal-nav"><button className="icon-btn" aria-label="Önceki dönem" onClick={()=>shift(-1)}><ChevronLeft size={18}/></button>
      <button className="icon-btn" aria-label="Sonraki dönem" onClick={()=>shift(1)}><ChevronRight size={18}/></button><strong>{title}</strong><button onClick={()=>setDate(new Date())}>Bugün</button></div>
      <div className="ov-seg" aria-label="Takvim görünümü">{[['day','Gün'],['week','Hafta'],['month','Ay']].map(([id,text])=><button key={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>{text}</button>)}</div></div>
      {mode==='day'? <Agenda lessons={focusLessons(date)} students={data.students} open={open} save={save}/>:
        <div className={mode==='month'?'ov-month':'ov-week'}>
          {mode==='month' && dayNames.map(label=><div className="ov-dayname" key={label}>{label}</div>)}
          {dates.map((d,i)=>{
            const dateKey = key(d), isToday = dateKey===today;
            return <div className={'ov-cell '+(mode==='month' && d.getMonth()!==date.getMonth()?'dim':'')} key={dateKey}>
              <button className={'ov-cell-date '+(isToday?'is-today':'')} title={format(d,{dateStyle:'full'})+' programı'} onClick={()=>{setDate(d);setMode('day')}}>
                {mode==='week' && <span className="ov-weekday">{dayNames[i]}</span>}<span className={'ov-daynumber '+(isToday?'today':'')}>{d.getDate()}</span></button>
              {focusLessons(d).map(l=>{
                const name = data.students.find(s=>s.id===l.studentId)?.name || '';
                const desc = l.start+'–'+l.end+' · '+name+' · '+l.subject+' · '+states[l.status];
                return <button className={'ov-event '+l.status} key={l.id} title={desc} aria-label={desc} onClick={()=>open({type:'lesson',item:l})}>
                  <b>{l.start}</b> {name}{mode==='week' && <small>{l.subject} · {states[l.status]}</small>}</button>;
              })}
              {mode==='week' && <button className="ov-cell-add" title="Bu güne ders planla" aria-label={dateKey+' için ders planla'} onClick={()=>open({type:'lesson',date:dateKey})}><Plus size={15}/></button>}
            </div>;
          })}
        </div>}
    </section></div>;
}
