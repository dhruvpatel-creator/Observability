/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Calendar, 
  Sliders, 
  RefreshCw, 
  Check, 
  Activity, 
  Search, 
  TrendingUp, 
  Download,
  Clock,
  Info,
  CheckCircle2,
  AlertTriangle,
  Tag,
  Eye,
  X,
  Plus,
  BarChart3,
  ListFilter,
  User,
  MessageSquare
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
  CartesianGrid,
  LineChart,
  Line,
  ComposedChart
} from 'recharts';
import Papa from 'papaparse';
import { FACILITY_LIST, FACILITY_GROUPS, getFacilityTimezone } from '../constants';

interface AckAnalyticsDashboardViewProps {
  timezone: string;
  themeMode: "classicDark" | "excelLight";
}

interface AlertCacheRow {
  org_id: string;
  timestamp_cst: string;
  current_final_status: string;
  alert_category: string;
  opened_at?: string | null;
  action_at?: string | null;
  unique_alert_id?: string;
  timestamp_iso?: string | null;
  opened_iso?: string | null;
  action_iso?: string | null;
  action_logged_by?: string | null;
  action_logged_note?: string | null;
  action_logged_tags?: string | null;
  device_name?: string | null;
}

function isSimilarName(name: string, query: string): boolean {
  if (!query) return true;
  const cleanName = name.trim().toLowerCase();
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanName) return false;

  // 1. Direct substring match
  if (cleanName.includes(cleanQuery) || cleanQuery.includes(cleanName)) {
    return true;
  }

  // Helper Levenshtein
  const getLevDist = (s1: string, s2: string): number => {
    const d: number[][] = [];
    for (let i = 0; i <= s1.length; i++) d[i] = [i];
    for (let j = 0; j <= s2.length; j++) d[0][j] = j;
    for (let i = 1; i <= s1.length; i++) {
      for (let j = 1; j <= s2.length; j++) {
        d[i][j] = Math.min(
          d[i - 1][j] + 1,
          d[i][j - 1] + 1,
          d[i - 1][j - 1] + (s1[i - 1] === s2[j - 1] ? 0 : 1)
        );
      }
    }
    return d[s1.length][s2.length];
  };

  // 2. Word-by-word Levenshtein comparison for spelling variations (1-2 letters typo)
  const nameWords = cleanName.split(/\s+/).filter(Boolean);
  const queryWords = cleanQuery.split(/\s+/).filter(Boolean);

  for (const qw of queryWords) {
    if (qw.length <= 2) {
      if (nameWords.some(nw => nw.includes(qw))) {
        return true;
      }
      continue;
    }

    for (const nw of nameWords) {
      const dist = getLevDist(nw, qw);
      const maxAllowedDist = qw.length <= 4 ? 1 : 2;
      if (dist <= maxAllowedDist) {
        return true;
      }
    }
  }

  return false;
}

export default function AckAnalyticsDashboardView({ timezone, themeMode }: AckAnalyticsDashboardViewProps) {
  const formatDateForInput = (d: Date) => d.toISOString().split('T')[0];

  const defaultFromDate = new Date();
  defaultFromDate.setDate(defaultFromDate.getDate() - 30); // 30 days range default

  const [fromDate, setFromDate] = useState<string>(formatDateForInput(defaultFromDate));
  const [toDate, setToDate] = useState<string>(formatDateForInput(new Date()));

  const [selectedOrgs, setSelectedOrgs] = useState<string[]>(() => {
    // Default to all facilities matching selectedGroup "All Groups"
    return FACILITY_LIST.map(f => f.id);
  });
  const [showOrgSelector, setShowOrgSelector] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<string>("All Groups");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<AlertCacheRow[]>([]);
  const [isSimulated, setIsSimulated] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [responderSearchText, setResponderSearchText] = useState("");
  const [trendGranularity, setTrendGranularity] = useState<"weekly" | "monthly">("weekly");

  const facilityMap = useMemo(() => {
    const map: Record<string, string> = {};
    FACILITY_LIST.forEach(f => {
      map[f.id] = f.name;
    });
    return map;
  }, []);

  const handleFetchData = async () => {
    if (selectedOrgs.length === 0) {
      setError("Please select at least one facility.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const startOfDayStr = `${fromDate}T00:00:00.000Z`;
      const endOfDayStr = `${toDate}T23:59:59.999Z`;

      const fromTimeSec = Math.floor(new Date(startOfDayStr).getTime() / 1000);
      const toTimeSec = Math.floor(new Date(endOfDayStr).getTime() / 1000);

      const orgIdsQuery = selectedOrgs.join(',');
      const url = `/api/ack-query?organizationId=${encodeURIComponent(orgIdsQuery)}&startTime=${fromTimeSec}&endTime=${toTimeSec}&timezone=${encodeURIComponent(timezone)}`;
      
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`API Error: ${res.status} - Failed to process ACK query`);
      }
      const data = await res.json();
      setRecords(data.records || []);
      setIsSimulated(!!data.isSimulated);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred while fetching alert tracker analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    handleFetchData();
  }, [timezone, selectedOrgs]);

  // Helper to parse dates in string to absolute epoch ms
  const getAbsoluteMs = (ts: string | null | undefined): number => {
    if (!ts) return 0;
    try {
      const cleanStr = ts.trim();
      
      // Format 1: "6/15/2026, 4:22:15 PM" or "06/15/2026, 16:22:15"
      if (cleanStr.includes(',')) {
        const parts = cleanStr.split(',');
        const datePart = parts[0].trim();
        const timePart = parts[1].trim();
        
        const dateSubparts = datePart.split('/');
        if (dateSubparts.length === 3) {
          const month = parseInt(dateSubparts[0], 10);
          const day = parseInt(dateSubparts[1], 10);
          const year = parseInt(dateSubparts[2], 10);
          
          let hours = 0;
          let minutes = 0;
          let seconds = 0;
          
          const isPM = timePart.toUpperCase().includes('PM');
          const isAM = timePart.toUpperCase().includes('AM');
          
          const timeClean = timePart.replace(/[APM]/gi, '').trim();
          const timeSubparts = timeClean.split(':');
          if (timeSubparts.length >= 2) {
            hours = parseInt(timeSubparts[0], 10);
            minutes = parseInt(timeSubparts[1], 10);
            if (timeSubparts.length >= 3) {
              seconds = parseInt(timeSubparts[2], 10);
            }
          }
          
          if (isPM && hours < 12) hours += 12;
          if (isAM && hours === 12) hours = 0;
          
          return Date.UTC(year, month - 1, day, hours, minutes, seconds);
        }
      }
      
      // Format 2: "2026-06-15 16:22:15" or "2026-06-15T16:22:15"
      const standardDateRegex = /^(\d{4})[-/](\d{2})[-/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/;
      const match = cleanStr.match(standardDateRegex);
      if (match) {
        const year = parseInt(match[1], 10);
        const month = parseInt(match[2], 10);
        const day = parseInt(match[3], 10);
        const hours = parseInt(match[4], 10);
        const minutes = parseInt(match[5], 10);
        const seconds = parseInt(match[6], 10);
        return Date.UTC(year, month - 1, day, hours, minutes, seconds);
      }
      
      const parsed = new Date(cleanStr).getTime();
      return isNaN(parsed) ? 0 : parsed;
    } catch {
      return 0;
    }
  };

  // 1. Overall Statistics & KPIs
  const kpis = useMemo(() => {
    const total = records.length;
    if (total === 0) {
      return {
        total: 0,
        acked: 0,
        actionLogged: 0,
        opened: 0,
        noResponse: 0,
        actionAckPercent: "0.0",
        ackPercent: "0.0",
        openedPercent: "0.0",
        noResponsePercent: "0.0",
        mttaMinutes: "--",
        avgResponseText: "--"
      };
    }

    const acked = records.filter(r => r.current_final_status === 'ACKED').length;
    const actionLogged = records.filter(r => r.current_final_status === 'ACTION_LOGGED').length;
    const opened = records.filter(r => r.current_final_status === 'OPENED').length;
    const noResponse = records.filter(r => !r.current_final_status || r.current_final_status === 'NO_RESPONSE').length;

    const actionAckPercent = (((acked + actionLogged) / total) * 100).toFixed(1);
    const ackPercent = ((acked / total) * 100).toFixed(1);
    const openedPercent = ((opened / total) * 100).toFixed(1);
    const noResponsePercent = ((noResponse / total) * 100).toFixed(1);

    // Compute Mean Time to Acknowledge (MTTA) for ACKED and ACTION_LOGGED alerts
    let responseDurationsSumMs = 0;
    let responsiveAlertsCount = 0;

    records.forEach(r => {
      const startStr = r.timestamp_iso || r.timestamp_cst;
      const actionStr = r.action_iso || r.action_at;
      if ((r.current_final_status === 'ACKED' || r.current_final_status === 'ACTION_LOGGED') && actionStr && startStr) {
        const startMs = getAbsoluteMs(startStr);
        const actionMs = getAbsoluteMs(actionStr);
        if (startMs > 0 && actionMs > 0 && actionMs >= startMs) {
          responseDurationsSumMs += (actionMs - startMs);
          responsiveAlertsCount++;
        }
      }
    });

    const avgResponseMs = responsiveAlertsCount > 0 ? (responseDurationsSumMs / responsiveAlertsCount) : 0;
    const mttaMinutes = responsiveAlertsCount > 0 ? (avgResponseMs / (1000 * 60)).toFixed(1) : "--";

    let avgResponseText = "--";
    if (avgResponseMs > 0) {
      const totalSec = Math.floor(avgResponseMs / 1000);
      const min = Math.floor(totalSec / 60);
      const sec = totalSec % 60;
      avgResponseText = min > 0 ? `${min}m ${sec}s` : `${sec}s`;
    }

    return {
      total,
      acked,
      actionLogged,
      opened,
      noResponse,
      actionAckPercent,
      ackPercent,
      openedPercent,
      noResponsePercent,
      mttaMinutes,
      avgResponseText
    };
  }, [records]);

  // 2. Facility Breakdown rates matching Python excel rules
  const facilityBreakdown = useMemo(() => {
    return selectedOrgs.map(orgId => {
      const orgName = facilityMap[orgId] || orgId;
      const orgAlerts = records.filter(r => r.org_id === orgId);
      const total = orgAlerts.length;

      const acked = orgAlerts.filter(r => r.current_final_status === 'ACKED').length;
      const actionLogged = orgAlerts.filter(r => r.current_final_status === 'ACTION_LOGGED').length;
      const opened = orgAlerts.filter(r => r.current_final_status === 'OPENED').length;
      const noResponse = orgAlerts.filter(r => !r.current_final_status || r.current_final_status === 'NO_RESPONSE').length;

      const actionAckPercent = total > 0 ? Math.round(((acked + actionLogged) / total) * 100) : 0;
      const ackPercent = total > 0 ? Math.round((acked / total) * 100) : 0;

      // Compute MTTA for facility
      let sumMs = 0;
      let count = 0;
      orgAlerts.forEach(r => {
        const startStr = r.timestamp_iso || r.timestamp_cst;
        const actionStr = r.action_iso || r.action_at;
        if ((r.current_final_status === 'ACKED' || r.current_final_status === 'ACTION_LOGGED') && actionStr && startStr) {
          const startMs = getAbsoluteMs(startStr);
          const actionMs = getAbsoluteMs(actionStr);
          if (startMs > 0 && actionMs > 0 && actionMs >= startMs) {
            sumMs += (actionMs - startMs);
            count++;
          }
        }
      });
      const avgMs = count > 0 ? Math.round(sumMs / count) : 0;
      const mttaMinutes = count > 0 ? (avgMs / (1000 * 60)).toFixed(1) : "--";

      return {
        orgId,
        orgName,
        total,
        acked,
        actionLogged,
        opened,
        noResponse,
        actionAckPercent,
        ackPercent,
        mttaMinutes,
        avgMs
      };
    });
  }, [records, selectedOrgs, facilityMap]);

  // 3. Weekly / Monthly Composition & Trend (Using Composited Recharts Chart)
  const trendData = useMemo(() => {
    // Group records by week or calendar month
    const timeMap: Record<string, { total: number; ackedAndAction: number }> = {};
    
    records.forEach(r => {
      if (!r.timestamp_cst) return;
      const date = new Date(r.timestamp_cst);
      if (isNaN(date.getTime())) return;

      let label = "";
      if (trendGranularity === "monthly") {
        label = date.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
      } else {
        // Get Week label (e.g. "Jun 01")
        const firstDayOfWeek = new Date(date);
        const day = firstDayOfWeek.getUTCDay();
        const diff = firstDayOfWeek.getUTCDate() - day + (day === 0 ? -6 : 1); // Adjust for Monday
        firstDayOfWeek.setUTCDate(diff);
        label = firstDayOfWeek.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      }

      if (!timeMap[label]) {
        timeMap[label] = { total: 0, ackedAndAction: 0 };
      }
      timeMap[label].total += 1;
      if (r.current_final_status === 'ACKED' || r.current_final_status === 'ACTION_LOGGED') {
        timeMap[label].ackedAndAction += 1;
      }
    });

    return Object.entries(timeMap).map(([period, val]) => {
      const rate = val.total > 0 ? Math.round((val.ackedAndAction / val.total) * 100) : 0;
      return {
        period,
        "Alert Volume": val.total,
        "Ack Rate (%)": rate
      };
    });
  }, [records, trendGranularity]);

  // 4. Time of Day response performance (Hour distribution)
  const hourlyDistribution = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: `${String(i).padStart(2, '0')}:00`,
      volume: 0,
      acked: 0
    }));

    records.forEach(r => {
      if (!r.timestamp_cst) return;
      const date = new Date(r.timestamp_cst);
      if (isNaN(date.getTime())) return;
      const hour = date.getHours();

      hours[hour].volume += 1;
      if (r.current_final_status === 'ACKED' || r.current_final_status === 'ACTION_LOGGED') {
        hours[hour].acked += 1;
      }
    });

    return hours.map(h => ({
      ...h,
      "Ack Rate (%)": h.volume > 0 ? Math.round((h.acked / h.volume) * 100) : 0
    }));
  }, [records]);

  // Filtered facility rates for table search
  const filteredFacilities = useMemo(() => {
    return facilityBreakdown.filter(f => {
      if (!searchTerm) return true;
      const s = searchTerm.toLowerCase();
      return f.orgName.toLowerCase().includes(s) || f.orgId.toLowerCase().includes(s);
    });
  }, [facilityBreakdown, searchTerm]);

  // Export 1: Excel acknowledgment worksheet
  const handleExportRatesCSV = () => {
    if (facilityBreakdown.length === 0) return;
    const exportData = facilityBreakdown.map(f => ({
      'Facility Org Name': f.orgName,
      'Dozee Org ID': f.orgId,
      'Total Alerts Created': f.total,
      'Direct Acknowledged Count': f.acked,
      'Action Logged Interventions': f.actionLogged,
      'Opened No Actions': f.opened,
      'No Responses': f.noResponse,
      'Overall Response Rate % (Action+Ack)': f.total > 0 ? `${f.actionAckPercent}%` : '',
      'Direct Acknowledged Rate %': f.total > 0 ? `${f.ackPercent}%` : '',
      'Mean Time to Acknowledge (MTTA)': f.total > 0 && f.avgMs > 0 ? `${(f.avgMs / (1000 * 60)).toFixed(1)} min` : ''
    }));

    const csv = Papa.unparse(exportData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Dozee_Smart_Alerts_Ack_Worksheet_Excel.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleGroupSelect = (groupName: string) => {
    setSelectedGroup(groupName);
    if (groupName === "All Groups") {
      setSelectedOrgs(FACILITY_LIST.map(f => f.id));
    } else {
      const g = FACILITY_GROUPS.find(item => item.name === groupName);
      if (g) {
        setSelectedOrgs(g.ids);
      }
    }
  };

  const toggleSelectAllOrgs = () => {
    if (selectedOrgs.length === FACILITY_LIST.length) {
      setSelectedOrgs([]);
    } else {
      setSelectedOrgs(FACILITY_LIST.map(f => f.id));
      setSelectedGroup("All Groups");
    }
  };

  const toggleOrgSelection = (id: string) => {
    setSelectedOrgs(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
    setSelectedGroup("Custom Selection");
  };

  // Mixture Pie Chart data
  const statusMixtureData = useMemo(() => {
    return [
      { name: 'Direct ACKED', value: kpis.acked, color: '#10b981' },
      { name: 'ACTION_LOGGED', value: kpis.actionLogged, color: '#8b5cf6' },
      { name: 'OPENED (No Action)', value: kpis.opened, color: '#f59e0b' },
      { name: 'NO_RESPONSE (Expired)', value: kpis.noResponse, color: '#ef4444' }
    ].filter(s => s.value > 0);
  }, [kpis]);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6 w-full max-w-7xl mx-auto transition-all">
      
      {/* 1. Date filter bar & query controls */}
      <div className="p-4 rounded-xl border flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm bg-white border-zinc-200 text-zinc-900">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-zinc-950 uppercase">Duration:</span>
            <input 
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-500 border bg-zinc-50 border-zinc-300 text-zinc-900"
            />
            <span className="text-xs text-zinc-900 font-bold">to</span>
            <input 
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-500 border bg-zinc-50 border-zinc-300 text-zinc-900"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-zinc-950 uppercase">Facility Group:</span>
            <select
              value={selectedGroup}
              onChange={e => handleGroupSelect(e.target.value)}
              className="px-3 py-1.5 text-xs font-bold rounded-lg border focus:outline-none focus:ring-1 focus:ring-purple-500 bg-white border-zinc-300 text-zinc-800"
            >
              <option value="All Groups">All Groups ({FACILITY_LIST.length} Facs)</option>
              {FACILITY_GROUPS.map(g => (
                <option key={g.name} value={g.name}>{g.name} ({g.ids.length})</option>
              ))}
              <option value="Custom Selection">Custom Selection ({selectedOrgs.length})</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-end">
          <button 
            onClick={() => setShowOrgSelector(!showOrgSelector)}
            className={`px-4 py-2 text-xs font-bold rounded-lg border flex items-center gap-1.5 transition-colors ${
              showOrgSelector 
                ? 'bg-purple-50 text-purple-700 border-purple-200' 
                : 'bg-white border-zinc-300 text-zinc-800 hover:bg-zinc-50'
            }`}
          >
            <ListFilter size={14} />
            {showOrgSelector ? 'Close Selector' : 'Filter Orgs'}
          </button>

          <button
            onClick={handleFetchData}
            disabled={loading}
            className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white rounded-lg text-xs font-black shadow-md flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing...' : 'Re-Run Query'}
          </button>
        </div>
      </div>

      {/* Organization Interactive Filter Drawer */}
      {showOrgSelector && (
        <div className="p-5 rounded-2xl border flex flex-col gap-3 shadow-md bg-white border-zinc-200">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-2">
            <h3 className="text-xs font-bold text-zinc-800 flex items-center gap-1.5">
              <Building2 size={15} className="text-purple-600" />
              Toggle Individual Facilities ({selectedOrgs.length} Selected)
            </h3>
            <button 
              onClick={toggleSelectAllOrgs}
              className="text-[10px] font-bold text-purple-600 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2.5 py-1 rounded-md"
            >
              {selectedOrgs.length === FACILITY_LIST.length ? 'Deselect All' : 'Select All'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
            {FACILITY_LIST.map((fac) => {
              const isChecked = selectedOrgs.includes(fac.id);
              return (
                <label 
                  key={fac.id}
                  className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition-all border text-[11px] font-semibold ${
                    isChecked 
                      ? 'bg-purple-50 border-purple-200 text-purple-950 font-bold' 
                      : 'bg-white border-zinc-200 text-zinc-800 hover:bg-zinc-50'
                  }`}
                >
                  <input 
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleOrgSelection(fac.id)}
                    className="rounded border-zinc-300 text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="truncate">{fac.name}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-850 p-4 rounded-xl flex items-start gap-3">
          <AlertTriangle className="text-rose-500 mt-0.5 flex-shrink-0" size={18} />
          <div>
            <p className="text-xs font-black">Query Warning</p>
            <p className="text-[11px] mt-0.5 font-medium">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-zinc-200 p-12 rounded-2xl flex flex-col items-center justify-center gap-3 shadow-xs my-4">
          <RefreshCw className="animate-spin text-purple-600" size={28} />
          <span className="text-xs font-bold text-zinc-700 tracking-wider">Querying Persistent ACK Database...</span>
          <p className="text-[11px] text-zinc-500">Retrieving alert notification response metrics directly from stored database records.</p>
        </div>
      ) : (
        <>

      {/* 2. KPI Metrics Panels */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        
        {/* Metric 1: Response Rate (Action+Ack %) */}
        <div className="p-6 rounded-2xl border shadow-sm relative overflow-hidden bg-white border-zinc-200">
          <div className="absolute right-4 top-4 text-purple-100">
            <TrendingUp size={44} className="stroke-[1.5]" />
          </div>
          <p className="text-[10px] font-black text-zinc-900 uppercase tracking-wider">Overall Response Rate (Action+Ack %)</p>
          <p className="text-3xl font-black text-purple-600 mt-2 font-mono">
            {kpis.actionAckPercent}%
          </p>
          <div className="flex justify-between items-center mt-3 text-[11px] text-zinc-900 font-bold">
            <span>Responsive: <strong className="text-zinc-900 font-mono font-black">{kpis.acked + kpis.actionLogged}</strong></span>
            <span>Total: <strong className="text-zinc-900 font-mono font-black">{kpis.total}</strong></span>
          </div>
          <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-purple-500 h-full rounded-full transition-all duration-500" style={{ width: `${kpis.actionAckPercent}%` }} />
          </div>
        </div>

        {/* Metric 2: Mean Time to Acknowledge (MTTA) */}
        <div className="p-6 rounded-2xl border shadow-sm relative overflow-hidden bg-white border-zinc-200">
          <div className="absolute right-4 top-4 text-emerald-100">
            <Clock size={44} className="stroke-[1.5]" />
          </div>
          <p className="text-[10px] font-black text-zinc-900 uppercase tracking-wider">Mean Time to Acknowledge (MTTA)</p>
          <p className="text-3xl font-black text-emerald-600 mt-2 font-mono">
            {kpis.mttaMinutes === "--" ? "--" : <>{kpis.mttaMinutes} <span className="text-sm font-semibold">min</span></>}
          </p>
          <div className="flex justify-between items-center mt-3 text-[11px] text-zinc-900 font-bold">
            <span>Response Speed: <strong className="text-emerald-800 font-black">{kpis.avgResponseText}</strong></span>
            <span>Resolved Alerts: <strong className="text-zinc-900 font-mono font-black">{kpis.acked + kpis.actionLogged}</strong></span>
          </div>
          <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${kpis.mttaMinutes === "--" ? 0 : Math.min(100, Math.max(10, 100 - Number(kpis.mttaMinutes) * 10))}%` }} />
          </div>
        </div>

        {/* Metric 3: Direct Ack % vs Action Logged */}
        <div className="p-6 rounded-2xl border shadow-sm relative overflow-hidden bg-white border-zinc-200">
          <div className="absolute right-4 top-4 text-blue-100">
            <Activity size={44} className="stroke-[1.5]" />
          </div>
          <p className="text-[10px] font-black text-zinc-900 uppercase tracking-wider">Direct Button Acknowledged</p>
          <p className="text-3xl font-black text-blue-600 mt-2 font-mono">
            {kpis.ackPercent}%
          </p>
          <div className="flex justify-between items-center mt-3 text-[11px] text-zinc-900 font-bold">
            <span>Direct ACKs: <strong className="text-blue-700 font-mono font-black">{kpis.acked}</strong></span>
            <span>Actions Logged: <strong className="text-purple-700 font-mono font-black">{kpis.actionLogged}</strong></span>
          </div>
          <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-blue-500 h-full rounded-full transition-all duration-500" style={{ width: `${kpis.ackPercent}%` }} />
          </div>
        </div>

        {/* Metric 4: Expired No Responses */}
        <div className="p-6 rounded-2xl border shadow-sm relative overflow-hidden bg-white border-zinc-200">
          <div className="absolute right-4 top-4 text-rose-100">
            <AlertTriangle size={44} className="stroke-[1.5]" />
          </div>
          <p className="text-[10px] font-black text-zinc-900 uppercase tracking-wider">No Response (Expired Alerts)</p>
          <p className="text-3xl font-black text-rose-600 mt-2 font-mono">
            {kpis.noResponsePercent}%
          </p>
          <div className="flex justify-between items-center mt-3 text-[11px] text-zinc-900 font-bold">
            <span>Expired Count: <strong className="text-rose-700 font-mono font-black">{kpis.noResponse}</strong></span>
            <span>Opened-only: <strong className="text-amber-700 font-mono font-black">{kpis.opened}</strong></span>
          </div>
          <div className="w-full bg-zinc-100 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-rose-500 h-full rounded-full transition-all duration-500" style={{ width: `${kpis.noResponsePercent}%` }} />
          </div>
        </div>

      </div>

      {/* 3. Recharts Section: Weekly Composed & Time of Day */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Weekly / Monthly Trend Composed Chart (8/12) */}
        <div className="lg:col-span-8 p-5 rounded-2xl border shadow-sm flex flex-col justify-between bg-white border-zinc-200 text-zinc-800">
          <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-4">
            <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5">
              <BarChart3 size={16} className="text-purple-600" />
              {trendGranularity === "monthly" ? "Monthly" : "Weekly"} Response Performance & Alert Volume Trend
            </h3>
            <div className="flex rounded-lg overflow-hidden border border-zinc-200 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setTrendGranularity("weekly")}
                className={`px-2.5 py-1 transition-all ${
                  trendGranularity === "weekly" ? "bg-[#0055D2] text-white" : "bg-white text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => setTrendGranularity("monthly")}
                className={`px-2.5 py-1 border-l border-zinc-200 transition-all ${
                  trendGranularity === "monthly" ? "bg-[#0055D2] text-white" : "bg-white text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trendData} margin={{ top: 10, right: -5, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                  <XAxis dataKey="period" fontSize={9} fontWeight="bold" stroke="#71717a" />
                  <YAxis yAxisId="left" fontSize={9} fontFamily="JetBrains Mono" label={{ value: 'Alert Volume', angle: -90, position: 'insideLeft', style: {fontSize: 8, fill: '#3f3f46', fontWeight: 'bold'} }} stroke="#71717a" />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} fontSize={9} fontFamily="JetBrains Mono" label={{ value: 'Ack Rate %', angle: 90, position: 'insideRight', style: {fontSize: 8, fill: '#3f3f46', fontWeight: 'bold'} }} stroke="#71717a" />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e4e4e7', color: '#18181b', fontSize: '10px', fontWeight: 'bold' }}
                  />
                  <Legend wrapperStyle={{ fontSize: 9, fontWeight: 'bold', color: '#18181b' }} />
                  <Bar yAxisId="left" dataKey="Alert Volume" fill="#c084fc" radius={[3, 3, 0, 0]} barSize={28} />
                  <Line yAxisId="right" type="monotone" dataKey="Ack Rate (%)" stroke="#10b981" strokeWidth={3} dot={{ r: 4, strokeWidth: 2 }} />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-xs text-zinc-500 italic">No historical trend to display. Click query engine to populate.</div>
            )}
          </div>
        </div>

        {/* Resolution Mixture Doughnut (4/12) */}
        <div className="lg:col-span-4 p-5 rounded-2xl border shadow-sm flex flex-col justify-between bg-white border-zinc-200 text-zinc-800">
          <div>
            <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5 border-b border-zinc-200 pb-3 mb-4">
              <Activity size={16} className="text-emerald-500" />
              Alert Status Mixture
            </h3>

            <div className="h-44 flex justify-center items-center">
              {statusMixtureData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusMixtureData}
                      cx="50%"
                      cy="50%"
                      innerRadius={35}
                      outerRadius={55}
                      dataKey="value"
                    >
                      {statusMixtureData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e4e4e7', color: '#18181b', fontSize: '10px', fontWeight: 'bold' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-xs text-zinc-500 italic">No alert status distribution calculated</div>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 text-[9px] font-black text-zinc-700">
            {statusMixtureData.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between border-b border-zinc-200 pb-1">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  <span>{item.name}</span>
                </div>
                <span className="font-mono text-zinc-900">{item.value} ({((item.value / kpis.total) * 100).toFixed(1)}%)</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* 4. Time of Day Performance (Heatmap representation) */}
      <div className="p-5 rounded-2xl border shadow-sm bg-white border-zinc-200 text-zinc-800">
        <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5 border-b border-zinc-200 pb-3 mb-4">
          <Clock size={16} className="text-purple-600" />
          Hourly Response Performance Distribution (Time of Day Heatmap)
        </h3>
        <p className="text-[10px] text-zinc-600 font-bold leading-normal mb-4">Showing alert acknowledgment percentages mapped against hours of the day (Local Timezone: {timezone})</p>

        <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
          {hourlyDistribution.map((h, i) => {
            const rate = h["Ack Rate (%)"];
            const volume = h.volume;
            let heatBg = "bg-zinc-100/70 text-zinc-700 border-zinc-300";
            if (volume > 0) {
              if (rate >= 80) heatBg = "bg-emerald-600 text-white border-emerald-700 font-bold";
              else if (rate >= 60) heatBg = "bg-emerald-500 text-white border-emerald-600 font-bold";
              else if (rate >= 40) heatBg = "bg-amber-400 text-zinc-950 border-amber-500 font-bold";
              else if (rate >= 20) heatBg = "bg-rose-500 text-white border-rose-600 font-bold";
              else heatBg = "bg-rose-700 text-white border-rose-800 font-bold";
            }
            return (
              <div 
                key={i} 
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-center transition-all ${heatBg}`}
                title={`Hour ${h.hour}: ${rate}% response rate across ${volume} alerts`}
              >
                <span className="text-[8px] font-black tracking-tighter block uppercase">{h.hour}</span>
                <span className="text-xs font-black mt-1 font-mono">{volume > 0 ? `${rate}%` : '-'}</span>
                <span className="text-[7px] font-bold tracking-tight opacity-90">{volume > 0 ? `${volume} alerts` : '0'}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clinician Action Logs & Operator Insights (Aggregated Across Selected Facilities) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Operator breakdown & Tags (5 columns) */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Responders Breakdown */}
          <div className="p-5 rounded-2xl border shadow-sm flex flex-col justify-between bg-white border-zinc-200 text-zinc-800">
            <div>
              <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-4">
                <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5">
                  <User size={16} className="text-purple-600" />
                  Action Logs by Responder Type
                </h3>
                <span className="text-[10px] font-mono text-zinc-500 font-bold">Operator Attribution</span>
              </div>

              {/* Search input with similar match */}
              <div className="relative mb-3.5">
                <Search size={14} className="absolute left-3 top-2.5 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search responder (matches similar/typos)..."
                  value={responderSearchText}
                  onChange={(e) => setResponderSearchText(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50/50 text-zinc-800 placeholder-zinc-400 focus:outline-none focus:ring-1 focus:border-purple-500 focus:ring-purple-500"
                />
              </div>
              
              {(() => {
                const operatorMap: Record<string, { count: number; orgs: Set<string> }> = {};
                let totalWithOperator = 0;
                records.forEach(r => {
                  if (r.action_logged_by) {
                    if (!isSimilarName(r.action_logged_by, responderSearchText)) {
                      return;
                    }
                    if (!operatorMap[r.action_logged_by]) {
                      operatorMap[r.action_logged_by] = { count: 0, orgs: new Set<string>() };
                    }
                    operatorMap[r.action_logged_by].count++;
                    if (r.org_id) {
                      const orgName = facilityMap[r.org_id] || r.org_id;
                      operatorMap[r.action_logged_by].orgs.add(orgName);
                    }
                    totalWithOperator++;
                  }
                });

                const ops = Object.entries(operatorMap).sort((a, b) => b[1].count - a[1].count);

                if (ops.length === 0) {
                  return (
                    <div className="text-center py-8 text-xs text-zinc-500 italic">
                      {responderSearchText ? "No matching responders found." : "No operator attribution logged in this selection."}
                    </div>
                  );
                }

                return (
                  <div className="flex flex-col gap-4 max-h-[220px] overflow-y-auto pr-1.5 custom-scrollbar">
                    {ops.map(([opName, val]) => {
                      const pct = totalWithOperator > 0 ? (val.count / totalWithOperator) * 100 : 0;
                      const orgsStr = Array.from(val.orgs).join(", ");
                      return (
                        <div key={opName} className="flex flex-col gap-1.5">
                          <div className="flex justify-between items-center text-xs font-bold">
                            <span className="text-zinc-800">
                              {opName}
                              {orgsStr && (
                                <span className="text-[10px] text-zinc-400 font-normal ml-1.5">
                                  ({orgsStr})
                                </span>
                              )}
                            </span>
                            <span className="text-zinc-500">
                              {val.count} logs ({pct.toFixed(0)}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-zinc-100">
                            <div 
                              className="h-full rounded-full bg-purple-500 transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            ></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Tag Distribution Cloud */}
          <div className="p-5 rounded-2xl border shadow-sm bg-white border-zinc-200 text-zinc-800">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-4">
              <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5">
                <Tag size={16} className="text-purple-600" />
                Action Resolution Tags
              </h3>
              <span className="text-[10px] font-mono text-zinc-500 font-bold">Common Tags</span>
            </div>

            {(() => {
              const tagMap: Record<string, number> = {};
              let totalTags = 0;
              records.forEach(r => {
                if (r.action_logged_tags) {
                  r.action_logged_tags.split(',').forEach(tag => {
                    const cleanTag = tag.trim();
                    if (cleanTag) {
                      tagMap[cleanTag] = (tagMap[cleanTag] || 0) + 1;
                      totalTags++;
                    }
                  });
                }
              });

              const tags = Object.entries(tagMap).sort((a, b) => b[1] - a[1]);

              if (tags.length === 0) {
                return (
                  <div className="text-center py-8 text-xs text-zinc-500 italic">
                    No resolution tags associated with logs.
                  </div>
                );
              }

              return (
                <div className="flex flex-wrap gap-2">
                  {tags.map(([tagName, count]) => (
                    <span 
                      key={tagName} 
                      className="px-2.5 py-1.5 rounded-xl text-[10px] font-black border font-mono flex items-center gap-1.5 bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100/50 transition-all cursor-pointer"
                    >
                      <Tag size={11} className="text-zinc-500" />
                      <span>{tagName}</span>
                      <strong className="rounded-full px-1.5 bg-zinc-200 text-zinc-850 text-[9px] font-mono">
                        {count}
                      </strong>
                    </span>
                  ))}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Clinician Feed (7 columns) */}
        <div className="lg:col-span-7 flex flex-col">
          <div className="p-5 rounded-2xl border shadow-sm flex-1 flex flex-col bg-white border-zinc-200 text-zinc-800">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 mb-4">
              <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5">
                <MessageSquare size={16} className="text-purple-600" />
                Recent Clinician Action Notes Feed (Across Facilities)
              </h3>
              {(() => {
                const count = records.filter(r => r.action_logged_note).length;
                return (
                  <span className="text-[10px] font-mono text-zinc-500 font-bold">
                    {count} notes logged
                  </span>
                );
              })()}
            </div>

            <div className="max-h-[380px] overflow-y-auto pr-1 flex flex-col gap-3.5 custom-scrollbar">
              {(() => {
                const recordsWithNotes = records.filter(r => r.action_logged_note || r.action_logged_by);
                
                if (recordsWithNotes.length === 0) {
                  return (
                    <div className="flex-1 flex flex-col items-center justify-center py-16 text-center text-zinc-500 font-bold italic text-xs gap-1">
                      <MessageSquare size={22} className="text-zinc-300" />
                      <span>No resolution comments or operator actions logged in selection.</span>
                    </div>
                  );
                }

                return recordsWithNotes.slice(0, 20).map((record, index) => {
                  const facilityName = facilityMap[record.org_id] || record.org_id;
                  return (
                    <div 
                      key={record.unique_alert_id || index}
                      className="p-3.5 rounded-xl border text-left transition-all bg-zinc-50/50 hover:bg-zinc-50 border-zinc-150"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2 border-b border-zinc-200/40 pb-1.5">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-extrabold text-zinc-900">
                            {record.action_logged_by || "Anonymous Nurse"}
                          </span>
                          <span className="text-zinc-400 font-black text-[10px] font-sans">at</span>
                          <span className="font-extrabold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded text-[10px]">
                            {facilityName}
                          </span>
                          <span className="text-zinc-400 font-black text-[10px] font-sans">on</span>
                          <span className="font-extrabold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded text-[10px] font-mono">
                            {record.device_name || "Unknown Device"}
                          </span>
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono font-bold ${
                            record.current_final_status === "ACTION_LOGGED"
                              ? "bg-teal-50 border border-teal-200 text-teal-700"
                              : "bg-emerald-50 border border-emerald-200 text-emerald-700"
                          }`}>
                            {record.current_final_status}
                          </span>
                        </div>
                        <span className="text-[10px] text-zinc-500 font-mono font-bold">
                          {record.timestamp_cst}
                        </span>
                      </div>
                      
                      {record.action_logged_note ? (
                        <p className="text-xs text-zinc-700 font-bold italic pl-2.5 leading-relaxed border-l-2 border-purple-400 mb-2.5">
                          "{record.action_logged_note}"
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-500 italic pl-2.5 leading-relaxed border-l-2 border-purple-300 mb-2.5">
                          "{record.current_final_status === "ACKED" ? "Acknowledged via quick resolved action." : "No explicit action note logged."}"
                        </p>
                      )}

                      {record.action_logged_tags && (
                        <div className="flex flex-wrap gap-1">
                          {record.action_logged_tags.split(',').map((tag, tIdx) => (
                            <span 
                              key={tIdx} 
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono border bg-white border-zinc-250 text-zinc-600 font-bold"
                            >
                              {tag.trim()}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Facility Breakdown Worksheet Rates Table */}
      <div className="rounded-2xl border shadow-sm overflow-hidden flex flex-col bg-white border-zinc-200">
        <div className="p-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-50">
          <div>
            <h3 className="text-xs font-black uppercase text-zinc-800 flex items-center gap-1.5">
              <Building2 size={16} className="text-purple-600" />
              Dozee Facility Acknowledgment Rate Table (Excel Metrics)
            </h3>
            <p className="text-[10px] text-zinc-600 font-bold mt-0.5">Calculated rates representing overall nurse response performance across vital alerts</p>
          </div>
          
          <button
            onClick={handleExportRatesCSV}
            className="flex items-center gap-1.5 text-purple-750 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all"
          >
            <Download size={13} />
            Export rates_ack.csv
          </button>
        </div>

        {/* Search Field */}
        <div className="p-3 border-b border-zinc-200 bg-zinc-50/50">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={14} />
            <input
              type="text"
              placeholder="Search facility name or ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 rounded-lg text-xs font-semibold focus:outline-none focus:border-purple-500 transition-colors placeholder:text-zinc-500 border bg-white border-zinc-300 text-zinc-800"
            />
          </div>
        </div>

        {/* Table representation */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-100 border-b border-zinc-200 text-[10px] font-black uppercase text-zinc-700 tracking-wider">
                <th className="px-5 py-3">Facility Name</th>
                <th className="px-5 py-3">Org ID</th>
                <th className="px-5 py-3">Overall Response Rate %</th>
                <th className="px-5 py-3">Direct Ack %</th>
                <th className="px-5 py-3">Total Volume</th>
                <th className="px-5 py-3">Direct ACKs</th>
                <th className="px-5 py-3">Actions Logged</th>
                <th className="px-5 py-3">Mean Response Speed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 text-xs font-bold">
              {filteredFacilities.length > 0 ? (
                filteredFacilities.map((f, idx) => (
                  <tr key={idx} className="hover:bg-zinc-50/50 transition-colors text-zinc-800 bg-white">
                    <td className="px-5 py-3.5 text-zinc-900 font-extrabold">{f.orgName}</td>
                    <td className="px-5 py-3.5 font-mono text-[10px] text-zinc-500 font-semibold">{f.orgId}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-black ${
                        f.actionAckPercent >= 80 
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-250' 
                          : f.actionAckPercent >= 50 
                            ? 'bg-amber-50 text-amber-800 border border-amber-250' 
                            : 'bg-rose-50 text-rose-800 border border-rose-250'
                      }`}>
                        {f.actionAckPercent}%
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-blue-700 font-mono">{f.ackPercent}%</td>
                    <td className="px-5 py-3.5 text-zinc-600 font-mono">{f.total}</td>
                    <td className="px-5 py-3.5 text-emerald-700 font-mono">{f.acked}</td>
                    <td className="px-5 py-3.5 text-purple-750 font-mono">{f.actionLogged}</td>
                    <td className="px-5 py-3.5 font-mono text-zinc-600">
                      {f.mttaMinutes === "--" ? "--" : `${f.mttaMinutes} min`}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-zinc-500 font-bold italic bg-white">
                    No facility matched the search filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

    </div>
  );
}
