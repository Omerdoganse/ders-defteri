import './devextreme';
import React,{useMemo} from 'react';
import {collectReportRows,reportSnapshot} from './reportRows';
import DataGrid,{Column,HeaderFilter,Pager,Paging,SearchPanel,Summary,TotalItem} from 'devextreme-react/data-grid';

export const money={type:'currency',currency:'TRY',precision:2};
export const day={dataType:'date',format:'dd.MM.yyyy'};

// Uygulamadaki bütün tablolar. Dar ekranda hidingPriority değeri küçük olandan başlayarak sütunlar "…" ayrıntısına iner.
// Öğrenci adı dışındaki her sütuna değer ver; yoksa "…" düğmesi ekranın dışında kalabilir.
export function Grid({rows,columns,empty,totals=[],search=false,filter=false,onReport}){
  const source=useMemo(()=>({store:{type:'array',key:'id',data:rows},langParams:{locale:'tr'}}),[rows]);
  const reportEvents=useMemo(()=>onReport?{
    onEditorPreparing(event){
      // Varsayılan arama gecikmesinde hızlı bir dışa aktarma eski kayıtları içerebilir.
      if(event.parentType==='searchPanel')event.editorOptions.onValueChanged=({value})=>event.setValue(value??'');
    },
    onOptionChanged({fullName}){
      if(fullName==='searchPanel.text'||/^columns\[\d+\]\.filter/.test(fullName))onReport(null);
    },
    onContentReady({component}){
      if(!component.getDataSource()?.isLoading())onReport(reportSnapshot(rows,component));
    }
  }:{},[rows,onReport]);
  return <DataGrid {...reportEvents} dataSource={source} noDataText={empty} columnAutoWidth wordWrapEnabled hoverStateEnabled showColumnLines={false}>
    {search&&<SearchPanel visible width={230}/>}{filter&&<HeaderFilter visible/>}
    <Paging defaultPageSize={20}/><Pager visible="auto" showInfo/>
    {columns.map(c=><Column key={c.dataField||c.name} {...c}/>)}
    {(totals.length>0||onReport)&&<Summary calculateCustomSummary={onReport?collectReportRows:undefined}>
      {totals.map(c=><TotalItem key={c} column={c} summaryType="sum" valueFormat={money} displayFormat="{0}"/>)}
      {onReport&&<TotalItem name="reportRows" summaryType="custom"/>}
    </Summary>}
  </DataGrid>;
}
