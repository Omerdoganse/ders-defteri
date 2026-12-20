import React,{useEffect,useRef,useState} from 'react';
import '../android/assets/planner-core.js';
import '../android/assets/planner-ui.js';
import '../android/assets/planner.css';

export default function StudyPlanner({id,teacher=true,stage=""}){
  const host=useRef(null),[error,setError]=useState('');
  useEffect(()=>{
    let active=true;
    async function request(method='GET',body){
      const response=await fetch('/api/planner/'+id,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const result=await response.json();
      if(!response.ok)throw Error(result.error||'Çizelge açılamadı.');
      return result;
    }
    let update,busy=false;
    async function poll(){
      if(busy||document.hidden)return;
      busy=true;
      try{
        const records=await request();
        if(!active)return;
        if(update)update(records);
        else update=globalThis.mountDersPlan(host.current,records,(item,before)=>request('PUT',{item,before}),teacher,stage);
        setError('');
      }catch(e){if(active)setError(e.message)}finally{busy=false}
    }
    poll();const timer=setInterval(poll,5000);
    return ()=>{active=false;clearInterval(timer);};
  },[id,teacher,stage]);
  return <>{error&&<p role="alert">{error}</p>}<div ref={host}/></>;
}
