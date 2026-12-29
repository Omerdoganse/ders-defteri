const native=window.DersLink;
const webFetch=window.fetch.bind(window);
const pending=new Map();
let sequence=0,account;
if(native){
  window.linkReply=(id,status,data)=>{
    pending.get(id)?.(status,data);
    pending.delete(id);
  };
}else window.addEventListener('pagehide',()=>navigator.sendBeacon('/api/bye',new Blob(['{}'],{type:'application/json'})));
window.fetch=async(url,options={})=>{
  if(typeof url!=='string'||!url.startsWith('/api/'))return webFetch(url,options);
  const response=native?await new Promise((resolve,reject)=>{
    const id=++sequence;
    pending.set(id,(status,data)=>status?resolve(new Response(data,{status})):reject(Error('Bilgisayara ulaşılamadı. Ağ bağlantısını ve bağlantı kodunu kontrol et.')));
    native.send(id,url,options.method||'GET',options.body||'');
  }):await webFetch(url,{...options,headers:{...options.headers,...(account?{'X-Account':account}:{})},signal:options.signal??(url==='/api/restore'?undefined:AbortSignal.timeout(20000))});
  const user=response.headers.get('X-Account');
  if((user&&account&&account!==user)||(response.status===403&&url==='/api/data')){
    location.reload();throw Error('Oturum değişti.');
  }
  if(user)account=user;
  return response;
};

