import './devextreme';
import React,{useEffect,useMemo,useReducer,useRef,useState} from 'react';
import {Star} from 'lucide-react';
import Popup from 'devextreme-react/popup';
import Form,{Item} from 'devextreme-react/form';
import Button from 'devextreme-react/button';
import ButtonGroup from 'devextreme-react/button-group';
import TextBox from 'devextreme/ui/text_box';
import TextArea from 'devextreme/ui/text_area';
import SelectBox from 'devextreme/ui/select_box';
import DateBox from 'devextreme/ui/date_box';
import NumberBox from 'devextreme/ui/number_box';
import CheckBox from 'devextreme/ui/check_box';
import {editorStyles,friendlyDate,initialForm,latest,lessonStates,localDate,same,taskStates} from './Editors';

const weekDays=[[1,'Pzt'],[2,'Sal'],[3,'Çar'],[4,'Per'],[5,'Cum'],[6,'Cmt'],[0,'Paz']].map(([id,text])=>({id,text}));
// Form düzenleyicileri adıyla bulur. Buradaki liste derlemenin onları atmasını önler.
const editors={dxTextBox:TextBox,dxTextArea:TextArea,dxSelectBox:SelectBox,dxDateBox:DateBox,dxNumberBox:NumberBox,dxCheckBox:CheckBox};
if(Object.values(editors).some(e=>!e))throw Error('Form bileşenleri yüklenemedi.');
const columns={xs:1,sm:2,md:2,lg:2},still={show:undefined,hide:undefined},wrapper={class:'dd-popup'};

export function Dialog({title,close,wide,children}){
  const popup=useRef(null),[body,setBody]=useState(null);
  useEffect(()=>{
    if(!body)return; // Pencerenin içi React'ten sonra çizilir.
    // Form uzayıp kısalınca pencere yeniden ortalanır, düğmeler ekranın dışında kalmaz.
    const watch=new ResizeObserver(()=>popup.current?.instance().repaint());
    watch.observe(body);
    return ()=>watch.disconnect();
  },[body]);
  return <Popup ref={popup} visible onHiding={close} width={wide?800:610} maxWidth="calc(100vw - 24px)" height="auto" maxHeight="90vh" animation={still}
    title={title} showCloseButton hideOnOutsideClick={false} dragEnabled={false} wrapperAttr={wrapper}>
    <div ref={setBody} className="dd-dialog"><style>{editorStyles}</style>{children}</div>
  </Popup>;
}

// Alan tarifleri. Boş bırakılan alan null olur, kaydederken '' ya da 0 yazılır.
const list=pairs=>({dataSource:pairs.map(([id,text])=>({id,text})),valueExpr:'id',displayExpr:'text'});
const field=(dataField,text,editorType,editorOptions,more)=><Item key={dataField} dataField={dataField} label={{text}} editorType={editorType} editorOptions={editorOptions} {...more}/>;
const wide={colSpan:2},must={isRequired:true};
const text=(k,label,options,more)=>field(k,label,'dxTextBox',options,more);
const area=(k,label,maxLength,more)=>field(k,label,'dxTextArea',{maxLength,height:84},{...wide,...more});
const pick=(k,label,pairs,options,more)=>field(k,label,'dxSelectBox',{...list(pairs),...options},more);
const day=(k,label,options,more)=>field(k,label,'dxDateBox',{type:'date',displayFormat:'dd.MM.yyyy',dateSerializationFormat:'yyyy-MM-dd',openOnFieldClick:true,max:'9999-12-31',...options},more);
const hour=(k,label)=>field(k,label,'dxDateBox',{type:'time',displayFormat:'HH:mm',dateSerializationFormat:'HH:mm:ss',interval:15},must);
const number=(k,label,format,options,more)=>field(k,label,'dxNumberBox',{format,showSpinButtons:format==='#0',...options},more);
const price='#,##0.00',count='#0';

function Days({form,changed}){
  const [days,set]=useState(form.days);
  return <div className="dd-field"><span>Haftanın günleri</span><ButtonGroup items={weekDays} keyExpr="id" selectionMode="multiple" stylingMode="outlined" selectedItemKeys={days}
    onSelectedItemKeysChange={keys=>{form.days=keys;set(keys);changed()}}/></div>;
}
function Rating({form}){
  const [rating,set]=useState(form.rating);
  return <div className="dd-field"><span>Öğrenci performansı · {rating}/5</span><div className="dd-stars">{[1,2,3,4,5].map(n=>
    <button type="button" key={n} onClick={()=>{form.rating=n;set(n)}} aria-pressed={rating===n} aria-label={n+' yıldız'}><Star size={24} fill={n<=rating?'currentColor':'none'}/></button>)}</div></div>;
}

export function EntryForm({editor,data:live,save,close}){
  const {type,item}=editor,isNew=!item?.id;
  // Form açıkken arka plandaki yenileme alanları yeniden çizmesin diye açılıştaki kayıtlar kullanılır.
  const [data]=useState(live);
  // DevExtreme Form bu nesneyi kendisi günceller.
  const [form]=useState(()=>{
    const f=initialForm(editor,data);
    for(const k of ['rate','amount','lessonId','nextPayment','due'])if(f[k]==='')f[k]=null;
    for(const k of ['start','end'])if(f[k])f[k]=f[k].slice(0,5)+':00';
    if(type==='student')f.repeat=false;
    return f;
  });
  const [,changed]=useReducer(n=>n+1,0);
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const ref=useRef(null),last=useRef(null);
  const completingNew=type==='complete'&&item.status!=='done';
  const person=data.students.find(s=>same(s.id,form.studentId||item?.studentId));
  const waiting=type==='student'&&!isNew?data.lessons.filter(l=>same(l.studentId,item.id)&&l.status!=='done'):[];
  const upcoming=waiting.filter(l=>l.status!=='cancelled'&&l.date>=localDate());
  const newTariff=['model','rate','packageSize'].some(k=>!same(form[k],item?.[k]));

  function onChange({dataField,value}){
    last.current=dataField;
    if(dataField==='date'&&value&&Number(form.weeks)===1)form.days=[new Date(value+'T12:00:00').getDay()];
    if(dataField==='studentId'){
      const chosen=data.students.find(s=>same(s.id,value)),paket=chosen?.model==='package';
      if(type==='homework')ref.current.instance().updateData('lessonId',null);
      if(type==='lesson')form.fee=item?.fee;
      if(type==='payment'&&isNew)ref.current.instance().updateData({credits:paket?chosen.packageSize:0,amount:paket?chosen.rate:null});
      last.current=dataField;
    }
    changed();
  }

  const {model,repeat,weeks,studentId}=form;
  const items=useMemo(()=>{
    // Pasif öğrenciye yalnızca tahsilat eklenir. Düzenlenen kaydın öğrencisi pasif olsa da listede kalır.
    const choices=data.students.filter(s=>(s.active??1)||type==='payment'||same(s.id,item?.studentId??editor.studentId));
    const hasFiles=type==='homework'&&!isNew&&data.learning.some(r=>same(r.task,item.id));
    const people=pick('studentId','Öğrenci',choices.map(s=>[s.id,s.name+((s.active??1)?'':' (pasif)')]),{searchEnabled:true,placeholder:'Öğrenci seç',disabled:!!editor.dueFor||hasFiles||(type==='lesson'&&item?.status==='done')},{...wide,...must});
    const days=<Item key="days" colSpan={2} render={()=><Days form={form} changed={changed}/>}/>;
    const spans=[4,8,12];
    if(type==='student')return [
      text('name','Ad soyad',{maxLength:160},{...wide,...must}),
      text('level','Sınıf / seviye',{maxLength:120,placeholder:'Örn. 12. sınıf · YKS'}),text('school','Okul',{maxLength:200}),
      text('parent','Veli adı',{maxLength:160}),text('phone','İletişim telefonu',{maxLength:40,mode:'tel'}),
      pick('model','Ücretlendirme',[['single','Ders başı'],['package','Peşin paket']]),
      number('rate',model==='package'?'Paket ücreti (₺)':'Ders başı ücret (₺)',price,{min:0},must),
      model==='package'&&number('packageSize','Paket ders sayısı',count,{min:1},must),
      pick('active','Öğrenci durumu',[[1,'Aktif'],[0,'Pasif']]),
      day('nextPayment','Sonraki ödeme tarihi',{showClearButton:true}),
      isNew&&<Item key="repeat" dataField="repeat" colSpan={2} label={{visible:false}} editorType="dxCheckBox" editorOptions={{text:'Ders programına da ekle'}}/>,
      ...(isNew&&repeat?[
        text('subject','Ders adı',{maxLength:160,placeholder:'Matematik'},must),day('date','Başlangıç tarihi',{},must),
        hour('start','Başlangıç saati'),hour('end','Bitiş saati'),
        pick('interval','Ne sıklıkla?',[1,2,3,4].map(n=>[n,n===1?'Her hafta':n+' haftada bir'])),
        pick('weeks','Program süresi',spans.map(n=>[n,n+' hafta'])),days]:[]),
      area('notes','Özel notlar',3000)
    ];
    if(type==='reschedule')return [day('date','Yeni tarih',{},{...wide,...must}),hour('start','Başlangıç'),hour('end','Bitiş')];
    if(type==='lesson')return [people,text('subject','Ders adı',{maxLength:160,placeholder:'Örn. Matematik'},{...wide,...must}),
      day('date','Ders tarihi',{},{...wide,...must}),hour('start','Başlangıç'),hour('end','Bitiş'),
      isNew&&pick('weeks','Tekrar süresi',[[1,'Tek ders'],...spans.map(n=>[n,n+' hafta boyunca'])],{},wide),
      isNew&&weeks>1&&days,
      !isNew&&same(studentId,item.studentId)&&number('fee',item.model==='package'?'Paketten düşen dersin değeri (₺)':'Ders ücreti (₺)',price,{min:0},{...wide,...must}),
      !isNew&&item.status!=='done'&&pick('status','Ders durumu',['planned','postponed','cancelled'].map(k=>[k,lessonStates[k]]),{},wide)];
    if(type==='payment')return [people,day('date','Ödeme tarihi',{},must),number('amount','Tahsil edilen tutar (₺)',price,{min:0},must),
      pick('method','Ödeme yöntemi',[['cash','Nakit'],['eft','Havale / EFT']]),number('credits','Satın alınan ders hakkı',count,{min:0},must),area('note','Ödeme açıklaması',1000)];
    if(type==='complete'){
      const previous=data.homework.find(h=>same(h.id,form.previousId));
      return [text('topic','İşlenen konu / kazanım',{maxLength:500},{...wide,...must}),<Item key="rating" colSpan={2} render={()=><Rating form={form}/>}/>,area('note','Öğretmen değerlendirmesi',3000),
        completingNew&&previous&&pick('previousStatus','Önceki ödev · '+previous.title,['done','partial','missing','pending'].map(k=>[k,taskStates[k]]),{},wide),
        completingNew&&area('title','Verilen yeni ödev',1000),
        completingNew&&day('due','Ödev teslim tarihi',{min:item.date,showClearButton:true},{...wide,validationRules:[{type:'custom',reevaluate:true,message:'Yeni ödev için teslim tarihi seç.',validationCallback:({value})=>!form.title?.trim()||!!value}]})];
    }
    const lessons=data.lessons.filter(l=>same(l.studentId,studentId)).sort(latest);
    return [people,pick('lessonId','İlgili ders',lessons.map(l=>[l.id,friendlyDate(l.date)+' '+l.start+' · '+l.subject]),{showClearButton:true,placeholder:'Bağımsız ödev'},wide),
      area('title','Ödev açıklaması',1000,must),day('due','Teslim tarihi',{},must),pick('status','Ödev durumu',Object.entries(taskStates))];
  },[model,repeat,weeks,studentId]);

  // Seçim alanları değiştirince form yeniden kurulur; odak seçilen alanda kalır.
  const first=useRef(true);
  useEffect(()=>{
    const form=ref.current?.instance();
    if(first.current){
      first.current=false;
      const start={student:'name',complete:'topic'}[type];
      if(start){const timer=setTimeout(()=>form.getEditor(start)?.focus(),80);return ()=>clearTimeout(timer)}
    }else form.getEditor(last.current)?.focus();
  },[items]);

  async function submit(e){
    e.preventDefault();
    if(busy)return;
    setError('');setBusy(true);
    const f={...form,start:form.start?.slice(0,5),end:form.end?.slice(0,5)};
    const word=k=>(f[k]||'').trim();
    try{
      if(type==='student'){
        if(!word('name'))throw Error('Öğrencinin adını ve soyadını gir.');
        const {date,subject,start,end,weeks,days,interval}=f;
        if(f.repeat&&!days.length)throw Error('Tekrar için en az bir gün seç.');
        const schedule=f.repeat&&isNew?{date,subject,start,end,weeks,days,interval}:undefined;
        await save(type,{...f,...Object.fromEntries(['name','level','school','parent','phone','notes'].map(k=>[k,word(k)])),nextPayment:f.nextPayment||'',schedule,rate:Number(f.rate),packageSize:Number(f.packageSize),active:Number(f.active)},item?.id);
      }else if(type==='lesson'||type==='reschedule'){
        if(f.end<=f.start)throw Error('Bitiş saati başlangıçtan sonra olmalı.');
        if(!word('subject'))throw Error('Ders adını gir.');
        if(f.weeks>1&&!f.days.length)throw Error('Tekrar için en az bir gün seç.');
        await save('lesson',{...f,fee:isNew||same(f.fee,item.fee)?undefined:f.fee,subject:word('subject'),studentId:Number(f.studentId),weeks:Number(f.weeks),
          status:type==='reschedule'?'postponed':f.status},item?.id);
      }else if(type==='payment'){
        if(!(f.amount>0))throw Error('Tahsil edilen tutar sıfırdan büyük olmalı.');
        await save(type,{...f,note:f.note||'',studentId:Number(f.studentId),credits:Number(f.credits||0),amount:Number(f.amount)},item?.id);
      }else if(type==='complete'){
        if(!word('topic'))throw Error('İşlenen konuyu veya kazanımı gir.');
        const summary={topic:word('topic'),rating:Number(f.rating),note:word('note')};
        if(completingNew)await save('complete',{...f,...summary,title:word('title'),due:word('title')?f.due:'',
          previousId:f.previousId&&f.previousStatus!=='pending'?Number(f.previousId):null},item.id);
        else await save('lesson',summary,item.id);
      }else{
        if(!word('title'))throw Error('Ödev açıklamasını gir.');
        await save(type,{...f,title:word('title'),studentId:Number(f.studentId),lessonId:f.lessonId?Number(f.lessonId):null},item?.id);
      }
      close();
    }catch(err){setError(err.message||'Kayıt tamamlanamadı.')}
    finally{setBusy(false)}
  }

  return <form className="dd-form" onSubmit={submit} noValidate>
    {type==='reschedule'&&<div className="dd-block"><b>{person?.name}</b><span className="dd-small">{form.subject} · {friendlyDate(item.date)} · {item.start}</span></div>}
    {type==='complete'&&<div className="dd-block"><b>{person?.name} · {item.subject}</b><span className="dd-small">{friendlyDate(item.date)} · {item.start}–{item.end}</span></div>}
    {editor.dueFor&&<p>{friendlyDate(editor.dueFor)} vadeli ödemeyi kaydet</p>}
    <Form ref={ref} formData={form} onFieldDataChanged={onChange} validationGroup="kayit" labelLocation="top" showColonAfterLabel={false} colCountByScreen={columns}>{items}</Form>
    {newTariff&&waiting.length>0&&<p className="dd-small">Tamamlanmamış {waiting.length} ders yeni ücrete geçer. Tamamlanan dersler değişmez.</p>}
    {type==='student'&&same(form.active,0)&&!!item?.active&&upcoming.length>0&&<p className="dd-small">Kaydedince bugünden itibaren planlı {upcoming.length} ders iptal edilir ve saatleri boşalır.</p>}
    {type==='student'&&repeat&&<p className="dd-small">Seçilen günlerde, başlangıç tarihinden itibaren · {form.days.length*Math.ceil(weeks/form.interval)} ders · 1 saat önce hatırlatma</p>}
    {error&&<p className="dd-error" role="alert">{error}</p>}
    <div className="dd-actions"><Button text="Vazgeç" stylingMode="outlined" disabled={busy} onClick={close}/>
      <Button text={busy?'Kaydediliyor…':completingNew?'Dersi tamamla':'Kaydet'} type="default" stylingMode="contained" useSubmitBehavior validationGroup="kayit" disabled={busy}/></div>
  </form>;
}
