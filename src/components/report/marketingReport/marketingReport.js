import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import CurrencyFormat from 'react-currency-format';
import ReactApexChart from 'react-apexcharts';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment';
import Swal from 'sweetalert2';
import * as FileSaver from 'file-saver';
import * as XLSX from 'xlsx';

import { httpClient } from '../../../utils/HttpClient';
import { OK, server, themeColor1, themeColor2 } from '../../../constants';
import './promotionPerformance.css';
import CustomerMarketingInsights from './CustomerMarketingInsights';

export default function MarketingReport() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'churn';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Tab 1: Inactive / Churn
  const [inactiveDays, setInactiveDays] = useState(60);
  const [inactiveList, setInactiveList] = useState([]);
  const [searchInactive, setSearchInactive] = useState('');

  // Tab 2: Birthday & Anniversary
  const currentMonth = new Date().getMonth() + 1;
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [birthdayList, setBirthdayList] = useState([]);
  const [searchBirthday, setSearchBirthday] = useState('');

  // Tab 3: VIP & RFM Tiering
  const [vipList, setVipList] = useState([]);
  const [vipSummary, setVipSummary] = useState({
    diamond: 0,
    gold: 0,
    silver: 0,
    standard: 0,
    totalRevenue: 0,
  });
  const [selectedTier, setSelectedTier] = useState('ALL');
  const [searchVip, setSearchVip] = useState('');

  // Tab 4: Promotion performance
  const today = moment().format('YYYY-MM-DD');
  const [performanceStartDate, setPerformanceStartDate] = useState(moment().startOf('year').format('YYYY-MM-DD'));
  const [performanceEndDate, setPerformanceEndDate] = useState(today);
  const [performanceRows, setPerformanceRows] = useState([]);
  const [performanceSummary, setPerformanceSummary] = useState({ net_sales: 0, discount_total: 0, visits: 0, customers: 0 });
  const [searchPerformance, setSearchPerformance] = useState('');
  const [promotionDetailModal, setPromotionDetailModal] = useState(null);

  // Loading state
  const [isLoad, setIsLoad] = useState(false);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (activeTab === 'churn') {
      fetchInactiveCustomers(inactiveDays);
    } else if (activeTab === 'birthday') {
      fetchBirthdayCustomers(selectedMonth);
    } else if (activeTab === 'vip') {
      fetchVipTiers();
    } else if (activeTab === 'promotion') {
      fetchPromotionPerformance(performanceStartDate, performanceEndDate);
    }
  }, [activeTab]);

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  // ----------------------------------------------------------------
  // Fetch Functions
  // ----------------------------------------------------------------
  const fetchInactiveCustomers = async (days) => {
    setIsLoad(true);
    try {
      const res = await httpClient.get(`${server.REPORT_MARKETING_INACTIVE_URL}/${days}`);
      if (res.data.api_result === OK) {
        setInactiveList(res.data.result || []);
      }
    } catch (err) {
      console.error(err);
      Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลลูกค้าขาดการติดต่อได้', 'error');
    } finally {
      setIsLoad(false);
    }
  };

  const fetchBirthdayCustomers = async (month) => {
    setIsLoad(true);
    try {
      const res = await httpClient.get(`${server.REPORT_MARKETING_BIRTHDAYS_URL}/${month}`);
      if (res.data.api_result === OK) {
        setBirthdayList(res.data.result || []);
      }
    } catch (err) {
      console.error(err);
      Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลวันเกิด/สมาชิกได้', 'error');
    } finally {
      setIsLoad(false);
    }
  };

  const fetchVipTiers = async () => {
    setIsLoad(true);
    try {
      const res = await httpClient.get(server.REPORT_MARKETING_VIP_URL);
      if (res.data.api_result === OK) {
        setVipList(res.data.result || []);
        if (res.data.summary) {
          setVipSummary(res.data.summary);
        }
      }
    } catch (err) {
      console.error(err);
      Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดข้อมูลเกรดลูกค้า VIP ได้', 'error');
    } finally {
      setIsLoad(false);
    }
  };

  const fetchPromotionPerformance = async (startDate, endDate) => {
    setIsLoad(true);
    try {
      const query = new URLSearchParams({ startDate, endDate }).toString();
      const res = await httpClient.get(`${server.REPORT_MARKETING_PROMOTION_PERFORMANCE_URL}?${query}`);
      if (res.data.api_result === OK) {
        setPerformanceRows(res.data.result || []);
        setPerformanceSummary(res.data.summary || { net_sales: 0, discount_total: 0, visits: 0, customers: 0 });
      }
    } catch (err) {
      console.error(err);
      Swal.fire('ข้อผิดพลาด', 'ไม่สามารถโหลดรายงานประสิทธิภาพโปรโมชั่นได้', 'error');
    } finally {
      setIsLoad(false);
    }
  };

  // ----------------------------------------------------------------
  // Excel Export
  // ----------------------------------------------------------------
  const exportToExcel = (data, fileName) => {
    if (!data || data.length === 0) {
      Swal.fire('ไม่มีข้อมูล', 'ไม่มีข้อมูลสำหรับส่งออก', 'info');
      return;
    }
    const fileType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8';
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = { Sheets: { data: ws }, SheetNames: ['data'] };
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], { type: fileType });
    FileSaver.saveAs(blob, `${fileName}_${moment().format('YYYYMMDD_HHmm')}.xlsx`);
  };

  const monthsTh = [
    { value: 1, label: 'มกราคม' },
    { value: 2, label: 'กุมภาพันธ์' },
    { value: 3, label: 'มีนาคม' },
    { value: 4, label: 'เมษายน' },
    { value: 5, label: 'พฤษภาคม' },
    { value: 6, label: 'มิถุนายน' },
    { value: 7, label: 'กรกฎาคม' },
    { value: 8, label: 'สิงหาคม' },
    { value: 9, label: 'กันยายน' },
    { value: 10, label: 'ตุลาคม' },
    { value: 11, label: 'พฤศจิกายน' },
    { value: 12, label: 'ธันวาคม' },
  ];

  // ----------------------------------------------------------------
  // Tab 1: Render Churn
  // ----------------------------------------------------------------
  const renderChurnTab = () => {
    const filtered = inactiveList.filter((item) => {
      const q = searchInactive.trim().toLowerCase();
      if (!q) return true;
      const fullName = `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase();
      const phone = (item.telephone_number || '').toLowerCase();
      const id = (item.patient_id || '').toLowerCase();
      return fullName.includes(q) || phone.includes(q) || id.includes(q);
    });

    const totalLostSpend = filtered.reduce((acc, c) => acc + parseFloat(c.total_spent || 0), 0);

    return (
      <div>
        {/* Controls & Quick Filter */}
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '14px', background: '#ffffff' }}>
          <div className="card-body py-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between">
              <div className="d-flex flex-wrap align-items-center mb-2 mb-md-0">
                <span className="mr-3 font-weight-bold" style={{ color: '#1E2430' }}>
                  <i className="fas fa-filter mr-1" style={{ color: '#C5953A' }} /> ระยะเวลาที่ไม่ได้มา:
                </span>
                <div className="btn-group btn-group-toggle mr-3 mb-2 mb-sm-0">
                  {[30, 60, 90, 180].map((days) => (
                    <button
                      key={days}
                      type="button"
                      className={`btn btn-sm ${inactiveDays === days ? 'btn-primary' : 'btn-outline-secondary'}`}
                      style={{
                        backgroundColor: inactiveDays === days ? '#1E2430' : 'transparent',
                        borderColor: '#1E2430',
                        color: inactiveDays === days ? '#E9C070' : '#495057',
                        fontWeight: 600,
                      }}
                      onClick={() => {
                        setInactiveDays(days);
                        fetchInactiveCustomers(days);
                      }}
                    >
                      {days} วัน+
                    </button>
                  ))}
                </div>
              </div>

              {/* Search & Export */}
              <div className="d-flex align-items-center">
                <div className="input-group input-group-sm mr-2" style={{ width: '220px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ค้นหาชื่อ / เบอร์ / HN..."
                    value={searchInactive}
                    onChange={(e) => setSearchInactive(e.target.value)}
                  />
                  {searchInactive && (
                    <div className="input-group-append">
                      <button className="btn btn-outline-secondary" onClick={() => setSearchInactive('')}>
                        <i className="fas fa-times" />
                      </button>
                    </div>
                  )}
                </div>
                <button
                  className="btn btn-sm btn-outline-success font-weight-bold"
                  onClick={() => exportToExcel(filtered, `Inactive_Customers_${inactiveDays}days`)}
                >
                  <i className="fas fa-file-excel mr-1" /> Excel
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="row mb-3">
          <div className="col-md-4 col-sm-6 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #E9C070' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#1E2430' }}>
                <i className="fas fa-user-clock fa-lg" style={{ color: '#E9C070' }} />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">ลูกค้าขาดการติดต่อ ({inactiveDays} วันขึ้นไป)</small>
                <h4 className="mb-0 font-weight-bold" style={{ color: '#1E2430' }}>{filtered.length.toLocaleString()} คน</h4>
              </div>
            </div>
          </div>
          <div className="col-md-4 col-sm-6 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #55C5D9' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#55C5D9' }}>
                <i className="fas fa-coins fa-lg" />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">ยอดใช้จ่ายสะสมของกลุ่มนี้</small>
                <h4 className="mb-0 font-weight-bold" style={{ color: '#1E2430' }}>
                  <CurrencyFormat value={totalLostSpend} displayType="text" thousandSeparator decimalScale={0} /> บาท
                </h4>
              </div>
            </div>
          </div>
          <div className="col-md-4 col-sm-12 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #f39c12' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#f39c12' }}>
                <i className="fas fa-bullhorn fa-lg" />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">ข้อเสนอแนะการตลาด (Win-Back)</small>
                <span className="small text-muted">โทรติดต่อ / ส่ง SMS บัตรของขวัญ ดึงลูกค้ากลับมาใช้บริการ</span>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="card shadow-sm border-0" style={{ borderRadius: '16px', overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="table table-hover mb-0 text-center">
              <thead style={{ backgroundColor: '#1E2430', color: '#E9C070' }}>
                <tr>
                  <th style={{ padding: '14px' }}>รหัสคนไข้</th>
                  <th style={{ padding: '14px', textAlign: 'left' }}>ชื่อ - สกุล</th>
                  <th style={{ padding: '14px' }}>เบอร์โทรศัพท์</th>
                  <th style={{ padding: '14px' }}>อายุ / อาชีพ</th>
                  <th style={{ padding: '14px' }}>มาบริการล่าสุด</th>
                  <th style={{ padding: '14px' }}>ไม่ได้มา (วัน)</th>
                  <th style={{ padding: '14px', textAlign: 'right' }}>ยอดใช้จ่ายรวม</th>
                  <th style={{ padding: '14px' }}>ครั้ง</th>
                  <th style={{ padding: '14px' }}>การติดต่อ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-5 text-muted">
                      <i className="fas fa-check-circle fa-2x mb-2 text-success d-block" />
                      ไม่พบข้อมูลลูกค้าที่ขาดการติดต่อในเกณฑ์นี้
                    </td>
                  </tr>
                ) : (
                  filtered.map((item, idx) => (
                    <tr key={idx} style={{ verticalAlign: 'middle' }}>
                      <td className="font-weight-bold">
                        <Link to={`/patient/patient_history/${item.patient_id}`} style={{ color: '#1E2430', textDecoration: 'underline' }}>
                          {item.patient_id}
                        </Link>
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 600 }}>
                        {item.first_name} {item.last_name}
                      </td>
                      <td>
                        <a href={`tel:${item.telephone_number}`} className="badge badge-light border px-2 py-1 font-weight-bold text-dark">
                          <i className="fas fa-phone-alt mr-1 text-success" />
                          {item.telephone_number || '-'}
                        </a>
                      </td>
                      <td>
                        <span className="badge badge-secondary mr-1">{item.age ? `${item.age} ปี` : '-'}</span>
                        <small className="text-muted">{item.job || ''}</small>
                      </td>
                      <td className="text-muted">
                        {item.last_operate_date ? moment(item.last_operate_date).format('DD/MM/YYYY') : '-'}
                      </td>
                      <td>
                        <span
                          className="badge badge-pill px-3 py-1 font-weight-bold"
                          style={{
                            backgroundColor: item.days_inactive >= 90 ? '#ffebe9' : '#fff8e6',
                            color: item.days_inactive >= 90 ? '#d93025' : '#b06000',
                          }}
                        >
                          <i className="far fa-clock mr-1" />
                          {item.days_inactive} วัน
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#C5953A' }}>
                        <CurrencyFormat value={item.total_spent || 0} displayType="text" thousandSeparator decimalScale={0} /> ฿
                      </td>
                      <td>
                        <span className="badge badge-info">{item.total_visits || 0}</span>
                      </td>
                      <td>
                        <Link
                          to={`/patient/patient_history/${item.patient_id}`}
                          className="btn btn-xs btn-outline-primary mr-1"
                          title="ดูประวัติการรักษา"
                        >
                          <i className="fas fa-folder-open mr-1" /> ประวัติ
                        </Link>
                        <a
                          href={`tel:${item.telephone_number}`}
                          className="btn btn-xs btn-success"
                          title="โทรติดต่อ"
                        >
                          <i className="fas fa-phone" />
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ----------------------------------------------------------------
  // Tab 2: Render Birthday
  // ----------------------------------------------------------------
  const renderBirthdayTab = () => {
    const filtered = birthdayList.filter((item) => {
      const q = searchBirthday.trim().toLowerCase();
      if (!q) return true;
      const fullName = `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase();
      const phone = (item.telephone_number || '').toLowerCase();
      const id = (item.patient_id || '').toLowerCase();
      return fullName.includes(q) || phone.includes(q) || id.includes(q);
    });

    const monthLabel = monthsTh.find((m) => m.value === parseInt(selectedMonth))?.label || '';
    const totalMonthSpend = filtered.reduce((acc, c) => acc + parseFloat(c.total_spent || 0), 0);

    return (
      <div>
        {/* Controls */}
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '14px', background: '#ffffff' }}>
          <div className="card-body py-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between">
              <div className="d-flex flex-wrap align-items-center mb-2 mb-md-0">
                <span className="mr-3 font-weight-bold" style={{ color: '#1E2430' }}>
                  <i className="fas fa-birthday-cake mr-1" style={{ color: '#E9C070' }} /> เลือกเดือนเกิด/สมัครสมาชิก:
                </span>
                <select
                  className="form-control form-control-sm"
                  style={{ width: '160px', fontWeight: 600, borderColor: '#C5953A' }}
                  value={selectedMonth}
                  onChange={(e) => {
                    const m = parseInt(e.target.value);
                    setSelectedMonth(m);
                    fetchBirthdayCustomers(m);
                  }}
                >
                  {monthsTh.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Search & Export */}
              <div className="d-flex align-items-center">
                <div className="input-group input-group-sm mr-2" style={{ width: '220px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ค้นหาชื่อ / เบอร์ / HN..."
                    value={searchBirthday}
                    onChange={(e) => setSearchBirthday(e.target.value)}
                  />
                  {searchBirthday && (
                    <div className="input-group-append">
                      <button className="btn btn-outline-secondary" onClick={() => setSearchBirthday('')}>
                        <i className="fas fa-times" />
                      </button>
                    </div>
                  )}
                </div>
                <button
                  className="btn btn-sm btn-outline-success font-weight-bold"
                  onClick={() => exportToExcel(filtered, `Birthday_Customers_Month_${selectedMonth}`)}
                >
                  <i className="fas fa-file-excel mr-1" /> Excel
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="row mb-3">
          <div className="col-md-4 col-sm-6 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #E9C070' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#E9C070' }}>
                <i className="fas fa-gift fa-lg" style={{ color: '#1E2430' }} />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">ลูกค้าประจำเดือน{monthLabel}</small>
                <h4 className="mb-0 font-weight-bold" style={{ color: '#1E2430' }}>{filtered.length.toLocaleString()} คน</h4>
              </div>
            </div>
          </div>
          <div className="col-md-4 col-sm-6 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #55C5D9' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#55C5D9' }}>
                <i className="fas fa-wallet fa-lg" />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">ยอดใช้จ่ายสะสมของกลุ่มนี้</small>
                <h4 className="mb-0 font-weight-bold" style={{ color: '#1E2430' }}>
                  <CurrencyFormat value={totalMonthSpend} displayType="text" thousandSeparator decimalScale={0} /> บาท
                </h4>
              </div>
            </div>
          </div>
          <div className="col-md-4 col-sm-12 mb-2">
            <div className="p-3 bg-white shadow-sm d-flex align-items-center" style={{ borderRadius: '12px', borderLeft: '4px solid #28a745' }}>
              <div className="mr-3 p-3 text-white rounded-circle" style={{ backgroundColor: '#28a745' }}>
                <i className="fas fa-tag fa-lg" />
              </div>
              <div>
                <small className="text-muted d-block font-weight-bold">แคมเปญแนะนำ (Birthday Campaign)</small>
                <span className="small text-muted">มอบส่วนลดพิเศษ หรือ Complimentary Treatment ประจำเดือนเกิด</span>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="card shadow-sm border-0" style={{ borderRadius: '16px', overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="table table-hover mb-0 text-center">
              <thead style={{ backgroundColor: '#1E2430', color: '#E9C070' }}>
                <tr>
                  <th style={{ padding: '14px' }}>รหัสคนไข้</th>
                  <th style={{ padding: '14px', textAlign: 'left' }}>ชื่อ - สกุล</th>
                  <th style={{ padding: '14px' }}>เบอร์โทรศัพท์</th>
                  <th style={{ padding: '14px' }}>เพศ / อายุ</th>
                  <th style={{ padding: '14px' }}>เป็นสมาชิกตั้งแต่</th>
                  <th style={{ padding: '14px', textAlign: 'right' }}>ยอดใช้จ่ายรวม</th>
                  <th style={{ padding: '14px' }}>ครั้ง</th>
                  <th style={{ padding: '14px' }}>มาบริการล่าสุด</th>
                  <th style={{ padding: '14px' }}>แคมเปญ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-5 text-muted">
                      <i className="fas fa-user-slash fa-2x mb-2 text-warning d-block" />
                      ไม่พบข้อมูลลูกค้าสำหรับเดือน{monthLabel}
                    </td>
                  </tr>
                ) : (
                  filtered.map((item, idx) => (
                    <tr key={idx} style={{ verticalAlign: 'middle' }}>
                      <td className="font-weight-bold">
                        <Link to={`/patient/patient_history/${item.patient_id}`} style={{ color: '#1E2430', textDecoration: 'underline' }}>
                          {item.patient_id}
                        </Link>
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 600 }}>
                        {item.first_name} {item.last_name}
                      </td>
                      <td>
                        <a href={`tel:${item.telephone_number}`} className="badge badge-light border px-2 py-1 font-weight-bold text-dark">
                          <i className="fas fa-phone-alt mr-1 text-success" />
                          {item.telephone_number || '-'}
                        </a>
                      </td>
                      <td>
                        <span className="badge badge-secondary mr-1">{item.sex || '-'}</span>
                        <small className="text-muted">{item.age ? `${item.age} ปี` : ''}</small>
                      </td>
                      <td className="text-muted">
                        {item.member_since ? moment(item.member_since).format('DD/MM/YYYY') : '-'}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: '#C5953A' }}>
                        <CurrencyFormat value={item.total_spent || 0} displayType="text" thousandSeparator decimalScale={0} /> ฿
                      </td>
                      <td>
                        <span className="badge badge-info">{item.total_visits || 0}</span>
                      </td>
                      <td className="text-muted">
                        {item.last_operate_date ? moment(item.last_operate_date).format('DD/MM/YYYY') : '-'}
                      </td>
                      <td>
                        <a
                          href={`tel:${item.telephone_number}`}
                          className="btn btn-xs btn-outline-warning mr-1 font-weight-bold"
                          title="ส่งคำอวยพร / มอบสิทธิ์"
                        >
                          <i className="fas fa-gift mr-1" /> อวยพร
                        </a>
                        <Link
                          to={`/patient/patient_history/${item.patient_id}`}
                          className="btn btn-xs btn-outline-primary"
                          title="ดูประวัติ"
                        >
                          <i className="fas fa-folder-open" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // ----------------------------------------------------------------
  // Tab 3: Render VIP Tiers
  // ----------------------------------------------------------------
  const renderVipTab = () => {
    const filtered = vipList.filter((item) => {
      const matchTier = selectedTier === 'ALL' || item.tier === selectedTier;
      if (!matchTier) return false;
      const q = searchVip.trim().toLowerCase();
      if (!q) return true;
      const fullName = `${item.first_name || ''} ${item.last_name || ''}`.toLowerCase();
      const phone = (item.telephone_number || '').toLowerCase();
      const id = (item.patient_id || '').toLowerCase();
      return fullName.includes(q) || phone.includes(q) || id.includes(q);
    });

    const getTierBadge = (tier) => {
      switch (tier) {
        case 'Diamond VIP':
          return (
            <span
              className="badge px-2 py-1 font-weight-bold"
              style={{
                background: 'linear-gradient(135deg, #1E2430 0%, #343a40 100%)',
                color: '#E9C070',
                border: '1px solid #E9C070',
                boxShadow: '0 2px 4px rgba(0,0,0,0.15)',
              }}
            >
              💎 Diamond VIP
            </span>
          );
        case 'Gold VIP':
          return (
            <span
              className="badge px-2 py-1 font-weight-bold"
              style={{
                backgroundColor: '#FFF4D6',
                color: '#B07D1C',
                border: '1px solid #E9C070',
              }}
            >
              🥇 Gold VIP
            </span>
          );
        case 'Silver':
          return (
            <span
              className="badge px-2 py-1 font-weight-bold"
              style={{
                backgroundColor: '#EAEFF5',
                color: '#495057',
                border: '1px solid #CED4DA',
              }}
            >
              🥈 Silver
            </span>
          );
        default:
          return (
            <span className="badge badge-light border text-muted px-2 py-1">
              Standard
            </span>
          );
      }
    };

    return (
      <div>
        {/* VIP Summary Cards */}
        <div className="row mb-4">
          <div className="col-lg-3 col-sm-6 mb-3">
            <div
              className={`p-3 bg-white shadow-sm h-100 ${selectedTier === 'Diamond VIP' ? 'border-primary' : ''}`}
              style={{
                borderRadius: '16px',
                borderTop: '4px solid #1E2430',
                cursor: 'pointer',
                transition: 'all 0.2s',
                backgroundColor: selectedTier === 'Diamond VIP' ? '#F8F9FA' : '#ffffff',
              }}
              onClick={() => setSelectedTier(selectedTier === 'Diamond VIP' ? 'ALL' : 'Diamond VIP')}
            >
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <small className="text-muted font-weight-bold">💎 Diamond VIP (≥ 50,000฿)</small>
                  <h3 className="font-weight-bold mb-0 mt-1" style={{ color: '#1E2430' }}>
                    {vipSummary.diamond.toLocaleString()} <span className="small font-weight-normal">คน</span>
                  </h3>
                </div>
                <div className="p-3 rounded-circle text-white" style={{ backgroundColor: '#1E2430' }}>
                  <i className="fas fa-gem fa-lg" style={{ color: '#E9C070' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-3 col-sm-6 mb-3">
            <div
              className={`p-3 bg-white shadow-sm h-100 ${selectedTier === 'Gold VIP' ? 'border-primary' : ''}`}
              style={{
                borderRadius: '16px',
                borderTop: '4px solid #C5953A',
                cursor: 'pointer',
                transition: 'all 0.2s',
                backgroundColor: selectedTier === 'Gold VIP' ? '#F8F9FA' : '#ffffff',
              }}
              onClick={() => setSelectedTier(selectedTier === 'Gold VIP' ? 'ALL' : 'Gold VIP')}
            >
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <small className="text-muted font-weight-bold">🥇 Gold VIP (≥ 20,000฿)</small>
                  <h3 className="font-weight-bold mb-0 mt-1" style={{ color: '#C5953A' }}>
                    {vipSummary.gold.toLocaleString()} <span className="small font-weight-normal">คน</span>
                  </h3>
                </div>
                <div className="p-3 rounded-circle text-white" style={{ backgroundColor: '#E9C070' }}>
                  <i className="fas fa-crown fa-lg" style={{ color: '#1E2430' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-3 col-sm-6 mb-3">
            <div
              className={`p-3 bg-white shadow-sm h-100 ${selectedTier === 'Silver' ? 'border-primary' : ''}`}
              style={{
                borderRadius: '16px',
                borderTop: '4px solid #55C5D9',
                cursor: 'pointer',
                transition: 'all 0.2s',
                backgroundColor: selectedTier === 'Silver' ? '#F8F9FA' : '#ffffff',
              }}
              onClick={() => setSelectedTier(selectedTier === 'Silver' ? 'ALL' : 'Silver')}
            >
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <small className="text-muted font-weight-bold">🥈 Silver (≥ 10,000฿)</small>
                  <h3 className="font-weight-bold mb-0 mt-1" style={{ color: '#55C5D9' }}>
                    {vipSummary.silver.toLocaleString()} <span className="small font-weight-normal">คน</span>
                  </h3>
                </div>
                <div className="p-3 rounded-circle text-white" style={{ backgroundColor: '#55C5D9' }}>
                  <i className="fas fa-award fa-lg" />
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-3 col-sm-6 mb-3">
            <div
              className={`p-3 bg-white shadow-sm h-100 ${selectedTier === 'Standard' ? 'border-primary' : ''}`}
              style={{
                borderRadius: '16px',
                borderTop: '4px solid #6c757d',
                cursor: 'pointer',
                transition: 'all 0.2s',
                backgroundColor: selectedTier === 'Standard' ? '#F8F9FA' : '#ffffff',
              }}
              onClick={() => setSelectedTier(selectedTier === 'Standard' ? 'ALL' : 'Standard')}
            >
              <div className="d-flex justify-content-between align-items-center">
                <div>
                  <small className="text-muted font-weight-bold">🥉 Standard (&lt; 10,000฿)</small>
                  <h3 className="font-weight-bold mb-0 mt-1" style={{ color: '#6c757d' }}>
                    {vipSummary.standard.toLocaleString()} <span className="small font-weight-normal">คน</span>
                  </h3>
                </div>
                <div className="p-3 rounded-circle text-white" style={{ backgroundColor: '#6c757d' }}>
                  <i className="fas fa-user-friends fa-lg" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '14px', background: '#ffffff' }}>
          <div className="card-body py-3">
            <div className="d-flex flex-wrap align-items-center justify-content-between">
              <div className="d-flex flex-wrap align-items-center mb-2 mb-md-0">
                <span className="mr-3 font-weight-bold" style={{ color: '#1E2430' }}>
                  <i className="fas fa-layer-group mr-1" style={{ color: '#C5953A' }} /> แสดงระดับ:
                </span>
                <div className="btn-group btn-group-sm btn-group-toggle mr-3 mb-2 mb-sm-0">
                  {['ALL', 'Diamond VIP', 'Gold VIP', 'Silver', 'Standard'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`btn ${selectedTier === t ? 'btn-dark font-weight-bold' : 'btn-outline-secondary'}`}
                      onClick={() => setSelectedTier(t)}
                    >
                      {t === 'ALL' ? 'ทั้งหมด' : t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search & Export */}
              <div className="d-flex align-items-center">
                <div className="input-group input-group-sm mr-2" style={{ width: '220px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ค้นหาชื่อ / เบอร์ / HN..."
                    value={searchVip}
                    onChange={(e) => setSearchVip(e.target.value)}
                  />
                  {searchVip && (
                    <div className="input-group-append">
                      <button className="btn btn-outline-secondary" onClick={() => setSearchVip('')}>
                        <i className="fas fa-times" />
                      </button>
                    </div>
                  )}
                </div>
                <button
                  className="btn btn-sm btn-outline-success font-weight-bold"
                  onClick={() => exportToExcel(filtered, `Customer_VIP_Tiers_${selectedTier}`)}
                >
                  <i className="fas fa-file-excel mr-1" /> Excel
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="card shadow-sm border-0" style={{ borderRadius: '16px', overflow: 'hidden' }}>
          <div className="table-responsive">
            <table className="table table-hover mb-0 text-center">
              <thead style={{ backgroundColor: '#1E2430', color: '#E9C070' }}>
                <tr>
                  <th style={{ padding: '14px' }}>รหัสคนไข้</th>
                  <th style={{ padding: '14px', textAlign: 'left' }}>ชื่อ - สกุล</th>
                  <th style={{ padding: '14px' }}>ระดับสมาชิก</th>
                  <th style={{ padding: '14px' }}>เบอร์โทรศัพท์</th>
                  <th style={{ padding: '14px' }}>อาชีพ</th>
                  <th style={{ padding: '14px', textAlign: 'right' }}>ยอดใช้จ่ายรวม</th>
                  <th style={{ padding: '14px' }}>จำนวนครั้ง</th>
                  <th style={{ padding: '14px', textAlign: 'right' }}>เฉลี่ย/ครั้ง</th>
                  <th style={{ padding: '14px' }}>มาบริการล่าสุด</th>
                  <th style={{ padding: '14px' }}>จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="py-5 text-muted">
                      <i className="fas fa-search fa-2x mb-2 text-muted d-block" />
                      ไม่พบข้อมูลลูกค้าในระดับที่เลือก
                    </td>
                  </tr>
                ) : (
                  filtered.map((item, idx) => {
                    const avgSpend = item.total_visits > 0 ? (item.total_spent / item.total_visits) : 0;
                    return (
                      <tr key={idx} style={{ verticalAlign: 'middle' }}>
                        <td className="font-weight-bold">
                          <Link to={`/patient/patient_history/${item.patient_id}`} style={{ color: '#1E2430', textDecoration: 'underline' }}>
                            {item.patient_id}
                          </Link>
                        </td>
                        <td style={{ textAlign: 'left', fontWeight: 600 }}>
                          {item.first_name} {item.last_name}
                        </td>
                        <td>{getTierBadge(item.tier)}</td>
                        <td>
                          <a href={`tel:${item.telephone_number}`} className="badge badge-light border px-2 py-1 font-weight-bold text-dark">
                            <i className="fas fa-phone-alt mr-1 text-success" />
                            {item.telephone_number || '-'}
                          </a>
                        </td>
                        <td className="text-muted small">{item.job || '-'}</td>
                        <td style={{ textAlign: 'right', fontWeight: 700, color: '#C5953A' }}>
                          <CurrencyFormat value={item.total_spent || 0} displayType="text" thousandSeparator decimalScale={0} /> ฿
                        </td>
                        <td>
                          <span className="badge badge-info">{item.total_visits || 0}</span>
                        </td>
                        <td style={{ textAlign: 'right', color: '#55C5D9', fontWeight: 600 }}>
                          <CurrencyFormat value={avgSpend} displayType="text" thousandSeparator decimalScale={0} /> ฿
                        </td>
                        <td className="text-muted">
                          {item.last_visit ? moment(item.last_visit).format('DD/MM/YYYY') : '-'}
                        </td>
                        <td>
                          <Link
                            to={`/patient/patient_history/${item.patient_id}`}
                            className="btn btn-xs btn-outline-primary"
                            title="ดูประวัติ"
                          >
                            <i className="fas fa-folder-open mr-1" /> ประวัติ
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const renderPromotionPerformanceTab = () => {
    const query = searchPerformance.trim().toLowerCase();
    const filtered = performanceRows.filter((row) =>
      !query || `${row.promotion_name || ''} ${row.promotion_category || ''}`.toLowerCase().includes(query)
    );
    const bySales = filtered.slice(0, 10);
    const byCustomers = [...filtered].sort((a, b) => Number(b.customers) - Number(a.customers)).slice(0, 10);
    const byVisits = [...filtered].sort((a, b) => Number(b.visits) - Number(a.visits)).slice(0, 10);
    const byDiscount = [...filtered].sort((a, b) => Number(b.discount_total) - Number(a.discount_total)).slice(0, 10);
    const categoryRows = Object.values(filtered.reduce((groups, row) => {
      const category = row.promotion_category || 'ไม่ระบุหมวด';
      if (!groups[category]) groups[category] = { promotion_category: category, net_sales: 0, visits: 0, customers: 0, discount_total: 0, rows: [] };
      groups[category].net_sales += Number(row.net_sales) || 0;
      groups[category].visits += Number(row.visits) || 0;
      groups[category].customers += Number(row.customers) || 0;
      groups[category].discount_total += Number(row.discount_total) || 0;
      groups[category].rows.push(row);
      return groups;
    }, {})).sort((a, b) => b.net_sales - a.net_sales);

    const openPromotionDetails = (row) => setPromotionDetailModal({ title: row.promotion_name, rows: [row] });
    const openCategoryDetails = (category) => {
      const group = categoryRows.find((item) => item.promotion_category === category);
      if (group) setPromotionDetailModal({ title: `หมวด ${category}`, rows: group.rows });
    };

    const barOptions = (rows, metric, color, unit) => ({
      chart: {
        type: 'bar', toolbar: { show: false }, fontFamily: 'Prompt, sans-serif',
        events: { dataPointSelection: (_event, _chart, config) => { const row = rows[config.dataPointIndex]; if (row) openPromotionDetails(row); } },
      },
      colors: [color],
      plotOptions: { bar: { horizontal: true, borderRadius: 5, barHeight: '62%' } },
      dataLabels: { enabled: false },
      xaxis: { categories: rows.map((row) => row.promotion_name), labels: { formatter: (value) => Number(value).toLocaleString('th-TH') } },
      yaxis: { labels: { style: { colors: '#667085', fontSize: '11px' } } },
      tooltip: { y: { formatter: (value) => `${Number(value).toLocaleString('th-TH')} ${unit}` } },
      grid: { borderColor: '#edf0f2', strokeDashArray: 4 },
      noData: { text: 'ไม่มีข้อมูลในช่วงวันที่นี้' },
    });

    const categoryOptions = {
      chart: { type: 'donut', fontFamily: 'Prompt, sans-serif', events: { dataPointSelection: (_event, _chart, config) => { const row = categoryRows[config.dataPointIndex]; if (row) openCategoryDetails(row.promotion_category); } } },
      labels: categoryRows.map((row) => row.promotion_category),
      colors: ['#C5953A', '#55C5D9', '#7889B0', '#D98462', '#88A879', '#8C77A8', '#D5B967'],
      legend: { position: 'bottom', fontFamily: 'Prompt, sans-serif' },
      dataLabels: { enabled: true, formatter: (value) => `${Number(value).toFixed(0)}%` },
      tooltip: { y: { formatter: (value) => `${Number(value).toLocaleString('th-TH')} บาท` } },
      plotOptions: { bar: {} },
      stroke: { width: 3, colors: ['#fff'] },
    };

    const topSales = filtered[0];
    const topCustomer = byCustomers[0];
    const topDiscount = byDiscount[0];
    const modalRows = promotionDetailModal?.rows || [];

    const updateRange = (startDate, endDate) => {
      setPerformanceStartDate(startDate);
      setPerformanceEndDate(endDate);
      if (startDate && endDate && startDate <= endDate) fetchPromotionPerformance(startDate, endDate);
    };

    return (
      <div>
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: '14px' }}>
          <div className="card-body py-3 d-flex flex-wrap align-items-end justify-content-between">
            <div className="d-flex flex-wrap align-items-end">
              <div className="mr-3 mb-2">
                <label className="small text-muted mb-1 d-block" htmlFor="promotion-performance-start">ตั้งแต่วันที่</label>
                <DatePicker id="promotion-performance-start" className="form-control form-control-sm" selected={moment(performanceStartDate).toDate()} maxDate={moment(performanceEndDate).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && updateRange(moment(date).format('YYYY-MM-DD'), performanceEndDate)} />
              </div>
              <div className="mr-3 mb-2">
                <label className="small text-muted mb-1 d-block" htmlFor="promotion-performance-end">ถึงวันที่</label>
                <DatePicker id="promotion-performance-end" className="form-control form-control-sm" selected={moment(performanceEndDate).toDate()} minDate={moment(performanceStartDate).toDate()} maxDate={moment(today).toDate()} dateFormat="dd/MM/yyyy" onChange={(date) => date && updateRange(performanceStartDate, moment(date).format('YYYY-MM-DD'))} />
              </div>
              <div className="input-group input-group-sm mb-2" style={{ width: '240px' }}>
                <input type="search" className="form-control" placeholder="ค้นหาบริการ / โปรโมชั่น" value={searchPerformance} onChange={(event) => setSearchPerformance(event.target.value)} />
              </div>
            </div>
            <button className="btn btn-sm btn-outline-success font-weight-bold mb-2" onClick={() => exportToExcel(filtered, 'Promotion_Performance')}>
              <i className="fas fa-file-excel mr-1" /> Excel
            </button>
          </div>
        </div>

        <div className="alert alert-light border small text-muted mb-3" role="note">
          ยอดขายคำนวณจากราคาหลังหักส่วนลดในประวัติใช้บริการ ไม่ใช่ยอดเงินรับชำระจากใบเสร็จ · คลิกกราฟเพื่อเปิดรายละเอียด
        </div>

        <div className="row mb-3">
          {[
            { label: 'ยอดขายหลังส่วนลด', value: performanceSummary.net_sales, icon: 'fa-coins', color: '#E9C070', suffix: 'บาท' },
            { label: 'ลูกค้าไม่ซ้ำ', value: performanceSummary.customers, icon: 'fa-users', color: '#55C5D9', suffix: 'คน' },
            { label: 'ครั้งที่ใช้บริการ', value: performanceSummary.visits, icon: 'fa-receipt', color: '#7B8DBA', suffix: 'ครั้ง' },
            { label: 'ส่วนลดรวม', value: performanceSummary.discount_total, icon: 'fa-tags', color: '#E99B70', suffix: 'บาท' },
          ].map((metric) => (
            <div className="col-xl-3 col-sm-6 mb-2" key={metric.label}>
              <div className="p-3 bg-white shadow-sm d-flex align-items-center h-100" style={{ borderRadius: '12px', borderLeft: `4px solid ${metric.color}` }}>
                <div className="mr-3 p-3 rounded-circle" style={{ backgroundColor: '#1E2430', color: metric.color }}><i className={`fas ${metric.icon} fa-lg`} /></div>
                <div><small className="text-muted d-block font-weight-bold">{metric.label}</small><strong style={{ color: '#1E2430', fontSize: '18px' }}><CurrencyFormat value={metric.value || 0} displayType="text" thousandSeparator decimalScale={0} /> <small>{metric.suffix}</small></strong></div>
              </div>
            </div>
          ))}
        </div>

        {filtered.length > 0 && (
          <div className="promotion-insight-strip mb-3">
            <div><span>ยอดขายสูงสุด</span><strong>{topSales?.promotion_name || '—'}</strong><small><CurrencyFormat value={topSales?.net_sales || 0} displayType="text" thousandSeparator decimalScale={0} /> บาท</small></div>
            <div><span>เข้าถึงลูกค้ามากสุด</span><strong>{topCustomer?.promotion_name || '—'}</strong><small>{Number(topCustomer?.customers || 0).toLocaleString('th-TH')} คน</small></div>
            <div><span>ให้ส่วนลดรวมสูงสุด</span><strong>{topDiscount?.promotion_name || '—'}</strong><small><CurrencyFormat value={topDiscount?.discount_total || 0} displayType="text" thousandSeparator decimalScale={0} /> บาท</small></div>
          </div>
        )}

        <div className="row">
          {[
            { title: '10 อันดับยอดขายบริการ/โปรโมชั่น', rows: bySales, field: 'net_sales', series: 'ยอดขายหลังส่วนลด', color: '#C5953A', unit: 'บาท' },
            { title: 'จำนวนลูกค้าไม่ซ้ำตามบริการ', rows: byCustomers, field: 'customers', series: 'ลูกค้า', color: '#55C5D9', unit: 'คน' },
            { title: 'จำนวนครั้งที่ใช้บริการ', rows: byVisits, field: 'visits', series: 'ครั้ง', color: '#7889B0', unit: 'ครั้ง' },
            { title: 'ส่วนลดรวมตามบริการ/โปรโมชั่น', rows: byDiscount, field: 'discount_total', series: 'ส่วนลด', color: '#D98462', unit: 'บาท' },
          ].map((chart) => (
            <div className="col-xl-6 mb-3" key={chart.title}>
              <div className="card promotion-chart-card shadow-sm border-0 h-100">
                <div className="card-header bg-white border-0 pt-3 px-3"><strong>{chart.title}</strong><small>คลิกแท่งกราฟเพื่อดูรายละเอียด</small></div>
                <div className="card-body pt-0">
                  {chart.rows.length ? <div className="promotion-chart-clickable"><ReactApexChart options={barOptions(chart.rows, chart.field, chart.color, chart.unit)} series={[{ name: chart.series, data: chart.rows.map((row) => Number(row[chart.field]) || 0) }]} type="bar" height={Math.max(300, chart.rows.length * 36)} /></div> : <div className="text-center text-muted py-5">ไม่มีข้อมูลในช่วงวันที่นี้</div>}
                </div>
              </div>
            </div>
          ))}
          <div className="col-xl-6 mb-3">
            <div className="card promotion-chart-card shadow-sm border-0 h-100">
              <div className="card-header bg-white border-0 pt-3 px-3"><strong>สัดส่วนยอดขายตามหมวดบริการ</strong><small>คลิกหมวดเพื่อดูรายการโปรโมชั่น</small></div>
              <div className="card-body pt-0">
                {categoryRows.length ? <div className="promotion-chart-clickable"><ReactApexChart options={categoryOptions} series={categoryRows.map((row) => row.net_sales)} type="donut" height={340} /></div> : <div className="text-center text-muted py-5">ไม่มีข้อมูลในช่วงวันที่นี้</div>}
              </div>
            </div>
          </div>
        </div>

        {promotionDetailModal && (
          <div className="promotion-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPromotionDetailModal(null); }}>
            <section className="promotion-detail-modal" role="dialog" aria-modal="true" aria-labelledby="promotion-detail-title">
              <header className="promotion-detail-header">
                <div><small>รายละเอียดข้อมูล</small><h2 id="promotion-detail-title">{promotionDetailModal.title}</h2></div>
                <button type="button" aria-label="ปิดรายละเอียด" onClick={() => setPromotionDetailModal(null)}><i className="fas fa-times" /></button>
              </header>
              <div className="promotion-detail-content">
                <p className="text-muted small">ข้อมูล {moment(performanceStartDate).format('DD/MM/YYYY')} – {moment(performanceEndDate).format('DD/MM/YYYY')} · แสดงเฉพาะข้อมูลสรุป ไม่มีข้อมูลระบุตัวลูกค้า</p>
                <div className="table-responsive">
                  <table className="table table-hover mb-0">
                    <thead><tr><th>บริการ / โปรโมชั่น</th><th>หมวด</th><th className="text-right">ยอดขาย</th><th className="text-right">ครั้ง</th><th className="text-right">ลูกค้า</th><th className="text-right">เฉลี่ย/ครั้ง</th><th className="text-right">ส่วนลด</th></tr></thead>
                    <tbody>{modalRows.map((row) => <tr key={row.promotion_id}><td className="font-weight-bold">{row.promotion_name}</td><td>{row.promotion_category}</td><td className="text-right"><CurrencyFormat value={row.net_sales || 0} displayType="text" thousandSeparator decimalScale={0} /></td><td className="text-right">{Number(row.visits || 0).toLocaleString('th-TH')}</td><td className="text-right">{Number(row.customers || 0).toLocaleString('th-TH')}</td><td className="text-right"><CurrencyFormat value={row.average_per_visit || 0} displayType="text" thousandSeparator decimalScale={0} /></td><td className="text-right"><CurrencyFormat value={row.discount_total || 0} displayType="text" thousandSeparator decimalScale={0} /><small className="d-block text-muted">{Number(row.discount_percent || 0).toFixed(1)}%</small></td></tr>)}</tbody>
                  </table>
                </div>
              </div>
              <footer className="promotion-detail-footer"><button className="btn btn-sm btn-dark" onClick={() => setPromotionDetailModal(null)}>ปิด</button></footer>
            </section>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="content-wrapper" style={{ backgroundColor: '#F4F6F9', minHeight: '100vh' }}>
      {/* Header Banner */}
      <div className="content-header pt-4 pb-3">
        <div className="container-fluid">
          <div className="row align-items-center mb-3">
            <div className="col-sm-6">
              <h1 className="m-0 font-weight-bold" style={{ color: '#1E2430' }}>
                <i className="fas fa-bullhorn mr-2" style={{ color: '#C5953A' }} />
                รายงานการตลาด &amp; วิเคราะห์กลุ่มลูกค้า (Marketing CRM)
              </h1>
              <small className="text-muted">
                เครื่องมือจัดกลุ่มลูกค้า วิเคราะห์โอกาสการขาย และดึงลูกค้ากลับมาใช้บริการซ้ำ
              </small>
            </div>
            <div className="col-sm-6 text-sm-right mt-2 mt-sm-0">
              <span className="badge badge-light border p-2 text-muted">
                <i className="fas fa-sync-alt mr-1" /> ข้อมูลอัปเดตแบบ Realtime
              </span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="card shadow-sm border-0 mb-3" style={{ borderRadius: '16px', overflow: 'hidden' }}>
            <div className="card-body p-2" style={{ backgroundColor: '#ffffff' }}>
              <ul className="nav nav-pills nav-fill">
                <li className="nav-item">
                  <button
                    className={`nav-link text-center font-weight-bold py-2 ${activeTab === 'churn' ? 'active' : ''}`}
                    style={{
                      borderRadius: '12px',
                      backgroundColor: activeTab === 'churn' ? '#1E2430' : 'transparent',
                      color: activeTab === 'churn' ? '#E9C070' : '#495057',
                      transition: 'all 0.3s ease',
                      border: 'none',
                    }}
                    onClick={() => switchTab('churn')}
                  >
                    <i className="fas fa-user-clock mr-2" />
                    1. ลูกค้าขาดการติดต่อ / ลูกค้าหลุด (Churn Risk)
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    className={`nav-link text-center font-weight-bold py-2 ${activeTab === 'birthday' ? 'active' : ''}`}
                    style={{
                      borderRadius: '12px',
                      backgroundColor: activeTab === 'birthday' ? '#1E2430' : 'transparent',
                      color: activeTab === 'birthday' ? '#E9C070' : '#495057',
                      transition: 'all 0.3s ease',
                      border: 'none',
                    }}
                    onClick={() => switchTab('birthday')}
                  >
                    <i className="fas fa-birthday-cake mr-2" />
                    2. ลูกค้าเดือนเกิด / สมาชิก (Birthday &amp; Member)
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    className={`nav-link text-center font-weight-bold py-2 ${activeTab === 'vip' ? 'active' : ''}`}
                    style={{
                      borderRadius: '12px',
                      backgroundColor: activeTab === 'vip' ? '#1E2430' : 'transparent',
                      color: activeTab === 'vip' ? '#E9C070' : '#495057',
                      transition: 'all 0.3s ease',
                      border: 'none',
                    }}
                    onClick={() => switchTab('vip')}
                  >
                    <i className="fas fa-crown mr-2" />
                    3. จัดกลุ่มลูกค้า VIP (VIP &amp; RFM Tiering)
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    className={`nav-link text-center font-weight-bold py-2 ${activeTab === 'promotion' ? 'active' : ''}`}
                    style={{ borderRadius: '12px', backgroundColor: activeTab === 'promotion' ? '#1E2430' : 'transparent', color: activeTab === 'promotion' ? '#E9C070' : '#495057', transition: 'all 0.3s ease', border: 'none' }}
                    onClick={() => switchTab('promotion')}
                  >
                    <i className="fas fa-tags mr-2" />
                    4. ประสิทธิภาพโปรโมชั่น/บริการ
                  </button>
                </li>
                <li className="nav-item">
                  <button
                    className={`nav-link text-center font-weight-bold py-2 ${activeTab === 'insights' ? 'active' : ''}`}
                    style={{ borderRadius: '12px', backgroundColor: activeTab === 'insights' ? '#1E2430' : 'transparent', color: activeTab === 'insights' ? '#E9C070' : '#495057', transition: 'all 0.3s ease', border: 'none' }}
                    onClick={() => switchTab('insights')}
                  >
                    <i className="fas fa-chart-pie mr-2" />
                    5. วิเคราะห์พฤติกรรมลูกค้า
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <section className="content">
        <div className="container-fluid pb-5">
          {isLoad ? (
            <div className="text-center py-5">
              <div className="spinner-border text-warning" role="status" style={{ width: '3rem', height: '3rem' }}>
                <span className="sr-only">กำลังโหลดข้อมูล...</span>
              </div>
              <p className="mt-3 text-muted font-weight-bold">กำลังประมวลผลข้อมูลการตลาด...</p>
            </div>
          ) : (
            <>
              {activeTab === 'churn' && renderChurnTab()}
              {activeTab === 'birthday' && renderBirthdayTab()}
              {activeTab === 'vip' && renderVipTab()}
              {activeTab === 'promotion' && renderPromotionPerformanceTab()}
              {activeTab === 'insights' && <CustomerMarketingInsights />}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
