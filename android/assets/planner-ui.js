(function(){
  'use strict';
  const P=globalThis.DersPlan;
  const names={day:'Günlük',week:'Haftalık',month:'Aylık'};
  const days=['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
  const fmt=d=>d.split('-').reverse().join('.');
  const monthName=d=>P.day(d).toLocaleDateString('tr-TR',{month:'long',year:'numeric'});
  function tag(t,s,cls){const e=document.createElement(t);if(s!=null)e.textContent=s;if(cls)e.className=cls;return e;}
  function btn(text,fn){const b=tag('button',text);b.type='button';b.onclick=fn;return b;}
  function row(parent,...children){const r=tag('div',null,'plan-actions');r.append(...children);parent.append(r);return r;}
  function table(parent,cols){const wrap=tag('div',null,'plan-scroll'),t=tag('table'),head=t.createTHead().insertRow();cols.forEach(c=>head.append(tag('th',c)));const body=t.createTBody();wrap.append(t);parent.append(wrap);return (...values)=>{const r=body.insertRow();values.forEach(v=>{const cell=r.insertCell();if(v instanceof Node)cell.append(v);else cell.textContent=v;});};}
  function field(k,title,type='text',value='',options){return {k,title,type,value,options};}
  function uid(){return Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');}
  globalThis.mountDersPlan=function(root,initial,commit,teacher=true,stage=''){
    let records=initial||{},scope=stage==='primary'?'day':stage==='high'?'month':'week',date=P.key(new Date()),compare='',busy=false;
    root.classList.add('studyplan');
    const report=(msg)=>{output.textContent=msg;};
    const output=tag('p',null,'plan-feedback');output.setAttribute('role','status');
    async function save(raw){
      if(busy)throw Error('Önceki kayıt tamamlanıyor.');
      const item={...raw,changed:Math.max(Date.now(),(records[raw.id]?.changed||0)+1)};
      P.validate(records,item);busy=true;
      try{records=await commit(item,records[item.id]?.changed||0);render();report('Kaydedildi.');}
      finally{busy=false;}
    }
    function form(title,fields,fn){
      const d=tag('dialog',null,'plan-dialog'),f=tag('form'),error=tag('p',null,'plan-feedback');
      f.append(tag('h3',title));for(const a of fields){
        const l=tag('label',a.title),i=tag(a.options?'select':a.type==='textarea'?'textarea':'input');i.name=a.k;
        if(a.options)a.options.forEach(([k,v])=>{const o=tag('option',v);o.value=k;i.append(o);});
        else if(a.type!=='textarea')i.type=a.type;
        i.required=a.k!=='book'&&a.k!=='readingTarget';i.value=a.value;i.maxLength=500;if(a.type==='number'){i.min=['pages','readingTarget'].includes(a.k)?0:1;i.max=100000;i.step=1;}
        l.append(i);f.append(l);
      }
      const send=tag('button','Kaydet');send.type='submit';f.append(error);row(f,btn('Vazgeç',()=>d.close()),send);d.append(f);root.append(d);
      d.addEventListener('close',()=>d.remove());d.showModal();
      f.onsubmit=async ev=>{ev.preventDefault();send.disabled=true;try{await fn(Object.fromEntries(new FormData(f)));if(d.isConnected)d.close();}catch(e){error.textContent=e.message;}finally{send.disabled=false;}};
    }
    function sessionForm(study={},selected=date){
      form(study.id?'Çalışmayı düzenle':'Çalışma planla',[
        field('date','Tarih','date',study.date||selected),field('start','Başlangıç','time',study.start||'17:00'),field('end','Bitiş','time',study.end||'18:00'),
        field('activity','Etkinlik türü','select',study.activity||'study',Object.entries(P.activities)),
        field('source','Çalışma kaynağı / kitap','text',study.source||''),field('topic','Çalışılacak konu','text',study.topic||''),
        field('book','Okuma kitabı','text',study.book||''),field('readingTarget','Okuma hedefi (sayfa)','number',study.target??'')
      ],async ({readingTarget,...v})=>{await save({...v,target:Number(readingTarget),type:'study',id:study.id||uid()});date=v.date;render();});
    }
    function goals(rootBox,first){
      const box=tag('section');box.append(tag('h3',names[scope]+' hedefler'));rootBox.append(box);
      const goals=P.list(records,'goal').filter(x=>x.scope===scope&&x.date===first);
      function goalForm(g={},next=false){
        const targetDate=next?P.step(first,scope,1):first;
        form((next?'Sonraki dönem hedefi':'Hedef')+' · '+fmt(targetDate),[field('text','Hedef açıklaması','text',g.text||''),field('target','Hedef (sayfa)','number',g.target||10)],async v=>{
          await save({id:uid(),type:'goal',scope,date:targetDate,text:v.text,target:Number(v.target),replaces:next?'':g.id||''});date=targetDate;render();
        });
      }
      if(teacher)box.append(btn('Hedef ekle',()=>goalForm()));
      if(!goals.length)box.append(tag('p','Bu dönem için hedef girilmedi.'));
      else{
        const add=table(box,['Hedef','Sayfa hedefi','Dönemde okunan','Ulaşma durumu',...(teacher?['İşlem']:[])]);
        const count=P.totals(records,P.studies(records,first,scope));
        for(const g of goals){
          const historic=goals.some(x=>x.replaces===g.id);
          const cb=tag('input');cb.type='checkbox';cb.checked=!!records['mark:'+g.id]?.done;cb.disabled=historic;
          cb.onchange=async()=>{try{await save({id:'mark:'+g.id,type:'mark',ref:g.id,done:cb.checked});}catch(e){cb.checked=!cb.checked;report(e.message);}};
          const status=tag('label',historic?'Önceki hedef':'Hedefe ulaştım');status.prepend(cb);
          const ops=tag('div',null,'plan-actions');if(!historic)ops.append(btn('Hedefi yenile',()=>goalForm(g)),btn('Sonraki döneme taşı',()=>goalForm(g,true)));
          add(g.text,g.target,count,status,...(teacher?[ops]:[]));
        }
      }
      if(scope==='day')return;
      const id='review:'+scope+':'+first,review=records[id],last=P.plus(P.step(first,scope,1),-1);
      const r=tag('section');r.append(tag('h3',scope==='week'?'Hafta sonu değerlendirmesi':'Ay sonu değerlendirmesi'),tag('small',fmt(first)+' – '+fmt(last)),tag('p',review?.text||'Henüz değerlendirme yazılmadı.'));rootBox.append(r);
      if(teacher)r.append(btn(review?'Değerlendirmeyi düzenle':'Değerlendirme yaz',()=>form('Dönem değerlendirmesi',[field('text','Gidişat ve bir sonraki adım','textarea',review?.text||'')],v=>save({id,type:'review',scope,date:first,text:v.text}))));
    }
    function compareMonths(box,first){
      const other=(compare||P.step(first,'month',-1).slice(0,7))+'-01',prev=P.studies(records,other,'month'),curr=P.studies(records,first,'month');
      const cmp=tag('section');cmp.append(tag('h3','Ay karşılaştırması'));box.append(cmp);
      const pick=tag('input');pick.type='month';pick.value=other.slice(0,7);const l=tag('label','Karşılaştırılan ay');l.append(pick);cmp.append(l);pick.onchange=()=>{if(pick.value){compare=pick.value;render();}};
      const add=table(cmp,['Kitap',monthName(other),monthName(first),'Değişim']);
      function compareRow(title,a,b){const before=P.totals(records,a),after=P.totals(records,b),diff=after-before;add(title,before+' sf.',after+' sf.',diff>0?diff+' sayfa artmış':diff<0?-diff+' sayfa azalmış':'Değişmedi');}
      compareRow('Toplam okunan',prev,curr);
      [...new Set([...prev,...curr].map(x=>x.book).filter(Boolean))].forEach(book=>compareRow(book,prev.filter(x=>x.book===book),curr.filter(x=>x.book===book)));
      if(!prev.length||!curr.length)cmp.append(tag('small','Çalışma kaydı olmayan ayın toplamı 0 sayfa olarak gösterilir.'));
    }
    function program(box,first){
      const all=P.studies(records,date,scope),area=tag('section');area.append(tag('h3',names[scope]+' çalışma çizelgesi'));box.append(area);
      const rest=P.rest(records,date);
      if(scope==='week'){
        const b=tag('p','Boş gün: '+days[rest]);area.append(b);
        if(teacher)b.append(' ',btn('Boş günü seç',()=>form('Bu haftanın boş günü',[field('weekday','Gün','select',rest,days.map((s,i)=>[i,s]))],v=>save({id:'rest:'+first,type:'rest',date:first,weekday:Number(v.weekday)}))));
      }
      if(teacher)area.append(btn('Çalışma planla',()=>sessionForm()));
      if(scope==='week'){
        area.classList.add('plan-week');
        const strip=tag('div',null,'plan-week-list');area.append(strip);
        for(let i=0;i<7;i++){
          const d=P.plus(first,i),sessions=all.filter(x=>x.date===d);
          const b=btn('',()=>{date=d;scope='day';render();});
          b.append(tag('strong',days[P.day(d).getDay()]+' · '+fmt(d).slice(0,5)));
          if(!sessions.length)b.append(tag('small',P.day(d).getDay()===rest?'Boş gün':'Plan yok'));
          for(const x of sessions)b.append(tag('span',x.start+'–'+x.end+'  '+P.activities[x.activity||'study']+' · '+x.topic));
          strip.append(b);
        }
      }
      const cards=scope==='day'?tag('div',null,'plan-agenda'):null;
      if(cards)area.append(cards);
      const add=cards?null:table(area,['Tarih / gün','Çalışma saati','Etkinlik','Kaynak ve konu','Okuma kitabı','Hedef','Okunan','Aksamalar','İşlem']);
      function line(x){
        const ops=tag('div',null,'plan-actions');if(x.book)ops.append(btn('Sayfa gir',()=>form('Okuma kaydı · '+x.book,[field('pages','Bu çalışmada toplam okunan sayfa','number',records['log:'+x.id]?.pages||0)],v=>save({id:'log:'+x.id,type:'log',ref:x.id,pages:Number(v.pages)}))));
        const issues=tag('div');
        function issueForm(r={}){form('Program aksaması',[field('what','Ne aksadı?','textarea',r.what||''),field('reason','Nedeni','textarea',r.reason||'')],v=>save({...v,type:'issue',ref:x.id,id:r.id||'issue:'+x.id+':'+uid()}));}
        for(const r of P.list(records,'issue').filter(i=>i.ref===x.id)){const n=tag('div',null,'plan-issue');n.append(tag('strong',r.what),tag('p','Nedeni: '+r.reason),btn('Notu düzenle',()=>issueForm(r)));issues.append(n);}
        ops.append(btn('Aksama yaz',()=>issueForm()));
        if(teacher)ops.append(btn('Düzenle',()=>sessionForm(x)),btn('Kaldır',()=>form('Çalışma ve sayfaları çizelgeden kaldırılsın mı?',[],()=>save({...x,deleted:true}))));
        const activity=x.activity||'study',title=P.activities[activity],clock=x.start+'–'+x.end;
        if(cards){const card=tag('article',null,'plan-slot');card.dataset.activity=activity;
          const head=tag('div',null,'plan-slot-head');head.append(tag('strong',title),tag('span',clock));
          card.append(head,tag('h4',x.topic),tag('p','Kaynak: '+x.source));
          if(x.book)card.append(tag('small',x.book+' · '+(records['log:'+x.id]?.pages||0)+' / '+x.target+' sayfa'));
          card.append(issues,ops);cards.append(card);
        }else add(fmt(x.date)+' '+days[P.day(x.date).getDay()],clock,title,x.source+' · '+x.topic,x.book||'—',x.target?x.target+' sf.':'—',x.book?(records['log:'+x.id]?.pages||0)+' sf.':'—',issues,ops);
      }
      if(scope==='month'){all.forEach(line);if(!all.length)area.append(tag('p','Bu ay için çalışma kaydı yok.'));}
      else for(let i=0;i<(scope==='week'?7:1);i++){
        const d=P.plus(first,i),ls=all.filter(x=>x.date===d);
        if(ls.length)ls.forEach(line);else{
          const free=P.day(d).getDay()===P.rest(records,d);
          if(cards)cards.append(tag('p',free?'Boş gün':'Bugün için plan yok.'));
          else add(fmt(d)+' '+days[P.day(d).getDay()],free?'Boş gün':'Plan yok','—','—','—','—','—','—',teacher&&!free?btn('Planla',()=>sessionForm({},d)):'—');
        }
      }
    }
    function render(){
      root.replaceChildren();root.append(tag('h2',stage==='primary'?'Çalışma planım':stage==='high'?'Çalışma ve hedef takibi':'Çalışma çizelgesi'));
      const bar=row(root);for(const [k,title] of Object.entries(names)){const b=btn(title,()=>{scope=k;compare='';render();});b.setAttribute('aria-pressed',String(k===scope));bar.append(b);}
      const first=P.anchor(date,scope),pick=tag('input');pick.type=scope==='month'?'month':'date';pick.value=scope==='month'?date.slice(0,7):date;pick.setAttribute('aria-label','Çizelge tarihi');
      pick.onchange=()=>{if(pick.value){date=pick.value+(scope==='month'?'-01':'');compare='';render();}};
      row(root,btn('Önceki',()=>{date=P.step(first,scope,-1);compare='';render();}),pick,btn('Sonraki',()=>{date=P.step(first,scope,1);compare='';render();}));
      root.append(output);program(root,first);if(scope==='month')compareMonths(root,first);goals(root,first);
    }
    render();
    return next=>{
      if(busy||document.querySelector('dialog.plan-dialog[open]')||root.contains(document.activeElement)&&document.activeElement.matches('input,textarea,select'))return;
      if(JSON.stringify(next)!==JSON.stringify(records)){records=next;render();}
    };
  };
})();

