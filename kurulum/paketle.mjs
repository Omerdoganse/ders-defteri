// setup.exe üretir: npm run kurulum  (isteğe bağlı: çıktı klasörü)
import {execFile,execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const kok=fileURLToPath(new URL('../',import.meta.url));
const cikti=resolve(process.argv[2]||join(kok,'..','Kurulum'));
const windir=process.env.windir||'C:\\Windows';
const csc=join(windir,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
const is=mkdtempSync(join(tmpdir(),'ders-kurulum-')), paket=join(is,'paket'), uyg=join(paket,'uygulama');
const calistir=(komut,arg,secenek={})=>execFileSync(komut,arg,{stdio:['ignore','ignore','inherit'],...secenek});
const paralel=(komut,arg,secenek)=>promisify(execFile)(komut,arg,secenek).catch(e=>{throw Error(e.stdout+e.stderr)});

try {
  console.log('Arayüz ve başlatıcı derleniyor');
  // Eski obj dosyaları karışmasın diye başlatıcı kaynağı geçici klasörde derlenir.
  // Başlatıcı, yanındaki dotnet klasörünü kullanır; bilgisayarda .NET kurulu olması gerekmez.
  const kaynak=join(is,'windows');
  mkdirSync(kaynak);
  for(const ad of readdirSync(join(kok,'windows'))) if(/\.(cs|csproj)$/.test(ad)) cpSync(join(kok,'windows',ad),join(kaynak,ad));
  await Promise.all([
    paralel(process.execPath,[join(kok,'node_modules','vite','bin','vite.js'),'build','--logLevel','error'],{cwd:kok}),
    paralel('dotnet',['build',join(kaynak,'OzelDersTakip.csproj'),'-c','Release','-v','q','--nologo','-o',paket,
      '-p:DebugType=none','-p:AppHostDotNetSearch=AppRelative','-p:AppHostRelativeDotNet=dotnet'])
  ]);
  mkdirSync(uyg,{recursive:true});
  for(const ad of ['dist','server','package.json','android/assets/planner-core.js']) cpSync(join(kok,ad),join(uyg,ad),{recursive:true});

  // Sunucunun kullandığı paketler ve onların bağımlılıkları. Vite, React ve DevExtreme derlenmiş arayüzün içinde.
  const alinan=new Set();
  const bul=(ad,nereden)=>{
    for(let k=nereden;;k=dirname(k)){
      const yol=join(k,'node_modules',ad);
      if(existsSync(join(yol,'package.json'))) return yol;
      if(k===dirname(k)) return null;
    }
  };
  const al=(ad,nereden,istege)=>{
    const yol=bul(ad,nereden);
    if(!yol){ if(istege) return; throw Error(ad+' bulunamadı. Önce npm ci çalıştırın.'); }
    if(alinan.has(yol)) return;
    alinan.add(yol);
    cpSync(yol,join(uyg,relative(kok,yol)),{recursive:true,filter:d=>{
      const p=relative(yol,d).split('\\');
      if(p[0]==='node_modules') return false;
      if(ad!=='better-sqlite3') return true;
      return !['deps','src'].includes(p[0]) && !(p[0]==='prebuilds' && p[1] && !p[1].startsWith('win32-x64'));
    }});
    const bilgi=JSON.parse(readFileSync(join(yol,'package.json'),'utf8'));
    for(const b of Object.keys(bilgi.dependencies||{})) al(b,yol,false);
    for(const b of Object.keys(bilgi.optionalDependencies||{})) al(b,yol,true);
  };
  for(const ad of ['express','better-sqlite3','stream-json','selfsigned']) al(ad,kok,false);

  const cerceveler=execFileSync('dotnet',['--list-runtimes'],{encoding:'utf8'}).split(/\r?\n/).map(s=>s.match(/^(\S+) (10\.\S+) \[(.+)\]$/)).filter(Boolean);
  const surum=cerceveler.filter(m=>m[1]==='Microsoft.WindowsDesktop.App').at(-1);
  if(!surum) throw Error('.NET 10 Windows Desktop bulunamadı.');
  for(const ad of ['Microsoft.NETCore.App','Microsoft.WindowsDesktop.App'])
    cpSync(join(dirname(surum[3]),ad,surum[2]),join(paket,'dotnet','shared',ad,surum[2]),{recursive:true});
  const dotnet=dirname(dirname(surum[3]));
  cpSync(join(dotnet,'host','fxr',surum[2]),join(paket,'dotnet','host','fxr',surum[2]),{recursive:true});
  for(const ad of ['LICENSE.txt','ThirdPartyNotices.txt']) cpSync(join(dotnet,ad),join(paket,'dotnet',ad));
  cpSync(process.execPath,join(paket,'node.exe'));

  // Eksik dosya ya da paket varsa kurulum üretilmeden burada durur.
  calistir(join(paket,'node.exe'),['--input-type=module','-e',"await import('./server/start.js');(await import('./server/db.js')).openDB(':memory:').close()"],{cwd:uyg});

  console.log('Kurulum dosyası derleniyor');
  const derle=(ad,ek=[])=>calistir(csc,['/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/out:'+ad,
    '/win32icon:'+join(kok,'kurulum','defter.ico'),'/win32manifest:'+join(kok,'kurulum','kurulum.manifest'),
    ...['System.IO.Compression','System.IO.Compression.FileSystem','Microsoft.CSharp','System.Core','System.Windows.Forms','System.Drawing'].map(r=>'/r:'+r+'.dll'),
    ...ek,join(kok,'kurulum','Kurulum.cs')],{stdio:['ignore','inherit','inherit']});
  derle(join(paket,'kaldir.exe'));
  const yasak=readdirSync(paket,{recursive:true}).filter(d=>/\.(db|sqlite|key|pem|pfx|jks|apk)$|sifresiz-giris|gemini-anahtari|signing\.xml|devextreme-license/i.test(d));
  if(yasak.length) throw Error('Pakete girmemesi gereken dosyalar: '+yasak.join(', '));
  calistir(join(windir,'System32','tar.exe'),['-a','-c','-f',join(is,'paket.zip'),...readdirSync(paket)],{cwd:paket});
  mkdirSync(cikti,{recursive:true});
  derle(join(cikti,'setup.exe'),['/resource:'+join(is,'paket.zip')+',paket.zip']);
  console.log(join(cikti,'setup.exe')+' • '+Math.round(statSync(join(cikti,'setup.exe')).size/1048576)+' MB');
} finally { rmSync(is,{recursive:true,force:true}); }
