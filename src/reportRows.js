// DevExtreme bu özeti arama ve sütun filtrelerinden sonra, sayfalama öncesinde hesaplar.
// Sütun belirtmediğimiz için value tek bir hücre yerine satırın tamamıdır.
export function collectReportRows(options) {
  if (options.name !== 'reportRows') return;
  if (options.summaryProcess === 'start') options.totalValue = [];
  if (options.summaryProcess === 'calculate') options.totalValue.push(options.value);
}

export function reportSnapshot(source, grid) {
  const rows = grid.getTotalSummaryValue('reportRows');
  if (!Array.isArray(rows) || rows.length !== grid.totalCount()) return null;
  // Veri yenilenirken önceki sorgunun özeti hâlâ erişilebilir olabilir.
  const current = new Set(source);
  if (rows.some(row => !current.has(row))) return null;
  return { source, rows };
}

export function reportTotals(rows) {
  return rows.reduce((total, row) => {
    total.hours += row.duration;
    total.earned += row.earned;
    total.paid += row.paid;
    return total;
  }, { hours: 0, earned: 0, paid: 0 });
}
