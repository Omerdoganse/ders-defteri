import React,{useEffect,useState} from 'react';
import {GraduationCap,Presentation,NotebookTabs,LogOut,ShieldCheck,Wifi} from 'lucide-react';


function QuickLogin({request,onLogin,onPassword}){
  const [students,setStudents]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  async function enter(role,id){
    setBusy(true);setError('');
    try{const result=await request('admin/quick','POST',{role,id});if(result.students)setStudents(result.students);else onLogin(result)}
    catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <main className="entry"><section>
    <div className="entry-brand"><NotebookTabs/> Ders Defteri</div>
    <h1>{students?'Hangi öğrenci?':'Kim olarak gireceksin?'}</h1>
    <div className="quick-login">{students?students.map(s=><button key={s.id} disabled={busy} onClick={()=>enter('student',s.id)}>{s.name}</button>)
      :[['teacher',Presentation,'Öğretmen'],['student',GraduationCap,'Öğrenci'],['owner',ShieldCheck,'Sahip']].map(([role,Icon,title])=><button key={role} disabled={busy} onClick={()=>enter(role)}><Icon size={22}/>{title}</button>)}</div>
    {error&&<span role="alert">{error}</span>}
    <button className="switch-account" onClick={students?()=>setStudents(null):onPassword}>{students?'Geri dön':'Parola veya kodla giriş'}</button>
  </section></main>;
}

export function Login(props){
  const [quick,setQuick]=useState(!!props.session.quick&&!window.DersLink);
  return quick?<QuickLogin {...props} onPassword={()=>setQuick(false)}/>:<PasswordLogin {...props} onQuick={props.session.quick&&!window.DersLink?()=>setQuick(true):null}/>;
}

function PasswordLogin({request,session,onLogin,onQuick}){
  const [student,setStudent]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [register,setRegister]=useState(!session.configured);
  async function submit(e){
    e.preventDefault();setBusy(true);setError('');
    const values=Object.fromEntries(new FormData(e.currentTarget));
    try{
      const result=await request('admin/'+(!student&&register?'setup':'login'),'POST',{role:student==='parent'?'parent':student?'student':'teacher',...values});if(result.pending){setRegister(false);setError('Kayıt alındı. Sahip onayından sonra giriş yapabilirsin.')}else onLogin(result);
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  return <main className="entry"><section>
    <div className="entry-brand"><NotebookTabs/> Ders Defteri</div>
    <h1>{student==='parent'?'Veli girişi':student?'Öğrenci girişi':register?'Öğretmen kaydı':'Öğretmen girişi'}</h1>
    <div className="role-choice">{[[false,Presentation,'Öğretmen'],[true,GraduationCap,'Öğrenci'],['parent',NotebookTabs,'Veli']].map(([isStudent,Icon,title])=><button key={title} aria-pressed={student===isStudent} disabled={busy} onClick={()=>{setStudent(isStudent);setError('')}}><Icon size={20}/>{title}</button>)}</div>
    <p>{student==='parent'?'Çocuğunun öğretmeninden aldığın veli kodunu gir.':student?'Öğretmeninin verdiği kodu gir. Çıkış yapana kadar bu cihaz seni hatırlar.':register?'Kendi ders defterini oluştur.':session.legacy&&!window.DersLink?'Eski defterin için e-postanı ve mevcut yönetici parolanı gir. İlk girişte e-postan kaydedilir.':'Ders defterine devam et.'}</p>
    <form onSubmit={submit} key={String(student)+String(register)}>
      {student?<label>Davet kodu<input name="code" required autoComplete="off" autoCapitalize="characters" maxLength={40} placeholder="Öğretmeninden aldığın kod"/></label>:<>
        <label>E-posta<input name="email" required type="email" autoComplete="username" placeholder="ad@ornek.com"/></label>
        <label>Parola<input required type="password" name="password" minLength={8} maxLength={256} placeholder="En az 8 karakter" autoComplete={register?'new-password':'current-password'}/></label>
      </>}
      {error&&<span role="alert">{error}</span>}
      <button disabled={busy}>{student?'Kodla giriş yap':register?'Kaydol':'Giriş yap'}</button>
    </form>
    {!student&&!window.DersLink&&session.configured&&<button className="switch-account" onClick={()=>{setRegister(!register);setError('')}}>{register?'Zaten kayıtlıyım · Giriş yap':'Yeni öğretmen kaydı'}</button>}
    {onQuick&&<button className="switch-account" onClick={onQuick}>Şifresiz girişe dön</button>}
    {window.DersLink&&<button onClick={()=>window.DersLink.close()}>Telefondaki deftere dön</button>}
  </section></main>;
}

export function Invite({data,request}){
  const [info,setInfo]=useState({invites:[]}),[sid,setSid]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function run(method){
    setBusy(true);setMessage('');
    try{
      if(method)await request('admin/invites/'+sid,method,{});
      setInfo(await request('admin/invites'));
      if(method)setMessage(method==='DELETE'?'Erişim kaldırıldı.':'Kod hazır. Yalnızca ilgili öğrenciyle paylaş.');
    }catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  useEffect(()=>{run()},[data]);
  const invite=info.invites.find(a=>String(a.studentId)===sid);
  const family=info.family?.find(f=>String(f.studentId)===sid);
  async function familyCode(method){
    if(family&&!confirm('Mevcut veli kodu ve oturumları iptal edilsin mi?'))return;
    try{await request('family/'+sid,method,{});await run()}catch(e){setMessage(e.message)}
  }
  async function copy(value){
    try{await navigator.clipboard.writeText(value);setMessage('Kopyalandı.')}catch{setMessage('Kodu seçip kopyalayabilirsin.')}
  }
  return <details className="card invite" onToggle={e=>{if(e.currentTarget.open)run()}}>
    <summary>Öğrenci davet et</summary><small>Öğrenci ve veli için ayrı kod oluştur.</small>
    <div className="invite-body">
      <label>Öğrencilerim<select value={sid} onChange={e=>{setSid(e.target.value);setMessage('')}}>
        <option value="">Öğrenci seç</option>
        {data.students.filter(s=>s.active).map(s=><option key={s.id} value={s.id}>{s.name} · {s.level}</option>)}
      </select></label>
      {!data.students.some(s=>s.active)&&<p>Önce “Öğrenci ekle” ile bir öğrenci kaydet.</p>}
      {sid&&!invite&&<button className="btn primary" disabled={busy} onClick={()=>run('PUT')}>Davet kodu oluştur</button>}
      {invite&&<>
        <div className="invite-code"><small>Öğrenci kodu · {invite.devices} kayıtlı oturum</small><strong>{invite.code}</strong></div>
        <div className="invite-buttons">
          <button className="btn primary" onClick={()=>copy(invite.code)}>Kodu kopyala</button>
          {info.connection&&<button className="btn" onClick={()=>copy(info.connection+'/'+invite.code)}>Android davetini kopyala</button>}
          <button className="btn" disabled={busy} onClick={()=>{if(confirm('Eski kod ve tüm açık öğrenci oturumları iptal edilsin mi?'))run('PUT')}}>Kodu yenile</button>
          <button className="btn" disabled={busy} onClick={()=>{if(confirm('Öğrencinin tüm cihazlardaki erişimi kaldırılsın mı?'))run('DELETE')}}>Erişimi kaldır</button>
        </div>
        <p>{info.connection?'Telefonda tek adımda giriş için Android davetini paylaş.':'Telefona davet göndermek için bilgisayarda Yönetim Paneli → Android bağlantısını aç.'}</p>
      </>}
      {sid&&<div className="invite-code"><b>Veli daveti · Salt okunur</b>
        {family&&<strong>{family.code}</strong>}
        <div className="invite-buttons">
          <button className="btn" onClick={()=>familyCode('PUT')}>{family?'Veli kodunu yenile':'Veli kodu oluştur'}</button>
          {family&&<><button className="btn" onClick={()=>copy(family.code)}>Veli kodunu kopyala</button>
          {info.connection&&<button className="btn" onClick={()=>copy(info.connection+'/'+family.code)}>Android veli daveti</button>}
          <button className="btn" onClick={()=>familyCode('DELETE')}>Veli erişimini kaldır</button></>}
        </div></div>}
      <p role="status">{message}</p>
    </div>
  </details>;
}
export function Access({data,request}){
  const [info,setInfo]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function run(task,notice=''){
    setBusy(true);setMessage('');
    try{if(task)await task();setInfo(await request('admin/access'));setMessage(notice)}
    catch(e){setMessage(e.message)}finally{setBusy(false)}
  }
  useEffect(()=>{run()},[]);
  return <>{message&&<p role="status">{message}</p>}{info&&<div className="card admin-block"><h2><Wifi size={20}/> Android bağlantısı</h2>
    {info.code?<><p>Aynı Wi‑Fi ağında Android uygulamasında “Bilgisayara bağlan” seçeneğini aç ve bu kodu gir. Bilgisayar açıkken kayıtlar 5 saniyede bir yenilenir.</p>
    <code style={{overflowWrap:'anywhere',userSelect:'all'}}>{info.code}</code>
    <button disabled={busy} className="btn" onClick={()=>run(()=>request('admin/sync','POST',{}))}>Bağlantıyı kapat</button></>:<>
    <p>Güvendiğin yerel ağın adresini seç. Telefonlar bilgisayarın kayıtlarını kullanır. Çevrimdışı defter ayrı kalır.</p>
    {info.addresses.map(address=><button className="btn" disabled={busy} key={address} onClick={()=>run(()=>request('admin/sync','POST',{address}))}>{address} üzerinden aç</button>)}
    {!info.addresses.length&&<p>Yerel ağ bulunamadı.</p>}</>}
  </div>}</>;
}
