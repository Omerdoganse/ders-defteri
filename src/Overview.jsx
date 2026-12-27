import React, { useMemo, useRef, useState } from 'react';
import Scheduler from 'devextreme-react/scheduler';
import Button from 'devextreme-react/button';
import { CalendarDays, CalendarCheck2, CalendarClock, CircleDollarSign, Wallet, UsersRound, Plus, Check, X, CalendarSync, Bell, ChartNoAxesCombined } from 'lucide-react';
import { Plot } from './Plot';

const lira = value => new Intl.NumberFormat('tr-TR',{style:'currency',currency:'TRY',maximumFractionDigits:2}).format(value || 0);
const key = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const addDays = (date,n) => new Date(date.getFullYear(),date.getMonth(),date.getDate()+n,12);
const format = (date,opts) => date.toLocaleDateString('tr-TR',opts);
const numericDate = date => key(date).split('-').reverse().join('.');
const clock = date => String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0');
const states = {planned:'Planlandı',done:'Tamamlandı',cancelled:'İptal edildi',postponed:'Ertelendi'};
const pending = lesson => ['planned','postponed'].includes(lesson.status);
const byTime = (a,b) => a.start.localeCompare(b.start) || a.id-b.id;

function Header({title,subtitle,onPlan}) {
  return <header className="ov-head"><div><h1>{title}</h1><p className="ov-date-label">{subtitle}</p></div>
    <button className="ov-btn primary" onClick={onPlan}><Plus size={18}/>Ders planla</button></header>;
}

// Dersi onay alarak iptal eder. Günlük liste ve takvim birlikte kullanır.
function useCancel(save) {
  const [error,setError] = useState('');
  async function cancel(lesson,name) {
    if(!window.confirm(name+' · '+lesson.date.split('-').reverse().join('.')+' '+lesson.start+' dersi iptal edilsin mi?')) return;
    try {setError(''); await save('lesson',{status:'cancelled'},lesson.id);}
    catch(err) {setError(err.message);}
  }
  return {error,setError,cancel};
}

function Agenda({lessons,students,open,save}) {
  const {error,cancel} = useCancel(save);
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
          <button type="button" title="Dersi iptal et" aria-label={name+' için dersi iptal et'} onClick={()=>cancel(lesson,name)}><X size={15}/></button>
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
      <Plot rows={values} label="month" height={195} series={[{field:'amount',name:'Tahsilat',type:'area',color:'#27846a',format:lira}]}/>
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

const statusColors = [['planned','var(--accent-bg)'],['done','var(--violet-bg)'],['postponed','var(--amber-bg)'],['cancelled','var(--soft)']];
const resources = [{fieldExpr:'status',useColorAsDefault:true,dataSource:statusColors.map(([id,color])=>({id,text:states[id],color}))}];
// Dersler çakışmadığı için gün ve haftada hücrenin tamamını kaplar.
const views = [{type:'day',maxAppointmentsPerCell:'unlimited'},{type:'week',maxAppointmentsPerCell:'unlimited'},'month','agenda'];
const lessonBox = ({appointmentData:{lesson,text}})=><div className={'ov-lesson '+lesson.status}><b>{lesson.start}</b> {text}<small>{lesson.subject} · {states[lesson.status]}</small></div>;
const editing = {allowAdding:false,allowDeleting:false,allowUpdating:true,allowDragging:true,allowResizing:true};
const dragging = {onDragStart:e=>{if(!pending(e.itemData.lesson))e.cancel=true}};

export function Calendar({data,open,save}) {
  const [narrow] = useState(()=>window.innerWidth<720);
  const [view,setView] = useState(narrow?'day':'week'), [date,setDate] = useState(()=>new Date());
  const {error,setError,cancel} = useCancel(save);
  const scheduler = useRef(null);
  const rows = useMemo(()=>{
    const names = new Map(data.students.map(s=>[s.id,s.name]));
    return data.lessons.map(lesson=>({text:names.get(lesson.studentId)||'',status:lesson.status,lesson,
      startDate:new Date(lesson.date+'T'+lesson.start),endDate:new Date(lesson.date+'T'+lesson.end)}));
  },[data]);
  // Görünen saatler 08–21 arasıdır; daha erken veya geç ders varsa genişler.
  const from = Math.min(8,...data.lessons.map(l=>Number(l.start.slice(0,2))));
  const to = Math.max(21,...data.lessons.map(l=>Math.ceil(Number(l.end.slice(0,2))+Number(l.end.slice(3))/60)));
  function move(e) {
    e.cancel = true; // Kaydı sunucu yapar; takvim yenilenen veriyle çizilir.
    const {lesson} = e.oldData, {startDate,endDate} = {...e.oldData,...e.newData};
    const next = {date:key(new Date(startDate)),start:clock(new Date(startDate)),end:clock(new Date(endDate))};
    if(!pending(lesson)) return setError('Yalnızca bekleyen derslerin saati takvimden değiştirilebilir.');
    if(key(new Date(endDate))!==next.date) return setError('Ders aynı gün içinde bitmeli.');
    setError('');
    save('lesson',next,lesson.id).catch(err=>setError(err.message));
  }
  function create({cellData:{startDate}}) {
    const start = view==='month'?undefined:clock(startDate);
    const end = start&&(startDate.getHours()<23?clock(new Date(startDate.getTime()+3600000)):'23:59');
    open({type:'lesson',date:key(startDate),start,end});
  }
  function details({appointmentData:{lesson,text}}) {
    const act = (label,type,run)=><Button text={label} type={type} stylingMode={type==='default'?'contained':'outlined'} onClick={e=>{e.event.stopPropagation();scheduler.current.instance().hideAppointmentTooltip();run()}}/>;
    return <div className="ov-tip"><strong>{text}</strong><small>{lesson.date.split('-').reverse().join('.')} · {lesson.start}–{lesson.end}</small><small>{lesson.subject} · {states[lesson.status]}</small>
      <div className="ov-actions">{pending(lesson)&&<>
        {lesson.date<=key(new Date())&&act('Tamamla','default',()=>open({type:'complete',item:lesson}))}
        {act('Ertele','normal',()=>open({type:'reschedule',item:lesson}))}{act('İptal et','danger',()=>cancel(lesson,text))}</>}
        {act('Ayrıntı','normal',()=>open({type:'lesson',item:lesson}))}</div></div>;
  }
  return <div><Header title="Ders programı" subtitle="Boş saate dokunup ders ekle, dersi sürükleyerek taşı" onPlan={()=>open({type:'lesson',date:key(date)})}/>
    {error && <p role="alert" className="ov-cancel">{error}</p>}
    <section className="ov-card ov-calendar"><Scheduler ref={scheduler} dataSource={rows} views={views} currentView={view} onCurrentViewChange={setView} currentDate={date} onCurrentDateChange={d=>setDate(new Date(d))}
      firstDayOfWeek={1} startDayHour={from} endDayHour={to} cellDuration={30} showAllDayPanel={false} adaptivityEnabled={narrow} resources={resources} editing={editing} appointmentDragging={dragging}
      appointmentRender={lessonBox} appointmentTooltipRender={details} onCellClick={create} onAppointmentUpdating={move}
      onAppointmentFormOpening={e=>{e.cancel=true;if(e.appointmentData?.lesson)open({type:'lesson',item:e.appointmentData.lesson})}}/></section></div>;
}
