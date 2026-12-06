import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDB,storeRow,changePlan,snapshot,restore} from '../server/db.js';

test('Çizelge, sayfa kıyası, hedef geçmişi, boş gün ve yedek',()=>{
 const db=openDB(':memory:'),sid=storeRow(db,'Students',{name:'Deniz',rate:500});
 const put=(r,before=0)=>changePlan(db,sid,{item:{changed:before+1,...r},before});
 const study={type:'study',id:'aralik',date:'2026-12-04',source:'Matematik 8',topic:'Üslü sayılar',book:'Küçük Prens',start:'17:00',end:'18:00',target:20};
 put(study);put({...study,id:'kasim',date:'2026-11-02'});
 put({...study,id:'deneme',activity:'exam',book:'',target:0,start:'19:00',end:'20:00'});
 assert.throws(()=>put({...study,activity:'unknown'}),/türü/);
 const issue={id:'issue:deneme:1',type:'issue',ref:'deneme',what:'Son bölüm kaldı',reason:'Süre yetmedi'};
 assert.throws(()=>put({...issue,reason:' '}),/nedenini/);
 put(issue);put({...issue,reason:'Son bölüm için on dakika eksik kaldı'},1);
 put({type:'log',id:'log:aralik',ref:'aralik',pages:32});put({type:'log',id:'log:kasim',ref:'kasim',pages:20});
 assert.throws(()=>put({...study,id:'ayni'}),/çakışıyor/);
 assert.throws(()=>put({...study,id:'pazar',date:'2026-12-06'}),/boş günü/);
 const rest={type:'rest',id:'rest:2026-11-30',date:'2026-11-30',weekday:5};assert.throws(()=>put(rest),/başka güne/);
 put({...rest,weekday:6});put({...study,id:'pazar',date:'2026-12-06'});
 for(const scope of ['day','week','month']){
   const date=globalThis.DersPlan.anchor(study.date,scope),goal={type:'goal',id:'g'+scope,date,scope,text:'Güncel kitabı oku',target:20};
   put(goal);put({type:'mark',id:'mark:'+goal.id,ref:goal.id,done:true});put({...goal,id:'new'+scope,replaces:goal.id,target:30});
   if(scope!=='day')put({type:'review',id:'review:'+scope+':'+date,date,scope,text:'Süreyi koruyup sayfa hedefini artır.'});
 }
 const backup=snapshot(db),p=backup.students[0].planner,P=globalThis.DersPlan;
 assert.equal(P.totals(p,P.studies(p,study.date,'month'))-P.totals(p,P.studies(p,'2026-11-01','month')),12);
 assert.equal(p['mark:gweek'].done,true);assert.equal(p.newweek.replaces,'gweek');
 assert.throws(()=>put({type:'log',id:'log:aralik',ref:'aralik',pages:12}),/başka bir/);
 restore(db,{app:'ders-defteri',version:1,data:backup});assert.deepEqual(snapshot(db),backup);db.close();
});

