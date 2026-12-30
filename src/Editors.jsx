import {Message} from './Updates';
import {Invite} from './Access';
import React, { lazy, useState } from "react";
import { Check, Pencil, Plus, Search, Trash2 } from "lucide-react";

// DevExtreme formları ilk pencere açılınca yüklenir.
const Dialog = lazy(async () => ({ default:(await import("./RecordForm")).Dialog }));
const EntryForm = lazy(async () => ({ default:(await import("./RecordForm")).EntryForm }));

export function localDate(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function friendlyDate(date) {
  return date ? date.slice(0, 10).split("-").reverse().join(".") : "—";
}

const money = amount => Number(amount || 0).toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
export const same = (a, b) => String(a) === String(b);

export const editorStyles = `
.dd-dialog,.dd-students{--dd-text:#172e3d;--dd-muted:#566b76;--dd-line:#cfdfe1;--dd-fill:#f3f8f8;--dd-paper:#fff;--dd-accent:#14665c;color:var(--dd-text)}
.dark .dd-dialog,.dark .dd-students,[data-theme=dark] .dd-dialog,[data-theme=dark] .dd-students{--dd-text:#eef7f7;--dd-muted:#b4c7ce;--dd-line:#405962;--dd-fill:#203941;--dd-paper:#162c35;--dd-accent:#80dcca}
.dd-head,.dd-actions,.dd-title,.dd-row,.dd-toolbar{display:flex;align-items:center;gap:10px}
.dd-head,.dd-toolbar,.dd-row{justify-content:space-between}
.dd-head{padding:20px 24px;border-bottom:1px solid var(--dd-line);position:sticky;top:0;background:var(--dd-paper);z-index:1}
.dd-head h2,.dd-students h2,.dd-content h3{margin:0;font-weight:650}
.dd-head h2{font-size:1.28rem}.dd-icon{color:var(--dd-accent);flex:none}
.dd-content,.dd-form{padding:22px 24px}.dd-content{display:grid;gap:16px}
.dd-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.dd-span{grid-column:1/-1}.dd-field{display:grid;gap:6px;align-content:start;font-size:.88rem;font-weight:600}
.dd-search input{border:1px solid var(--dd-line);border-radius:10px;padding:9px 11px;font:inherit;background:var(--dd-paper);color:var(--dd-text);min-width:0;width:100%;box-sizing:border-box}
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
.dd-popup .dx-popup-content{padding:0}.dd-form{display:grid;gap:14px}.dd-form .dd-actions{margin-top:0}
.dd-dialog p{margin:0}.dd-empty{color:var(--dd-muted);padding:10px 0}.dd-copy{white-space:pre-line;overflow-wrap:anywhere}
@media(max-width:540px){.dd-head,.dd-content,.dd-form{padding:16px}.dd-grid{grid-template-columns:1fr}.dd-row{flex-wrap:wrap}.dd-profilegrid{grid-template-columns:1fr}}
`;

function Empty({ children }) { return <p className="dd-empty">{children}</p>; }

export const lessonStates = { planned: "Planlandı", done: "Tamamlandı", cancelled: "İptal edildi", postponed: "Ertelendi" };
export const taskStates = { pending: "Bekliyor", done: "Yapıldı", partial: "Eksik", missing: "Yapılmadı" };
const modelText = model => model === "package" ? "Peşin paket" : "Ders başı";
const identity = name => name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase("tr-TR");
export const latest = (a, b) => (b.date || b.due || "").localeCompare(a.date || a.due || "") || (b.start || "").localeCompare(a.start || "") || b.id - a.id;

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

export function initialForm(editor, data) {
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

const dialogMeta = {
  student:["Öğrenci ekle","Öğrenciyi düzenle"], lesson:["Ders planla","Dersi düzenle"],
  payment:["Tahsilat ekle","Tahsilatı düzenle"], homework:["Ödev ekle","Ödevi düzenle"],
  complete:["Ders sonu değerlendirmesi","Ders sonu değerlendirmesi"], reschedule:["Dersi ertele","Dersi ertele"],
  detail:["Öğrenci profili","Öğrenci profili"]
};

export function Editors({ editor, data, close, save, open, remove, keepTab }) {
  if (!editor || !dialogMeta[editor.type]) return null;
  const {type,item}=editor;
  const [createTitle,editTitle]=dialogMeta[type];
  const student = type === "detail" && data.students.find(s=>same(s.id,item?.id || editor.studentId));
  const key=type+"-"+(item?.id || editor.studentId || "new");
  return <Dialog key={key} title={item?.id?editTitle:createTitle} close={close} wide={type==="detail"}>
    {type === "detail" ? student ? <StudentDetail student={student} data={data} open={open} remove={remove} tab={editor.tab} setTab={keepTab}/> : <div className="dd-content"><Empty>Öğrenci kaydı bulunamadı.</Empty></div> :
      <EntryForm editor={editor} data={data} save={save} close={close}/>}
  </Dialog>;
}
