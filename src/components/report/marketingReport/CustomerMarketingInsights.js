import React, { useEffect, useMemo, useState } from 'react';
import CurrencyFormat from 'react-currency-format';
import ReactApexChart from 'react-apexcharts';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment';
import Swal from 'sweetalert2';

import { httpClient } from '../../../utils/HttpClient';
import { OK, server } from '../../../constants';
import './customerMarketingInsights.css';

const REPORTS = [
  { key: 'preferences', label: 'ความชอบตามกลุ่ม', icon: 'fa-users' },
  { key: 'retention', label: 'การกลับมาใช้บริการ', icon: 'fa-redo-alt' },
  { key: 'affinity', label: 'บริการซื้อร่วมกัน', icon: 'fa-layer-group' },
];

const AGE_GROUPS = ['ต่ำกว่า 20', '20-29', '30-39', '40-49', '50-59', '60 ขึ้นไป'];
const number = (value) => Number(value || 0).toLocaleString('th-TH');
const safeLabel = (value, fallback) => {
  const label = value == null ? '' : String(value).trim();
  return label || fallback;
};
const safeNumber = (value) => {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : 0;
};

export default function CustomerMarketingInsights() {
  const today = moment().format('YYYY-MM-DD');
  const [startDate, setStartDate] = useState(moment().startOf('year').format('YYYY-MM-DD'));
  const [endDate, setEndDate] = useState(today);
  const [activeReport, setActiveReport] = useState('preferences');
  const [rows, setRows] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [ageFilter, setAgeFilter] = useState('ทั้งหมด');
  const [sexFilter, setSexFilter] = useState('ทั้งหมด');
  const [preferenceMetric, setPreferenceMetric] = useState('customers');

  useEffect(() => {
    let active = true;
    const endpoint = {
      preferences: server.REPORT_MARKETING_CUSTOMER_PREFERENCES_URL,
      retention: server.REPORT_MARKETING_CUSTOMER_RETENTION_URL,
      affinity: server.REPORT_MARKETING_SERVICE_AFFINITY_URL,
    }[activeReport];
    const query = new URLSearchParams({ startDate, endDate }).toString();

    setIsLoading(true);
    setRows([]);
    httpClient.get(`${endpoint}?${query}`)
      .then((response) => {
        if (!active) return;
        if (response.data.api_result === OK) setRows(response.data.result || []);
        else throw new Error(response.data.error || 'โหลดรายงานไม่สำเร็จ');
      })
      .catch((error) => {
        if (active) Swal.fire('ข้อผิดพลาด', error.response?.data?.error || error.message || 'ไม่สามารถโหลดรายงานได้', 'error');
      })
      .finally(() => { if (active) setIsLoading(false); });

    return () => { active = false; };
  }, [activeReport, startDate, endDate]);

  const updateRange = (nextStart, nextEnd) => {
    if (nextStart && nextEnd && nextStart <= nextEnd) {
      setStartDate(nextStart);
      setEndDate(nextEnd);
    }
  };

  const preferences = useMemo(() => rows
    .filter((row) => (ageFilter === 'ทั้งหมด' || row.age_group === ageFilter)
      && (sexFilter === 'ทั้งหมด' || row.sex === sexFilter))
    .sort((a, b) => Number(b[preferenceMetric]) - Number(a[preferenceMetric]))
    .slice(0, 12), [rows, ageFilter, sexFilter, preferenceMetric]);

  const cohorts = useMemo(() => {
    const grouped = rows.reduce((result, row) => {
      if (!result[row.cohort_month]) result[row.cohort_month] = { name: row.cohort_month, size: Number(row.cohort_size), points: [] };
      result[row.cohort_month].points.push(row);
      return result;
    }, {});
    return Object.values(grouped).slice(-12);
  }, [rows]);

  const affinity = rows.slice(0, 12);

  const preferenceOptions = {
    chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'Prompt, sans-serif', events: { dataPointSelection: (_event, _chart, config) => { const row = preferences[config.dataPointIndex]; if (row) setDetailModal({ title: row.promotion_name, rows: [row], columns: preferenceColumns }); } } },
    plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: '62%' } },
    colors: ['#55C5D9'],
    dataLabels: { enabled: false },
    xaxis: { categories: preferences.map((row, index) => safeLabel(row.promotion_name, safeLabel(row.promotion_category, `บริการ ${index + 1}`))), labels: { formatter: (value) => number(value) } },
    yaxis: { labels: { style: { colors: '#667085', fontSize: '11px' } } },
    tooltip: { y: { formatter: (value) => `${number(value)} ${preferenceMetric === 'customers' ? 'คน' : 'บาท'}` } },
    grid: { borderColor: '#edf0f2', strokeDashArray: 4 },
  };

  const retentionOptions = {
    chart: { type: 'heatmap', toolbar: { show: false }, fontFamily: 'Prompt, sans-serif', events: { dataPointSelection: (_event, _chart, config) => {
      const cohort = cohorts[config.seriesIndex];
      const point = cohort?.points.find((item) => Number(item.month_index) === config.dataPointIndex);
      if (point) setDetailModal({ title: `Cohort ${cohort.name} · เดือนที่ ${point.month_index}`, rows: [point], columns: retentionColumns });
    } } },
    dataLabels: { enabled: true, formatter: (value) => value == null || Number(value) < 0 ? '' : `${Number(value).toFixed(0)}%`, style: { colors: ['#1e2430'], fontSize: '10px' } },
    xaxis: { type: 'category', labels: { style: { colors: '#667085' } } },
    yaxis: { labels: { style: { colors: '#667085', fontSize: '11px' } } },
    plotOptions: { heatmap: { shadeIntensity: 0.45, radius: 3, colorScale: { ranges: [
      { from: -1, to: -1, color: '#F2F4F7', name: 'ยังไม่ครบช่วง' },
      { from: 0, to: 19, color: '#F3D9D2', name: 'ต่ำ' },
      { from: 20, to: 49, color: '#E9C070', name: 'ปานกลาง' },
      { from: 50, to: 100, color: '#88A879', name: 'สูง' },
    ] } } },
    tooltip: { y: { formatter: (value) => Number(value) < 0 ? 'ยังไม่ครบช่วงที่วัด' : `${Number(value || 0).toFixed(1)}% กลับมาใช้บริการในเดือนนั้น` } },
    noData: { text: 'ยังไม่มีข้อมูล Cohort ในช่วงวันที่นี้' },
  };

  const affinityOptions = {
    chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'Prompt, sans-serif', events: { dataPointSelection: (_event, _chart, config) => { const row = affinity[config.dataPointIndex]; if (row) setDetailModal({ title: `${row.first_promotion_name} + ${row.second_promotion_name}`, rows: [row], columns: affinityColumns }); } } },
    plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: '62%' } },
    colors: ['#C5953A'],
    dataLabels: { enabled: false },
    xaxis: { categories: affinity.map((row, index) => `${safeLabel(row.first_promotion_name, `บริการ ${index + 1}`)} + ${safeLabel(row.second_promotion_name, 'ไม่ระบุบริการ')}`), labels: { formatter: (value) => number(value) } },
    yaxis: { labels: { style: { colors: '#667085', fontSize: '10px' } } },
    tooltip: { y: { formatter: (value) => `${number(value)} คน` } },
    grid: { borderColor: '#edf0f2', strokeDashArray: 4 },
  };

  const weightedRetention = (monthIndex) => {
    const matureCohorts = rows.filter((row) => Number(row.month_index) === monthIndex);
    const denominator = matureCohorts.reduce((total, row) => total + Number(row.cohort_size || 0), 0);
    const numerator = matureCohorts.reduce((total, row) => total + Number(row.active_customers || 0), 0);
    return denominator ? `${(numerator * 100 / denominator).toFixed(1)}%` : '—';
  };

  const renderPreferences = () => (
    <>
      <InsightGuide items={[
        'เลือกช่วงอายุและเพศที่ต้องการเจาะกลุ่ม',
        'เลือกจัดอันดับตามจำนวนลูกค้า หรือยอดขาย',
        'กดแท่งกราฟเพื่อดูยอดขายและจำนวนครั้งของบริการนั้น',
      ]} note="จำนวนลูกค้านับแบบไม่ซ้ำภายในบริการแต่ละรายการ" />
      <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
        <label className="insight-filter">ช่วงอายุ<select value={ageFilter} onChange={(event) => setAgeFilter(event.target.value)}>{['ทั้งหมด', ...AGE_GROUPS].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="insight-filter">เพศ<select value={sexFilter} onChange={(event) => setSexFilter(event.target.value)}>{['ทั้งหมด', ...Array.from(new Set(rows.map((row) => row.sex).filter(Boolean)))].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="insight-filter">จัดอันดับตาม<select value={preferenceMetric} onChange={(event) => setPreferenceMetric(event.target.value)}><option value="customers">จำนวนลูกค้า</option><option value="net_sales">ยอดขาย</option></select></label>
      </div>
      <div className="row mb-3">
        <MetricCard label="บริการที่แสดง" value={preferences.length} suffix="รายการ" icon="fa-spa" color="#55C5D9" />
        <MetricCard label="ยอดขายรวม 12 อันดับ" value={preferences.reduce((total, row) => total + Number(row.net_sales || 0), 0)} suffix="บาท" icon="fa-coins" color="#C5953A" money />
        <MetricCard label="กลุ่มอายุที่มีข้อมูล" value={new Set(rows.map((row) => row.age_group)).size} suffix="ช่วง" icon="fa-users" color="#7889B0" />
        <MetricCard label="ช่วงข้อมูล" value={`${moment(startDate).format('DD/MM/YY')} – ${moment(endDate).format('DD/MM/YY')}`} icon="fa-calendar-alt" color="#D98462" />
      </div>
      <ChartCard title="บริการที่ลูกค้าในกลุ่มนี้ใช้มากที่สุด" subtitle="จัดอันดับตามจำนวนลูกค้าไม่ซ้ำ · คลิกแท่งกราฟเพื่อดูข้อมูลสรุป">
        {preferences.length ? <ReactApexChart options={preferenceOptions} series={[{ name: preferenceMetric === 'customers' ? 'ลูกค้า' : 'ยอดขาย', data: preferences.map((row) => safeNumber(row[preferenceMetric])) }]} type="bar" height={Math.max(320, preferences.length * 38)} /> : <EmptyState />}
      </ChartCard>
    </>
  );

  const renderRetention = () => {
    const newCustomers = Object.values(rows.reduce((result, row) => { result[row.cohort_month] = Number(row.cohort_size); return result; }, {})).reduce((sum, size) => sum + size, 0);
    const series = cohorts.map((cohort) => ({ name: cohort.name, data: Array.from({ length: 12 }, (_, monthIndex) => {
      const point = cohort.points.find((item) => Number(item.month_index) === monthIndex);
      return { x: `M${monthIndex}`, y: point ? Number(point.retention_percent) : -1 };
    }) }));
    return (
      <>
        <div className="row mb-3">
          <MetricCard label="ลูกค้าที่เริ่มใช้บริการในช่วงนี้" value={newCustomers} suffix="คน" icon="fa-user-plus" color="#55C5D9" />
          <MetricCard label="กลับมาในเดือนถัดไป" value={weightedRetention(1)} icon="fa-redo-alt" color="#C5953A" />
          <MetricCard label="กลับมาในเดือนที่ 3" value={weightedRetention(3)} icon="fa-chart-line" color="#7889B0" />
          <MetricCard label="กลุ่มตามเดือนแรกที่มา" value={cohorts.length} suffix="กลุ่ม" icon="fa-calendar-alt" color="#D98462" />
        </div>
        <InsightGuide items={[
          'แต่ละแถวคือเดือนแรกที่ลูกค้าเข้ารับบริการ เช่น 2026-01',
          'M0 คือเดือนแรก ใช้เป็นฐาน 100%; M1 คือเดือนถัดไป, M2 คือสองเดือนถัดไป',
          'เปอร์เซ็นต์คือสัดส่วนลูกค้าที่มีประวัติใช้บริการในเดือนนั้น ไม่ใช่อัตราสะสม',
          '0% หมายถึงไม่มีลูกค้ากลับมาในเดือนนั้น; ช่องสีเทาหมายถึงยังไม่ครบเดือนที่วัด',
        ]} note="การ์ดด้านบนคำนวณจาก Cohort ที่มีข้อมูลครบในเดือนที่นำมาเทียบ" />
        <ChartCard title="ลูกค้ากลับมาใช้บริการหลังจากเดือนแรก" subtitle="คลิกช่องที่มีเปอร์เซ็นต์เพื่อดูจำนวนลูกค้าที่กลับมาเทียบกับขนาดกลุ่ม">
          {series.length ? <ReactApexChart options={retentionOptions} series={series} type="heatmap" height={Math.max(340, series.length * 42)} /> : <EmptyState text="ยังไม่มีข้อมูล Cohort ในช่วงวันที่นี้" />}
        </ChartCard>
      </>
    );
  };

  const renderAffinity = () => (
    <>
      <InsightGuide items={[
        'เลือกช่วงวันที่ เพื่อดูประวัติบริการของลูกค้าในช่วงนั้น',
        'กราฟเรียงคู่บริการที่มีลูกค้าคนเดียวกันใช้ทั้งสองบริการมากที่สุด',
        'กดแท่งเพื่อดูจำนวนและสัดส่วนลูกค้า ใช้วางแผนทำ Bundle หรือแนะนำบริการต่อเนื่อง',
      ]} note="การพบคู่บริการไม่ได้แปลว่าใช้ในบิลหรือวันเดียวกัน และจะแสดงคู่ที่พบอย่างน้อย 2 คน" />
      <div className="row mb-3">
        <MetricCard label="คู่บริการที่พบ" value={rows.length} suffix="คู่" icon="fa-link" color="#55C5D9" />
        <MetricCard label="ลูกค้าที่ซื้อร่วมกันสูงสุด" value={affinity[0]?.pair_customers || 0} suffix="คน" icon="fa-users" color="#C5953A" />
        <MetricCard label="สัดส่วนลูกค้าของคู่บริการสูงสุด" value={affinity[0] ? `${Number(affinity[0].support_percent).toFixed(1)}%` : '—'} icon="fa-chart-pie" color="#7889B0" />
        <MetricCard label="ช่วงข้อมูล" value={`${moment(startDate).format('DD/MM/YY')} – ${moment(endDate).format('DD/MM/YY')}`} icon="fa-calendar-alt" color="#D98462" />
      </div>
      <div className="alert alert-light border small text-muted">นับลูกค้าคนเดียวกันที่มีประวัติใช้บริการทั้งสองรายการในช่วงวันที่เลือก ไม่ได้ยืนยันว่าเป็นบิลหรือวันเข้ารับบริการเดียวกัน</div>
      <ChartCard title="คู่บริการที่ลูกค้ามักใช้ร่วมกัน" subtitle="แสดงคู่ที่พบอย่างน้อย 2 คน · คลิกแท่งกราฟเพื่อดูสัดส่วนและจำนวนลูกค้า">
        {affinity.length ? <ReactApexChart options={affinityOptions} series={[{ name: 'ลูกค้าที่ซื้อร่วมกัน', data: affinity.map((row) => safeNumber(row.pair_customers)) }]} type="bar" height={Math.max(320, affinity.length * 40)} /> : <EmptyState text="ยังไม่พบคู่บริการที่มีลูกค้าซื้อร่วมกันอย่างน้อย 2 คน" />}
      </ChartCard>
    </>
  );

  return (
    <div className="customer-insights">
      <div className="card shadow-sm border-0 mb-3 insight-date-card">
        <div className="card-body d-flex flex-wrap align-items-end justify-content-between">
          <div className="d-flex flex-wrap align-items-end">
            <label className="insight-filter">ตั้งแต่วันที่<DatePicker className="form-control form-control-sm" selected={moment(startDate).toDate()} maxDate={moment(endDate).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && updateRange(moment(date).format('YYYY-MM-DD'), endDate)} /></label>
            <label className="insight-filter">ถึงวันที่<DatePicker className="form-control form-control-sm" selected={moment(endDate).toDate()} minDate={moment(startDate).toDate()} maxDate={moment(today).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && updateRange(startDate, moment(date).format('YYYY-MM-DD'))} /></label>
          </div>
          {isLoading && <span className="text-muted small"><i className="fas fa-spinner fa-spin mr-1" />กำลังวิเคราะห์ข้อมูล</span>}
        </div>
      </div>

      <div className="insight-subnav mb-3" role="tablist" aria-label="รายงานวิเคราะห์พฤติกรรมลูกค้า">
        {REPORTS.map((report) => <button key={report.key} type="button" className={activeReport === report.key ? 'active' : ''} onClick={() => setActiveReport(report.key)}><i className={`fas ${report.icon} mr-2`} />{report.label}</button>)}
      </div>

      {activeReport === 'preferences' && renderPreferences()}
      {activeReport === 'retention' && renderRetention()}
      {activeReport === 'affinity' && renderAffinity()}

      {detailModal && <DetailModal detail={detailModal} startDate={startDate} endDate={endDate} onClose={() => setDetailModal(null)} />}
    </div>
  );
}

const preferenceColumns = [
  { label: 'บริการ', key: 'promotion_name' }, { label: 'หมวด', key: 'promotion_category' },
  { label: 'อายุ', key: 'age_group' }, { label: 'เพศ', key: 'sex' },
  { label: 'ลูกค้า', key: 'customers', number: true }, { label: 'ครั้ง', key: 'visits', number: true },
  { label: 'ยอดขาย', key: 'net_sales', money: true },
];
const retentionColumns = [
  { label: 'เดือน Cohort', key: 'cohort_month' }, { label: 'เดือนหลังเริ่มต้น', key: 'month_index', number: true },
  { label: 'ขนาดกลุ่ม', key: 'cohort_size', number: true }, { label: 'กลับมาใช้บริการ', key: 'active_customers', number: true },
  { label: 'อัตรากลับมา', key: 'retention_percent', percent: true },
];
const affinityColumns = [
  { label: 'บริการที่ 1', key: 'first_promotion_name' }, { label: 'บริการที่ 2', key: 'second_promotion_name' },
  { label: 'ลูกค้าที่ซื้อร่วมกัน', key: 'pair_customers', number: true }, { label: 'ลูกค้าทั้งหมด', key: 'total_customers', number: true },
  { label: 'สัดส่วนคู่บริการ', key: 'support_percent', percent: true },
  { label: 'ผู้ใช้บริการ 1 ที่ใช้บริการ 2 ด้วย', key: 'first_to_second_percent', percent: true },
  { label: 'ผู้ใช้บริการ 2 ที่ใช้บริการ 1 ด้วย', key: 'second_to_first_percent', percent: true },
];

function InsightGuide({ items, note }) {
  return <div className="insight-guide mb-3"><div className="insight-guide-heading"><i className="fas fa-lightbulb" /><strong>วิธีอ่านรายงานนี้</strong></div><ol>{items.map((item, index) => <li key={index}>{item}</li>)}</ol>{note && <p>{note}</p>}</div>;
}

function MetricCard({ label, value, suffix, icon, color, money = false }) {
  return <div className="col-xl-3 col-sm-6 mb-2"><div className="insight-metric h-100" style={{ borderLeftColor: color }}><span className="insight-metric-icon" style={{ color, backgroundColor: '#1E2430' }}><i className={`fas ${icon}`} /></span><span className="insight-metric-copy"><small>{label}</small><strong>{money ? <><CurrencyFormat value={value || 0} displayType="text" thousandSeparator decimalScale={0} /> บาท</> : <>{value ?? 0} {suffix}</>}</strong></span></div></div>;
}

function ChartCard({ title, subtitle, children }) {
  return <div className="card insight-chart-card shadow-sm border-0 mb-3"><div className="card-header"><strong>{title}</strong><small>{subtitle}</small></div><div className="card-body">{children}</div></div>;
}

function EmptyState({ text = 'ไม่มีข้อมูลในช่วงวันที่นี้' }) {
  return <div className="text-center text-muted py-5">{text}</div>;
}

function DetailModal({ detail, startDate, endDate, onClose }) {
  return <div className="insight-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="insight-modal" role="dialog" aria-modal="true" aria-labelledby="insight-modal-title">
      <header><div><small>รายละเอียดข้อมูลสรุป</small><h2 id="insight-modal-title">{detail.title}</h2></div><button type="button" aria-label="ปิด" onClick={onClose}><i className="fas fa-times" /></button></header>
      <div className="insight-modal-content"><p className="small text-muted">ช่วง {moment(startDate).format('DD/MM/YYYY')} – {moment(endDate).format('DD/MM/YYYY')} · ไม่มีข้อมูลระบุตัวลูกค้า</p><div className="table-responsive"><table className="table table-hover mb-0"><thead><tr>{detail.columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{detail.rows.map((row, index) => <tr key={`${row.promotion_id || row.cohort_month || row.first_promotion_id || 'row'}-${index}`}>{detail.columns.map((column) => <td key={column.key} className={column.number || column.money || column.percent ? 'text-right' : ''}>{column.money ? <CurrencyFormat value={row[column.key] || 0} displayType="text" thousandSeparator decimalScale={0} /> : column.percent ? `${Number(row[column.key] || 0).toFixed(1)}%` : column.number ? number(row[column.key]) : row[column.key] || '—'}</td>)}</tr>)}</tbody></table></div></div>
      <footer><button className="btn btn-sm btn-dark" onClick={onClose}>ปิด</button></footer>
    </section>
  </div>;
}
