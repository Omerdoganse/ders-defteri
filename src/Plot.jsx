import React,{lazy,Suspense} from 'react';

const ChartView=lazy(()=>import('./ChartView'));

// Grafik hazırlanırken diğer kartlar ve işlemler kullanılabilir.
export function Plot(props){
  const placeholder=<div role="status" style={{height:props.height??210}}>Grafik yükleniyor…</div>;
  return <Suspense fallback={placeholder}><ChartView {...props}/></Suspense>;
}
