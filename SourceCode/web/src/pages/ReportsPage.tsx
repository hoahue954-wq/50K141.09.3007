import React, { useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import { formatVND, formatDate } from '../utils/format';
import {
  Calendar,
  Upload,
  AlertCircle,
  CheckCircle,
  FileX,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useToast } from '../context/ToastContext';

type ReportTab = 'revenue' | 'profit';
type RevenuePeriod = 'today' | '7days' | 'month' | 'custom';
type ProfitPeriod = 'this_month' | 'last_month' | 'custom';

function formatMillionVND(val: number): string {
  if (!val || val === 0) return '0 tr';
  const inMillions = val / 1_000_000;
  const formatted = inMillions.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} tr`;
}

function getTicksForMax(maxVal: number): number[] | undefined {
  if (maxVal <= 0) return [0, 20000, 40000, 60000, 80000, 100000];
  if (maxVal <= 100000) {
    return [0, 20000, 40000, 60000, 80000, 100000];
  }
  if (maxVal <= 1000000) {
    return [0, 250000, 500000, 750000, 1000000];
  }
  const step = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const niceMax = Math.ceil(maxVal / step) * step;
  const tickStep = niceMax / 4;
  return [0, tickStep, tickStep * 2, tickStep * 3, niceMax];
}

function parseVNDateString(dStr: string): Date | null {
  if (!dStr) return null;
  const trimmed = dStr.trim();
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length === 3) {
      const day = Number(parts[0]);
      const month = Number(parts[1]);
      const year = Number(parts[2]);
      if (day > 0 && month > 0 && year > 0) return new Date(year, month - 1, day);
    }
  } else if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    if (parts.length === 3) {
      const year = Number(parts[0]);
      const month = Number(parts[1]);
      const day = Number(parts[2]);
      if (day > 0 && month > 0 && year > 0) return new Date(year, month - 1, day);
    }
  }
  return null;
}

export interface MonthDataPoint {
  time: string;
  day: string;
  value: number;
  revenue: number;
  profit: number;
  isPeak: boolean;
  dateStr: string;
}

export function buildMonthContinuousData(
  year: number,
  month: number,
  rawData: Array<{ period?: string; [key: string]: any }>,
  valueKey: string,
  labelKey: 'time' | 'day' = 'time'
): MonthDataPoint[] {
  const totalDays = new Date(year, month, 0).getDate();
  const dataMap = new Map<string, number>();

  for (const item of rawData || []) {
    if (!item.period) continue;
    const parts = item.period.split('-');
    const dStr = parts.length === 3 ? parts[2] : item.period;
    const val = Number(item[valueKey]) || 0;
    dataMap.set(dStr, (dataMap.get(dStr) || 0) + val);
  }

  let maxVal = 0;
  const list: MonthDataPoint[] = [];

  for (let d = 1; d <= totalDays; d++) {
    const dayStr = String(d).padStart(2, '0');
    const val = dataMap.get(dayStr) || 0;
    if (val > maxVal) maxVal = val;
    list.push({
      time: dayStr,
      day: dayStr,
      value: val,
      revenue: val,
      profit: val,
      isPeak: false,
      dateStr: `${year}-${String(month).padStart(2, '0')}-${dayStr}`,
    });
  }

  return list.map((item) => ({
    ...item,
    isPeak: maxVal > 0 && item.value === maxVal,
  }));
}

function vnDateStrToApiStr(vnStr: string): string {
  if (!vnStr) return '';
  const parts = vnStr.trim().split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return vnStr;
}

export const ReportsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const tabParam = (searchParams.get('tab') as ReportTab) || 'revenue';
  const activeTab: ReportTab = tabParam === 'profit' ? 'profit' : 'revenue';

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const todayFormatted = formatDate(now);

  const todayApiStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  // Doanh thu filters (trạng thái input)
  const [revenuePeriod, setRevenuePeriod] = useState<RevenuePeriod>('today');
  const [fromDate, setFromDate] = useState(todayFormatted);
  const [toDate, setToDate] = useState(todayFormatted);

  // Trạng thái lọc thực tế được áp dụng cho dữ liệu và biểu đồ doanh thu
  const [appliedRevenue, setAppliedRevenue] = useState<{
    period: RevenuePeriod;
    from: string;
    to: string;
    year: number;
    month: number;
  }>({
    period: 'today',
    from: todayApiStr,
    to: todayApiStr,
    year: currentYear,
    month: currentMonth,
  });

  const fromDateInputRef = useRef<HTMLInputElement>(null);
  const toDateInputRef = useRef<HTMLInputElement>(null);

  // Lợi nhuận filters
  const [profitPeriod, setProfitPeriod] = useState<ProfitPeriod>('this_month');
  const [selectedProfitMonth, setSelectedProfitMonth] = useState(currentMonth);
  const [selectedProfitYear, setSelectedProfitYear] = useState(currentYear);

  const [costMonth, setCostMonth] = useState(`${String(currentMonth).padStart(2, '0')}/${currentYear}`);
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [excelSuccess, setExcelSuccess] = useState<string | null>(null);

  const costMonthInputRef = useRef<HTMLInputElement>(null);
  const profitMonthInputRef = useRef<HTMLInputElement>(null);

  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();

  // Kiểm tra ngày bắt đầu > ngày kết thúc (Mục 17)
  const parsedFrom = parseVNDateString(fromDate);
  const parsedTo = parseVNDateString(toDate);
  const isDateRangeInvalid =
    parsedFrom !== null &&
    parsedTo !== null &&
    parsedFrom.getTime() > parsedTo.getTime();

  // Query dữ liệu doanh thu từ API dựa trên appliedRevenue
  const {
    data: revenueReport,
    refetch: refetchRevenue,
  } = useQuery({
    queryKey: ['revenue-report', appliedRevenue.from, appliedRevenue.to, 'day'],
    queryFn: () => api.reports.getRevenueReport(appliedRevenue.from, appliedRevenue.to, 'day'),
    enabled: !isDateRangeInvalid,
  });

  const {
    data: dailyReport,
    refetch: refetchDaily,
  } = useQuery({
    queryKey: ['daily-report', appliedRevenue.from],
    queryFn: () => api.reports.getDailyReport(appliedRevenue.from),
    enabled: !isDateRangeInvalid && appliedRevenue.period === 'today',
  });

  // Kiểm tra tháng báo cáo lợi nhuận > tháng hiện tại (Mục 24)
  const isFutureReportMonth =
    selectedProfitYear > currentYear ||
    (selectedProfitYear === currentYear && selectedProfitMonth > currentMonth);

  // Kiểm tra tháng nhập chi phí Excel > tháng hiện tại (Mục 25)
  const parseCostMonth = () => {
    if (!costMonth) return { m: currentMonth, y: currentYear, isFuture: false };
    const parts = costMonth.includes('/') ? costMonth.split('/') : costMonth.split('-');
    let m = Number(parts[0]);
    let y = Number(parts[1]);
    if (parts[0] && parts[0].length === 4) {
      y = Number(parts[0]);
      m = Number(parts[1]);
    } else if (y < 100) {
      y = 2000 + y;
    }
    const isFuture = !isNaN(m) && !isNaN(y) && (y > currentYear || (y === currentYear && m > currentMonth));
    return { m, y, isFuture };
  };
  const { isFuture: isCostMonthFuture } = parseCostMonth();

  // Query dữ liệu lợi nhuận tháng từ API
  const {
    data: monthlyReport,
    refetch: refetchMonthly,
  } = useQuery({
    queryKey: ['monthly-report', selectedProfitYear, selectedProfitMonth],
    queryFn: () => api.reports.getMonthlyReport(selectedProfitYear, selectedProfitMonth),
    enabled: !isFutureReportMonth,
  });

  // Query chi tiết lợi nhuận từng ngày từ API profit
  const profitFrom = `${selectedProfitYear}-${String(selectedProfitMonth).padStart(2, '0')}-01`;
  const profitLastDayNum = new Date(Date.UTC(selectedProfitYear, selectedProfitMonth, 0)).getUTCDate();
  const profitTo = `${selectedProfitYear}-${String(selectedProfitMonth).padStart(2, '0')}-${String(profitLastDayNum).padStart(2, '0')}`;

  const {
    data: profitReport,
  } = useQuery({
    queryKey: ['profit-report', profitFrom, profitTo],
    queryFn: () => api.reports.getProfitReport(profitFrom, profitTo, 'day'),
    enabled: !isFutureReportMonth,
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!excelFile) {
        throw new Error('Vui lòng chọn tệp Excel để nhập chi phí.');
      }
      if (!excelFile.name.toLowerCase().endsWith('.xlsx')) {
        throw new Error('File Excel không hợp lệ, vui lòng kiểm tra lại!');
      }
      if (isCostMonthFuture) {
        throw new Error('Tháng lựa chọn không hợp lệ, vui lòng chọn lại!');
      }
      return api.reports.importExpenses(excelFile, costMonth.trim() || undefined);
    },
    onSuccess: (data) => {
      setExcelError(null);
      setExcelSuccess('Nhập chi phí thành công');
      showSuccess(data.message || 'Nhập chi phí thành công');
      setExcelFile(null);
      queryClient.invalidateQueries({ queryKey: ['monthly-report'] });
      queryClient.invalidateQueries({ queryKey: ['profit-report'] });
      queryClient.invalidateQueries({ queryKey: ['revenue-report'] });
    },
    onError: (err: any) => {
      setExcelSuccess(null);
      setExcelError('File Excel không hợp lệ, vui lòng kiểm tra lại!');
      showError(err.message || 'File Excel không hợp lệ, vui lòng kiểm tra lại!');
    },
  });

  const handleUploadExcel = (e: React.FormEvent) => {
    e.preventDefault();
    setExcelError(null);
    setExcelSuccess(null);
    if (!excelFile) {
      setExcelError('File Excel không hợp lệ, vui lòng kiểm tra lại!');
      return;
    }
    if (isCostMonthFuture) {
      setExcelError('Tháng lựa chọn không hợp lệ, vui lòng chọn lại!');
      return;
    }
    importMutation.mutate();
  };

  // Dữ liệu biểu đồ doanh thu
  let rawRevenueData: MonthDataPoint[] = [];
  if (appliedRevenue.period === 'today') {
    if (dailyReport?.hourlyRevenue && dailyReport.hourlyRevenue.length > 0) {
      rawRevenueData = dailyReport.hourlyRevenue.map((b: any) => ({
        time: b.time,
        day: b.time,
        value: b.revenue,
        revenue: b.revenue,
        profit: 0,
        isPeak: false,
        dateStr: appliedRevenue.from,
      }));
    } else {
      const currentHcmHour = Number(new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(now));
      const lastBucketStart = currentHcmHour < 6 ? 6 : (currentHcmHour % 2 === 0 ? currentHcmHour : currentHcmHour - 1);

      const buckets: MonthDataPoint[] = [];
      for (let h = 6; h <= lastBucketStart; h += 2) {
        const timeLabel = `${String(h).padStart(2, '0')}h`;
        buckets.push({
          time: timeLabel,
          day: timeLabel,
          value: 0,
          revenue: 0,
          profit: 0,
          isPeak: false,
          dateStr: appliedRevenue.from,
        });
      }

      const paidInvoices = (dailyReport?.invoices ?? []).filter(
        (inv: any) => inv.status === 'paid' || inv.status === 'completed'
      );
      for (const inv of paidInvoices) {
        const invDate = new Date(inv.paid_at || inv.created_at);
        const invHour = Number(new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: 'numeric',
          hourCycle: 'h23',
        }).format(invDate));
        const bucketHour = invHour < 6
          ? 6
          : Math.min(lastBucketStart, invHour % 2 === 0 ? invHour : invHour - 1);
        const bucketIdx = Math.floor((bucketHour - 6) / 2);
        if (buckets[bucketIdx]) {
          const amt = Number(inv.total_amount) || 0;
          buckets[bucketIdx].value += amt;
          buckets[bucketIdx].revenue += amt;
        }
      }
      rawRevenueData = buckets;
    }
  } else if (appliedRevenue.period === 'month') {
    rawRevenueData = buildMonthContinuousData(
      appliedRevenue.year,
      appliedRevenue.month,
      revenueReport?.data ?? [],
      'revenue',
      'time'
    );
  } else {
    rawRevenueData = (revenueReport?.data ?? []).map((item) => {
      const parts = item.period.split('-');
      const label = parts.length === 3 ? `${parts[2]}/${parts[1]}` : item.period;
      return {
        time: label,
        day: label,
        value: item.revenue,
        revenue: item.revenue,
        profit: 0,
        isPeak: false,
        dateStr: item.period,
      };
    });
  }

  const maxRevenue = Math.max(0, ...rawRevenueData.map((d) => d.value));
  const currentRevenueData = rawRevenueData.map((d) => ({
    ...d,
    isPeak: maxRevenue > 0 && d.value === maxRevenue,
  }));

  // Mục 16: Tổng các ngày trong biểu đồ phải BẰNG tổng doanh thu hiển thị trên thẻ
  const calculatedChartSum = currentRevenueData.reduce((sum, item) => sum + item.value, 0);
  const totalRevenueVal = isDateRangeInvalid
    ? 0
    : appliedRevenue.period === 'today'
    ? (dailyReport?.totalRevenue ?? calculatedChartSum)
    : revenueReport?.data && revenueReport.data.length > 0
    ? calculatedChartSum
    : revenueReport?.summary?.total_revenue ?? 0;

  const totalOrdersVal = isDateRangeInvalid
    ? 0
    : revenueReport?.summary?.invoice_count ?? (appliedRevenue.period === 'today' ? (dailyReport?.invoices?.length ?? 0) : 0);

  const totalItemsVal = isDateRangeInvalid
    ? 0
    : appliedRevenue.period === 'today'
    ? (dailyReport?.invoices ?? []).reduce((sum, inv) => sum + (inv.items ?? []).reduce((s, it) => s + it.quantity, 0), 0)
    : (monthlyReport?.soldProducts ?? []).reduce((sum, p) => sum + p.quantity, 0);

  const currentRevenueStats = {
    total: totalRevenueVal,
    orders: totalOrdersVal,
    items: totalItemsVal,
  };

  // Dữ liệu lợi nhuận từng ngày từ API (LỖI 3: Dùng chung hàm buildMonthContinuousData)
  const dailyProfitData = buildMonthContinuousData(
    selectedProfitYear,
    selectedProfitMonth,
    profitReport?.data ?? [],
    'net_profit',
    'day'
  );
  const maxProfit = Math.max(0, ...dailyProfitData.map((d) => d.profit));

  const monthlyRevenue = monthlyReport?.totalRevenue ?? profitReport?.summary?.revenue ?? 0;
  const monthlyExpenses = monthlyReport?.totalExpenses ?? profitReport?.summary?.expenses ?? 0;
  const monthlyCost = monthlyReport?.totalCostOfGoodsSold ?? profitReport?.summary?.cost_of_goods_sold ?? 0;
  const monthlyProfit = monthlyReport?.netProfit ?? profitReport?.summary?.net_profit ?? (monthlyRevenue - (monthlyCost + monthlyExpenses));

  // Kiểm tra tháng có dữ liệu kinh doanh không (Mục 23)
  const hasMonthlyBusinessData =
    !isFutureReportMonth &&
    (monthlyRevenue > 0 || monthlyCost > 0 || monthlyProfit !== 0 || monthlyExpenses > 0);

  const handleSelectRevenuePeriod = (period: RevenuePeriod) => {
    setRevenuePeriod(period);
    if (period === 'today') {
      setFromDate(todayFormatted);
      setToDate(todayFormatted);
      setAppliedRevenue({
        period: 'today',
        from: todayApiStr,
        to: todayApiStr,
        year: currentYear,
        month: currentMonth,
      });
    } else if (period === '7days') {
      const d = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      const from7Formatted = formatDate(d);
      const from7Api = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(d);
      setFromDate(from7Formatted);
      setToDate(todayFormatted);
      setAppliedRevenue({
        period: '7days',
        from: from7Api,
        to: todayApiStr,
        year: currentYear,
        month: currentMonth,
      });
    } else if (period === 'month') {
      const first = new Date(currentYear, currentMonth - 1, 1);
      const last = new Date(currentYear, currentMonth, 0);
      const firstFormatted = formatDate(first);
      const lastFormatted = formatDate(last);
      const firstDayNum = '01';
      const lastDayNum = String(last.getDate()).padStart(2, '0');
      const firstApi = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${firstDayNum}`;
      const lastApi = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${lastDayNum}`;
      setFromDate(firstFormatted);
      setToDate(lastFormatted);
      setAppliedRevenue({
        period: 'month',
        from: firstApi,
        to: lastApi,
        year: currentYear,
        month: currentMonth,
      });
    }
  };

  const handleApplyRevenue = () => {
    if (isDateRangeInvalid || !parsedFrom || !parsedTo) {
      return;
    }
    const fromApi = vnDateStrToApiStr(fromDate);
    const toApi = vnDateStrToApiStr(toDate);

    setAppliedRevenue({
      period: revenuePeriod,
      from: fromApi,
      to: toApi,
      year: parsedFrom.getFullYear(),
      month: parsedFrom.getMonth() + 1,
    });
    refetchRevenue();
    refetchDaily();
  };

  const handleSelectProfitPeriod = (period: 'this_month' | 'last_month') => {
    setProfitPeriod(period);
    if (period === 'this_month') {
      setSelectedProfitMonth(currentMonth);
      setSelectedProfitYear(currentYear);
    } else {
      setSelectedProfitMonth(currentMonth === 1 ? 12 : currentMonth - 1);
      setSelectedProfitYear(currentMonth === 1 ? currentYear - 1 : currentYear);
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-[var(--color-primary)]">
          {activeTab === 'revenue' ? 'Báo cáo doanh thu' : 'Báo cáo lợi nhuận'}
        </h1>
      </div>

      {/* ==================================================================== */}
      {/* 1. TAB BÁO CÁO DOANH THU (Mục 14-18) */}
      {/* ==================================================================== */}
      {activeTab === 'revenue' && (
        <div className="space-y-6">
          {/* Card Bộ lọc thời gian (img03 -> img04) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-sm font-bold text-slate-800 shrink-0">
                Thời gian báo cáo
              </span>
              <div className="flex flex-wrap gap-2 items-center">
                {(
                  [
                    { id: 'today', label: 'Hôm nay' },
                    { id: '7days', label: '7 ngày qua' },
                    { id: 'month', label: 'Theo tháng' },
                    { id: 'custom', label: 'Tùy chọn' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => handleSelectRevenuePeriod(t.id)}
                    className={`px-4 py-2 rounded-xl text-xs transition-colors ${
                      revenuePeriod === t.id
                        ? 'bg-[#FFF3CD] text-[#0056B3] font-bold border border-[#FFE69C]'
                        : 'bg-white text-[#64748B] border border-slate-200 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Hàng 2: Từ ngày, Đến ngày và Xem báo cáo (Luôn hiển thị) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <span className="text-xs sm:text-sm font-medium text-slate-700 shrink-0">Từ ngày</span>
              <div className="relative w-40 sm:w-48">
                <input
                  type="text"
                  value={fromDate}
                  readOnly
                  onClick={() => {
                    try {
                      fromDateInputRef.current?.showPicker();
                    } catch {
                      fromDateInputRef.current?.focus();
                    }
                  }}
                  className={`w-full px-3 py-2 pr-9 rounded-xl border text-sm outline-none bg-white cursor-pointer ${
                    isDateRangeInvalid ? 'border-red-500 bg-red-50/20' : 'border-slate-200 focus:border-blue-600'
                  }`}
                />
                <Calendar
                  className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none"
                />
                <input
                  type="date"
                  ref={fromDateInputRef}
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.value) {
                      const [y, m, d] = e.target.value.split('-');
                      setFromDate(`${d}/${m}/${y}`);
                      setRevenuePeriod('custom');
                    }
                  }}
                />
              </div>

              <span className="text-xs sm:text-sm font-medium text-slate-700 shrink-0">Đến ngày</span>
              <div className="relative w-40 sm:w-48">
                <input
                  type="text"
                  value={toDate}
                  readOnly
                  onClick={() => {
                    try {
                      toDateInputRef.current?.showPicker();
                    } catch {
                      toDateInputRef.current?.focus();
                    }
                  }}
                  className={`w-full px-3 py-2 pr-9 rounded-xl border text-sm outline-none bg-white cursor-pointer ${
                    isDateRangeInvalid ? 'border-red-500 bg-red-50/20' : 'border-slate-200 focus:border-blue-600'
                  }`}
                />
                <Calendar
                  className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none"
                />
                <input
                  type="date"
                  ref={toDateInputRef}
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.value) {
                      const [y, m, d] = e.target.value.split('-');
                      setToDate(`${d}/${m}/${y}`);
                      setRevenuePeriod('custom');
                    }
                  }}
                />
              </div>

              <button
                type="button"
                onClick={handleApplyRevenue}
                disabled={isDateRangeInvalid}
                className="px-6 py-2.5 bg-[#0056B3] hover:bg-[#00458F] text-white text-sm font-bold rounded-xl shadow-xs transition-colors shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                Xem báo cáo
              </button>
            </div>

            {/* Thông báo lỗi khi ngày bắt đầu > ngày kết thúc (Mục 17 - image25) */}
            {isDateRangeInvalid && (
              <p className="mt-2 text-xs font-semibold text-red-600 flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Khoảng thời gian lựa chọn không hợp lệ, vui lòng chọn lại!
              </p>
            )}
          </div>

          {/* Khi ngày hợp lệ: hiển thị các thẻ thống kê và biểu đồ */}
          {!isDateRangeInvalid && (
            <>
              {/* 3 Thẻ thống kê */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {/* Card 1: Tổng doanh thu (màu vàng nhạt đặc trưng) */}
                <div className="bg-amber-100/70 rounded-xl border border-amber-200/80 p-5">
                  <p className="text-xs text-slate-600 font-semibold">Tổng doanh thu</p>
                  <p className="text-3xl font-black text-[var(--color-primary)] mt-1">
                    {formatVND(currentRevenueStats.total)}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Tổng tiền hóa đơn đã thanh toán
                  </p>
                </div>

                {/* Card 2: Số lượng đơn hàng */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <p className="text-xs text-slate-600 font-semibold">Số lượng đơn hàng</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">
                    {currentRevenueStats.orders}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Đơn hàng thanh toán thành công
                  </p>
                </div>

                {/* Card 3: Sản phẩm đã bán */}
                <div className="bg-white rounded-xl border border-slate-200 p-5">
                  <p className="text-xs text-slate-600 font-semibold">Sản phẩm đã bán</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1">
                    {currentRevenueStats.items.toLocaleString('vi-VN')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Tổng số lượng sản phẩm
                  </p>
                </div>
              </div>

              {/* Biểu đồ Doanh thu (Mục 16 & Mục 18) */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-800">
                    {revenuePeriod === 'today' ? 'Doanh thu trong ngày' : 'Doanh thu theo ngày'}
                  </h2>
                  <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                    <span className="w-3 h-3 bg-[var(--color-primary)] rounded-xs inline-block" />
                    <span>Doanh thu (VNĐ)</span>
                  </div>
                </div>

                {/* Trạng thái không có dữ liệu doanh thu (Mục 18 - image26) */}
                {currentRevenueData.length === 0 || maxRevenue === 0 ? (
                  <div className="h-80 w-full flex flex-col items-center justify-center text-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <FileX className="w-7 h-7" />
                    </div>
                    <p className="font-bold text-slate-800 text-sm">
                      Không có dữ liệu doanh thu trong khoảng thời gian này
                    </p>
                  </div>
                ) : (
                  <div className="h-80 w-full pt-4">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={currentRevenueData}
                        margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                        <XAxis
                          dataKey="time"
                          stroke="#64748B"
                          fontSize={10}
                          tickLine={false}
                          interval={0}
                        />
                        <YAxis
                          stroke="#64748B"
                          fontSize={12}
                          tickLine={false}
                          ticks={getTicksForMax(maxRevenue)}
                          domain={[0, getTicksForMax(maxRevenue) ? getTicksForMax(maxRevenue)![getTicksForMax(maxRevenue)!.length - 1] : 'auto']}
                          tickFormatter={formatMillionVND}
                        />
                        <Tooltip
                          cursor={false}
                          formatter={(value: any) => [formatVND(Number(value) || 0), 'Doanh thu']}
                          labelFormatter={(label) =>
                            appliedRevenue.period === 'month'
                              ? `Ngày: ${label}/${String(appliedRevenue.month).padStart(2, '0')}/${appliedRevenue.year}`
                              : `Thời gian: ${label}`
                          }
                        />
                        <Bar
                          dataKey="value"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={appliedRevenue.period === 'month' ? 14 : 36}
                        >
                          {currentRevenueData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.isPeak ? '#0056B3' : '#73A6DD'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* 2. TAB BÁO CÁO LỢI NHUẬN (Mục 19-25) */}
      {/* ==================================================================== */}
      {activeTab === 'profit' && (
        <div className="space-y-6">
          {/* Card 1: Nhập dữ liệu chi phí từ Excel (Mục 19, 22, 25 - image28, 34, 35, 36, 39) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-800">Nhập dữ liệu chi phí</h2>
            <form onSubmit={handleUploadExcel} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Ô chọn tháng/năm có icon cuốn lịch bên TRÁI (Mục 19 & 20) */}
                <div className="relative w-full sm:w-40 shrink-0">
                  <Calendar
                    onClick={() => {
                      try {
                        costMonthInputRef.current?.showPicker();
                      } catch {
                        costMonthInputRef.current?.focus();
                      }
                    }}
                    className="w-4 h-4 text-slate-400 absolute left-3 top-3 cursor-pointer z-10"
                  />
                  <input
                    type="text"
                    value={costMonth}
                    onClick={() => {
                      try {
                        costMonthInputRef.current?.showPicker();
                      } catch {
                        costMonthInputRef.current?.focus();
                      }
                    }}
                    onChange={(e) => {
                      setCostMonth(e.target.value);
                      setExcelError(null);
                    }}
                    placeholder="mm/yyyy"
                    className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm outline-none cursor-pointer ${
                      isCostMonthFuture
                        ? 'border-red-500 bg-red-50/20'
                        : 'border-slate-200 focus:border-blue-600'
                    }`}
                  />
                  <input
                    type="month"
                    ref={costMonthInputRef}
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.value) {
                        const [y, m] = e.target.value.split('-');
                        setCostMonth(`${m}/${y}`);
                        setExcelError(null);
                      }
                    }}
                  />
                </div>

                {/* Khung kéo thả file Excel (Mục 19, 22 - img13, img14, img17) */}
                <label
                  className={`flex-1 border rounded-xl px-4 py-2 flex items-center gap-2.5 text-xs cursor-pointer transition-colors ${
                    excelError && !isCostMonthFuture
                      ? 'border-dashed border-red-500 bg-[#FEF2F2] text-red-600'
                      : 'border-slate-200 bg-[#F4F6F9] text-[#94A3B8] hover:bg-slate-100/80'
                  }`}
                >
                  <Upload
                    className={`w-4 h-4 shrink-0 ${
                      excelError && !isCostMonthFuture ? 'text-red-500' : 'text-[#94A3B8]'
                    }`}
                  />
                  <span
                    className={`truncate ${
                      excelError && !isCostMonthFuture ? 'text-red-600 font-medium' : ''
                    }`}
                  >
                    {excelFile
                      ? `${excelFile.name} • ${Math.round(excelFile.size / 1024)} KB`
                      : 'Kéo thả file Excel hoặc chọn tệp để nhập dữ liệu chi phí'}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    onChange={(e) => {
                      setExcelFile(e.target.files?.[0] || null);
                      setExcelError(null);
                      setExcelSuccess(null);
                    }}
                  />
                </label>

                {/* Nút Nhập Excel với icon Upload (Mục 19 - image28) */}
                <button
                  type="submit"
                  disabled={importMutation.isPending}
                  className="inline-flex items-center justify-center gap-1.5 px-6 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-bold rounded-xl shadow-xs transition-colors shrink-0 disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>{importMutation.isPending ? 'Đang nhập...' : 'Nhập Excel'}</span>
                </button>
              </div>

              {/* Thông báo lỗi khi chọn tháng lớn hơn hiện tại (Mục 25 - image39) */}
              {isCostMonthFuture && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1.5 pt-1">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>Tháng lựa chọn không hợp lệ, vui lòng chọn lại!</span>
                </p>
              )}

              {/* Thông báo lỗi file Excel (Mục 4 - img16 -> img17) */}
              {excelError && !isCostMonthFuture && (
                <p className="text-xs text-red-600 font-semibold flex items-center gap-1.5 pt-1">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>File Excel không hợp lệ, vui lòng kiểm tra lại!</span>
                </p>
              )}

              {/* Thông báo thành công dưới ô tháng/năm (Mục 22 - image35) */}
              {excelSuccess && (
                <p className="text-xs text-emerald-600 font-semibold flex items-center gap-1.5 pt-1">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>{excelSuccess}</span>
                </p>
              )}
            </form>
          </div>

          {/* Card 2: Lọc thời gian báo cáo (Mục 5 - img18 -> img19) */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center gap-4">
              <label className="text-xs font-bold text-slate-800">
                Thời gian báo cáo
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectProfitPeriod('this_month')}
                  className={`px-4 py-1.5 rounded-xl text-xs transition-colors ${
                    profitPeriod === 'this_month'
                      ? 'bg-[#FFF3CD] text-[#0056B3] border border-amber-300 font-bold'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Tháng này
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectProfitPeriod('last_month')}
                  className={`px-4 py-1.5 rounded-xl text-xs transition-colors ${
                    profitPeriod === 'last_month'
                      ? 'bg-[#FFF3CD] text-[#0056B3] border border-amber-300 font-bold'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Tháng trước
                </button>
              </div>
            </div>

            {/* Cảnh báo chưa có chi phí tháng này (Mục 5 - img19) */}
            {monthlyExpenses === 0 && !isFutureReportMonth && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5 pt-0.5">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>Chưa có dữ liệu chi phí của tháng này, vui lòng nhập chi phí!</span>
              </p>
            )}

            {/* Dòng chọn tháng: icon Calendar bên TRÁI, nút Xem báo cáo bên cạnh */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
              <div className="relative w-full sm:w-64">
                <Calendar
                  onClick={() => {
                    try {
                      profitMonthInputRef.current?.showPicker();
                    } catch {
                      profitMonthInputRef.current?.focus();
                    }
                  }}
                  className="w-4 h-4 text-slate-400 absolute left-3 top-3 cursor-pointer z-10"
                />
                <input
                  type="text"
                  value={`Tháng ${selectedProfitMonth}, ${selectedProfitYear}`}
                  readOnly
                  onClick={() => {
                    try {
                      profitMonthInputRef.current?.showPicker();
                    } catch {
                      profitMonthInputRef.current?.focus();
                    }
                  }}
                  className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm bg-white cursor-pointer ${
                    isFutureReportMonth || monthlyExpenses === 0
                      ? 'border-red-500 text-slate-800'
                      : 'border-slate-200 text-slate-800'
                  }`}
                />
                <input
                  type="month"
                  ref={profitMonthInputRef}
                  className="sr-only"
                  onChange={(e) => {
                    if (e.target.value) {
                      const [y, m] = e.target.value.split('-').map(Number);
                      setSelectedProfitYear(y);
                      setSelectedProfitMonth(m);
                      setProfitPeriod('custom');
                    }
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => refetchMonthly()}
                className="w-full sm:w-auto px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-sm font-bold rounded-xl shadow-xs transition-colors shrink-0"
              >
                Xem báo cáo
              </button>
            </div>

            {/* Thông báo lỗi khi chọn thời gian báo cáo lớn hơn hiện tại (Mục 24 - image38) */}
            {isFutureReportMonth && (
              <p className="text-xs font-semibold text-red-600 flex items-center gap-1.5 pt-1">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                Khoảng thời gian lựa chọn không hợp lệ, vui lòng chọn lại!
              </p>
            )}
          </div>

          {/* Khi thời gian hợp lệ: kiểm tra xem có dữ liệu kinh doanh hay không */}
          {!isFutureReportMonth && (
            <>
              {/* Mục 23: Không có dữ liệu kinh doanh trong tháng (image37) */}
              {!hasMonthlyBusinessData ? (
                <div className="bg-white rounded-xl border border-slate-200 p-16 flex flex-col items-center justify-center text-center gap-3">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <FileX className="w-7 h-7" />
                  </div>
                  <p className="font-bold text-slate-800 text-sm">
                    Không có dữ liệu lợi nhuận trong tháng này
                  </p>
                </div>
              ) : (
                <>
                  {/* 4 Thẻ thống kê Lợi nhuận (Mục 21 - image31) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Card 1: Tổng lợi nhuận / Lợi nhuận tạm tính */}
                    <div className="bg-amber-100/70 rounded-xl border border-amber-200/80 p-5">
                      <p className="text-xs text-slate-600 font-semibold">
                        {monthlyExpenses > 0 ? 'Tổng lợi nhuận' : 'Lợi nhuận tạm tính'}
                      </p>
                      <p className="text-2xl font-black text-[var(--color-primary)] mt-1">
                        {formatVND(monthlyProfit)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-2">
                        {monthlyExpenses > 0
                          ? 'Đã trừ giá vốn và chi phí vận hành'
                          : 'Chưa trừ chi phí vận hành'}
                      </p>
                    </div>

                    {/* Card 2: Tổng doanh thu */}
                    <div className="bg-white rounded-xl border border-slate-200 p-5">
                      <p className="text-xs text-slate-600 font-semibold">Tổng doanh thu</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {formatVND(monthlyRevenue)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-2">
                        Đơn hàng đã thanh toán thành công
                      </p>
                    </div>

                    {/* Card 3: Tổng giá vốn */}
                    <div className="bg-white rounded-xl border border-slate-200 p-5">
                      <p className="text-xs text-slate-600 font-semibold">Tổng giá vốn</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {formatVND(monthlyCost)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-2">
                        Tổng giá nhập sản phẩm đã bán
                      </p>
                    </div>

                    {/* Card 4: Chi phí vận hành (Mục 21: Nếu chưa nhập = 0 đ) */}
                    <div className="bg-white rounded-xl border border-slate-200 p-5">
                      <p className="text-xs text-slate-600 font-semibold">Chi phí vận hành</p>
                      <p className="text-2xl font-bold text-slate-900 mt-1">
                        {formatVND(monthlyExpenses)}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-2">
                        {monthlyExpenses > 0
                          ? `Dữ liệu chi phí Excel • tháng ${selectedProfitMonth}/${selectedProfitYear}`
                          : 'Chưa nhập chi phí'}
                      </p>
                    </div>
                  </div>

                  {/* Biểu đồ Lợi nhuận từng ngày */}
                  <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-800">Lợi nhuận từng ngày</h2>
                      <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
                        <span className="w-3 h-3 bg-[var(--color-primary)] rounded-xs inline-block" />
                        <span>Lợi nhuận (VNĐ)</span>
                      </div>
                    </div>

                    {dailyProfitData.length === 0 || maxProfit === 0 ? (
                      <div className="h-80 w-full flex flex-col items-center justify-center text-slate-400 text-sm gap-2">
                        <FileX className="w-8 h-8 text-slate-300" />
                        <p>Chưa có dữ liệu lợi nhuận trong tháng này.</p>
                      </div>
                    ) : (
                      <div className="h-80 w-full pt-4">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={dailyProfitData}
                            margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                            <XAxis
                              dataKey="day"
                              stroke="#64748B"
                              fontSize={10}
                              tickLine={false}
                              interval={0}
                            />
                            <YAxis
                              stroke="#64748B"
                              fontSize={12}
                              tickLine={false}
                              ticks={getTicksForMax(maxProfit)}
                              domain={[0, getTicksForMax(maxProfit) ? getTicksForMax(maxProfit)![getTicksForMax(maxProfit)!.length - 1] : 'auto']}
                              tickFormatter={formatMillionVND}
                            />
                            <Tooltip
                              cursor={false}
                              formatter={(value: any) => [
                                formatVND(Number(value) || 0),
                                'Lợi nhuận',
                              ]}
                              labelFormatter={(label) =>
                                `Ngày: ${label}/${String(selectedProfitMonth).padStart(2, '0')}/${selectedProfitYear}`
                              }
                            />
                            <Bar dataKey="profit" radius={[4, 4, 0, 0]} maxBarSize={14}>
                              {dailyProfitData.map((entry, index) => (
                                <Cell
                                  key={`profit-cell-${index}`}
                                  fill={entry.isPeak ? '#0056B3' : '#73A6DD'}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
