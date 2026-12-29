import {Alerts} from './Updates';
import React,{lazy,Suspense,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {NotebookTabs,LayoutDashboard,CalendarDays,UsersRound,Wallet,Files,Sun,Moon} from 'lucide-react';
import {ShieldCheck} from 'lucide-react';
import './style.css';
import {Bell,GraduationCap} from 'lucide-react';
import {Login} from './Access';
import './mobile';
import './glass.css';

// Her ekranın kodu ilk açıldığında indirilir. Aynı modüldeki ekranlar kodu paylaşır.
const screen=(load,name)=>lazy(async()=>({default:(await load())[name]}));
const Owner=lazy(()=>import('./Owner'));
const Dashboard=screen(()=>import('./Overview'),'Dashboard');
const Calendar=lazy(()=>import('./Calendar'));
const Students=screen(()=>import('./Editors'),'Students');
const Editors=screen(()=>import('./Editors'),'Editors');
const Finance=screen(()=>import('./Reports'),'Finance');
const Reports=screen(()=>import('./Reports'),'Reports');
const Admin=screen(()=>import('./Admin'),'Admin');
const Coaching=screen(()=>import('./Studio'),'Coaching');
const Hub=screen(()=>import('./Studio'),'Hub');
const FamilyView=screen(()=>import('./Studio'),'FamilyView');
const loading=<p role="status">Yükleniyor…</p>;

class ScreenBoundary extends React.Component {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(this.state.failed)return <section className="card" role="alert">
      <p>Ekran yüklenemedi. Bağlantıyı kontrol edip sayfayı yenileyin.</p>
      <button className="btn" onClick={()=>location.reload()}>Yenile</button>
    </section>;
    return <Suspense fallback={loading}>{this.props.children}</Suspense>;
  }
}

const sections=[
  ['dashboard','Genel Bakış',LayoutDashboard,Dashboard],
  ['calendar','Ders Programı',CalendarDays,Calendar],
  ['students','Öğrencilerim',UsersRound,Students],
  ['finance','Ödemeler & Finans',Wallet,Finance],
  ['coaching','Öğrenci koçluğu',GraduationCap,Coaching],
  ['hub','Bildirim merkezi',Bell,Hub],
  ['reports','Raporlar & Yedekleme',Files,Reports],
  ['admin','Yönetim Paneli',ShieldCheck,Admin]
];
const paths={student:'students',lesson:'lessons',payment:'payments',homework:'homework'};
async function request(path,method='GET',body) {
  const response=await fetch('/api/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'İşlem tamamlanamadı.');
  return result;
}
function App(){
  const [session,setSession]=useState(null),[error,setError]=useState('');
  useEffect(()=>{
    const code=window.DersLink?.invitation?.();
    const first=code?request('admin/login','POST',{role:code.startsWith('P')?'parent':'student',code}):request('admin/session');
    first.then(setSession).catch(e=>setError(e.message));
  },[]);
  if(error)return <main className="entry"><section>{error}<button onClick={()=>location.reload()}>Tekrar dene</button>{window.DersLink&&<button onClick={()=>window.DersLink.close()}>Telefondaki deftere dön</button>}</section></main>;
  if(!session)return <p>Bağlanıyor…</p>;
  if(!session.authenticated)return <Login {...{session,request}} onLogin={setSession}/>;
  if(session.role==='owner')return <Owner {...{session,request,setSession}}/>;
  return <Workspace role={session.role} email={session.email}/>;
}
function Workspace({role,email}){
  const logout=async()=>{try{await request('admin/logout','POST',{});location.hash='';location.reload()}catch(e){setFailure(e.message)}};
  const [data,setData]=useState(null),[failure,setFailure]=useState(''),[stack,setStack]=useState([]);
  const [section,setSection]=useState(location.hash.slice(1)||'dashboard');
  const [dark,setDark]=useState(()=>localStorage.getItem('ders-tema')==='dark');
  const refresh=async()=>{
    const next=await request('data');
    setData(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);setFailure('');
  };
  useEffect(()=>{
    let pending=false;
    const timer=setInterval(async()=>{
      if(pending||document.hidden&&window.DersLink)return;
      pending=true;
      try{await refresh()}catch{setFailure('Bağlantı kesildi. Yeniden deneniyor…')}finally{pending=false}
    },5000);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{refresh().catch(e=>setFailure(e.message));const change=()=>{setStack([]);setSection(location.hash.slice(1)||'dashboard');};
    window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);},[]);
  useEffect(()=>{
    const classes=document.documentElement.classList;
    classes.toggle('dark',dark);
    classes.toggle('dx-theme-mode-dark',dark);
    window.dispatchEvent(new Event('ders-tema'));
    localStorage.setItem('ders-tema',dark?'dark':'light');
  },[dark]);
  useEffect(()=>{
    if(role!=='student')return;
    const pulse=()=>request('presence','POST',{active:!document.hidden&&document.hasFocus()}).catch(()=>{});
    pulse();const timer=setInterval(pulse,8000);
    window.addEventListener('focus',pulse);window.addEventListener('blur',pulse);
    document.addEventListener('visibilitychange',pulse);
    return ()=>{clearInterval(timer);window.removeEventListener('focus',pulse);window.removeEventListener('blur',pulse);document.removeEventListener('visibilitychange',pulse)};
  },[role]);
  const open=e=>setStack(s=>[...s,e]);
  const close=()=>setStack(s=>s.slice(0,-1));
  // Açık pencerenin sekmesi yığında durur; düzenlemeden dönünce aynı sekme açılır.
  const keepTab=tab=>setStack(s=>s.map((e,i)=>i===s.length-1?{...e,tab}:e));
  const go=s=>{location.hash=s;};
  async function save(type,body,id){
    if(type==='complete') await request('lessons/'+id+'/complete','POST',body);
    else await request(paths[type]+(id?'/'+id:''),id?'PUT':'POST',body);
    await refresh();
  }
  function question(type,id){
    if(type==='student')return 'Öğrenci ve öğrencinin tüm ders, ödeme, ödev, dosya ve mesaj kayıtları silinsin mi?';
    const tasks=type==='homework'?[id]:type==='lesson'?data.homework.filter(h=>h.lessonId===id).map(h=>h.id):[];
    const files=data.learning.filter(r=>r.hasFile&&tasks.includes(r.task)).length;
    const text=type==='lesson'&&tasks.length?'Ders ve bu derse bağlı '+tasks.length+' ödev silinsin mi?':type==='homework'?'Ödev silinsin mi?':type==='lesson'?'Ders silinsin mi?':'Bu kayıt silinsin mi?';
    return text+(files?' Ödeve eklenen '+files+' dosya da kalıcı olarak silinir.':'');
  }
  async function remove(type,id){
    if(!window.confirm(question(type,id)))return;
    try{await request(paths[type]+'/'+id,'DELETE');await refresh();
      if(type==='student')setStack([]);
    }catch(e){setFailure(e.message);}
  }
  if(role==='student'||role==='parent')return data?<FamilyView parent={role==='parent'} {...{data,logout,failure,request,refresh}}/>:<p>{failure||'Yükleniyor…'}</p>;
  const visible=window.DersLink?sections.slice(0,6):sections;
  const [current,,,Page]=visible.find(s=>s[0]===section)||sections[0];
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="brand-icon"><NotebookTabs size={23}/></span>Ders Defteri</div>
      <nav aria-label="Ana menü">{visible.map(([key,label,Icon])=><a key={key} className={'nav-link '+(key===current?'active':'')} href={'#'+key} aria-current={key===current?'page':undefined}><Icon size={19}/><span>{label}</span></a>)}</nav>
      </aside><footer className="session-tools"><small className="teacher-email">{email}</small><button className="btn" onClick={logout}>Çıkış</button><button className="btn" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?'Aydınlık mod':'Karanlık mod'}</button></footer>
    <main className="workspace">{failure&&<div role="alert" className="card">{failure} <button onClick={()=>refresh().catch(e=>setFailure(e.message))}>Tekrar dene</button></div>}
    {data&&<Alerts {...{data,request,refresh}}/>}
    {data?<div className="page-motion" key={current}><ScreenBoundary><Page {...{data,open,save,remove,go,refresh,request}}/></ScreenBoundary></div>:!failure&&<p>Kayıtlar yükleniyor…</p>}</main>
    {data&&stack.length>0&&<ScreenBoundary><Editors {...{data,open,save,remove,close,keepTab}} editor={stack.at(-1)}/></ScreenBoundary>}</div>;
}
createRoot(document.getElementById('root')).render(<ScreenBoundary><App/></ScreenBoundary>);

