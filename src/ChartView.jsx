import './devextreme';
import React,{useMemo} from 'react';
import Chart,{Animation,ArgumentAxis,Grid,Label,Legend,Series,Size,Tooltip,ValueAxis} from 'devextreme-react/chart';

const plain=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:2});
const short=new Intl.NumberFormat('tr-TR',{notation:'compact'});

// Uygulamadaki bütün grafikler. series: {field,name,type,color,format,right,max}
export default function Plot({rows,label,series,height=210,legend=false}){
  // Aynı güne düşen iki kayıt üst üste binmesin diye eksen satır sırasıdır.
  const points=useMemo(()=>rows.map((r,i)=>({...r,order:String(i)})),[rows]);
  const text=v=>rows[v]?.[label]??'';
  return <Chart dataSource={points}>
    <Size height={height}/><Animation enabled={false}/><Legend visible={legend} horizontalAlignment="center" verticalAlignment="bottom"/>
    <ArgumentAxis argumentType="string"><Label customizeText={a=>text(a.value)} overlappingBehavior="hide"/></ArgumentAxis>
    {series.map((s,i)=><ValueAxis key={s.field} name={s.field} position={s.right?'right':'left'} allowDecimals={!!s.format} showZero visualRange={s.max?[0,s.max]:undefined} tickInterval={s.max?1:undefined} endOnTick={!s.max} valueMarginsEnabled={!s.max}>
      <Grid visible={!i}/><Label customizeText={a=>short.format(a.value)}/></ValueAxis>)}
    {series.map(s=><Series key={s.field} axis={s.field} argumentField="order" valueField={s.field} name={s.name||s.field} type={s.type} color={s.color} maxBarSize={44}/>)}
    <Tooltip enabled customizeTooltip={p=>{const s=series.find(x=>(x.name||x.field)===p.seriesName);return {text:text(p.argument)+'\n'+p.seriesName+': '+(s.format||plain.format)(p.value)}}}/>
  </Chart>;
}
