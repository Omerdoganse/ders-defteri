import {networkInterfaces} from 'node:os';
import {createServer} from 'node:https';
import {X509Certificate} from 'node:crypto';
import {generate} from 'selfsigned';

export function addresses(){
  return Object.values(networkInterfaces()).flat().filter(i=>!i.internal&&i.family==='IPv4'&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)).map(i=>i.address);
}
export async function share(app,address,db){
  const stored=db?.prepare("SELECT value FROM Meta WHERE key=?").get('tls-'+address);
  let saved=stored&&JSON.parse(stored.value);
  if(saved&&Date.parse(new X509Certificate(saved.cert).validTo)<Date.now()+30*86400000)saved=null; // Süresi bitmek üzere olan sertifika yenilenir.
  const {private:key,cert}=saved||await generate([{name:'commonName',value:'Ders Defteri'}],{
    notAfterDate:new Date(Date.now()+365*3*86400000),keySize:2048,algorithm:'sha256',extensions:[{name:'subjectAltName',altNames:[{type:7,ip:address}]}]
  });
  if(!saved)db?.prepare("INSERT OR REPLACE INTO Meta VALUES(?,?)").run('tls-'+address,JSON.stringify({private:key,cert}));
  const pin=new X509Certificate(cert).fingerprint256.replaceAll(':','').slice(0,32);
  const server=createServer({key,cert,minVersion:'TLSv1.2'},app);
  await new Promise((ok,fail)=>server.once('error',fail).listen(3443,address,ok));
  return {code:address+'-'+pin,stop(){server.close();server.closeAllConnections()}};
}

