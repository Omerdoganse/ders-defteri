import React,{useEffect,useRef,useState} from 'react';
import '../android/assets/planner-core.js';
import '../android/assets/planner-ui.js';
import '../android/assets/planner.css';

export default function StudyPlanner({id}){
  const host=useRef(null),[error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    async function request(method='GET',body){
      const response=await fetch('/api/planner/'+id,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Çizelge açılamadı.');
      return result;
    }
    request().then(records=>{if(active)globalThis.mountDersPlan(host.current,records,(item,before)=>request('PUT',{item,before}));}).catch(e=>{if(active)setError(e.message);});
    return ()=>{active=false;};
  },[id]);
  return <>{error&&<p role="alert">{error}</p>}<div ref={host}/></>;
}
