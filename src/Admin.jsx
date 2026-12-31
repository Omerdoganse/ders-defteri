import {Access} from './Access';
import {Grid} from './Grid';
import React,{useEffect,useState} from 'react';
import {ShieldCheck,LogOut} from 'lucide-react';

async function api(path,method='GET',body){
  const res=await fetch('/api/admin/'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const result=await res.json();
  if(!res.ok)throw Object.assign(new Error(result.error||'İşlem tamamlanamadı.'),{status:res.status});
  return result;
}

// Kurgu senaryolar. Gerçek kişi ya da görüşme değildir.
const sampleVoices=[
  ['M.K.','Matematik öğretmeni','Öğrencinin en çok yanlış yaptığı konuları görmek isterdim.'],
  ['S.T.','İngilizce öğretmeni','Ödev olarak ses kaydı alabilmek isterdim.'],
  ['B.A.','Fizik öğretmeni','Deneme netlerini grafikle izlemek isterdim.'],
  ['E.Y.','İlkokul öğretmeni','Veliye kısa bir gelişim özeti göndermek isterdim.'],
  ['N.C.','Müzik öğretmeni','Ertelenen dersi kolayca başka saate taşımak isterdim.'],
  ['R.U.','LGS koçu','Günlük çalışmayı ve okunan sayfayı takip etmek isterdim.']
];

export function Admin({data,refresh,request}){
  const [session,setSession]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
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
  async function toggle(s){
    const today=new Date().toLocaleDateString('sv-SE');
    const upcoming=data.lessons.filter(l=>l.studentId===s.id&&['planned','postponed'].includes(l.status)&&l.date>=today).length;
    if(s.active&&!confirm(s.name+' pasife alınsın mı? Öğrenci ve veli erişimi kapanır.'+(upcoming?' Bugünden itibaren planlı '+upcoming+' ders iptal edilir.':'')))return;
    await act(async()=>{await api('students/'+s.id,'PUT',{active:s.active?0:1});await refresh();setNotice(s.name+' için durum güncellendi.')});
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
      <div className="card admin-block"><h2>Öğrenci durumları</h2>
      <Grid rows={data.students} search empty="Öğrenci bulunmuyor." columns={[
        {dataField:'name',caption:'Öğrenci'},
        {dataField:'active',caption:'Durum',dataType:'string',customizeText:({value})=>value?'Aktif':'Pasif',allowSearch:false,hidingPriority:0},
        {name:'action',caption:'İşlem',hidingPriority:1,cellRender:({data:s})=><button disabled={busy} className="btn" onClick={()=>toggle(s)}>{s.active?'Pasife al':'Aktife al'}</button>}
      ]}/></div>
      <details className="card admin-block"><summary>Öğretmen parolasını değiştir</summary><form className="admin-login" onSubmit={credentials}>{password('current','Mevcut parola',true)}{password('password','Yeni parola')}{password('repeat','Yeni parolayı tekrar gir')}<button disabled={busy} className="btn primary">Parolayı güncelle</button></form></details>
      <section className="card admin-block"><h2>Öğretmenler ne isterdi? (kurgu)</h2>
      <p>Kişiler, baş harfler ve istekler kurgudur. Gerçek görüşme değildir.</p>
      <ul className="sample-voices">{sampleVoices.map(([who,job,wish])=><li key={who}><b>{who} · {job}</b><span>{wish}</span></li>)}</ul></section>
    </>}</section>;
}
