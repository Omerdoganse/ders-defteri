import {Message} from './Updates';
import {Invite} from './Access';
import React, { useEffect, useRef, useState } from "react";
import { Banknote, BookOpen, CalendarDays, Check, ClipboardList, Clock3, GraduationCap, NotebookPen, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";

function localDate(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function friendlyDate(date) {
  return date ? date.slice(0, 10).split("-").reverse().join(".") : "—";
}

const money = amount => Number(amount || 0).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
const same = (a, b) => String(a) === String(b);
const dayLabels = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

const editorStyles = `
.dd-dialog,.dd-students{--dd-text:#172e3d;--dd-muted:#566b76;--dd-line:#cfdfe1;--dd-fill:#f3f8f8;--dd-paper:#fff;--dd-accent:#14665c;color:var(--dd-text)}
.dark .dd-dialog,.dark .dd-students,[data-theme=dark] .dd-dialog,[data-theme=dark] .dd-students{--dd-text:#eef7f7;--dd-muted:#b4c7ce;--dd-line:#405962;--dd-fill:#203941;--dd-paper:#162c35;--dd-accent:#80dcca}
.dd-dialog{position:fixed;inset:0;margin:auto;padding:0;width:min(610px,calc(100vw - 24px));max-height:90dvh;border:1px solid var(--dd-line);border-radius:21px;background:var(--dd-paper);box-shadow:0 24px 95px #102e3f44;overflow:auto;color:var(--dd-text)}
.dd-dialog.dd-wide{width:min(800px,calc(100vw - 24px))}
.dd-dialog::backdrop{background:#10263265;backdrop-filter:blur(5px)}
.dd-head,.dd-actions,.dd-title,.dd-row,.dd-toolbar{display:flex;align-items:center;gap:10px}
.dd-head,.dd-toolbar,.dd-row{justify-content:space-between}
.dd-head{padding:20px 24px;border-bottom:1px solid var(--dd-line);position:sticky;top:0;background:var(--dd-paper);z-index:1}
.dd-head h2,.dd-students h2,.dd-content h3{margin:0;font-weight:650}
.dd-head h2{font-size:1.28rem}.dd-icon{color:var(--dd-accent);flex:none}
.dd-content,.dd-form{padding:22px 24px}.dd-content{display:grid;gap:16px}
.dd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.dd-span{grid-column:1/-1}.dd-field{display:grid;gap:6px;align-content:start;font-size:.88rem;font-weight:600}
.dd-field input,.dd-field select,.dd-field textarea,.dd-search input{border:1px solid var(--dd-line);border-radius:10px;padding:9px 11px;font:inherit;background:var(--dd-paper);color:var(--dd-text);min-width:0;width:100%;box-sizing:border-box}
.dd-field textarea{resize:vertical;min-height:72px}.dd-field input:focus,.dd-field select:focus,.dd-field textarea:focus,.dd-search input:focus{outline:2px solid var(--dd-accent);outline-offset:1px}
.dd-btn,.dd-iconbtn,.dd-tab,.dd-day{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid var(--dd-line);border-radius:9px;padding:8px 12px;background:var(--dd-paper);color:var(--dd-text);cursor:pointer;font:inherit;font-size:.9rem;font-weight:550}
.dd-btn.primary{background:#15685e;border-color:#15685e;color:#fff}.dd-btn:hover,.dd-iconbtn:hover,.dd-day:hover,.dd-tab:hover{filter:brightness(.95)}
.dd-iconbtn{padding:7px;flex:none}.dd-iconbtn.danger{color:#bb5050}.dd-actions{justify-content:flex-end;flex-wrap:wrap;padding-top:18px;margin-top:16px;border-top:1px solid var(--dd-line)}.dd-actions button:disabled{opacity:.6}
.dd-days,.dd-tabs,.dd-metrics,.dd-tools{display:flex;gap:6px;flex-wrap:wrap}.dd-tab.active,.dd-day.active{background:var(--dd-fill);color:var(--dd-accent);border-color:var(--dd-accent)}
.dd-stars{display:flex;gap:4px}.dd-stars button{border:0;background:transparent;padding:4px;cursor:pointer;color:#b4892b}
.dd-error{color:#a83c37;background:#fff0ed;padding:10px 12px;border-radius:8px;margin-top:12px}.dd-small{font-size:.86rem;color:var(--dd-muted)}
.dd-students{display:grid;gap:16px}.dd-toolbar{flex-wrap:wrap}.dd-search{display:flex;align-items:center;gap:8px;min-width:200px;color:var(--dd-muted)}.dd-profilegrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:14px}
.dd-profile,.dd-block,.dd-metric{background:var(--dd-paper);border:1px solid var(--dd-line);border-radius:16px;padding:16px}.dd-profile{display:grid;text-align:left;gap:10px;color:var(--dd-text);cursor:pointer;font:inherit}.dd-profile:hover{border-color:var(--dd-accent)}
.dd-avatar{display:inline-flex;width:42px;height:42px;align-items:center;justify-content:center;border-radius:13px;background:var(--dd-fill);color:var(--dd-accent);font-size:.88rem;font-weight:700}
.dd-block{display:grid;gap:8px}.dd-block h3{font-size:1rem}.dd-row{padding:10px 0;border-bottom:1px solid var(--dd-line);align-items:flex-start}.dd-row:last-child{border-bottom:none}.dd-row strong,.dd-row small{display:block}.dd-row small,.dd-metric small{color:var(--dd-muted)}.dd-metrics{gap:10px}.dd-metric{flex:1;min-width:120px}.dd-metric small,.dd-metric b{display:block}.dd-metric b{font-size:1.15rem;margin-top:4px}
.dd-dialog p{margin:0}.dd-empty{color:var(--dd-muted);padding:10px 0}.dd-copy{white-space:pre-line;overflow-wrap:anywhere}
@media(max-width:540px){.dd-head,.dd-content,.dd-form{padding:16px}.dd-grid{grid-template-columns:1fr}.dd-row{flex-wrap:wrap}.dd-profilegrid{grid-template-columns:1fr}}
@media print{body:has(.dd-receipt[open])>*:not(:has(.dd-receipt)){display:none!important}body:has(.dd-receipt[open]) *{visibility:hidden}.dd-receipt[open],.dd-receipt[open] *{visibility:visible}.dd-receipt[open]{position:absolute;inset:0 auto auto 0;width:100%;max-height:none;box-shadow:none;border:none}.dd-receipt .dd-tools,.dd-receipt .dd-actions{display:none!important}.dd-receipt::backdrop{background:transparent}}
`;

function Field({ label, wide, children }) {
  return <label className={'dd-field' + (wide ? ' dd-span' : '')}><span>{label}</span>{children}</label>;
}

function Modal({ title, icon: Icon, close, wide, receipt, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={'dd-dialog' + (wide ? ' dd-wide' : '') + (receipt ? ' dd-receipt' : '')}
    aria-labelledby="dd-editor-title" onCancel={e => { e.preventDefault(); close(); }}>
    <style>{editorStyles}</style>
    <div className="dd-head"><div className="dd-title"><Icon size={22} className="dd-icon"/><h2 id="dd-editor-title">{title}</h2></div>
      <button type="button" className="dd-iconbtn dd-tools" onClick={close} aria-label="Kapat"><X size={18}/></button></div>
    {children}
  </dialog>;
}

function Empty({ children }) { return <p className="dd-empty">{children}</p>; }

const lessonStates = { planned: "Planlandı", done: "Tamamlandı", cancelled: "İptal edildi", postponed: "Ertelendi" };
const taskStates = { pending: "Bekliyor", done: "Yapıldı", partial: "Eksik", missing: "Yapılmadı" };
const modelText = model => model === "package" ? "Peşin paket" : "Ders başı";
const identity = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase("tr-TR");
const latest = (a, b) => (b.date || b.due || "").localeCompare(a.date || a.due || "") || (b.start || "").localeCompare(a.start || "") || b.id - a.id;

function Action({ children, icon: Icon, onClick, primary = false, ...props }) {
  return <button type="button" className={"dd-btn" + (primary ? " primary" : "")} onClick={onClick} {...props}>{Icon && <Icon size={16}/>} {children}</button>;
}

function RowTools({ type, row, open, remove }) {
  return <div className="dd-tools"><button className="dd-iconbtn" title="Düzenle" aria-label="Kaydı düzenle" onClick={() => open({ type, item: row })}><Pencil size={15}/></button>
    <button className="dd-iconbtn danger" title="Sil" aria-label="Kaydı sil" onClick={() => remove(type, row.id)}><Trash2 size={15}/></button></div>;
}

export function Students({ data, open, request, refresh }) {
  const [query, setQuery] = useState("");
  const shown = data.students.filter(s => [s.name, s.level, s.school, s.phone].some(value => String(value || "").toLocaleLowerCase("tr-TR").includes(query.trim().toLocaleLowerCase("tr-TR")))).sort((a,b) => a.name.localeCompare(b.name, "tr"));
  return <section className="dd-students"><style>{editorStyles}</style><div className="page-head"><h1>Öğrencilerim</h1>
    <Action primary icon={Plus} onClick={() => open({ type: "student" })}>Öğrenci ekle</Action></div>
    <Invite data={data} request={request}/>
    <div className="dd-toolbar"><label className="dd-search"><Search size={18}/><input placeholder="Ad, sınıf veya okul ara" aria-label="Öğrenci ara" value={query} onChange={e => setQuery(e.target.value)}/></label>
    <span className="dd-small">{shown.length} öğrenci</span></div><div className="dd-profilegrid">{shown.map(s => {
    const total = data.totals.find(t => same(t.studentId, s.id));
    return <div key={s.id} className="profile-wrap"><button className="dd-profile" onClick={() => open({ type: "detail", item: s })}>
      <div className="dd-title"><span className="dd-avatar">{identity(s.name)}</span><div><strong>{s.name}</strong>{data.online?.[s.id]&&<span className="online">● {data.online[s.id]==="phone"?"Telefonda aktif":"Çevrimiçi"}</span>}<div className="dd-small">{[s.level, s.school].filter(Boolean).join(" · ") || modelText(s.model)}</div></div></div>
      <div className="dd-row"><span className="dd-small">{(s.active ?? 1) ? modelText(s.model) : "Pasif öğrenci"}</span><strong>{s.model === "package" ? (total?.credits || 0) + " ders hakkı" : money(s.rate) + " / ders"}</strong></div>
    </button><small>{data.routines.find(r=>r.studentId===s.id)?.summary}</small>{!!s.active&&<Message student={s} {...{data,request,refresh}}/>}</div>;
  })}</div>{!shown.length && <Empty>{query ? "Aramana uygun öğrenci bulunamadı." : "Henüz öğrenci kaydı yok."}</Empty>}</section>;
}

import StudyPlanner from './StudyPlanner';

export function StudentDetail({ student, data, open, remove, tab = "lessons", setTab }) {
  const [error, setError] = useState("");
  const own = rows => rows.filter(row => same(row.studentId, student.id)).sort(latest);
  const lessons = own(data.lessons);
  const done = lessons.filter(l => l.status === "done");
  const paymentRows = own(data.payments);
  const tasks = own(data.homework);
  const totals = data.totals.find(t => same(t.studentId, student.id)) || {};
  const today = localDate();
  const openNew = type => open({ type, studentId: student.id });
  const onRemove = async (type, id) => {
    setError("");
    try { await remove(type, id); } catch (e) { setError(e.message); }
  };
  return <div className="dd-content"><div className="dd-toolbar"><div className="dd-title"><span className="dd-avatar">{identity(student.name)}</span><div><strong>{student.name}</strong><div className="dd-small">{[student.level, student.school].filter(Boolean).join(" · ") || "Öğrenci profili"}</div></div></div><RowTools type="student" row={student} open={open} remove={onRemove}/></div>
    <div className="dd-metrics"><div className="dd-metric"><small>Kalan ders kredisi</small><b>{totals.credits || 0} ders</b></div><div className="dd-metric"><small>{totals.balance < 0 ? "Fazla ödeme" : "Ödenecek bakiye"}</small><b>{money(Math.abs(totals.balance || 0))}</b></div><div className="dd-metric"><small>Tamamlanan ders</small><b>{done.length}</b></div></div>
    <div className="dd-block"><strong>{modelText(student.model)} · {money(student.rate)}</strong><span className="dd-small">{(student.active ?? 1) ? "Aktif öğrenci" : "Pasif öğrenci"}{student.nextPayment && " · Sonraki ödeme " + friendlyDate(student.nextPayment)}</span><span className="dd-small">{[student.parent, student.phone].filter(Boolean).join(" · ") || "Veli iletişimi girilmemiş."}</span>{student.notes && <p className="dd-copy">{student.notes}</p>}</div>
    <div className="dd-tabs">{[["planner","Çalışma çizelgesi"],["lessons", "Dersler"], ["topics","Konular"],["homework","Ödevler"],["payments","Ödemeler"]].map(([key,label]) => <button type="button" key={key} aria-pressed={tab === key} className={'dd-tab' + (tab === key ? ' active' : '')} onClick={() => setTab(key)}>{label}</button>)}</div>
    {tab === "lessons" && <div className="dd-block"><div className="dd-toolbar"><h3>Ders geçmişi ve program</h3>{!!(student.active ?? 1) && <Action icon={Plus} onClick={() => openNew("lesson")}>Ders ekle</Action>}</div>{lessons.map(l => <div className="dd-row" key={l.id}><div><strong>{l.subject}</strong><small>{friendlyDate(l.date)} · {l.start}–{l.end} · {lessonStates[l.status]}</small></div><div className="dd-tools">{["planned","postponed"].includes(l.status) && l.date <= today && <Action icon={Check} onClick={() => open({type:"complete",item:l})}>Tamamla</Action>}<RowTools type="lesson" row={l} open={open} remove={onRemove}/></div></div>)}{!lessons.length && <Empty>Ders kaydı yok.</Empty>}</div>}
    {tab === "planner" && <StudyPlanner id={student.id}/>}
    {tab === "topics" && <div className="dd-block"><h3>İşlenen konular ve kazanımlar</h3>{done.map(l => <div className="dd-row" key={l.id}><div><strong>{l.topic || l.subject}</strong><small>{friendlyDate(l.date)} · {l.subject}{l.rating ? " · " + l.rating + "/5 yıldız" : ""}</small>{l.note && <p className="dd-copy">{l.note}</p>}</div><Action icon={Pencil} onClick={() => open({type:"complete",item:l})}>Düzenle</Action></div>)}{!done.length && <Empty>Tamamlanmış ders bulunmuyor.</Empty>}</div>}
    {tab === "homework" && <div className="dd-block"><div className="dd-toolbar"><h3>Ödev ve teslim takibi</h3><Action icon={Plus} onClick={() => openNew("homework")}>Ödev ekle</Action></div>{tasks.map(h => <div className="dd-row" key={h.id}><div><strong>{h.title}</strong><small>Teslim {friendlyDate(h.due)} · {taskStates[h.status]}</small></div><RowTools type="homework" row={h} open={open} remove={onRemove}/></div>)}{!tasks.length && <Empty>Ödev kaydı yok.</Empty>}</div>}
    {tab === "payments" && <div className="dd-block"><div className="dd-toolbar"><h3>Ödeme geçmişi</h3><Action icon={Plus} onClick={() => openNew("payment")}>Tahsilat ekle</Action></div>{paymentRows.map(p => <div className="dd-row" key={p.id}><div><strong>{money(p.amount)}</strong><small>{friendlyDate(p.date)} · {p.method === "eft" ? "Havale/EFT" : "Nakit"}{p.credits ? " · " + p.credits + " ders" : ""}</small>{p.note && <p className="dd-copy">{p.note}</p>}</div><RowTools type="payment" row={p} open={open} remove={onRemove}/></div>)}{!paymentRows.length && <Empty>Tahsilat kaydı yok.</Empty>}</div>}
    {error && <p className="dd-error" role="alert">{error}</p>}
  </div>;
}

function initialForm(editor, data) {
  const item = editor.item || {};
  const today = editor.date || localDate();
  const studentId = item.studentId || editor.studentId || (data.students.find(s => s.active ?? 1) || data.students[0])?.id || "";
  const student = data.students.find(s => same(s.id, studentId));
  const date = item.date || today;
  const day = new Date(date + "T12:00:00").getDay();
  switch (editor.type) {
    case "student":
      return { date,subject:"",start:"17:00",end:"18:00",weeks:4,days:[day],interval:1, name:"", level:"", school:"", parent:"", phone:"", model:"single", rate:"", packageSize:8, notes:"", ...item, active:item.active ?? 1, nextPayment:item.nextPayment ?? "" };
    case "lesson":
    case "reschedule":
      return { subject:"", date, start:editor.start || "17:00", end:editor.end || "18:00", studentId, status:"planned", ...item, weeks:1, days:[day] };
    case "payment":
      return { studentId, date, dueFor:editor.dueFor, amount: editor.amount ?? (student?.model === "package" ? student.rate : ""), method:"cash", credits: student?.model === "package" ? student.packageSize : 0, note:"", ...item };
    case "complete": {
      const chronological = l => l.date + " " + l.start;
      const own = data.lessons.filter(l => same(l.studentId, studentId) && !same(l.id,item.id) && l.status !== "cancelled");
      const next = own.filter(l => chronological(l) > chronological(item)).sort((a,b) => chronological(a).localeCompare(chronological(b)))[0];
      const previousLessons = new Set(own.filter(l => chronological(l) < chronological(item)).map(l => l.id));
      const previous = data.homework.filter(h => same(h.studentId,studentId) && previousLessons.has(h.lessonId) && h.status === "pending").sort((a,b) => {
        const source = id => chronological(own.find(l => l.id === id));
        return source(b.lessonId).localeCompare(source(a.lessonId)) || b.id-a.id;
      })[0];
      return { topic:item.topic || "", rating:item.rating || 3, note:item.note || "", title:"", due:next?.date || "", previousId:previous?.id || "", previousStatus:"done" };
    }
    case "homework":
      return { studentId, lessonId:"", title:"", due:today, status:"pending", ...item };
    default: return {};
  }
}

function EntryForm({ editor, data, save, close }) {
  const { type, item } = editor;
  const [form, setForm] = useState(() => initialForm(editor,data));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(f => ({...f,[key]:value}));
  const control = key => ({ value:form[key] ?? "", onChange:e => set(key,e.target.value) });
  const input = (key, label, attributes = {}) => <Field label={label} wide={attributes.wide}><input {...control(key)} {...Object.fromEntries(Object.entries(attributes).filter(([k]) => k !== "wide"))}/></Field>;
  const isNew = !item?.id;
  const completingNew = type === "complete" && item.status !== "done";
  const forStudent = data.students.find(s => same(s.id,form.studentId || item?.studentId));
  const previous = data.homework.find(h => same(h.id,form.previousId));
  const lessonRows = data.lessons.filter(l => same(l.studentId,form.studentId)).sort(latest);
  // Pasif öğrenciye yalnızca tahsilat eklenir. Düzenlenen kaydın öğrencisi pasif olsa da listede kalır.
  const choices = data.students.filter(s => (s.active ?? 1) || type === "payment" || same(s.id,item?.studentId ?? editor.studentId));
  const waiting = type === "student" && !isNew ? data.lessons.filter(l => same(l.studentId,item.id) && l.status !== "done") : [];
  const upcoming = waiting.filter(l => l.status !== "cancelled" && l.date >= localDate());
  const newTariff = ["model","rate","packageSize"].some(k => !same(form[k],item?.[k]));
  const hasFiles = type === "homework" && !isNew && data.learning.some(r => same(r.task,item.id));
  const changeStudent = e => {
    const studentId = Number(e.target.value);
    const chosen = data.students.find(s => same(s.id,studentId));
    setForm(f => ({ ...f, studentId, ...(type === "homework" ? {lessonId:""} : type === "lesson" ? {fee:item?.fee} : {}),
      ...(type === "payment" && isNew ? { credits:chosen?.model === "package" ? chosen.packageSize : 0, amount:chosen?.model === "package" ? chosen.rate : "" } : {}) }));
  };
  const people = <Field wide label="Öğrenci"><select value={form.studentId ?? ""} required disabled={!!editor.dueFor || hasFiles || (type === "lesson" && item?.status === "done")} onChange={changeStudent}>
    <option value="" disabled>Öğrenci seç</option>{choices.map(s => <option key={s.id} value={s.id}>{s.name}{(s.active ?? 1) ? "" : " (pasif)"}</option>)}</select></Field>;
  const submit = async e => {
    e.preventDefault();
    if (busy) return;
    setError("");setBusy(true);
    try {
      if (type === "student") {
        if (!form.name.trim()) throw Error("Öğrencinin adını ve soyadını gir.");
        const {date,subject,start,end,weeks,days,interval}=form;
        const schedule=form.repeat&&isNew?{date,subject,start,end,weeks,days,interval}:undefined;
        await save(type,{...form,schedule,name:form.name.trim(),rate:Number(form.rate),packageSize:Number(form.packageSize),active:Number(form.active)},item?.id);
      } else if (type === "lesson" || type === "reschedule") {
        if (form.end <= form.start) throw Error("Bitiş saati başlangıçtan sonra olmalı.");
        if (!form.subject.trim()) throw Error("Ders adını gir.");
        if (Number(form.weeks) > 1 && !form.days.length) throw Error("Tekrar için en az bir gün seç.");
        await save("lesson",{...form,fee:isNew || same(form.fee,item.fee) ? undefined : form.fee,subject:form.subject.trim(),studentId:Number(form.studentId),weeks:Number(form.weeks),
          status:type === "reschedule" ? "postponed" : form.status},item?.id);
      } else if (type === "payment") {
        await save(type,{...form,studentId:Number(form.studentId),credits:Number(form.credits || 0),amount:Number(form.amount)},item?.id);
      } else if (type === "complete") {
        if (!form.topic.trim()) throw Error("İşlenen konuyu veya kazanımı gir.");
        const summary = {topic:form.topic.trim(),rating:Number(form.rating),note:form.note.trim()};
        if (completingNew) {
          await save("complete",{...form,...summary,title:form.title.trim(),due:form.title.trim() ? form.due : "",
            previousId:form.previousId && form.previousStatus !== "pending" ? Number(form.previousId) : null},item.id);
        } else {
          await save("lesson",summary,item.id);
        }
      } else if (type === "homework") {
        if (!form.title.trim()) throw Error("Ödev açıklamasını gir.");
        await save(type,{...form,title:form.title.trim(),studentId:Number(form.studentId),lessonId:form.lessonId ? Number(form.lessonId) : null},item?.id);
      }
      close();
    } catch (err) { setError(err.message || "Kayıt tamamlanamadı."); }
    finally { setBusy(false); }
  };
  return <form className="dd-form" onSubmit={submit}><div className="dd-grid">
    {type === "student" && <>
      {input("name","Ad soyad",{required:true,autoFocus:true,wide:true,maxLength:160})}
      {input("level","Sınıf / seviye",{placeholder:"Örn. 12. sınıf · YKS",maxLength:120})}
      {input("school","Okul",{maxLength:200})}
      {input("parent","Veli adı",{maxLength:160})}
      {input("phone","İletişim telefonu",{type:"tel",maxLength:40})}
      <Field label="Ücretlendirme"><select {...control("model")}><option value="single">Ders başı</option><option value="package">Peşin paket</option></select></Field>
      {input("rate",form.model === "package" ? "Paket ücreti (₺)" : "Ders başı ücret (₺)",{type:"number",min:0,step:"0.01",required:true})}
      {form.model === "package" && input("packageSize","Paket ders sayısı",{type:"number",min:1,step:1,required:true})}
      {newTariff && waiting.length > 0 && <small className="dd-span dd-small">Tamamlanmamış {waiting.length} ders yeni ücrete geçer. Tamamlanan dersler değişmez.</small>}
      <Field label="Öğrenci durumu"><select {...control("active")}><option value="1">Aktif</option><option value="0">Pasif</option></select></Field>
      {same(form.active,0) && !!item?.active && upcoming.length > 0 && <small className="dd-span dd-small">Kaydedince bugünden itibaren planlı {upcoming.length} ders iptal edilir ve saatleri boşalır.</small>}
      {input("nextPayment","Sonraki ödeme tarihi",{type:"date",max:"9999-12-31"})}
      {isNew&&<>
        <label className="dd-span routine-toggle"><input type="checkbox" checked={!!form.repeat} onChange={e=>set("repeat",e.target.checked)}/> Ders programına da ekle</label>
        {form.repeat&&<>
          {input("subject","Ders adı",{required:true,placeholder:"Matematik"})}
          {input("date","Başlangıç tarihi",{type:"date",required:true,max:"9999-12-31"})}
          {input("start","Başlangıç saati",{type:"time",required:true})}
          {input("end","Bitiş saati",{type:"time",required:true})}
          <Field label="Ne sıklıkla?"><select {...control("interval")}><option value="1">Her hafta</option><option value="2">2 haftada bir</option><option value="3">3 haftada bir</option><option value="4">4 haftada bir</option></select></Field>
          <Field label="Program süresi"><select {...control("weeks")}>{[4,8,12].map(w=><option key={w} value={w}>{w} hafta</option>)}</select></Field>
          {Number(form.weeks)>1 && <div className="dd-field dd-span"><span>Haftanın günleri</span><div className="dd-days">{[1,2,3,4,5,6,0].map(d=><button type="button" key={d} className={"dd-day"+(form.days.includes(d)?" active":"")} aria-pressed={form.days.includes(d)} onClick={()=>set("days",form.days.includes(d)?form.days.filter(v=>v!==d):[...form.days,d])}>{dayLabels[d]}</button>)}</div></div>}
          <small className="dd-span">Seçilen günlerde, başlangıç tarihinden itibaren · {form.days.length*Math.ceil(form.weeks/form.interval)} ders · 1 saat önce hatırlatma</small>
        </>}
      </>}
      <Field wide label="Özel notlar"><textarea {...control("notes")} maxLength={3000}/></Field>
    </>}
    {(type === "lesson" || type === "reschedule") && <>
      {type === "lesson" ? people : <div className="dd-block dd-span"><b>{forStudent?.name}</b><span className="dd-small">{form.subject} · {friendlyDate(item.date)} · {item.start}</span></div>}
      {type === "lesson" && input("subject","Ders adı",{required:true,wide:true,maxLength:160,placeholder:"Örn. Matematik"})}
      <Field label={type === "reschedule" ? "Yeni tarih" : "Ders tarihi"} wide><input type="date" required value={form.date} onChange={e => {const date=e.target.value;setForm(f=>({...f,date,...(date && Number(f.weeks)===1 ? {days:[new Date(date+"T12:00:00").getDay()]} : {})}));}}/></Field>
      {input("start","Başlangıç",{type:"time",required:true})}{input("end","Bitiş",{type:"time",required:true})}
      {type === "lesson" && isNew && <><Field wide label="Tekrar süresi"><select {...control("weeks")}><option value="1">Tek ders</option>{[4,8,12].map(w=><option value={w} key={w}>{w} hafta boyunca</option>)}</select></Field>
        {Number(form.weeks)>1 && <div className="dd-field dd-span"><span>Haftanın günleri</span><div className="dd-days">{[1,2,3,4,5,6,0].map(d=><button type="button" key={d} className={"dd-day"+(form.days.includes(d)?" active":"")} aria-pressed={form.days.includes(d)} onClick={()=>set("days",form.days.includes(d)?form.days.filter(v=>v!==d):[...form.days,d])}>{dayLabels[d]}</button>)}</div></div>}</>}
      {type === "lesson" && !isNew && same(form.studentId,item.studentId) && input("fee",item.model === "package" ? "Paketten düşen dersin değeri (₺)" : "Ders ücreti (₺)",{type:"number",min:0,step:"0.01",required:true,wide:true})}
      {type === "lesson" && !isNew && item.status !== "done" && <Field label="Ders durumu" wide><select {...control("status")}>{["planned","postponed","cancelled"].map(s=><option key={s} value={s}>{lessonStates[s]}</option>)}</select></Field>}
    </>}
    {type === "payment" && <>{editor.dueFor&&<p className="dd-span">{friendlyDate(editor.dueFor)} vadeli ödemeyi kaydet</p>}{people}{input("date","Ödeme tarihi",{type:"date",required:true})}
      {input("amount","Tahsil edilen tutar (₺)",{type:"number",min:"0.01",step:"0.01",required:true})}
      <Field label="Ödeme yöntemi"><select {...control("method")}><option value="cash">Nakit</option><option value="eft">Havale / EFT</option></select></Field>
      {input("credits","Satın alınan ders hakkı",{type:"number",min:0,step:1,required:true})}
      <Field wide label="Ödeme açıklaması"><textarea {...control("note")} maxLength={1000}/></Field></>}
    {type === "complete" && <><div className="dd-block dd-span"><b>{forStudent?.name} · {item.subject}</b><span className="dd-small">{friendlyDate(item.date)} · {item.start}–{item.end}</span></div>
      {input("topic","İşlenen konu / kazanım",{wide:true,required:true,maxLength:500,autoFocus:true})}
      <div className="dd-field dd-span"><span>Öğrenci performansı · {form.rating}/5</span><div className="dd-stars">{[1,2,3,4,5].map(n=><button type="button" key={n} onClick={()=>set("rating",n)} aria-pressed={form.rating===n} aria-label={n+" yıldız"}><Star size={24} fill={n<=form.rating?"currentColor":"none"}/></button>)}</div></div>
      <Field wide label="Öğretmen değerlendirmesi"><textarea {...control("note")} maxLength={3000}/></Field>
      {completingNew && <>{previous && <Field wide label={"Önceki ödev · " + previous.title}><select {...control("previousStatus")}>{["done","partial","missing","pending"].map(k=><option key={k} value={k}>{taskStates[k]}</option>)}</select></Field>}
        <Field wide label="Verilen yeni ödev"><textarea {...control("title")} maxLength={1000}/></Field>
        {form.title.trim() && input("due","Ödev teslim tarihi",{wide:true,type:"date",required:true,min:item.date})}</>}
    </>}
    {type === "homework" && <>{people}<Field wide label="İlgili ders"><select {...control("lessonId")}><option value="">Bağımsız ödev</option>{lessonRows.map(l=><option key={l.id} value={l.id}>{friendlyDate(l.date)} {l.start} · {l.subject}</option>)}</select></Field>
      <Field wide label="Ödev açıklaması"><textarea {...control("title")} required maxLength={1000}/></Field>
      {input("due","Teslim tarihi",{type:"date",required:true})}<Field label="Ödev durumu"><select {...control("status")}>{Object.entries(taskStates).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></Field></>}
    </div>
    {error && <p className="dd-error" role="alert">{error}</p>}
    <div className="dd-actions"><Action onClick={close} disabled={busy}>Vazgeç</Action><button type="submit" className="dd-btn primary" disabled={busy}><Check size={16}/>{busy?"Kaydediliyor…":completingNew?"Dersi tamamla":"Kaydet"}</button></div>
  </form>;
}

const dialogMeta = {
  student:["Öğrenci ekle","Öğrenciyi düzenle",GraduationCap], lesson:["Ders planla","Dersi düzenle",CalendarDays],
  payment:["Tahsilat ekle","Tahsilatı düzenle",Banknote], homework:["Ödev ekle","Ödevi düzenle",ClipboardList],
  complete:["Ders sonu değerlendirmesi","Ders sonu değerlendirmesi",NotebookPen], reschedule:["Dersi ertele","Dersi ertele",Clock3],
  detail:["Öğrenci profili","Öğrenci profili",BookOpen]
};

export function Editors({ editor, data, close, save, open, remove, keepTab }) {
  if (!editor || !dialogMeta[editor.type]) return null;
  const {type,item}=editor;
  const [createTitle,editTitle,icon]=dialogMeta[type];
  const student = type === "detail" && data.students.find(s=>same(s.id,item?.id || editor.studentId));
  const key=type+"-"+(item?.id || editor.studentId || "new");
  return <Modal key={key} title={item?.id?editTitle:createTitle} icon={icon} close={close} wide={type==="detail"}>
    {type === "detail" ? student ? <StudentDetail student={student} data={data} open={open} remove={remove} tab={editor.tab} setTab={keepTab}/> : <div className="dd-content"><Empty>Öğrenci kaydı bulunamadı.</Empty></div> :
      <EntryForm editor={editor} data={data} save={save} close={close}/>}
  </Modal>;
}
