import Owner from './Owner';
import {Alerts} from './Updates';
import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {NotebookTabs,LayoutDashboard,CalendarDays,UsersRound,Wallet,Files,Sun,Moon} from 'lucide-react';
import {Dashboard,Calendar} from './Overview';
import {Editors,Students} from './Editors';
import {Finance,Reports} from './Reports';
import {ShieldCheck} from 'lucide-react';
import {Admin} from './Admin';
import './style.css';
import {Coaching,Hub,FamilyView} from './Studio';
import {Bell,GraduationCap} from 'lucide-react';
import {Login} from './Access';
import './mobile';
import './glass.css';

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
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('ders-tema',dark?'dark':'light');},[dark]);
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
  const go=s=>{location.hash=s;};
  async function save(type,body,id){
    if(type==='complete') await request('lessons/'+id+'/complete','POST',body);
    else await request(paths[type]+(id?'/'+id:''),id?'PUT':'POST',body);
    await refresh();
  }
  async function remove(type,id){
    if(!window.confirm(type==='student'?'Öğrenci ve öğrencinin tüm ders, ödeme ve ödev kayıtları silinsin mi?':type==='lesson'?'Ders ve bu derse bağlı ödevler silinsin mi?':'Bu kayıt silinsin mi?'))return;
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
    {data?<div className="page-motion" key={current}><Page {...{data,open,save,remove,go,refresh,request}}/></div>:!failure&&<p>Kayıtlar yükleniyor…</p>}</main>
    {data&&<Editors {...{data,open,save,remove,close}} editor={stack.at(-1)}/>}</div>;
}
createRoot(document.getElementById('root')).render(<App/>);

