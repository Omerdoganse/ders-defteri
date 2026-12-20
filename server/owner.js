import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {openDB} from './db.js';
import {hash} from './admin.js';
import {api} from './start.js';

const email=process.argv[2]?.trim().toLowerCase(),file=process.argv[3];
if(!file||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))throw Error('E-posta ve yerel parola dosyasının yolunu belirtin.');
const db=openDB();
api(db);
const password=randomBytes(15).toString('base64url');
db.transaction(()=>{
  if(db.prepare('SELECT 1 FROM Owner').get())throw Error('Sahip hesabı zaten tanımlı.');
  if(db.prepare('SELECT 1 FROM Teachers WHERE email=?').get(email))throw Error('Bu e-posta öğretmen hesabına ait.');
  db.prepare('INSERT INTO Owner(id,email,hash) VALUES(1,?,?)').run(email,hash(password));
  writeFileSync(file,'Ders Defteri · Sahip paneli\n\nÖğretmen sekmesinden giriş yap.\nE-posta  '+email+'\nGeçici parola  '+password+'\n\nGirişten sonra parolanı değiştir ve bu dosyayı sil.\n',{flag:'wx',mode:0o600});
})();
db.close();

