import React, { useState, useEffect, useMemo } from 'react';
import ExecutiveDashboard from './ExecutiveDashboard';
import { 
  ArrowLeft, 
  Activity, 
  RefreshCw, 
  Search, 
  Calendar, 
  Clock, 
  Database, 
  CheckCircle2, 
  XCircle, 
  TrendingUp, 
  Cpu, 
  BarChart2, 
  Download, 
  ExternalLink, 
  Zap,
  Filter,
  Check,
  DollarSign
} from 'lucide-react';

interface DARv2DashboardProps {
  onBack: () => void;
}

export interface DARHourlyRecord {
  device_id: string;
  date: string;
  hour: number;
  vital_count: number;
  occupied_minutes: number;
  upload_minutes: number;
  online: boolean;
  paired: boolean;
  occupancy_baseline?: number;
  rca?: string;
  updated_at?: string;
}

export interface DARSummaryItem {
  device_id: string;
  date: string;
  hour_count: number;
  total_vitals: number;
  total_occupied_mins: number;
  total_upload_mins: number;
  online_hours: number;
  paired_hours: number;
  last_updated: string;
}

const PRESET_DEVICES = [
  "DOZ-10078",
  "DOZ-10401",
  "DOZ-11668",
  "DOZ-9074",
  "DOZ-2035",
  "DOZ-8841",
  "DOZ-4312",
  "DOZ-5110"
];

export default function DARv2Dashboard({ onBack }: DARv2DashboardProps) {
  const [selectedDevice, setSelectedDevice] = useState<string>("DOZ-10078");
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [selectedHour, setSelectedHour] = useState<string>("ALL");
  const [records, setRecords] = useState<DARHourlyRecord[]>([]);
  const [dbSummary, setDbSummary] = useState<DARSummaryItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [computing, setComputing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'executive' | 'table' | 'json' | 'summary'>('executive');

  // Load summary of SQLite database
  const fetchSummary = async () => {
    try {
      const res = await fetch('/api/dar-v2/summary');
      if (res.ok) {
        const data = await res.json();
        if (data.summary) {
          setDbSummary(data.summary);
        }
      }
    } catch (e) {
      console.error("Failed to fetch DAR v2 summary:", e);
    }
  };

  // Fetch hourly data for selected device and date
  const fetchHourlyData = async (dev: string, dateStr: string) => {
    if (!dev) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/dar-v2/hourly?deviceName=${encodeURIComponent(dev)}&date=${encodeURIComponent(dateStr)}`);
      const data = await res.json();
      if (res.ok && data.records) {
        setRecords(data.records);
      } else {
        setError(data.error || "Failed to load hourly records");
        setRecords([]);
      }
    } catch (err: any) {
      setError(err.message || "Network error loading records");
      setRecords([]);
    } finally {
      setLoading(false);
      fetchSummary();
    }
  };

  // Re-compute / Force Run hourly DAR v2 for selected device and date
  const handleRunComputation = async () => {
    if (!selectedDevice) return;
    setComputing(true);
    setError(null);
    try {
      const res = await fetch('/api/dar-v2/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceName: selectedDevice,
          date: selectedDate
        })
      });
      const data = await res.json();
      if (res.ok && data.records) {
        setRecords(data.records);
      } else {
        setError(data.error || "Failed to compute hourly DAR");
      }
    } catch (err: any) {
      setError(err.message || "Computation execution failed");
    } finally {
      setComputing(false);
      fetchSummary();
    }
  };

  useEffect(() => {
    fetchHourlyData(selectedDevice, selectedDate);
  }, [selectedDevice, selectedDate]);

  // Filter records by hour if specific hour selected
  const filteredRecords = useMemo(() => {
    if (selectedHour === "ALL") return records;
    const hr = parseInt(selectedHour, 10);
    return records.filter(r => r.hour === hr);
  }, [records, selectedHour]);

  // Aggregate KPI metrics
  const metrics = useMemo(() => {
    const totalHours = filteredRecords.length;
    const totalVitals = filteredRecords.reduce((acc, r) => acc + (r.vital_count || 0), 0);
    const totalOccupiedMins = filteredRecords.reduce((acc, r) => acc + (r.occupied_minutes || 0), 0);
    const totalUploadMins = filteredRecords.reduce((acc, r) => acc + (r.upload_minutes || 0), 0);
    const onlineHours = filteredRecords.filter(r => r.online).length;
    const pairedHours = filteredRecords.filter(r => r.paired).length;

    return {
      totalHours,
      totalVitals,
      totalOccupiedMins: Math.round(totalOccupiedMins * 10) / 10,
      totalUploadMins: Math.round(totalUploadMins * 10) / 10,
      occupiedHoursRatio: totalHours > 0 ? (totalOccupiedMins / (totalHours * 60)) * 100 : 0,
      uploadHoursRatio: totalHours > 0 ? (totalUploadMins / (totalHours * 60)) * 100 : 0,
      onlineRatio: totalHours > 0 ? (onlineHours / totalHours) * 100 : 0,
      pairedRatio: totalHours > 0 ? (pairedHours / totalHours) * 100 : 0
    };
  }, [filteredRecords]);

  // Helper to render Primary Issue / RCA badge
  const renderRcaBadge = (rcaCode?: string) => {
    const code = rcaCode || 'NO_ISSUE';
    switch (code) {
      case 'NO_ISSUE':
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" /> No Issue
          </span>
        );
      case 'UNPAIRED':
        return (
          <span className="inline-flex items-center gap-1 bg-rose-500/15 text-rose-300 border border-rose-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            <XCircle className="w-3 h-3 text-rose-400" /> Unpaired
          </span>
        );
      case 'DEVICE_OFFLINE':
        return (
          <span className="inline-flex items-center gap-1 bg-red-500/15 text-red-300 border border-red-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            <XCircle className="w-3 h-3 text-red-400" /> Device Offline
          </span>
        );
      case 'INTERMITTENT_CONNECTIVITY':
        return (
          <span className="inline-flex items-center gap-1 bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            <Activity className="w-3 h-3 text-amber-400" /> Intermittent Conn
          </span>
        );
      case 'BED_UNOCCUPIED':
        return (
          <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-400 border border-slate-700 text-[11px] font-medium px-2.5 py-0.5 rounded-full">
            Bed Unoccupied
          </span>
        );
      case 'LOW_CONFIDENCE_VITALS':
        return (
          <span className="inline-flex items-center gap-1 bg-purple-500/15 text-purple-300 border border-purple-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            Low Conf Vitals
          </span>
        );
      case 'NO_VITALS_COMPUTED':
        return (
          <span className="inline-flex items-center gap-1 bg-orange-500/15 text-orange-300 border border-orange-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            No Vitals
          </span>
        );
      case 'SPARSE_VITALS':
        return (
          <span className="inline-flex items-center gap-1 bg-yellow-500/15 text-yellow-300 border border-yellow-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
            Sparse Vitals
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-300 border border-slate-700 text-[11px] px-2.5 py-0.5 rounded-full font-mono">
            {code}
          </span>
        );
    }
  };

  // Download CSV
  const handleExportCSV = () => {
    if (records.length === 0) return;
    const headers = ["device_id", "date", "hour", "vital_count", "occupied_minutes", "upload_minutes", "online", "paired", "rca", "updated_at"];
    const csvRows = [
      headers.join(","),
      ...records.map(r => [
        r.device_id,
        r.date,
        r.hour,
        r.vital_count,
        r.occupied_minutes,
        r.upload_minutes,
        r.online ? "True" : "False",
        r.paired ? "True" : "False",
        r.rca || "NO_ISSUE",
        r.updated_at || ""
      ].join(","))
    ];

    const blob = new Blob([csvRows.join("\n")], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DAR_v2_Hourly_${selectedDevice}_${selectedDate}.csv`;
    a.click();
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans">
      {/* Top Header Navigation */}
      <header className="bg-slate-800/90 border-b border-slate-700/80 sticky top-0 z-50 backdrop-blur-md px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="bg-slate-700 hover:bg-slate-600 text-slate-200 p-2.5 rounded-xl transition-all flex items-center justify-center border border-slate-600"
            title="Back to Hub"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                <Activity className="w-6 h-6 text-cyan-400" />
                Device Activity Rate (DAR) Engine v2
              </h1>
              <span className="bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-bold px-2.5 py-0.5 rounded-full">
                Hourly Granularity
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              24-Hour DB Persisted Analytical Runs (Confident Vitals, FSR Occupancy & Upload Minutes)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setViewMode('executive')}
            className={`text-xs font-semibold px-4 py-2 rounded-lg transition-all border flex items-center gap-2 cursor-pointer ${
              viewMode === 'executive'
                ? 'bg-emerald-600 text-white border-emerald-500 shadow-md font-bold'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200 border-slate-600'
            }`}
          >
            <DollarSign className="w-4 h-4 text-emerald-400" />
            Executive Dashboard
          </button>
          <button
            onClick={() => setViewMode('table')}
            className={`text-xs font-semibold px-4 py-2 rounded-lg transition-all border flex items-center gap-2 cursor-pointer ${
              viewMode === 'table' || viewMode === 'json'
                ? 'bg-cyan-600 text-white border-cyan-500 shadow-md font-bold'
                : 'bg-slate-700 hover:bg-slate-600 text-slate-200 border-slate-600'
            }`}
          >
            <Activity className="w-4 h-4 text-cyan-400" />
            Hourly Data Table
          </button>
          <button
            onClick={() => { window.location.pathname = '/darv1'; }}
            className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-semibold px-3 py-2 rounded-lg transition-all border border-slate-600 flex items-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            DAR v1
          </button>
          <button
            onClick={onBack}
            className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold px-3 py-2 rounded-lg transition-all border border-slate-700"
          >
            ← Main Hub
          </button>
        </div>
      </header>

      {viewMode === 'executive' ? (
        <ExecutiveDashboard onBack={onBack} />
      ) : (
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {/* Filter Controls Card */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5 border-b border-slate-700/60 pb-4">
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-cyan-400" />
              <h2 className="text-base font-bold text-slate-100">Hourly DAR Run Configuration</h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setViewMode(viewMode === 'table' ? 'json' : 'table')}
                className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-600 transition-all"
              >
                {viewMode === 'table' ? 'View JSON Raw Schema' : 'View Data Table'}
              </button>
              <button
                onClick={() => setViewMode('summary')}
                className={`text-xs px-3 py-1.5 rounded-lg border transition-all ${
                  viewMode === 'summary'
                    ? 'bg-cyan-600 text-white border-cyan-500 font-bold'
                    : 'bg-slate-700 text-slate-200 border-slate-600 hover:bg-slate-600'
                }`}
              >
                Database Runs History
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            {/* Device Number Input */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Device ID / Name
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={selectedDevice}
                  onChange={(e) => setSelectedDevice(e.target.value.toUpperCase())}
                  placeholder="e.g. DOZ-10078"
                  className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 font-mono font-semibold"
                />
              </div>
            </div>

            {/* Date Selection */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Target Date (UTC)
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 font-mono"
              />
            </div>

            {/* Hour Filter */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Hour Filter
              </label>
              <select
                value={selectedHour}
                onChange={(e) => setSelectedHour(e.target.value)}
                className="w-full bg-slate-900/90 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 font-mono"
              >
                <option value="ALL">All 24 Hours (0 - 23)</option>
                {Array.from({ length: 24 }, (_, i) => (
                  <option key={i} value={i}>
                    Hour {i.toString().padStart(2, '0')}:00 UTC
                  </option>
                ))}
              </select>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => fetchHourlyData(selectedDevice, selectedDate)}
                disabled={loading || computing}
                className="flex-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 py-2.5 px-4 rounded-xl text-xs font-bold border border-slate-600 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
                Fetch DB
              </button>

              <button
                onClick={handleRunComputation}
                disabled={loading || computing}
                className="flex-1 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white py-2.5 px-4 rounded-xl text-xs font-bold border border-cyan-400 shadow-lg shadow-cyan-950 transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Zap className={`w-4 h-4 ${computing ? 'animate-bounce text-yellow-300' : ''}`} />
                {computing ? 'Computing...' : 'Run DAR v2'}
              </button>
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div className="mt-4 pt-3 border-t border-slate-700/50 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-medium mr-1">Quick Presets:</span>
            {PRESET_DEVICES.map(dev => (
              <button
                key={dev}
                onClick={() => setSelectedDevice(dev)}
                className={`text-xs px-2.5 py-1 rounded-lg font-mono font-medium border transition-all ${
                  selectedDevice === dev
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/60 font-bold'
                    : 'bg-slate-900/60 text-slate-400 border-slate-700 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                {dev}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-red-950/60 border border-red-500/50 text-red-200 p-4 rounded-xl text-sm flex items-center gap-3">
            <XCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <div>
              <p className="font-bold">Execution Error</p>
              <p className="text-xs text-red-300">{error}</p>
            </div>
          </div>
        )}

        {/* Aggregate KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-md">
            <p className="text-xs font-medium text-slate-400">Total Confident Vitals</p>
            <p className="text-2xl font-black text-emerald-400 mt-1 font-mono">
              {metrics.totalVitals.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">HR & BR confident records</p>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-md">
            <p className="text-xs font-medium text-slate-400">Occupied Minutes</p>
            <p className="text-2xl font-black text-cyan-400 mt-1 font-mono">
              {metrics.totalOccupiedMins} <span className="text-xs font-normal text-slate-400">min</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              FSR &gt;= baseline ({metrics.occupiedHoursRatio.toFixed(1)}% of time)
            </p>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-md">
            <p className="text-xs font-medium text-slate-400">Upload Minutes</p>
            <p className="text-2xl font-black text-indigo-400 mt-1 font-mono">
              {metrics.totalUploadMins} <span className="text-xs font-normal text-slate-400">min</span>
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              FSR telemetry logged ({metrics.uploadHoursRatio.toFixed(1)}% of time)
            </p>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-md">
            <p className="text-xs font-medium text-slate-400">Online Hours Ratio</p>
            <p className={`text-2xl font-black mt-1 font-mono ${
              metrics.onlineRatio > 70 ? 'text-emerald-400' : 'text-amber-400'
            }`}>
              {metrics.onlineRatio.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Active telemetry hours
            </p>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-4 shadow-md">
            <p className="text-xs font-medium text-slate-400">Paired Hours Ratio</p>
            <p className={`text-2xl font-black mt-1 font-mono ${
              metrics.pairedRatio > 70 ? 'text-purple-400' : 'text-slate-400'
            }`}>
              {metrics.pairedRatio.toFixed(1)}%
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Bed/Patient paired state
            </p>
          </div>
        </div>

        {/* View mode switcher rendering */}
        {viewMode === 'summary' && (
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl">
            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <Database className="w-5 h-5 text-cyan-400" />
              SQLite Database Summary (`dar_v2_hourly`)
            </h3>
            {dbSummary.length === 0 ? (
              <p className="text-sm text-slate-400 py-8 text-center">
                No computed DAR v2 records found in SQLite database yet. Select a device above and click "Run DAR v2".
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-300">
                  <thead className="text-xs uppercase bg-slate-900/80 text-slate-400 border-b border-slate-700">
                    <tr>
                      <th className="py-3 px-4">Device ID</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-center">Hours Stored</th>
                      <th className="py-3 px-4 text-right">Total Vitals</th>
                      <th className="py-3 px-4 text-right">Occupied Mins</th>
                      <th className="py-3 px-4 text-right">Upload Mins</th>
                      <th className="py-3 px-4 text-center">Online Ratio</th>
                      <th className="py-3 px-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50 font-mono text-xs">
                    {dbSummary.map((s, idx) => (
                      <tr key={idx} className="hover:bg-slate-750/50 transition-colors">
                        <td className="py-3 px-4 font-bold text-white">{s.device_id}</td>
                        <td className="py-3 px-4 text-cyan-300">{s.date}</td>
                        <td className="py-3 px-4 text-center">{s.hour_count} / 24</td>
                        <td className="py-3 px-4 text-right text-emerald-400 font-bold">{s.total_vitals}</td>
                        <td className="py-3 px-4 text-right text-cyan-400">{s.total_occupied_mins}</td>
                        <td className="py-3 px-4 text-right text-indigo-400">{s.total_upload_mins}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                            {((s.online_hours / Math.max(1, s.hour_count)) * 100).toFixed(0)}%
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => {
                              setSelectedDevice(s.device_id);
                              setSelectedDate(s.date);
                              setViewMode('table');
                            }}
                            className="bg-cyan-600/30 hover:bg-cyan-600/50 text-cyan-300 border border-cyan-500/40 px-2.5 py-1 rounded text-[11px] font-sans font-bold"
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {viewMode === 'json' && (
          <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-6 shadow-xl font-mono text-xs text-slate-300 overflow-x-auto">
            <div className="flex justify-between items-center mb-4">
              <span className="text-cyan-400 font-bold">Raw JSON Schema Output ({filteredRecords.length} hourly records)</span>
              <button
                onClick={handleExportCSV}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1.5 text-xs font-sans font-bold"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <pre className="max-h-[500px] overflow-y-auto bg-slate-950 p-4 rounded-xl text-emerald-400 border border-slate-800">
              {JSON.stringify(filteredRecords, null, 2)}
            </pre>
          </div>
        )}

        {viewMode === 'table' && (
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Clock className="w-5 h-5 text-cyan-400" />
                  Hourly DAR v2 Results Table
                  <span className="text-xs font-normal text-slate-400 font-mono ml-2">
                    (Device: {selectedDevice} | Date: {selectedDate})
                  </span>
                </h3>
              </div>

              <button
                onClick={handleExportCSV}
                disabled={records.length === 0}
                className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-slate-200 text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-600 flex items-center gap-2 transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-cyan-400" />
                Export CSV
              </button>
            </div>

            {loading ? (
              <div className="py-16 text-center text-slate-400 flex flex-col items-center gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
                <p className="text-sm font-medium">Loading hourly DAR records from database...</p>
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="py-16 text-center text-slate-400 bg-slate-900/50 rounded-xl border border-slate-700/60 p-8 space-y-3">
                <Activity className="w-10 h-10 text-slate-600 mx-auto" />
                <p className="text-base font-bold text-slate-300">No Hourly Data Points Computed Yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Click <strong className="text-cyan-400">"Run DAR v2"</strong> above to execute the hourly calculation engine for <strong className="text-white">{selectedDevice}</strong> on <strong className="text-white">{selectedDate}</strong>.
                </p>
                <button
                  onClick={handleRunComputation}
                  className="mt-2 bg-cyan-600 hover:bg-cyan-500 text-white px-5 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-lg inline-flex items-center gap-2"
                >
                  <Zap className="w-4 h-4" /> Run DAR v2 Calculation Engine
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-700/60">
                <table className="w-full text-left text-sm text-slate-200">
                  <thead className="text-xs uppercase bg-slate-900/90 text-slate-400 border-b border-slate-700">
                    <tr>
                      <th className="py-3.5 px-4">device_id</th>
                      <th className="py-3.5 px-4">date</th>
                      <th className="py-3.5 px-4 text-center">hour</th>
                      <th className="py-3.5 px-4 text-right">vital_count</th>
                      <th className="py-3.5 px-4 text-right">occupied_minutes</th>
                      <th className="py-3.5 px-4 text-right">upload_minutes</th>
                      <th className="py-3.5 px-4 text-center">online</th>
                      <th className="py-3.5 px-4 text-center">paired</th>
                      <th className="py-3.5 px-4 text-center">primary_issue_rca</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/40 font-mono text-xs bg-slate-800/40">
                    {filteredRecords.map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-700/40 transition-colors">
                        <td className="py-3 px-4 font-bold text-white">{r.device_id}</td>
                        <td className="py-3 px-4 text-slate-300">{r.date}</td>
                        <td className="py-3 px-4 text-center">
                          <span className="bg-slate-900 px-2.5 py-1 rounded text-cyan-300 font-bold border border-slate-700">
                            {r.hour.toString().padStart(2, '0')}:00
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className={`font-bold ${r.vital_count > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {r.vital_count}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className={`font-bold ${r.occupied_minutes > 0 ? 'text-cyan-400' : 'text-slate-500'}`}>
                            {r.occupied_minutes.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span className={`font-bold ${r.upload_minutes > 0 ? 'text-indigo-300' : 'text-slate-500'}`}>
                            {r.upload_minutes.toFixed(1)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {r.online ? (
                            <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-400 border border-emerald-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                              <Check className="w-3 h-3" /> True
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-500 border border-slate-700 text-[11px] px-2.5 py-0.5 rounded-full">
                              False
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {r.paired ? (
                            <span className="inline-flex items-center gap-1 bg-purple-500/15 text-purple-300 border border-purple-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                              <Check className="w-3 h-3" /> True
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-500 border border-slate-700 text-[11px] px-2.5 py-0.5 rounded-full">
                              False
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {renderRcaBadge(r.rca)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>
      )}
    </div>
  );
}
