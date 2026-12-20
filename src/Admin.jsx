import {Access} from './Access';
import React,{useEffect,useState} from 'react';
import {ShieldCheck,LogOut} from 'lucide-react';

async function api(path,method='GET',body){
  const res=await fetch('/api/admin/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const result=await res.json();
  if(!res.ok)throw Object.assign(new Error(result.error||'İşlem tamamlanamadı.'),{status:res.status});
  return result;
}

export function Admin({data,refresh,request}){
  const [session,setSession]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false),[filter,setFilter]=useState('');
  const load=()=>api('session').then(setSession);
  useEffect(()=>{load().catch(e=>setError(e.message))},[]);
  async function act(fn){
    setBusy(true);setError('');setNotice('');
    try{await fn()}catch(e){setError(e.message);if(e.status===403)await load();}finally{setBusy(false)}
  }
  function credentials(event){
    event.preventDefault();
    const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
    act(async()=>{
      if(values.repeat!==undefined && values.password!==values.repeat)throw new Error('Parolalar eşleşmiyor.');
      const action=session.authenticated?'password':session.configured?'login':'setup';
      setSession(await api(action,'POST',{current:values.current,password:values.password}));
      form.reset();setNotice(action==='password'?'Parola güncellendi.':'Yönetici oturumu açıldı.');
    });
  }
  const password=(name,label,existing=false)=><label className="field">{label}<input name={name} type="password" required minLength={existing?1:8} maxLength="256" autoComplete={existing?'current-password':'new-password'}/></label>;
  return <section className="admin-view"><header className="page-head"><h1>Yönetim Paneli</h1>
    {session?.authenticated&&<button className="btn" disabled={busy} onClick={()=>act(async()=>{await api('logout','POST',{});location.reload()})}><LogOut size={16}/> Çıkış yap</button>}</header>
    {error&&<p role="alert" className="admin-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
    {!session?<button className="btn" onClick={()=>act(load)}>Oturumu kontrol et</button>:!session.authenticated?
      <form className="card admin-login" onSubmit={credentials}><ShieldCheck size={28}/><h2>{session.configured?'Yönetici girişi':'Yönetici hesabını oluştur'}</h2>
      <p>{session.configured?'Yönetim işlemleri için parolanı gir.':'Bu bilgisayarda kullanacağın yönetici parolasını belirle. Yedekten geri yükleme işlemi bu oturumu gerektirecek.'}</p>
      {password('password',session.configured?'Parola':'Yeni parola',session.configured)}
      {!session.configured&&password('repeat','Yeni parolayı tekrar gir')}
      <button className="btn primary" disabled={busy}>{session.configured?'Giriş yap':'Hesabı oluştur'}</button></form>:<>
      <Access {...{data,request}}/>
      <div className="admin-metrics">{[['Öğrenci',data.students],['Ders',data.lessons],['Tahsilat',data.payments],['Ödev',data.homework]].map(([label,items])=><div className="card" key={label}><span>{label}</span><strong>{items.length}</strong></div>)}</div>
      <div className="card admin-block"><h2>Öğrenci durumları</h2><input aria-label="Öğrenci ara" placeholder="Öğrenci ara" value={filter} onChange={e=>setFilter(e.target.value)}/>
      <div className="table-wrap"><table><thead><tr><th>Öğrenci</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>{data.students.filter(s=>s.name.toLocaleLowerCase('tr').includes(filter.toLocaleLowerCase('tr'))).map(s=><tr key={s.id}><td>{s.name}</td><td>{s.active?'Aktif':'Pasif'}</td><td><button disabled={busy} className="btn" onClick={()=>act(async()=>{
        await api('students/'+s.id,'PUT',{active:s.active?0:1});await refresh();setNotice(s.name+' için durum güncellendi.');
      })}>{s.active?'Pasife al':'Aktife al'}</button></td></tr>)}</tbody></table></div></div>
      <details className="card admin-block"><summary>Öğretmen parolasını değiştir</summary><form className="admin-login" onSubmit={credentials}>{password('current','Mevcut parola',true)}{password('password','Yeni parola')}{password('repeat','Yeni parolayı tekrar gir')}<button disabled={busy} className="btn primary">Parolayı güncelle</button></form></details>
    </>}</section>;
}
