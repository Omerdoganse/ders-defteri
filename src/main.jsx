import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {NotebookTabs,LayoutDashboard,CalendarDays,UsersRound,Wallet,Files,Sun,Moon} from 'lucide-react';
import {Dashboard,Calendar} from './Overview';
import {Editors,Students} from './Editors';
import {Finance,Reports} from './Reports';
import {ShieldCheck} from 'lucide-react';
import {Admin} from './Admin';
import './style.css';

const sections=[
  ['dashboard','Genel Bakış',LayoutDashboard,Dashboard],
  ['calendar','Ders Programı',CalendarDays,Calendar],
  ['students','Öğrenciler',UsersRound,Students],
  ['finance','Ödemeler & Finans',Wallet,Finance],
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
  const [data,setData]=useState(null),[failure,setFailure]=useState(''),[stack,setStack]=useState([]);
  const [section,setSection]=useState(location.hash.slice(1)||'dashboard');
  const [dark,setDark]=useState(()=>localStorage.getItem('ders-tema')==='dark');
  const refresh=async()=>{setData(await request('data'));setFailure('');};
  useEffect(()=>{refresh().catch(e=>setFailure(e.message));const change=()=>{setStack([]);setSection(location.hash.slice(1)||'dashboard');};
    window.addEventListener('hashchange',change);return ()=>window.removeEventListener('hashchange',change);},[]);
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('ders-tema',dark?'dark':'light');},[dark]);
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
  const [current,,,Page]=sections.find(s=>s[0]===section)||sections[0];
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><span className="brand-icon"><NotebookTabs size={23}/></span>Ders Defteri</div>
      <nav aria-label="Ana menü">{sections.map(([key,label,Icon])=><a key={key} className={'nav-link '+(key===current?'active':'')} href={'#'+key} aria-current={key===current?'page':undefined}><Icon size={19}/><span>{label}</span></a>)}</nav>
      <footer><button className="btn" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?'Aydınlık mod':'Karanlık mod'}</button></footer>
    </aside><main className="workspace">{failure&&<div role="alert" className="card">{failure} <button onClick={()=>refresh().catch(e=>setFailure(e.message))}>Tekrar dene</button></div>}
    {data?<Page {...{data,open,save,remove,go,refresh}}/>:!failure&&<p>Kayıtlar yükleniyor…</p>}</main>
    {data&&<Editors {...{data,open,save,remove,close}} editor={stack.at(-1)}/>}</div>;
}
createRoot(document.getElementById('root')).render(<App/>);

