import {Dues} from './Updates';
import {reportTotals} from './reportRows';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote, CalendarDays, ChartNoAxesCombined, CircleDollarSign, DatabaseBackup,
  Download, FileSpreadsheet, Landmark, Pencil, Plus, Printer, ReceiptText,
  Trash2, Upload, Wallet, X,
} from 'lucide-react';
import { Grid, day, money } from './Grid';
import { Plot } from './Plot';

const currency = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
const monthName = new Intl.DateTimeFormat('tr-TR', { month: 'short', year: '2-digit' });
const statusName = { planned: 'Planlandı', done: 'Tamamlandı', cancelled: 'İptal edildi', postponed: 'Ertelendi' };
const methodName = { cash: 'Nakit', eft: 'Havale/EFT' };
const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
const trDate = date => date.split('-').reverse().join('.');
const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const dateOrder = (a, b) => b.date.localeCompare(a.date) || b.id - a.id;

function hours(lesson) {
  const minutes = clock => {
    const [hour, minute] = clock.split(':').map(Number);
    return hour * 60 + minute;
  };
  return (minutes(lesson.end) - minutes(lesson.start)) / 60;
}

function downloadCSV(rows, title) {
  const quote = value => {
    let cell = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replaceAll('"', '""') + '"';
  };
  const content = '\uFEFF' + rows.map(row => row.map(quote).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = title + '.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const scopedStyles = `
.finance-view .fin-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.finance-view .fin-stat{padding:20px;display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center}
.finance-view .fin-stat strong{grid-column:1/-1;font-size:clamp(19px,2.2vw,32px);line-height:1.15;letter-spacing:-.04em}
.finance-view .fin-stat span,.finance-view .fin-subtitle{opacity:.75}.finance-view .fin-stat svg{color:#509f98}
.finance-view .fin-section{padding:20px;min-width:0}.finance-view .fin-section h2{margin:0;font-size:1.17rem}
.finance-view .fin-stack{display:grid;gap:18px}.finance-view .fin-actions,.finance-view .fin-filters,.finance-view .fin-heading{display:flex;align-items:center;flex-wrap:wrap;gap:9px}
.finance-view .fin-heading{justify-content:space-between;margin-bottom:15px}.finance-view .fin-filters{align-items:end}
.finance-view .fin-filters label{display:grid;gap:5px;font-size:.88rem}.finance-view .fin-filters select,.finance-view .fin-filters input{min-height:38px}
.fin-print table{width:100%;border-collapse:collapse;text-align:left}
.finance-view .fin-icon{padding:7px;min-width:30px;min-height:30px}.finance-view .dx-datagrid .fin-actions{flex-wrap:nowrap}
.finance-view .fin-method{display:inline-flex;gap:6px;align-items:center}
.finance-view .fin-chart{min-width:0;height:265px;margin-top:1rem}
.finance-view .fin-status{margin:.75rem 0 0}.finance-view .fin-subtitle{margin:6px 0 15px}
.fin-slip{width:min(470px,94vw)}.fin-slip header,.fin-slip footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
.fin-slip h2{margin:0;font-size:1.3rem}.fin-slip dl,.fin-print dl{display:grid;grid-template-columns:auto 1fr;gap:10px 18px;padding:12px 0}
.fin-slip dd,.fin-print dd{margin:0;text-align:right;overflow-wrap:anywhere}.fin-slip .fin-receipt-total{font-size:2rem;font-weight:700;letter-spacing:-.04em;margin:1rem 0}
.fin-print{display:none}
@media(max-width:650px){.finance-view .fin-stats{grid-template-columns:1fr;gap:8px}.finance-view .fin-stat{display:flex;justify-content:space-between;padding:12px 15px}.finance-view .fin-stat svg{display:none}.finance-view .fin-section{padding:13px}.finance-view .fin-filters label{flex:1;min-width:145px}}
@media print{
dialog.fin-slip,dialog.fin-slip::backdrop{display:none!important}
body:has(>.fin-print)>*:not(.fin-print){display:none!important}
body:has(>.fin-print){background:#fff!important;color:#17272a!important;margin:0!important;font:11pt Arial,sans-serif!important}
body>.fin-print{display:block!important;padding:6mm;color:#17272a;background:#fff}
.fin-print h1{font-size:22pt}.fin-print h2{font-size:14pt;margin-top:7mm}
.fin-print table{font-size:9pt}
.fin-print td,.fin-print th{white-space:normal;overflow-wrap:anywhere}
.fin-print th,.fin-print td{padding:6px 4px;border-bottom:1px solid #ccd5d7}
.fin-print th{background:#edf4f3}.fin-print tr{break-inside:avoid}.fin-print thead{display:table-header-group}
.fin-print dl{max-width:420px}.fin-print .print-totals{display:flex;flex-wrap:wrap;gap:22px}
}
`;

function Stats({ entries }) {
  return <div className="fin-stats">{entries.map(([label, value, Icon]) =>
    <div key={label} className="card fin-stat"><span>{label}</span><Icon size={21} aria-hidden/><strong>{value}</strong></div>
  )}</div>;
}

function Filters({ students, studentId, setStudent, month, setMonth }) {
  return <div className="fin-filters">
    <label>Öğrenci<select value={studentId} onChange={event => setStudent(event.target.value)}>
      <option value="">Tüm öğrenciler</option>
      {students.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}
    </select></label>
    <label>Dönem<input type="month" value={month} onChange={event => setMonth(event.target.value)}/></label>
    {month && <button type="button" className="btn" onClick={() => setMonth('')}>Tüm dönemler</button>}
  </div>;
}

function PrintSheet({ children }) {
  return createPortal(<article className="fin-print">{children}</article>, document.body);
}

function Receipt({ payment, student, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const current = dialog.current;
    current.showModal();
    return () => current.close();
  }, []);
  const details = <><p className="fin-receipt-total">{currency.format(payment.amount)}</p><dl>
    <dt>Makbuz numarası</dt><dd>{'TH-' + String(payment.id).padStart(5, '0')}</dd>
    <dt>Öğrenci</dt><dd>{student?.name}</dd>
    <dt>Tahsilat tarihi</dt><dd>{trDate(payment.date)}</dd>
    <dt>Ödeme yöntemi</dt><dd>{methodName[payment.method]}</dd>
    {payment.credits > 0 && <><dt>Satın alınan ders</dt><dd>{payment.credits}</dd></>}
    {payment.note && <><dt>Açıklama</dt><dd>{payment.note}</dd></>}
  </dl></>;
  return <>
    <dialog className="card fin-slip" ref={dialog} onCancel={onClose} aria-label="Tahsilat makbuzu"
      style={{position:'fixed',inset:0,margin:'auto',padding:24,maxHeight:'85vh',overflow:'auto'}}>
      <header><h2>Tahsilat makbuzu</h2><button className="btn" onClick={onClose} aria-label="Makbuzu kapat"><X size={17}/></button></header>
      {details}<footer><button className="btn primary" onClick={() => window.print()}><Printer size={16}/>Yazdır / PDF</button></footer>
    </dialog>
    <PrintSheet><h1>Tahsilat makbuzu</h1>{details}</PrintSheet>
  </>;
}

function matches(row, studentId, month) {
  return (!studentId || row.studentId === Number(studentId)) && (!month || row.date.startsWith(month));
}

export function Finance({ data, open, remove, request, refresh }) {
  const [studentId, setStudent] = useState('');
  const [month, setMonth] = useState('');
  const [receiptId, setReceipt] = useState(null);
  const selected = useMemo(() => {
    const names = new Map(data.students.map(student => [student.id, student.name]));
    return data.payments.filter(row => matches(row, studentId, month)).sort(dateOrder).map(row => ({ ...row, student: names.get(row.studentId), type: methodName[row.method] }));
  }, [data, studentId, month]);
  const accounts = useMemo(() => data.students.filter(s => !studentId || s.id === Number(studentId)).map(s => {
    const t = data.totals.find(row => row.studentId === s.id) || { earned:0, paid:0, credits:0, balance:0 };
    return { ...t, id: s.id, student: s.name, model: s.model === 'package' ? 'Peşin paket' : 'Ders başı', showCredits: s.model === 'package' || !!t.credits };
  }), [data, studentId]);
  const receipt = data.payments.find(row => row.id === receiptId);
  const monthly = data.payments.filter(row => row.date.startsWith(monthKey(new Date())));
  const totals = data.totals;
  return <div className="finance-view"><style>{scopedStyles}</style>
    <div className="page-head"><h1>Ödemeler &amp; Finans</h1><button className="btn primary" disabled={!data.students.length}
      onClick={() => open({ type: 'payment', studentId: Number(studentId) || undefined })}><Plus size={17}/>Tahsilat ekle</button></div>
    <div className="fin-stack"><Stats entries={[
      ['Bu ay tahsil edilen', currency.format(sum(monthly, row => row.amount)), Wallet],
      ['Bekleyen bakiye', currency.format(sum(totals, row => Math.max(0, row.balance))), CircleDollarSign],
      ['Toplam tahsilat', currency.format(sum(data.payments, row => row.amount)), Banknote],
    ]}/>
    <Dues {...{data,open,request,refresh,studentId}}/>
    <section className="card fin-section"><div className="fin-heading"><h2>Tahsilat geçmişi</h2>
      <Filters {...{ students: data.students, studentId, setStudent, month, setMonth }}/></div>
      <Grid rows={selected} empty="Bu seçim için tahsilat kaydı bulunmuyor." totals={['amount']} columns={[
        { dataField:'date', caption:'Tarih', ...day, hidingPriority:3 },
        { dataField:'student', caption:'Öğrenci' },
        { dataField:'type', caption:'Yöntem', hidingPriority:1, cellRender:({ data:{ method, type } }) => <span className="fin-method">{method === 'eft' ? <Landmark size={15}/> : <Banknote size={15}/>}{type}</span> },
        { dataField:'amount', caption:'Tutar', format:money, hidingPriority:4 },
        { dataField:'credits', caption:'Ders hakkı', hidingPriority:0, customizeText:({ value }) => value ? String(value) : '—' },
        { name:'actions', caption:'İşlemler', hidingPriority:2, cellRender:({ data:item }) => <div className="fin-actions">
          <button className="btn fin-icon" title="Makbuzu görüntüle" aria-label="Makbuzu görüntüle" onClick={() => setReceipt(item.id)}><ReceiptText size={16}/></button>
          <button className="btn fin-icon" title="Tahsilatı düzenle" aria-label="Tahsilatı düzenle" onClick={() => open({ type:'payment', item:data.payments.find(row => row.id === item.id) })}><Pencil size={15}/></button>
          <button className="btn fin-icon" title="Tahsilatı sil" aria-label="Tahsilatı sil" onClick={() => remove('payment', item.id)}><Trash2 size={15}/></button>
        </div> },
      ]}/></section>
    <section className="card fin-section"><div className="fin-heading"><h2>Öğrenci hesapları</h2></div>
      <Grid rows={accounts} empty="Henüz öğrenci bulunmuyor." search={data.students.length > 10} columns={[
        { dataField:'student', caption:'Öğrenci' },
        { dataField:'model', caption:'Ücretlendirme', hidingPriority:0 },
        { dataField:'earned', caption:'Hakediş', format:money, hidingPriority:1 },
        { dataField:'paid', caption:'Alınan ödeme', format:money, hidingPriority:2 },
        { dataField:'credits', caption:'Kalan hak', hidingPriority:3, cellRender:({ data:row }) => row.showCredits ? row.credits : '—' },
        { dataField:'balance', caption:'Bakiye', hidingPriority:4, customizeText:({ value }) => value === 0 ? 'Kapalı' : currency.format(Math.abs(value)) + (value > 0 ? ' borç' : ' avans') },
      ]}/></section></div>
    {receipt && <Receipt payment={receipt} student={data.students.find(student => student.id === receipt.studentId)} onClose={() => setReceipt(null)}/>}
  </div>;
}

const dash = value => value ? currency.format(value) : '—';
const amount = { format:money, customizeText:({ value }) => dash(value) };
const ledgerColumns = [
  { dataField:'date', caption:'Tarih', ...day, hidingPriority:7 },
  { dataField:'student', caption:'Öğrenci' },
  { dataField:'kind', caption:'İşlem', hidingPriority:4 },
  { dataField:'subject', caption:'Ders / Yöntem', hidingPriority:3 },
  { dataField:'hours', caption:'Saat', hidingPriority:2 },
  { dataField:'status', caption:'Durum', hidingPriority:1 },
  { dataField:'note', caption:'Konu / Not', hidingPriority:0 },
  { dataField:'earned', caption:'Hakediş (₺)', ...amount, hidingPriority:5 },
  { dataField:'paid', caption:'Tahsilat (₺)', ...amount, hidingPriority:6 },
];

function makeChart(lessons, month) {
  const lastMonth = month ? new Date(month + '-01T12:00:00') : new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(lastMonth.getFullYear(), lastMonth.getMonth() - 5 + index, 1);
    const key = monthKey(date);
    const selected = lessons.filter(row => row.status === 'done' && row.date.startsWith(key));
    return { month:monthName.format(date), earned:sum(selected, row => row.fee), hours:sum(selected, hours) };
  });
}

function Backup({ refresh }) {
  const input = useRef(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);

  async function restore(file) {
    if (!file) return;
    setFeedback('');
    setBusy(true);
    try {
      if (!window.confirm('Mevcut veriler seçtiğiniz yedekteki kayıtlarla değiştirilecek. Geri yüklemek istiyor musunuz?')) return;
      setFeedback('Dosya denetleniyor. Geri yükleme tamamlanana kadar bu pencereyi açık tutun.');
      const response = await fetch('/api/restore', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:file });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Yedek geri yüklenemedi.');
      }
      await refresh();
      setFeedback('Yedek geri yüklendi.');
    } catch (error) {
      setFeedback(error.message);
    } finally {
      if (input.current) input.current.value = '';
      setBusy(false);
    }
  }

  return <section className="card fin-section"><div className="fin-heading"><h2>Yerel yedekleme</h2><DatabaseBackup size={21}/></div>
      <p className="fin-subtitle">Öğrenci, ders, ödev ve tahsilat kayıtları ekleriyle birlikte tek bir JSON dosyasına kaydedilir. Büyük yedekler için bilgisayarda yeterli boş alan bırakın.</p>
    <div className="fin-actions"><a className="btn" href="/api/backup" download><Download size={16}/>Yedek indir</a>
      <button className="btn" disabled={busy} onClick={() => input.current.click()}><Upload size={16}/>{busy ? 'Geri yükleniyor…' : 'Yedekten geri yükle'}</button>
      <input type="file" ref={input} accept=".json,application/json" hidden onChange={event => restore(event.target.files[0])}/></div>
    {feedback && <p className="fin-status" role="status">{feedback}</p>}
  </section>;
}

export function Reports({ data, refresh }) {
  const [studentId, setStudent] = useState('');
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [snapshot, setSnapshot] = useState(null);
  const onReport = React.useCallback(next => setSnapshot(previous => {
    if (previous && next && previous.source === next.source && previous.rows.length === next.rows.length &&
        previous.rows.every((row, index) => row === next.rows[index])) return previous;
    return next;
  }), []);
  const { source, names } = useMemo(() => {
    const names = new Map(data.students.map(student => [student.id, student.name]));
    const lessons = data.lessons.filter(row => matches(row, studentId, month));
    const payments = data.payments.filter(row => matches(row, studentId, month));
    const ledger = [
      ...lessons.map(row => ({ id:'ders' + row.id, studentId:row.studentId, duration:row.status === 'done' ? hours(row) : 0, date:row.date, time:row.start, student:names.get(row.studentId), kind:'Ders', subject:row.subject,
        hours:row.start + '–' + row.end, status:statusName[row.status], note:row.topic || '', earned:row.status === 'done' ? row.fee : 0, paid:0 })),
      ...payments.map(row => ({ id:'tahsilat' + row.id, studentId:row.studentId, duration:0, date:row.date, time:'', student:names.get(row.studentId), kind:'Tahsilat', subject:methodName[row.method],
        hours:'', status:'', note:row.note || '', earned:0, paid:row.amount })),
    ].sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time));
    return { source:ledger, names };
  }, [data, studentId, month]);
  const ready = snapshot?.source === source;
  const ledger = ready ? snapshot.rows : [];
  const { hours:duration, earned, paid } = reportTotals(ledger);
  const students = new Set(ledger.map(row => row.studentId));
  const chart = makeChart(data.lessons.filter(row => !studentId || row.studentId === Number(studentId)), month);
  const chartTitle = names.get(Number(studentId)) || 'Tüm öğrenciler';
  const studentTitle = students.size === 1 ? ledger[0].student : ledger.length < source.length ? students.size + ' öğrenci' : chartTitle;
  const period = month ? new Intl.DateTimeFormat('tr-TR', { month:'long', year:'numeric' }).format(new Date(month + '-01T12:00:00')) : 'Tüm dönemler';
  // Ekrandaki tablo, CSV dosyası ve yazdırılan döküm aynı sütunları kullanır.
  const cells = (row, amount) => ledgerColumns.map(({ dataField:field }) => field === 'date' ? trDate(row.date) : field === 'earned' || field === 'paid' ? amount(row[field]) : row[field]);
  return <div className="finance-view"><style>{scopedStyles}</style><div className="page-head"><h1>Raporlar &amp; Yedekleme</h1></div>
    <div className="fin-stack"><section className="card fin-section"><div className="fin-heading"><h2>Ders ve ödeme dökümü</h2>
      <div className="fin-actions"><button className="btn" disabled={!ledger.length} onClick={() => downloadCSV([ledgerColumns.map(c => c.caption), ...ledger.map(row => cells(row, value => number.format(value)))], 'Ders dökümü - ' + studentTitle + ' - ' + period)}>
        <FileSpreadsheet size={16}/>CSV indir</button><button className="btn" disabled={!ledger.length} onClick={() => window.print()}><Printer size={16}/>Yazdır / PDF</button></div></div>
      <Filters {...{ students:data.students, studentId, setStudent, month, setMonth }}/>
      <p className="fin-status" role="status">{!ready ? 'Döküm hazırlanıyor…' : !ledger.length ? 'Seçime uygun kayıt bulunamadı.' :
        `Döküme ${students.size} öğrencinin tüm sayfalardaki ${ledger.length} kaydı dahil.`}</p></section>
    <Stats entries={ [['Ders saati', number.format(duration) + ' saat', CalendarDays], ['Kazanılan gelir', currency.format(earned), ChartNoAxesCombined], ['Tahsil edilen', currency.format(paid), Banknote]] }/>
    <section className="card fin-section"><h2>Aylık hakediş ve ders saati</h2><p className="fin-subtitle">{chartTitle} · {chart[0].month} – {chart[5].month}</p>
      <div className="fin-chart"><Plot rows={chart} label="month" height={265} legend series={[
        { field:'earned', name:'Hakediş (₺)', type:'bar', color:'#378b81', format:currency.format },
        { field:'hours', name:'Ders saati', type:'line', color:'#ab783d', right:true, format:value => number.format(value) + ' saat' },
      ]}/></div></section>
    <section className="card fin-section"><div className="fin-heading"><h2>İşlem ayrıntıları</h2><span>{ledger.length} kayıt</span></div>
      <Grid rows={source} onReport={onReport} columns={ledgerColumns} totals={['earned','paid']} search filter empty="Seçilen öğrenci ve döneme ait işlem bulunmuyor."/></section>
    <Backup refresh={refresh}/></div>
    <PrintSheet><h1>Ders ve ödeme dökümü</h1><p>{studentTitle} · {period}</p>
      <div className="print-totals"><p>Ders saati <b>{number.format(duration)}</b></p><p>Hakediş <b>{currency.format(earned)}</b></p>
        <p>Tahsilat <b>{currency.format(paid)}</b></p></div>{ledger.length ? <table><thead><tr>{ledgerColumns.map(c => <th key={c.dataField}>{c.caption}</th>)}</tr></thead>
          <tbody>{ledger.map(row => <tr key={row.id}>{cells(row, dash).map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody></table> : <p>Bu dönem için işlem bulunmuyor.</p>}</PrintSheet>
  </div>;
}
