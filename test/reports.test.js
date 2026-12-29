import test from 'node:test';
import assert from 'node:assert/strict';
import {collectReportRows, reportSnapshot, reportTotals} from '../src/reportRows.js';

// Grid yalnızca filtreyle eşleşen satırları özel özete iletir.
function gridSummary(rows, count = rows.length) {
  const options = {name:'reportRows', summaryProcess:'start'};
  collectReportRows(options);
  for (const value of rows) {
    options.summaryProcess = 'calculate';
    options.value = value;
    collectReportRows(options);
  }
  options.summaryProcess = 'finalize';
  collectReportRows(options);
  return {
    getTotalSummaryValue: name => name === 'reportRows' ? options.totalValue : undefined,
    totalCount: () => count
  };
}

test('Rapor ve toplamlar yalnızca eşleşen satırları tüm sayfalardan alır', () => {
  const lessons = Array.from({length:25}, (_,id) => ({id, studentId:1, duration:1.5, earned:600, paid:0}));
  const payment = {id:25, studentId:1, duration:0, earned:0, paid:1200};
  const other = {id:26, studentId:2, duration:3, earned:1800, paid:1000};
  const source = [other,...lessons,payment];
  const matches = source.filter(row => row.studentId === 1).reverse();
  const report = reportSnapshot(source,gridSummary(matches));
  assert.deepEqual(report.rows, matches);
  assert.deepEqual(reportTotals(report.rows), {hours:37.5, earned:15000, paid:1200});
  const paymentsOnly = reportSnapshot(source,gridSummary([payment]));
  assert.deepEqual(reportTotals(paymentsOnly.rows), {hours:0, earned:0, paid:1200});
  assert.deepEqual(reportSnapshot(source,gridSummary([])).rows, []);
});

test('Eksik veya önceki veri kümesine ait rapor dışa aktarılmaz', () => {
  const source = [{id:1, studentId:1}];
  assert.equal(reportSnapshot(source,gridSummary([{id:1, studentId:2}])),null);
  assert.equal(reportSnapshot(source,gridSummary([],1)),null);
  assert.equal(reportSnapshot(source,{getTotalSummaryValue:()=>undefined}),null);
});
