/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  Activity, 
  TrendingUp, 
  BarChart3, 
  Download, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  Tag, 
  Sliders, 
  Eye, 
  Calendar, 
  Building2, 
  User, 
  Search, 
  FileText, 
  X, 
  Filter,
  Check,
  Clock
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell, 
  Legend, 
  CartesianGrid 
} from 'recharts';
import Papa from 'papaparse';
import { FACILITY_LIST } from '../constants';

interface NotificationAnalyticsProps {
  onBack: () => void;
}

interface AlertLogEntry {
  SmartAlertId: string;
  OrganizationId: string;
  Status: 'CREATED' | 'ACKED' | 'ACTION_LOGGED' | 'EXPIRED' | string;
  ParameterKey: 'FallPreventionAlert' | 'HeartRate' | 'BreathRate' | string;
  Logs: string; // JSON string
  RowNumber: number;
  Bed?: string;
  Ward?: string;
  PatientName?: string;
  CreatedAt: string;
  UpdatedAt?: string;
  // Computed client-side:
  orgName?: string;
  actionLoggedTags?: string[];
  timeToOpened?: number; // in seconds
  timeToAck?: number; // in seconds
  timeToActionLogged?: number; // in seconds
  timeToResolve?: number; // in seconds (ack or action logged)
}

interface FacilityRate {
  orgId: string;
  orgName: string;
  totalAlerts: number;
  vitalsTotal: number;
  vitalsAcked: number;
  bedExitTotal: number;
  bedExitAcked: number;
  ackedCount: number;
  ackRateStr: string;
  ackRatePercent: number;
  avgTimeToOpened?: number | null;
  avgTimeToResolve?: number | null;
}

export default function NotificationAnalytics({ onBack }: NotificationAnalyticsProps) {
  const [selectedOrgs, setSelectedOrgs] = useState<string[]>(() => {
    // Default to a subset of clinical facilities or first few
    return FACILITY_LIST.slice(0, 5).map(f => f.id);
  });
  const [showOrgDropdown, setShowOrgDropdown] = useState(false);
  const [startDate, setStartDate] = useState("2026-05-29T06:00:00Z");
  const [endDate, setEndDate] = useState("2026-06-29T06:00:00Z");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<AlertLogEntry[]>([]);
  const [isSimulated, setIsSimulated] = useState(false);

  // Filters for the event list
  const [searchTerm, setSearchTerm] = useState('');
  const [paramFilter, setParamFilter] = useState<'ALL' | 'VITALS' | 'BED_EXIT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Load facility list maps
  const facilityMap = useMemo(() => {
    const map: Record<string, string> = {};
    FACILITY_LIST.forEach(f => {
      map[f.id] = f.name;
    });
    return map;
  }, []);

  // Fetch the analytics data
  const handleFetchData = async () => {
    if (selectedOrgs.length === 0) {
      setError("Please select at least one organization.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const orgIdsQuery = selectedOrgs.join(',');
      const response = await fetch(`/api/notification-analytics?organizationId=${orgIdsQuery}&from=${startDate}&to=${endDate}`);
      if (!response.ok) {
        throw new Error(`Server returned error: ${response.status} ${response.statusText}`);
      }
      const data = await response.json();
      
      const parsedRecords = (data.records || []).map((rec: any) => {
        // Parse Logs Action Logged Tags and response times client side helper
        let tags: string[] = [];
        let timeToOpened: number | undefined;
        let timeToAck: number | undefined;
        let timeToActionLogged: number | undefined;
        let timeToResolve: number | undefined;

        try {
          if (rec.Logs) {
            const parsedLogs = typeof rec.Logs === 'string' ? JSON.parse(rec.Logs) : rec.Logs;
            if (Array.isArray(parsedLogs)) {
              let createdTime: number | null = rec.CreatedAt ? new Date(rec.CreatedAt).getTime() : null;
              let openedTime: number | null = null;
              let ackedTime: number | null = null;
              let actionLoggedTime: number | null = null;

              parsedLogs.forEach((log: any) => {
                if (!log) return;
                const ts = log.Timestamp ? new Date(log.Timestamp).getTime() : null;
                if (!ts) return;

                if (log.Message === 'CREATED') {
                  createdTime = ts;
                } else if (log.Message === 'OPENED') {
                  openedTime = ts;
                } else if (log.Message === 'ACKED') {
                  ackedTime = ts;
                } else if (log.Message === 'ACTION_LOGGED') {
                  actionLoggedTime = ts;
                  if (Array.isArray(log.Tags)) {
                    tags.push(...log.Tags);
                  }
                }
              });

              if (createdTime) {
                if (openedTime) {
                  timeToOpened = Math.max(0, Math.round((openedTime - createdTime) / 1000));
                }
                if (ackedTime) {
                  timeToAck = Math.max(0, Math.round((ackedTime - createdTime) / 1000));
                  timeToResolve = timeToAck;
                }
                if (actionLoggedTime) {
                  timeToActionLogged = Math.max(0, Math.round((actionLoggedTime - createdTime) / 1000));
                  timeToResolve = timeToActionLogged;
                }
              }
            }
          }
        } catch (e) {
          console.warn("Failed to parse logs for tags and durations", e);
        }

        return {
          ...rec,
          orgName: facilityMap[rec.OrganizationId] || rec.OrganizationId,
          actionLoggedTags: Array.from(new Set(tags)),
          timeToOpened,
          timeToAck,
          timeToActionLogged,
          timeToResolve
        };
      });

      setAlerts(parsedRecords);
      setIsSimulated(!!data.isSimulated);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred while querying the server.");
    } finally {
      setLoading(false);
    }
  };

  // Run on mount
  useEffect(() => {
    handleFetchData();
  }, []);

  // Compute facility rates exactly like python ack_rate_df logic
  const facilityRates = useMemo<FacilityRate[]>(() => {
    return selectedOrgs.map(orgId => {
      const orgName = facilityMap[orgId] || orgId;
      const orgAlerts = alerts.filter(a => a.OrganizationId === orgId);

      const totalAlerts = orgAlerts.length;
      
      const vitalsAlerts = orgAlerts.filter(a => a.ParameterKey !== 'FallPreventionAlert');
      const vitalsTotal = vitalsAlerts.length;
      const vitalsAcked = vitalsAlerts.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;

      const bedExitAlerts = orgAlerts.filter(a => a.ParameterKey === 'FallPreventionAlert');
      const bedExitTotal = bedExitAlerts.length;
      const bedExitAcked = bedExitAlerts.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;

      const ackedCount = orgAlerts.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;
      
      const ackRateStr = `${ackedCount}/${totalAlerts}`;
      const ackRatePercent = totalAlerts > 0 ? Math.round((ackedCount / totalAlerts) * 100) : 0;

      // Compute response-time averages
      const openedAlerts = orgAlerts.filter(a => a.timeToOpened !== undefined && a.timeToOpened !== null);
      const avgTimeToOpened = openedAlerts.length > 0 
        ? Math.round(openedAlerts.reduce((sum, a) => sum + (a.timeToOpened || 0), 0) / openedAlerts.length)
        : null;

      const resolvedAlerts = orgAlerts.filter(a => a.timeToResolve !== undefined && a.timeToResolve !== null);
      const avgTimeToResolve = resolvedAlerts.length > 0 
        ? Math.round(resolvedAlerts.reduce((sum, a) => sum + (a.timeToResolve || 0), 0) / resolvedAlerts.length)
        : null;

      return {
        orgId,
        orgName,
        totalAlerts,
        vitalsTotal,
        vitalsAcked,
        bedExitTotal,
        bedExitAcked,
        ackedCount,
        ackRateStr,
        ackRatePercent,
        avgTimeToOpened,
        avgTimeToResolve
      };
    });
  }, [alerts, selectedOrgs, facilityMap]);

  // Overall Global Statistics
  const stats = useMemo(() => {
    const total = alerts.length;
    const acked = alerts.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;
    const ackedRate = total > 0 ? ((acked / total) * 100).toFixed(1) : "0.0";

    const vitals = alerts.filter(a => a.ParameterKey !== 'FallPreventionAlert');
    const vitalsTotal = vitals.length;
    const vitalsAcked = vitals.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;
    const vitalsAckedRate = vitalsTotal > 0 ? ((vitalsAcked / vitalsTotal) * 100).toFixed(1) : "0.0";

    const bedExit = alerts.filter(a => a.ParameterKey === 'FallPreventionAlert');
    const bedExitTotal = bedExit.length;
    const bedExitAcked = bedExit.filter(a => ['ACKED', 'ACTION_LOGGED'].includes(a.Status)).length;
    const bedExitAckedRate = bedExitTotal > 0 ? ((bedExitAcked / bedExitTotal) * 100).toFixed(1) : "0.0";

    // Global response times
    const openedAlerts = alerts.filter(a => a.timeToOpened !== undefined && a.timeToOpened !== null);
    const avgTimeToOpened = openedAlerts.length > 0 
      ? (openedAlerts.reduce((sum, a) => sum + (a.timeToOpened || 0), 0) / openedAlerts.length).toFixed(1)
      : null;

    const resolvedAlerts = alerts.filter(a => a.timeToResolve !== undefined && a.timeToResolve !== null);
    const avgTimeToResolve = resolvedAlerts.length > 0 
      ? (resolvedAlerts.reduce((sum, a) => sum + (a.timeToResolve || 0), 0) / resolvedAlerts.length).toFixed(1)
      : null;

    const ackedAlerts = alerts.filter(a => a.timeToAck !== undefined && a.timeToAck !== null);
    const avgTimeToAck = ackedAlerts.length > 0
      ? (ackedAlerts.reduce((sum, a) => sum + (a.timeToAck || 0), 0) / ackedAlerts.length).toFixed(1)
      : null;

    const loggedAlerts = alerts.filter(a => a.timeToActionLogged !== undefined && a.timeToActionLogged !== null);
    const avgTimeToActionLogged = loggedAlerts.length > 0
      ? (loggedAlerts.reduce((sum, a) => sum + (a.timeToActionLogged || 0), 0) / loggedAlerts.length).toFixed(1)
      : null;

    return {
      total,
      acked,
      ackedRate,
      vitalsTotal,
      vitalsAcked,
      vitalsAckedRate,
      bedExitTotal,
      bedExitAcked,
      bedExitAckedRate,
      avgTimeToOpened,
      avgTimeToResolve,
      avgTimeToAck,
      avgTimeToActionLogged
    };
  }, [alerts]);

  // Compute tag frequencies from FallPreventionAlert logs
  const tagFrequencies = useMemo(() => {
    const counts: Record<string, number> = {};
    alerts
      .filter(a => a.ParameterKey === 'FallPreventionAlert')
      .forEach(a => {
        if (a.actionLoggedTags) {
          a.actionLoggedTags.forEach(tag => {
            counts[tag] = (counts[tag] || 0) + 1;
          });
        }
      });

    return Object.entries(counts)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }, [alerts]);

  // Filtered Alert logs for stream table
  const filteredAlerts = useMemo(() => {
    return alerts.filter(a => {
      // 1. Search term match (Patient, Bed, SmartAlertId)
      const matchesSearch = !searchTerm || 
        (a.PatientName || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (a.Bed || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (a.Ward || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        a.SmartAlertId.toLowerCase().includes(searchTerm.toLowerCase());

      // 2. Parameter Key filter
      let matchesParam = true;
      if (paramFilter === 'BED_EXIT') {
        matchesParam = a.ParameterKey === 'FallPreventionAlert';
      } else if (paramFilter === 'VITALS') {
        matchesParam = a.ParameterKey !== 'FallPreventionAlert';
      }

      // 3. Status filter
      const matchesStatus = statusFilter === 'ALL' || a.Status === statusFilter;

      return matchesSearch && matchesParam && matchesStatus;
    });
  }, [alerts, searchTerm, paramFilter, statusFilter]);

  // Export 1: All raw alerts
  const handleExportRawAlerts = () => {
    if (alerts.length === 0) return;
    const exportData = alerts.map(a => ({
      SmartAlertId: a.SmartAlertId,
      OrganizationId: a.OrganizationId,
      OrgName: a.orgName || '',
      ParameterKey: a.ParameterKey,
      Status: a.Status,
      Bed: a.Bed || '',
      Ward: a.Ward || '',
      PatientName: a.PatientName || '',
      CreatedAt: a.CreatedAt,
      UpdatedAt: a.UpdatedAt || '',
      TimeToOpenedSec: a.timeToOpened !== undefined ? a.timeToOpened : '',
      TimeToAckSec: a.timeToAck !== undefined ? a.timeToAck : '',
      TimeToActionLoggedSec: a.timeToActionLogged !== undefined ? a.timeToActionLogged : '',
      TimeToResolveSec: a.timeToResolve !== undefined ? a.timeToResolve : '',
      ActionLoggedTags: (a.actionLoggedTags || []).join('; '),
      Logs: a.Logs
    }));

    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `all_facilities_raw_alerts_2026-05-29_to_2026-06-28.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export 2: Acknowledgment rates per facility
  const handleExportAckRates = () => {
    if (facilityRates.length === 0) return;
    const exportData = facilityRates.map(f => ({
      'Org Name': f.orgName,
      'Org ID': f.orgId,
      'Acknowledgment Rate': f.ackRateStr,
      'Acknowledgment Rate %': `${f.ackRatePercent}%`,
      'Vitals Rate': `${f.vitalsAcked}/${f.vitalsTotal}`,
      'Bed Exit (FallPrevention) Rate': `${f.bedExitAcked}/${f.bedExitTotal}`,
      'Avg Time to Opened': f.avgTimeToOpened !== null ? `${f.avgTimeToOpened}s` : 'N/A',
      'Avg Time to Resolution': f.avgTimeToResolve !== null ? `${f.avgTimeToResolve}s` : 'N/A'
    }));

    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `facilities_ack_rates_2026-05-29_to_2026-06-28.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Composition chart data
  const compositionChartData = useMemo(() => {
    return [
      { name: 'Bed Exit Alert', value: stats.bedExitTotal, color: '#f59e0b' },
      { name: 'Vitals Alert', value: stats.vitalsTotal, color: '#10b981' }
    ].filter(v => v.value > 0);
  }, [stats]);

  const toggleSelectAllOrgs = () => {
    if (selectedOrgs.length === FACILITY_LIST.length) {
      setSelectedOrgs([]);
    } else {
      setSelectedOrgs(FACILITY_LIST.map(f => f.id));
    }
  };

  const toggleOrgSelection = (id: string) => {
    setSelectedOrgs(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans text-zinc-900 select-none pb-12">
      {/* Header bar */}
      <header className="sticky top-0 bg-white border-b border-zinc-200 z-50 shadow-sm px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 hover:bg-zinc-100 rounded-full text-zinc-600 hover:text-zinc-900 transition-colors border border-zinc-200 bg-white shadow-xs flex items-center justify-center"
            title="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-purple-100 text-purple-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold border border-purple-200">ALERT METRICS</span>
              <h1 className="text-xl font-bold tracking-tight text-zinc-850">Notification Analytics Console</h1>
            </div>
            <p className="text-xs text-zinc-500 font-medium">Comparative analytics for Patient Vitals and Bed Exit / Fall Prevention notifications</p>
          </div>
        </div>

        {/* Date Selector and Refresher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-zinc-100 border border-zinc-250 p-1.5 rounded-lg text-xs font-semibold">
            <Calendar size={14} className="text-zinc-500 ml-1" />
            <span className="text-zinc-600">Period: 29 May - 29 June 2026 (UTC)</span>
          </div>

          <button
            onClick={handleFetchData}
            disabled={loading}
            className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-850 text-white px-4 py-2 rounded-lg text-xs font-semibold shadow-md transition-all disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Fetching...' : 'Query Engine'}
          </button>
        </div>
      </header>

      {/* Main Panel */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
        
        {/* Org Selector Card */}
        <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs flex flex-col gap-4 relative">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div className="flex items-center gap-2">
              <Building2 className="text-purple-600" size={18} />
              <h2 className="text-sm font-bold text-zinc-800">Select Facilities to Query ({selectedOrgs.length} Selected)</h2>
            </div>
            <div className="flex gap-2">
              <button 
                onClick={toggleSelectAllOrgs}
                className="text-[11px] font-bold text-purple-600 hover:text-purple-800 bg-purple-50 px-2.5 py-1 rounded-md border border-purple-100"
              >
                {selectedOrgs.length === FACILITY_LIST.length ? 'Deselect All' : 'Select All'}
              </button>
              <button 
                onClick={() => setShowOrgDropdown(!showOrgDropdown)}
                className="text-[11px] font-bold text-zinc-600 hover:text-zinc-800 bg-zinc-100 px-3 py-1 rounded-md border border-zinc-250 flex items-center gap-1"
              >
                {showOrgDropdown ? 'Close Selector' : 'Expand Selector'}
              </button>
            </div>
          </div>

          {showOrgDropdown ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1 border border-zinc-100 p-2.5 rounded-xl bg-zinc-50/50">
              {FACILITY_LIST.map((fac) => {
                const isChecked = selectedOrgs.includes(fac.id);
                return (
                  <label 
                    key={fac.id}
                    className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-colors border text-xs font-bold ${
                      isChecked 
                        ? 'bg-purple-50 border-purple-200 text-purple-900' 
                        : 'bg-white border-zinc-200 text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <input 
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOrgSelection(fac.id)}
                      className="rounded border-zinc-350 text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                    />
                    <span className="truncate">{fac.name}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selectedOrgs.map(id => (
                <span 
                  key={id} 
                  className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-full text-[10px] font-bold"
                >
                  {facilityMap[id] || id}
                  <button 
                    onClick={() => toggleOrgSelection(id)}
                    className="hover:text-purple-900"
                  >
                    <X size={10} />
                  </button>
                </span>
              ))}
              {selectedOrgs.length === 0 && (
                <span className="text-xs text-rose-500 italic">No facilities selected. Expanded the selector to choose.</span>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 p-4 rounded-xl flex items-start gap-3">
            <AlertTriangle className="text-rose-500 mt-0.5 flex-shrink-0" size={18} />
            <div>
              <p className="text-sm font-bold">Query Error</p>
              <p className="text-xs mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {isSimulated && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl flex items-center gap-2.5 text-xs font-semibold shadow-xs">
            <AlertTriangle className="text-amber-500 flex-shrink-0" size={16} />
            <span>Demonstration mode enabled: Backend routed to simulated telemetry due to external xalerts credentials lookup sandbox boundaries.</span>
          </div>
        )}

        {/* 3 KPI Stats Panel */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* KPI 1: Overall */}
          <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
            <div className="absolute right-4 top-4 text-purple-100 group-hover:scale-110 transition-transform">
              <TrendingUp size={44} className="stroke-[1.5]" />
            </div>
            <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Overall Acknowledgment</p>
            <p className="text-3xl font-black text-zinc-900 mt-2 font-mono">
              {stats.ackedRate}%
            </p>
            <div className="flex justify-between items-center mt-3 text-xs text-zinc-500 font-medium">
              <span>Acked Alerts: <strong className="text-zinc-800 font-mono font-bold">{stats.acked}</strong></span>
              <span>Total: <strong className="text-zinc-800 font-mono font-bold">{stats.total}</strong></span>
            </div>
            <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-purple-600 h-full rounded-full transition-all duration-500" style={{ width: `${stats.ackedRate}%` }} />
            </div>
          </div>

          {/* KPI 2: VITALS */}
          <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
            <div className="absolute right-4 top-4 text-emerald-100 group-hover:scale-110 transition-transform">
              <Activity size={44} className="stroke-[1.5]" />
            </div>
            <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Vitals Notifications</p>
            <p className="text-3xl font-black text-emerald-600 mt-2 font-mono">
              {stats.vitalsAckedRate}%
            </p>
            <div className="flex justify-between items-center mt-3 text-xs text-zinc-500 font-medium">
              <span>Acked Vitals: <strong className="text-zinc-800 font-mono font-bold">{stats.vitalsAcked}</strong></span>
              <span>Total Vitals: <strong className="text-zinc-800 font-mono font-bold">{stats.vitalsTotal}</strong></span>
            </div>
            <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${stats.vitalsAckedRate}%` }} />
            </div>
          </div>

          {/* KPI 3: BED EXIT / NONVITALS */}
          <div className="bg-white p-6 rounded-2xl border border-zinc-200 shadow-sm relative overflow-hidden group hover:shadow-md transition-all">
            <div className="absolute right-4 top-4 text-amber-100 group-hover:scale-110 transition-transform">
              <AlertTriangle size={44} className="stroke-[1.5]" />
            </div>
            <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Bed Exit (Fall Prevention)</p>
            <p className="text-3xl font-black text-amber-500 mt-2 font-mono">
              {stats.bedExitAckedRate}%
            </p>
            <div className="flex justify-between items-center mt-3 text-xs text-zinc-500 font-medium">
              <span>Acked Bed Exits: <strong className="text-zinc-800 font-mono font-bold">{stats.bedExitAcked}</strong></span>
              <span>Total Bed Exits: <strong className="text-zinc-800 font-mono font-bold">{stats.bedExitTotal}</strong></span>
            </div>
            <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-amber-500 h-full rounded-full transition-all duration-500" style={{ width: `${stats.bedExitAckedRate}%` }} />
            </div>
          </div>
        </div>

        {/* Response SLA Latency Analysis */}
        <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-sm flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="text-purple-600" size={18} />
              <h2 className="text-sm font-bold text-zinc-800">SLA Response Latency & Timing Metrics</h2>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 bg-zinc-50 border border-zinc-150 px-2 py-0.5 rounded-md">
              Real-time Patient Safety Metrics
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1: Avg Time to Opened */}
            <div className="bg-zinc-50/50 p-4 rounded-xl border border-zinc-150 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Avg Time to Opened</p>
                <p className="text-2xl font-black text-zinc-800 mt-1 font-mono">
                  {stats.avgTimeToOpened ? `${stats.avgTimeToOpened}s` : 'N/A'}
                </p>
              </div>
              <p className="text-[10px] text-zinc-400 mt-2 font-medium">
                Latency from alert creation to operator screen open.
              </p>
            </div>

            {/* Metric 2: Avg Time to Acknowledged */}
            <div className="bg-zinc-50/50 p-4 rounded-xl border border-zinc-150 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Avg Time to Acknowledged</p>
                <p className="text-2xl font-black text-emerald-600 mt-1 font-mono">
                  {stats.avgTimeToAck ? `${stats.avgTimeToAck}s` : 'N/A'}
                </p>
              </div>
              <p className="text-[10px] text-zinc-400 mt-2 font-medium">
                Latency from alert creation to operator clicking "Acknowledge".
              </p>
            </div>

            {/* Metric 3: Avg Time to Action Logged */}
            <div className="bg-zinc-50/50 p-4 rounded-xl border border-zinc-150 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Avg Time to Action Logged</p>
                <p className="text-2xl font-black text-purple-600 mt-1 font-mono">
                  {stats.avgTimeToActionLogged ? `${stats.avgTimeToActionLogged}s` : 'N/A'}
                </p>
              </div>
              <p className="text-[10px] text-zinc-400 mt-2 font-medium">
                Latency from alert creation to completing physical log tag submission.
              </p>
            </div>

            {/* Metric 4: Average Resolution Time */}
            <div className="bg-zinc-50/50 p-4 rounded-xl border border-zinc-150 flex flex-col justify-between">
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Overall Resolution SLA</p>
                <p className="text-2xl font-black text-zinc-800 mt-1 font-mono">
                  {stats.avgTimeToResolve ? `${stats.avgTimeToResolve}s` : 'N/A'}
                </p>
              </div>
              <p className="text-[10px] text-zinc-400 mt-2 font-medium">
                Mean duration to secure an ACK or ACTION_LOGGED status.
              </p>
            </div>
          </div>
        </div>

        {/* Charts & Tag Cloud Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Comparison Bar Chart (7/12) */}
          <div className="lg:col-span-8 bg-white p-5 rounded-2xl border border-zinc-200 shadow-sm flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3 mb-4">
              <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5">
                <BarChart3 size={16} className="text-purple-600" />
                Comparative Acknowledgment Rate (%) per Facility
              </h3>
            </div>
            
            <div className="h-64 w-full mt-2">
              {facilityRates.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={facilityRates} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f4f4f5" />
                    <XAxis dataKey="orgName" fontSize={9} fontWeight="bold" stroke="#71717a" />
                    <YAxis domain={[0, 100]} fontSize={10} fontFamily="JetBrains Mono" stroke="#a1a1aa" />
                    <Tooltip 
                      formatter={(val) => [`${val}%`, 'Ack Rate']}
                      contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '10px' }}
                    />
                    <Bar dataKey="ackRatePercent" fill="#8b5cf6" radius={[4, 4, 0, 0]}>
                      {facilityRates.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#8b5cf6' : '#a855f7'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-xs text-zinc-400 italic">No facility statistics to display. Select at least one organization.</div>
              )}
            </div>
          </div>

          {/* Composition & Log Tags Cloud (4/12) */}
          <div className="lg:col-span-4 bg-white p-5 rounded-2xl border border-zinc-200 shadow-sm flex flex-col justify-between gap-5">
            <div>
              <h3 className="text-sm font-bold text-zinc-850 flex items-center gap-1.5 border-b border-zinc-100 pb-3 mb-4">
                <Activity size={16} className="text-emerald-500" />
                Notification Mixture
              </h3>
              
              <div className="h-32 flex justify-center items-center">
                {compositionChartData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={compositionChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={25}
                        outerRadius={45}
                        dataKey="value"
                      >
                        {compositionChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '10px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="text-xs text-zinc-400 italic">No metrics found</div>
                )}
              </div>

              <div className="flex justify-around text-[10px] font-bold text-zinc-500 mt-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span>Vitals ({stats.vitalsTotal})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span>Bed Exit ({stats.bedExitTotal})</span>
                </div>
              </div>
            </div>

            {/* Action Logged Tags Cloud */}
            <div className="border-t border-zinc-100 pt-4 flex-1 flex flex-col">
              <h3 className="text-sm font-bold text-zinc-850 flex items-center gap-1.5 pb-2">
                <Tag size={15} className="text-purple-600" />
                Action Logged Tags
              </h3>
              <p className="text-[10px] text-zinc-400 font-medium leading-normal mb-3">Extracted from resolved FallPreventionAlert logs</p>

              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1">
                {tagFrequencies.length > 0 ? (
                  tagFrequencies.map((tf, index) => (
                    <span 
                      key={index} 
                      className="bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 px-2 py-0.5 rounded-md text-[10px] font-black flex items-center gap-1 transition-colors"
                    >
                      {tf.tag}
                      <span className="bg-purple-200 text-purple-900 font-bold px-1 rounded text-[8px]">{tf.count}</span>
                    </span>
                  ))
                ) : (
                  <span className="text-[10px] text-zinc-400 italic">No ACTION_LOGGED tags extracted yet.</span>
                )}
              </div>
            </div>

          </div>
        </div>

        {/* Facility acknowledgment Rate Table (ack_rate_df equivalent) */}
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-zinc-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5">
                <Building2 size={16} className="text-purple-600" />
                Facilities Acknowledgment Rate Table (Excel Mode)
              </h3>
              <p className="text-[10px] text-zinc-400 font-semibold mt-0.5">Calculated rates matching user-authored python output rules</p>
            </div>
            
            <button
              onClick={handleExportAckRates}
              className="flex items-center gap-1.5 text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
            >
              <Download size={13} />
              Export rates_ack.csv
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-bold uppercase text-zinc-500 tracking-wider">
                  <th className="px-5 py-3">Facility Org Name</th>
                  <th className="px-5 py-3">Dozee Org ID</th>
                  <th className="px-5 py-3">Overall Acknowledgment Rate</th>
                  <th className="px-5 py-3">Vitals Rate (Acked/Total)</th>
                  <th className="px-5 py-3">Bed Exit Rate (Acked/Total)</th>
                  <th className="px-5 py-3">Avg Time to Opened</th>
                  <th className="px-5 py-3">Avg Time to Resolution</th>
                  <th className="px-5 py-3 text-right">Performance Ratio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-150 text-xs font-bold">
                {facilityRates.map((f, idx) => (
                  <tr key={idx} className="hover:bg-zinc-50 transition-colors">
                    <td className="px-5 py-3.5 text-zinc-900 font-extrabold">{f.orgName}</td>
                    <td className="px-5 py-3.5 font-mono text-[10px] text-zinc-400 font-medium">{f.orgId}</td>
                    <td className="px-5 py-3.5 font-mono text-zinc-850">{f.ackRateStr}</td>
                    <td className="px-5 py-3.5 font-mono text-emerald-600">{f.vitalsAcked}/{f.vitalsTotal}</td>
                    <td className="px-5 py-3.5 font-mono text-amber-600">{f.bedExitAcked}/{f.bedExitTotal}</td>
                    <td className="px-5 py-3.5 font-mono text-blue-600">
                      {f.avgTimeToOpened !== null ? `${f.avgTimeToOpened}s` : '-'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-purple-600">
                      {f.avgTimeToResolve !== null ? `${f.avgTimeToResolve}s` : '-'}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black ${
                        f.ackRatePercent >= 75 
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                          : f.ackRatePercent >= 40 
                            ? 'bg-amber-50 text-amber-700 border border-amber-100' 
                            : 'bg-rose-50 text-rose-700 border border-rose-100'
                      }`}>
                        {f.ackRatePercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Raw Telemetry Alert Stream List */}
        <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-zinc-150 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-zinc-50/50">
            <div>
              <h3 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5">
                <FileText size={16} className="text-purple-600" />
                Unified Notification Telemetry Stream
              </h3>
              <p className="text-[10px] text-zinc-400 font-semibold mt-0.5">Showing {filteredAlerts.length} of {alerts.length} total fetched alerts</p>
            </div>

            <button
              onClick={handleExportRawAlerts}
              className="flex items-center gap-1.5 text-zinc-700 bg-white hover:bg-zinc-100 border border-zinc-250 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
            >
              <Download size={13} />
              Export raw_alerts.csv
            </button>
          </div>

          {/* Telemetry Filters */}
          <div className="p-4 border-b border-zinc-150 flex flex-col sm:flex-row items-center gap-3 bg-zinc-50/20">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={15} />
              <input
                type="text"
                placeholder="Search patient, bed or alert ID..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white border border-zinc-250 rounded-lg text-xs font-medium focus:outline-none focus:border-purple-500 transition-colors placeholder:text-zinc-400"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-[10px] font-bold text-zinc-400 uppercase flex items-center gap-1 whitespace-nowrap">
                <Filter size={11} />
                Parameter:
              </span>
              <select
                value={paramFilter}
                onChange={e => setParamFilter(e.target.value as any)}
                className="px-2.5 py-1.5 bg-white border border-zinc-250 rounded-lg text-xs font-bold text-zinc-700 focus:outline-none focus:border-purple-500"
              >
                <option value="ALL">ALL TYPES</option>
                <option value="VITALS">VITALS ONLY</option>
                <option value="BED_EXIT">BED EXIT ONLY</option>
              </select>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-[10px] font-bold text-zinc-400 uppercase flex items-center gap-1 whitespace-nowrap">
                <Sliders size={11} />
                Status:
              </span>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-zinc-250 rounded-lg text-xs font-bold text-zinc-700 focus:outline-none focus:border-purple-500"
              >
                <option value="ALL">ALL STATUSES</option>
                <option value="CREATED">CREATED</option>
                <option value="ACKED">ACKED</option>
                <option value="ACTION_LOGGED">ACTION_LOGGED</option>
                <option value="EXPIRED">EXPIRED</option>
              </select>
            </div>
          </div>

          {/* Table List */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50/50 border-b border-zinc-200 text-[10px] font-bold uppercase text-zinc-400 tracking-wider">
                  <th className="px-5 py-3">Timestamp (UTC)</th>
                  <th className="px-5 py-3">Alert ID</th>
                  <th className="px-5 py-3">Facility</th>
                  <th className="px-5 py-3">Parameter Type</th>
                  <th className="px-5 py-3">Location Details</th>
                  <th className="px-5 py-3">Time to Open</th>
                  <th className="px-5 py-3">Time to Ack / Action Logged</th>
                  <th className="px-5 py-3">Action Logged Tags</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-150 text-xs">
                {filteredAlerts.length > 0 ? (
                  filteredAlerts.map((a) => (
                    <tr key={a.SmartAlertId} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="px-5 py-3.5 font-mono text-zinc-500 whitespace-nowrap">
                        {new Date(a.CreatedAt).toLocaleString('en-US', { timeZone: 'UTC' })}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[10px] text-zinc-600 font-semibold truncate max-w-[120px]" title={a.SmartAlertId}>
                        {a.SmartAlertId}
                      </td>
                      <td className="px-5 py-3.5 text-zinc-700 font-extrabold max-w-[150px] truncate" title={a.orgName}>
                        {a.orgName}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                          a.ParameterKey === 'FallPreventionAlert' 
                            ? 'bg-amber-50 text-amber-700 border-amber-100' 
                            : 'bg-emerald-50 text-emerald-700 border-emerald-100'
                        }`}>
                          {a.ParameterKey === 'FallPreventionAlert' ? 'Bed Exit' : a.ParameterKey}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-600 font-medium">
                        {a.PatientName ? (
                          <div className="flex flex-col gap-0.5">
                            <span className="font-extrabold text-zinc-800 flex items-center gap-1">
                              <User size={11} className="text-zinc-400" />
                              {a.PatientName}
                            </span>
                            <span className="text-[10px] text-zinc-400 font-bold">{a.Ward} • {a.Bed}</span>
                          </div>
                        ) : (
                          <span className="text-zinc-400 font-semibold italic">No Location Details</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono">
                        {a.timeToOpened !== undefined && a.timeToOpened !== null ? (
                          <span className="inline-flex items-center px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-100 rounded text-[10px] font-black">
                            {a.timeToOpened}s
                          </span>
                        ) : (
                          <span className="text-zinc-400 italic text-[10px] font-bold">-</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-mono">
                        {a.timeToResolve !== undefined && a.timeToResolve !== null ? (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black border ${
                            a.Status === 'ACKED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                              : 'bg-purple-50 text-purple-700 border-purple-150'
                          }`}>
                            {a.timeToResolve}s
                          </span>
                        ) : (
                          <span className="text-zinc-400 italic text-[10px] font-bold">-</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1 max-w-[250px]">
                          {a.actionLoggedTags && a.actionLoggedTags.length > 0 ? (
                            a.actionLoggedTags.map((tag, i) => (
                              <span key={i} className="bg-purple-50 text-purple-700 text-[9px] font-bold px-1.5 py-0.5 rounded border border-purple-150">
                                {tag}
                              </span>
                            ))
                          ) : (
                            <span className="text-zinc-400 text-[10px] italic">-</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-black ${
                          a.Status === 'ACTION_LOGGED' 
                            ? 'bg-purple-50 text-purple-700 border border-purple-100' 
                            : a.Status === 'ACKED'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' 
                              : a.Status === 'CREATED'
                                ? 'bg-blue-50 text-blue-700 border border-blue-100 animate-pulse'
                                : 'bg-zinc-100 text-zinc-500 border border-zinc-200'
                        }`}>
                          {a.Status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={9} className="py-16 text-center text-zinc-400 font-medium italic">
                      No notifications stream matched the search filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </main>
    </div>
  );
}
