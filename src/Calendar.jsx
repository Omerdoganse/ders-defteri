import './devextreme';
import React, { useMemo, useRef, useState } from 'react';
import Scheduler from 'devextreme-react/scheduler';
import Button from 'devextreme-react/button';
import { Header, useCancel, key, states, pending } from './Overview';

const clock = date => String(date.getHours()).padStart(2,'0')+':'+String(date.getMinutes()).padStart(2,'0');
const statusColors = [['planned','var(--accent-bg)'],['done','var(--violet-bg)'],['postponed','var(--amber-bg)'],['cancelled','var(--soft)']];
const resources = [{fieldExpr:'status',useColorAsDefault:true,dataSource:statusColors.map(([id,color])=>({id,text:states[id],color}))}];
// Dersler çakışmadığı için gün ve haftada hücrenin tamamını kaplar.
const views = [{type:'day',maxAppointmentsPerCell:'unlimited'},{type:'week',maxAppointmentsPerCell:'unlimited'},'month','agenda'];
const lessonBox = ({appointmentData:{lesson,text}})=><div className={'ov-lesson '+lesson.status}><b>{lesson.start}</b> {text}<small>{lesson.subject} · {states[lesson.status]}</small></div>;
const editing = {allowAdding:false,allowDeleting:false,allowUpdating:true,allowDragging:true,allowResizing:true};
const dragging = {onDragStart:e=>{if(!pending(e.itemData.lesson))e.cancel=true}};

export default function Calendar({data,open,save}) {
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
