import {pathToFileURL} from 'node:url';
import {openDB,storeRow,complete,localDate,shift} from './db.js';

export function seed(db) {
  db.transaction(()=>{
    if(db.prepare("SELECT 1 FROM Meta WHERE key='initialized'").get()) return;
    const today=localDate();
    const roster=[
      ['Defne Yıldız','LGS','Atatürk Ortaokulu','Aylin Yıldız','Matematik',750],
      ['Ege Demir','YKS','Anadolu Lisesi','Can Demir','Fizik',9600],
      ['İpek Aksoy','10. sınıf','Fen Lisesi','Selin Aksoy','Kimya',900],
      ['Arda Kaya','YKS','Cumhuriyet Lisesi','Ali Kaya','Geometri',800],
      ['Elif Aydın','LGS','Barış Ortaokulu','Merve Aydın','Türkçe',5600]
    ];
    roster.forEach(([name,level,school,parent,subject,rate],i)=>{
      const pack=i===1||i===4;
      const sid=storeRow(db,'Students',{name,level,school,parent,model:pack?'package':'single',rate,packageSize:8});
      const start=String(9+2*i).padStart(2,'0')+':00',end=String(10+2*i).padStart(2,'0')+':00';
      for(const offset of [-62,-34,-8,-3,0,3,7]) {
        const day=shift(today,offset);
        const lid=storeRow(db,'Lessons',{studentId:sid,date:day,start,end,subject});
        if(offset<0) complete(db,lid,{topic:['Denklemler','Kuvvet ve hareket','Mol kavramı','Üçgende açılar','Paragraf'][i],
          rating:3+i%3,note:'Örnek soruları birlikte çözdük.',title:offset===-3?'Pekiştirme soruları':'',due:today});
      }
      storeRow(db,'Payments',{studentId:sid,date:shift(today,-8),amount:pack?rate:rate*2,method:i%2?'eft':'cash',credits:pack?8:0,note:pack?'8 derslik paket':'Ders ödemesi'});
    });
    db.prepare("INSERT INTO Meta VALUES ('initialized','1')").run();
  })();
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const db=openDB(); seed(db); db.close(); console.log('Yerel veritabanı hazır.');
}

