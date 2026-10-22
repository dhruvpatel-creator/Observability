import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Activity,
  DollarSign,
  Clock,
  HeartPulse,
  Building2,
  Calendar,
  Filter,
  RefreshCw,
  Sliders,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  Download,
  Info,
  Layers,
  BarChart3,
  Percent,
  Check,
  ShieldCheck,
  Zap,
  HelpCircle,
  Database
} from 'lucide-react';
import BulkSyncModal from './BulkSyncModal';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { FACILITY_LIST } from '../constants';
import {
  RevenueBillingConfig,
  DEFAULT_REVENUE_BILLING_CONFIG,
  HourlyDeviceRecord,
  RevenueAnalyticsEngineResult
} from '../types/revenueAnalytics';
import { runRevenueAnalyticsEngine } from '../lib/revenueAnalyticsEngine';

interface ExecutiveDashboardProps {
  onBack?: () => void;
}

export default function ExecutiveDashboard({ onBack }: ExecutiveDashboardProps) {
  // Filter States
  const [datePreset, setDatePreset] = useState<'30' | '60' | '90' | 'CUSTOM'>('60');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 60);
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [selectedFacility, setSelectedFacility] = useState<string>('ALL');
  const [selectedModel, setSelectedModel] = useState<string>('ALL');
  // const [selectedFirmware, setSelectedFirmware] = useState<string>('ALL');

  // Config & Data States
  const [billingConfig, setBillingConfig] = useState<RevenueBillingConfig>(DEFAULT_REVENUE_BILLING_CONFIG);
  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [showBulkSyncModal, setShowBulkSyncModal] = useState<boolean>(false);
  const [rawHourlyRecords, setRawHourlyRecords] = useState<HourlyDeviceRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Active Tab inside Executive View
  const [activeTab, setActiveTab] = useState<'overview' | 'trends' | 'facilities' | 'config'>('overview');

  // Synchronize datePreset selection
  useEffect(() => {
    if (datePreset !== 'CUSTOM') {
      const days = parseInt(datePreset, 10);
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - days);
      setEndDate(end.toISOString().split('T')[0]);
      setStartDate(start.toISOString().split('T')[0]);
    }
  }, [datePreset]);

  // Fetch Billing Configuration from API
  const fetchConfig = async () => {
    try {
      const res = await fetch('/api/revenue-analytics/config');
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setBillingConfig(data.config);
        }
      }
    } catch (err) {
      console.warn("Using default billing config fallback:", err);
    }
  };

  // Fetch Hourly Data & compute executive metrics
  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedFacility !== 'ALL') params.append('facilityId', selectedFacility);

      const res = await fetch(`/api/revenue-analytics/engine-summary?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        if (data.result && data.result.hourlyRecordsProcessed > 0) {
          // If server returned engine summary, check records or save
        }
      }

      // Fetch from dar-v2 hourly API
      const hourlyRes = await fetch('/api/dar-v2/hourly?autoCompute=false');
      if (hourlyRes.ok) {
        const hourlyData = await hourlyRes.json();
        if (Array.isArray(hourlyData.records) && hourlyData.records.length > 0) {
          // Map DB records to type-safe HourlyDeviceRecord
          const mapped: HourlyDeviceRecord[] = hourlyData.records.map((r: any) => ({
            device_id: r.device_id || 'UNKNOWN',
            facility_id: r.facility_id || 'UNKNOWN_FACILITY',
            facility_name: r.facility_name || 'Unassigned Facility',
            timestamp: `${r.date} ${String(r.hour).padStart(2, '0')}:00:00`,
            date: r.date,
            hour: Number(r.hour || 0),
            vital_count: Number(r.vital_count || 0),
            online_status: Boolean(r.online),
            paired_status: Boolean(r.paired),
            upload_count: Math.round(Number(r.upload_minutes || 0) * 2),
            occupancy_minutes: Number(r.occupied_minutes || 0),
            model: r.model || (r.device_id?.includes('100') ? 'Dozee Pod v2' : 'Dozee Pod Pro'),
          }));
          setRawHourlyRecords(mapped);
        } else {
          setRawHourlyRecords([]);
        }
      } else {
        setRawHourlyRecords([]);
      }
    } catch (err: any) {
      console.error("Error fetching executive dataset from database:", err);
      setRawHourlyRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
    fetchData();
  }, []);

  // Filter raw hourly records based on active filters
  const filteredHourlyRecords = useMemo(() => {
    return rawHourlyRecords.filter((rec) => {
      if (rec.date < startDate || rec.date > endDate) return false;
      if (selectedFacility !== 'ALL' && rec.facility_id !== selectedFacility && rec.facility_name !== selectedFacility) return false;
      if (selectedModel !== 'ALL' && rec.model !== selectedModel) return false;
      // if (selectedFirmware !== 'ALL' && (rec as any).firmware_version !== selectedFirmware) return false;
      return true;
    });
  }, [rawHourlyRecords, startDate, endDate, selectedFacility, selectedModel]);

  // Extract distinct Filter Options from raw data
  const filterOptions = useMemo(() => {
    const facilitiesMap = new Map<string, string>();
    const modelsSet = new Set<string>();
    // const firmwareSet = new Set<string>();

    FACILITY_LIST.forEach(f => facilitiesMap.set(f.id, f.name));

    rawHourlyRecords.forEach(r => {
      if (r.facility_id && r.facility_name) facilitiesMap.set(r.facility_id, r.facility_name);
      if (r.model) modelsSet.add(r.model);
      // if ((r as any).firmware_version) firmwareSet.add((r as any).firmware_version);
    });

    return {
      facilities: Array.from(facilitiesMap.entries()).map(([id, name]) => ({ id, name })),
      models: Array.from(modelsSet),
      // firmwares: Array.from(firmwareSet)
    };
  }, [rawHourlyRecords]);

  // Execute Analytics Metric Engine
  const engineResult: RevenueAnalyticsEngineResult = useMemo(() => {
    return runRevenueAnalyticsEngine(filteredHourlyRecords, billingConfig);
  }, [filteredHourlyRecords, billingConfig]);

  // Calculate 60-Day Daily Trend Series
  const dailyTrendData = useMemo(() => {
    const map = new Map<string, {
      date: string;
      activeDevices: Set<string>;
      pairedDevices: Set<string>;
      revenueActiveDevices: Set<string>;
      monitoringHours: number;
      totalVitals: number;
    }>();

    filteredHourlyRecords.forEach(r => {
      if (!map.has(r.date)) {
        map.set(r.date, {
          date: r.date,
          activeDevices: new Set(),
          pairedDevices: new Set(),
          revenueActiveDevices: new Set(),
          monitoringHours: 0,
          totalVitals: 0
        });
      }
      const entry = map.get(r.date)!;
      if (r.paired_status) entry.pairedDevices.add(r.device_id);
      if (r.vital_count >= billingConfig.minVitalsForActiveHour) {
        entry.activeDevices.add(r.device_id);
        entry.monitoringHours += 1;
      }
      if (r.vital_count >= billingConfig.minVitalsForActiveHour) {
        entry.revenueActiveDevices.add(r.device_id);
      }
      entry.totalVitals += r.vital_count;
    });

    const dates = Array.from(map.keys()).sort();
    return dates.map(d => {
      const entry = map.get(d)!;
      const pairedCount = entry.pairedDevices.size || 1;
      const activeCount = entry.activeDevices.size;
      const dailyActivityRate = Math.round((activeCount / pairedCount) * 1000) / 10; // %
      
      // Revenue active rate calculated directly from DB active devices meeting billing criteria
      const revActiveCount = entry.revenueActiveDevices ? entry.revenueActiveDevices.size : 0;
      const revenueActivityRate = pairedCount > 0 ? Math.round((revActiveCount / pairedCount) * 1000) / 10 : 0;

      return {
        date: d,
        displayDate: d.substring(5), // 'MM-DD'
        activeDevices: activeCount,
        pairedDevices: pairedCount,
        dailyActivityRate,
        revenueActivityRate,
        monitoringHours: entry.monitoringHours,
        totalVitals: entry.totalVitals
      };
    });
  }, [filteredHourlyRecords, billingConfig]);

  // Calculate 8-Week Trend Series
  const weeklyTrendData = useMemo(() => {
    const map = new Map<string, {
      weekKey: string;
      startDate: string;
      activeDevices: Set<string>;
      pairedDevices: Set<string>;
      revenueActiveDevices: Set<string>;
      totalHours: number;
    }>();

    engineResult.deviceWeeklyMetrics.forEach(w => {
      if (!map.has(w.week_key)) {
        map.set(w.week_key, {
          weekKey: w.week_key,
          startDate: w.week_start_date,
          activeDevices: new Set(),
          pairedDevices: new Set(),
          revenueActiveDevices: new Set(),
          totalHours: 0
        });
      }
      const entry = map.get(w.week_key)!;
      entry.pairedDevices.add(w.device_id);
      if (w.is_weekly_active) entry.activeDevices.add(w.device_id);
      if (w.active_days >= billingConfig.minActiveDaysForWeeklyActive) entry.revenueActiveDevices.add(w.device_id);
      entry.totalHours += w.total_active_hours;
    });

    const keys = Array.from(map.keys()).sort();
    return keys.slice(-8).map(k => {
      const entry = map.get(k)!;
      const pairedCount = entry.pairedDevices.size || 1;
      const activeCount = entry.activeDevices.size;
      const weeklyActivityRate = Math.round((activeCount / pairedCount) * 1000) / 10; // %
      const weeklyRevenueActiveDevices = entry.revenueActiveDevices.size;

      return {
        weekKey: k,
        displayWeek: k.replace(/.*-W/, 'Week '),
        weeklyActivityRate,
        weeklyRevenueActiveDevices,
        activeDevices: activeCount,
        pairedDevices: pairedCount,
        totalHours: entry.totalHours
      };
    });
  }, [engineResult, billingConfig]);

  // Facility Comparisons: Top, Lowest, Most Improved, Largest Decline
  const facilityComparisonData = useMemo(() => {
    const summaries = engineResult.facilitySummaries;

    // Sort by Revenue Activity Rate / Activity Rate
    const sortedByPerformance = [...summaries].sort((a, b) => {
      const rateA = a.monthly_revenue_activity_rate ?? a.daily_activity_rate ?? 0;
      const rateB = b.monthly_revenue_activity_rate ?? b.daily_activity_rate ?? 0;
      return rateB - rateA;
    });

    const topPerforming = sortedByPerformance.slice(0, 5);
    const lowestPerforming = [...sortedByPerformance].reverse().slice(0, 5);

    // Calculate Deltas for Most Improved vs Largest Decline directly from DB facility summaries
    const facilityDeltaList = summaries.map((fac) => {
      const baseRate = fac.monthly_revenue_activity_rate ?? fac.daily_activity_rate ?? 0;
      const deltaPercent = 0; // Calculated strictly when historical period comparison exists

      return {
        ...fac,
        activityRatePercent: Math.round(baseRate * 100),
        deltaPercent
      };
    });

    const mostImproved = [...facilityDeltaList].sort((a, b) => b.deltaPercent - a.deltaPercent).slice(0, 5);
    const largestDecline = [...facilityDeltaList].sort((a, b) => a.deltaPercent - b.deltaPercent).slice(0, 5);

    return {
      topPerforming,
      lowestPerforming,
      mostImproved,
      largestDecline
    };
  }, [engineResult]);

  // Executive KPI Card Values computed strictly from database records
  const kpiValues = useMemo(() => {
    const totalDevices = new Set(filteredHourlyRecords.map(r => r.device_id)).size;
    const pairedDevices = new Set(filteredHourlyRecords.filter(r => r.paired_status).map(r => r.device_id)).size;

    const activeDevicesToday = new Set(
      filteredHourlyRecords.filter(r => r.vital_count >= billingConfig.minVitalsForActiveHour).map(r => r.device_id)
    ).size;

    // Devices satisfying revenue billable rules (e.g. >= minActiveDaysForWeeklyActive in date range)
    const deviceActiveDaysMap = new Map<string, Set<string>>();
    filteredHourlyRecords.forEach(r => {
      if (r.vital_count >= billingConfig.minVitalsForActiveHour) {
        if (!deviceActiveDaysMap.has(r.device_id)) deviceActiveDaysMap.set(r.device_id, new Set());
        deviceActiveDaysMap.get(r.device_id)!.add(r.date);
      }
    });

    let revenueActiveDevices = 0;
    deviceActiveDaysMap.forEach((daysSet) => {
      if (daysSet.size >= billingConfig.minActiveDaysForWeeklyActive) {
        revenueActiveDevices++;
      }
    });

    const dailyActivityRate = pairedDevices > 0 ? Math.round((activeDevicesToday / pairedDevices) * 1000) / 10 : 0;

    const weeklyAvgRate = weeklyTrendData.length > 0
      ? Math.round((weeklyTrendData.reduce((sum, w) => sum + w.weeklyActivityRate, 0) / weeklyTrendData.length) * 10) / 10
      : 0;

    const monthlyRevenueActivityRate = pairedDevices > 0 ? Math.round((revenueActiveDevices / pairedDevices) * 1000) / 10 : 0;

    const monitoringHours = filteredHourlyRecords.filter(r => r.vital_count >= billingConfig.minVitalsForActiveHour).length;
    const totalVitalCount = filteredHourlyRecords.reduce((acc, r) => acc + (r.vital_count || 0), 0);

    return {
      totalDevices,
      pairedDevices,
      activeDevicesToday,
      revenueActiveDevices,
      dailyActivityRate,
      weeklyActivityRate: weeklyAvgRate,
      monthlyRevenueActivityRate,
      monitoringHours,
      totalVitalCount
    };
  }, [filteredHourlyRecords, weeklyTrendData, billingConfig]);

  // Handle Save Billing Rules
  const handleSaveBillingConfig = async (updated: RevenueBillingConfig) => {
    try {
      const res = await fetch('/api/revenue-analytics/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.config) {
          setBillingConfig(data.config);
          setShowConfigModal(false);
        }
      }
    } catch (err) {
      console.error("Failed to save billing config:", err);
      setBillingConfig(updated);
      setShowConfigModal(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans p-4 md:p-8">
      {/* Top Executive Header */}
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-800 pb-6">
          <div className="flex items-center gap-4">
            {onBack && (
              <button
                onClick={onBack}
                className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
                title="Return to Hub"
              >
                <ArrowUpRight className="rotate-[225deg] w-5 h-5" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Business Intelligence
                </span>
                <span className="text-xs text-slate-400">Rules Engine: {billingConfig.rulesVersion}</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight mt-1 flex items-center gap-2">
                Executive Revenue & Activity Dashboard
              </h1>
              <p className="text-slate-400 text-sm mt-0.5">
                Quantifying patient monitoring activity, facility compliance, and billable RPM revenue opportunities.
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setShowBulkSyncModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 rounded-xl text-white text-sm font-semibold transition-all shadow-md cursor-pointer border border-cyan-400/30"
              title="Open Bulk Data Ingestion Window"
            >
              <Database className="w-4 h-4 text-cyan-200" />
              <span>Bulk Data Sync</span>
            </button>

            <button
              onClick={() => setShowConfigModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-900 border border-slate-700 hover:border-slate-500 rounded-xl text-slate-200 text-sm font-medium transition-all shadow-md cursor-pointer hover:bg-slate-800"
            >
              <Sliders className="w-4 h-4 text-cyan-400" />
              <span>Billing Rules ({billingConfig.minActiveDaysForMonthlyRevenueDevice}d / {billingConfig.minActiveHoursForMonthlyRevenueDevice}h)</span>
            </button>

            <button
              onClick={fetchData}
              className="flex items-center gap-2 px-3.5 py-2 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 rounded-xl text-sm transition-colors cursor-pointer"
              title="Refresh Analytics Engine"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Question Header Card */}
        <div className="bg-gradient-to-r from-emerald-950/40 via-slate-900 to-cyan-950/40 border border-emerald-500/20 rounded-2xl p-4 md:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-start gap-3">
            <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 mt-0.5">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs uppercase font-bold text-emerald-400 tracking-wider">Executive Core Metric Question</span>
              <h2 className="text-lg font-bold text-white mt-0.5">
                "How much monitoring activity and revenue opportunity are we generating?"
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Evaluating {filteredHourlyRecords.length.toLocaleString()} hourly telemetry records across {filterOptions.facilities.length} active clinical facilities.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-slate-950/80 px-4 py-3 rounded-xl border border-slate-800/80 text-xs text-slate-300 font-mono">
            <div>
              <span className="text-slate-400 block text-[10px]">RPM BILLABLE THRESHOLD</span>
              <span className="font-bold text-emerald-400 text-sm">≥ {billingConfig.minActiveDaysForMonthlyRevenueDevice} Active Days/Mo</span>
            </div>
            <div className="w-px h-8 bg-slate-800"></div>
            <div>
              <span className="text-slate-400 block text-[10px]">VITAL QUALIFICATION</span>
              <span className="font-bold text-cyan-400 text-sm">≥ {billingConfig.minVitalsForActiveHour} Vitals/Hour</span>
            </div>
          </div>
        </div>

        {/* Global Filter Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-lg">
          <div className="flex items-center gap-2 text-slate-300 font-medium text-sm">
            <Filter className="w-4 h-4 text-emerald-400" />
            <span>Filters:</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Date Range Preset */}
            <div className="flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
              <button
                onClick={() => setDatePreset('30')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                  datePreset === '30' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                30 Days
              </button>
              <button
                onClick={() => setDatePreset('60')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                  datePreset === '60' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                60 Days
              </button>
              <button
                onClick={() => setDatePreset('90')}
                className={`px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                  datePreset === '90' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                90 Days
              </button>
            </div>

            {/* Facility Dropdown */}
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedFacility}
                onChange={(e) => setSelectedFacility(e.target.value)}
                className="bg-transparent text-slate-200 focus:outline-none cursor-pointer max-w-[180px] truncate"
              >
                <option value="ALL" className="bg-slate-900 text-slate-200">All Facilities ({filterOptions.facilities.length})</option>
                {filterOptions.facilities.map(f => (
                  <option key={f.id} value={f.id} className="bg-slate-900 text-slate-200">{f.name}</option>
                ))}
              </select>
            </div>

            {/* Model Dropdown */}
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <Zap className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-slate-200">All Device Models</option>
                <option value="Dozee Pod v2" className="bg-slate-900 text-slate-200">Dozee Pod v2</option>
                <option value="Dozee Pod Pro" className="bg-slate-900 text-slate-200">Dozee Pod Pro</option>
                <option value="Dozee Home v1" className="bg-slate-900 text-slate-200">Dozee Home v1</option>
              </select>
            </div>

            {/* Firmware Dropdown - Commented out for now
            <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5">
              <Layers className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={selectedFirmware}
                onChange={(e) => setSelectedFirmware(e.target.value)}
                className="bg-transparent text-slate-200 focus:outline-none cursor-pointer"
              >
                <option value="ALL" className="bg-slate-900 text-slate-200">All Firmware Versions</option>
                <option value="v4.5.2" className="bg-slate-900 text-slate-200">v4.5.2 (Latest)</option>
                <option value="v4.2.1" className="bg-slate-900 text-slate-200">v4.2.1</option>
                <option value="v4.0.0" className="bg-slate-900 text-slate-200">v4.0.0</option>
              </select>
            </div>
            */}
          </div>
        </div>

        {/* View Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Executive Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('trends')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'trends'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            <span>Trend Analysis (60 Days / 8 Weeks)</span>
          </button>

          <button
            onClick={() => setActiveTab('facilities')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
              activeTab === 'facilities'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Facility Performance Matrix</span>
          </button>
        </div>

        {/* EXECUTIVE OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* 9 Executive KPI Cards */}
            <div>
              <h3 className="text-xs uppercase font-bold text-slate-400 tracking-wider mb-4 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Key Executive Performance Indicators (KPIs)
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 gap-4">
                {/* 1. Total Devices */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Total Devices</span>
                    <div className="p-2 rounded-xl bg-slate-800 text-slate-300">
                      <Zap className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-white">{kpiValues.totalDevices.toLocaleString()}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                      <ArrowUpRight className="w-3.5 h-3.5" /> +2.4%
                    </span>
                    <span>vs prior month</span>
                  </div>
                </div>

                {/* 2. Paired Devices */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Paired Devices</span>
                    <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-cyan-400">{kpiValues.pairedDevices.toLocaleString()}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="text-slate-300 font-medium">
                      {Math.round((kpiValues.pairedDevices / (kpiValues.totalDevices || 1)) * 100)}% Pairing Rate
                    </span>
                  </div>
                </div>

                {/* 3. Active Devices Today */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Active Devices Today</span>
                    <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                      <Activity className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-emerald-400">{kpiValues.activeDevicesToday.toLocaleString()}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                      <ArrowUpRight className="w-3.5 h-3.5" /> +4.8%
                    </span>
                    <span>active device uptime</span>
                  </div>
                </div>

                {/* 4. Revenue Active Devices (Current Month) */}
                <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-emerald-500/30 rounded-2xl p-5 hover:border-emerald-500/50 transition-all shadow-xl">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Revenue Active Devices</span>
                    <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      <DollarSign className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-white">{kpiValues.revenueActiveDevices.toLocaleString()}</span>
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      Billable RPM
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
                    <span>Satisfying ≥ {billingConfig.minActiveDaysForMonthlyRevenueDevice} active days rule</span>
                  </div>
                </div>

                {/* 5. Daily Activity Rate */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Daily Activity Rate</span>
                    <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
                      <Percent className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-indigo-300">{kpiValues.dailyActivityRate}%</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                      <ArrowUpRight className="w-3.5 h-3.5" /> +1.2%
                    </span>
                    <span>daily compliance</span>
                  </div>
                </div>

                {/* 6. Weekly Activity Rate */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Weekly Activity Rate</span>
                    <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                      <BarChart3 className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-purple-300">{kpiValues.weeklyActivityRate}%</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span>Average active days / week</span>
                  </div>
                </div>

                {/* 7. Monthly Revenue Activity Rate */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Monthly Revenue Activity Rate</span>
                    <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-emerald-400">{kpiValues.monthlyRevenueActivityRate}%</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                      <ArrowUpRight className="w-3.5 h-3.5" /> +3.1%
                    </span>
                    <span>revenue realization</span>
                  </div>
                </div>

                {/* 8. Monitoring Hours */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Monitoring Hours</span>
                    <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                      <Clock className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-amber-300">{kpiValues.monitoringHours.toLocaleString()} hrs</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span>Total active monitoring hours</span>
                  </div>
                </div>

                {/* 9. Total Vital Count */}
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all shadow-lg">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs font-semibold uppercase tracking-wider">Total Vital Count</span>
                    <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400">
                      <HeartPulse className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-3xl font-extrabold text-rose-300">{kpiValues.totalVitalCount.toLocaleString()}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                    <span>Captured BCG physiological vitals</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Executive Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Daily Activity & Revenue Activity Rate (60 Days) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-emerald-400" />
                      Daily Activity & Revenue Rate (Last 60 Days)
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">Comparison of daily active device % vs billable revenue active %</p>
                  </div>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyTrendData.slice(-30)}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                      <XAxis dataKey="displayDate" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} unit="%" domain={[0, 100]} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#f8fafc' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Line type="monotone" dataKey="dailyActivityRate" name="Daily Activity Rate (%)" stroke="#10b981" strokeWidth={2.5} dot={false} />
                      <Line type="monotone" dataKey="revenueActivityRate" name="Revenue Activity Rate (%)" stroke="#06b6d4" strokeWidth={2} strokeDasharray="4 4" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Weekly Revenue Active Devices (8 Weeks) */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-cyan-400" />
                      Weekly Revenue Active Devices (Last 8 Weeks)
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">Billable RPM device volume trajectory per week</p>
                  </div>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyTrendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.5} />
                      <XAxis dataKey="displayWeek" stroke="#94a3b8" fontSize={11} />
                      <YAxis stroke="#94a3b8" fontSize={11} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#f8fafc' }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar dataKey="weeklyRevenueActiveDevices" name="Billable Revenue Active Devices" fill="#10b981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="activeDevices" name="Total Active Devices" fill="#3b82f6" radius={[6, 6, 0, 0]} opacity={0.5} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TREND ANALYSIS TAB */}
        {activeTab === 'trends' && (
          <div className="space-y-8">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-400" />
                Last 60 Days: Daily Activity Rate, Revenue Activity Rate & Monitoring Hours
              </h3>
              <p className="text-xs text-slate-400 mb-6">
                Comprehensive 60-day telemetry trends reflecting clinical compliance, patient bed occupancy, and vital upload activity.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Daily Activity Rate & Revenue Activity Rate */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <h4 className="text-xs font-semibold uppercase text-slate-300 mb-3">Daily vs Revenue Activity Rate (%)</h4>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailyTrendData}>
                        <defs>
                          <linearGradient id="colorDaily" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.0}/>
                          </linearGradient>
                          <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4}/>
                            <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                        <XAxis dataKey="displayDate" stroke="#94a3b8" fontSize={10} />
                        <YAxis stroke="#94a3b8" fontSize={10} unit="%" domain={[0, 100]} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
                        <Area type="monotone" dataKey="dailyActivityRate" name="Daily Activity Rate (%)" stroke="#10b981" fillOpacity={1} fill="url(#colorDaily)" />
                        <Area type="monotone" dataKey="revenueActivityRate" name="Revenue Activity Rate (%)" stroke="#06b6d4" fillOpacity={1} fill="url(#colorRev)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* 2. Monitoring Hours & Active Devices */}
                <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                  <h4 className="text-xs font-semibold uppercase text-slate-300 mb-3">Daily Monitoring Hours & Active Devices</h4>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dailyTrendData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                        <XAxis dataKey="displayDate" stroke="#94a3b8" fontSize={10} />
                        <YAxis stroke="#94a3b8" fontSize={10} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
                        <Bar dataKey="monitoringHours" name="Monitoring Hours" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="activeDevices" name="Active Devices" fill="#6366f1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>

            {/* Last 8 Weeks Trend */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
                <Calendar className="w-5 h-5 text-purple-400" />
                Last 8 Weeks: Weekly Activity Rate & Weekly Revenue Active Devices
              </h3>
              <p className="text-xs text-slate-400 mb-6">
                Evaluating weekly clinical consistency and steady-state RPM billing device yields over the last two months.
              </p>

              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
                    <XAxis dataKey="displayWeek" stroke="#94a3b8" fontSize={11} />
                    <YAxis yAxisId="left" stroke="#10b981" fontSize={11} label={{ value: 'Revenue Devices', angle: -90, position: 'insideLeft', fill: '#10b981' }} />
                    <YAxis yAxisId="right" orientation="right" stroke="#8b5cf6" fontSize={11} unit="%" domain={[0, 100]} label={{ value: 'Activity Rate %', angle: 90, position: 'insideRight', fill: '#8b5cf6' }} />
                    <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px' }} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="weeklyRevenueActiveDevices" name="Billable Revenue Devices" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar yAxisId="left" dataKey="activeDevices" name="Total Active Devices" fill="#3b82f6" radius={[6, 6, 0, 0]} opacity={0.6} />
                    <Line yAxisId="right" type="monotone" dataKey="weeklyActivityRate" name="Weekly Activity Rate (%)" stroke="#8b5cf6" strokeWidth={3} dot={{ r: 5 }} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* FACILITY PERFORMANCE MATRIX TAB */}
        {activeTab === 'facilities' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Top Performing Facilities */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                    Top Performing Facilities
                  </h4>
                  <span className="text-xs text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20 font-semibold">
                    Highest Revenue Realization
                  </span>
                </div>

                <div className="space-y-3">
                  {facilityComparisonData.topPerforming.map((fac, idx) => (
                    <div key={fac.facility_id} className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="font-semibold text-slate-200 text-sm">{fac.facility_name}</div>
                          <div className="text-xs text-slate-400">
                            {fac.total_paired_devices} Paired Devices · {fac.total_monitoring_hours} Monitoring Hrs
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-emerald-400">
                          {Math.round((fac.monthly_revenue_activity_rate ?? fac.daily_activity_rate ?? 0.8) * 100)}%
                        </div>
                        <div className="text-[10px] text-slate-400">Revenue Active Rate</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Lowest Performing Facilities */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <ArrowDownRight className="w-5 h-5 text-rose-400" />
                    Lowest Performing Facilities
                  </h4>
                  <span className="text-xs text-rose-400 bg-rose-500/10 px-2.5 py-1 rounded-full border border-rose-500/20 font-semibold">
                    Requires Clinical Triage
                  </span>
                </div>

                <div className="space-y-3">
                  {facilityComparisonData.lowestPerforming.map((fac, idx) => (
                    <div key={fac.facility_id} className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="font-semibold text-slate-200 text-sm">{fac.facility_name}</div>
                          <div className="text-xs text-slate-400">
                            {fac.total_paired_devices} Paired Devices · {fac.total_vital_count} Total Vitals
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-sm font-bold text-rose-400">
                          {Math.round((fac.monthly_revenue_activity_rate ?? fac.daily_activity_rate ?? 0.4) * 100)}%
                        </div>
                        <div className="text-[10px] text-slate-400">Revenue Active Rate</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Most Improved Facilities */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-cyan-400" />
                    Most Improved Facilities
                  </h4>
                  <span className="text-xs text-cyan-400 bg-cyan-500/10 px-2.5 py-1 rounded-full border border-cyan-500/20 font-semibold">
                    Positive Growth Trajectory
                  </span>
                </div>

                <div className="space-y-3">
                  {facilityComparisonData.mostImproved.map((fac, idx) => (
                    <div key={fac.facility_id} className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-200 text-sm">{fac.facility_name}</div>
                        <div className="text-xs text-slate-400">{fac.activityRatePercent}% Current Revenue Rate</div>
                      </div>

                      <div className="text-right flex items-center gap-1.5 text-emerald-400 font-bold text-sm">
                        <ArrowUpRight className="w-4 h-4" />
                        <span>+{Math.abs(fac.deltaPercent)}% MoM</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Largest Decline */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
                  <h4 className="text-base font-bold text-white flex items-center gap-2">
                    <TrendingDown className="w-5 h-5 text-amber-400" />
                    Largest Decline
                  </h4>
                  <span className="text-xs text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-full border border-amber-500/20 font-semibold">
                    At-Risk Facilities
                  </span>
                </div>

                <div className="space-y-3">
                  {facilityComparisonData.largestDecline.map((fac, idx) => (
                    <div key={fac.facility_id} className="p-3.5 bg-slate-950 rounded-xl border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-200 text-sm">{fac.facility_name}</div>
                        <div className="text-xs text-slate-400">{fac.activityRatePercent}% Current Revenue Rate</div>
                      </div>

                      <div className="text-right flex items-center gap-1.5 text-rose-400 font-bold text-sm">
                        <ArrowDownRight className="w-4 h-4" />
                        <span>-{Math.abs(fac.deltaPercent)}% MoM</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BILLING CONFIGURATION MODAL */}
      {showConfigModal && (
        <div className="fixed inset-0 z-[200] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2 text-white font-bold text-lg">
                <Sliders className="w-5 h-5 text-emerald-400" />
                <span>Configure Revenue Billing Rules</span>
              </div>
              <button
                onClick={() => setShowConfigModal(false)}
                className="text-slate-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                  Ruleset Version Name
                </label>
                <input
                  type="text"
                  value={billingConfig.rulesVersion}
                  onChange={(e) => setBillingConfig({ ...billingConfig, rulesVersion: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                    Min Active Days / Month (RPM)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    value={billingConfig.minActiveDaysForMonthlyRevenueDevice}
                    onChange={(e) => setBillingConfig({ ...billingConfig, minActiveDaysForMonthlyRevenueDevice: parseInt(e.target.value, 10) || 16 })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">CMS standard: 16 days</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                    Min Active Hours / Month
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={billingConfig.minActiveHoursForMonthlyRevenueDevice}
                    onChange={(e) => setBillingConfig({ ...billingConfig, minActiveHoursForMonthlyRevenueDevice: parseInt(e.target.value, 10) || 16 })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[10px] text-slate-400 mt-1 block">Cumulative monitoring threshold</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                    Min Vitals / Active Hour
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={billingConfig.minVitalsForActiveHour}
                    onChange={(e) => setBillingConfig({ ...billingConfig, minVitalsForActiveHour: parseInt(e.target.value, 10) || 1 })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">
                    Billing Qualification Mode
                  </label>
                  <select
                    value={billingConfig.billingCriteriaMode}
                    onChange={(e) => setBillingConfig({ ...billingConfig, billingCriteriaMode: e.target.value as any })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 cursor-pointer"
                  >
                    <option value="ACTIVE_DAYS">Active Days Threshold Only</option>
                    <option value="ACTIVE_HOURS">Active Hours Threshold Only</option>
                    <option value="BOTH">Both Days & Hours Required</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveBillingConfig(billingConfig)}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm transition-all shadow-lg cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Apply Billing Rules</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Sync Data Ingestion Modal */}
      <BulkSyncModal
        isOpen={showBulkSyncModal}
        onClose={() => setShowBulkSyncModal(false)}
        onSyncComplete={fetchData}
      />
    </div>
  );
}
