/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  Calendar, 
  Sliders, 
  RefreshCw, 
  AlertOctagon, 
  FileCode, 
  Check, 
  Copy, 
  Database, 
  Activity, 
  HelpCircle,
  Info,
  ChevronDown,
  ChevronUp,
  User,
  FileText,
  Tag,
  MessageSquare,
  Search
} from 'lucide-react';
import { ORG_MAPPING, FACILITY_LIST, FACILITY_GROUPS, getFacilityTimezone } from '../constants';

interface AckSingleOrgProps {
  themeMode: "classicDark" | "excelLight";
  timezone: string;
  setTimezone: (tz: string) => void;
}

interface SmartAlertResponse {
  org_id?: string | null;
  timestamp_cst: string;
  unique_alert_id: string;
  current_final_status: "ACKED" | "ACTION_LOGGED" | "OPENED" | "NO_RESPONSE" | string;
  opened_at?: string | null;
  action_at?: string | null;
  alert_category?: string;
  timestamp_iso?: string | null;
  opened_iso?: string | null;
  action_iso?: string | null;
  action_logged_by?: string | null;
  action_logged_note?: string | null;
  action_logged_tags?: string | null;
  device_name?: string | null;
}

interface QueryResult {
  records: SmartAlertResponse[];
  isSimulated: boolean;
  queryExecuted: string;
  organizationId: string;
  timeRange: {
    from: string;
    to: string;
  };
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

export default function AckSingleOrg({ themeMode, timezone, setTimezone }: AckSingleOrgProps) {
  const formatDateForInput = (d: Date) => d.toISOString().split('T')[0];

  const defaultFromDateSingle = new Date();
  defaultFromDateSingle.setDate(defaultFromDateSingle.getDate() - 7);

  const [orgIdSelection, setOrgIdSelection] = useState<string>("90409a9f-2ca6-48b2-baad-e69705a3e6c0");
  const [customOrgId, setCustomOrgId] = useState<string>("");
  
  const [fromDate, setFromDate] = useState<string>(formatDateForInput(defaultFromDateSingle));
  const [toDate, setToDate] = useState<string>(formatDateForInput(new Date()));

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedQuery, setCopiedQuery] = useState<boolean>(false);
  const [showSqlDetail, setShowSqlDetail] = useState<boolean>(false);
  const [sqlTab, setSqlTab] = useState<"raw" | "summary">("summary");
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [responderSearchText, setResponderSearchText] = useState<string>("");

  const toggleRowExpand = (alertId: string) => {
    setExpandedRows(prev => ({
      ...prev,
      [alertId]: !prev[alertId]
    }));
  };

  const activeOrgId = orgIdSelection === "custom" ? customOrgId : orgIdSelection;

  const handlePreset = (daysAgo: number) => {
    const fromD = new Date();
    fromD.setDate(fromD.getDate() - daysAgo);
    setFromDate(formatDateForInput(fromD));
    setToDate(formatDateForInput(new Date()));
  };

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

  const formatMsToDuration = (ms: number) => {
    if (ms <= 0) return "--";
    const totalSecs = Math.floor(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    if (mins === 0) {
      return `${secs}s`;
    }
    return `${mins}m ${secs}s`;
  };

  const formatDuration = (fromStr: string | null | undefined, toStr: string | null | undefined) => {
    if (!fromStr || !toStr) return "--";
    try {
      const fromMs = getAbsoluteMs(fromStr);
      const toMs = getAbsoluteMs(toStr);
      if (fromMs === 0 || toMs === 0) return "--";
      const diffMs = toMs - fromMs;
      if (diffMs < -5000) return "--";
      return formatMsToDuration(Math.max(0, diffMs));
    } catch (e) {
      return "--";
    }
  };

  const handleFetchResults = async () => {
    setIsLoading(true);
    setError(null);
    try {
      if (orgIdSelection === "custom" && !customOrgId.trim()) {
        throw new Error("Please enter a valid Custom Organization ID");
      }

      let queryFromDate = fromDate;
      const startMs = new Date(`${fromDate}T00:00:00.000Z`).getTime();
      const endMs = new Date(`${toDate}T23:59:59.999Z`).getTime();
      const diffDays = (endMs - startMs) / (1000 * 3600 * 24);

      if (diffDays > 71) {
        const adjustedStart = new Date(endMs);
        adjustedStart.setDate(adjustedStart.getDate() - 70);
        queryFromDate = formatDateForInput(adjustedStart);
        setFromDate(queryFromDate);
      }

      const startOfDayStr = `${queryFromDate}T00:00:00.000Z`;
      const endOfDayStr = `${toDate}T23:59:59.999Z`;

      const fromTimeSec = Math.floor(new Date(startOfDayStr).getTime() / 1000);
      const toTimeSec = Math.floor(new Date(endOfDayStr).getTime() / 1000);

      let requestOrgId = activeOrgId;
      if (activeOrgId.startsWith("group:")) {
        const groupName = activeOrgId.substring(6);
        const group = FACILITY_GROUPS.find(g => g.name === groupName);
        if (group) {
          requestOrgId = group.ids.join(",");
        }
      }

      const url = `/api/ack-query?organizationId=${encodeURIComponent(requestOrgId)}&startTime=${fromTimeSec}&endTime=${toTimeSec}&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`API Error: ${res.status} - Failed to process ACK SQL Query`);
      }
      const data = await res.json();
      setQueryResult(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred while fetching alert tracker analytics");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (orgIdSelection && orgIdSelection !== "custom" && !orgIdSelection.startsWith("group:")) {
      const tz = getFacilityTimezone(orgIdSelection);
      if (tz) {
        setTimezone(tz);
      }
    }
  }, [orgIdSelection, setTimezone]);

  useEffect(() => {
    handleFetchResults();
  }, [timezone, orgIdSelection]);

  const getStats = () => {
    if (!queryResult || !queryResult.records || queryResult.records.length === 0) {
      return {
        total: 0,
        acked: 0,
        actionLogged: 0,
        opened: 0,
        noResponse: 0,
        ackRate: 0,
        actionRate: 0,
        openedRate: 0,
        noResponseRate: 0,
        overallResponseRate: 0,
        avgOpenTimeMs: 0,
        avgActionTimeMs: 0,
        openedCount: 0,
        actionedCount: 0
      };
    }

    const records = queryResult.records;
    const total = records.length;
    const acked = records.filter(r => r.current_final_status === 'ACKED').length;
    const actionLogged = records.filter(r => r.current_final_status === 'ACTION_LOGGED').length;
    const opened = records.filter(r => r.current_final_status === 'OPENED').length;
    const noResponse = records.filter(r => !r.current_final_status || r.current_final_status === 'NO_RESPONSE').length;

    const ackRate = (acked / total) * 100;
    const actionRate = (actionLogged / total) * 100;
    const openedRate = (opened / total) * 100;
    const noResponseRate = (noResponse / total) * 100;
    const overallResponseRate = total > 0 ? ((acked + actionLogged) / total) * 100 : 0;

    let totalOpenedMs = 0;
    let openedCount = 0;
    let totalActionedMs = 0;
    let actionedCount = 0;

    records.forEach(r => {
      const createdMs = getAbsoluteMs(r.timestamp_iso || r.timestamp_cst);
      if (createdMs > 0) {
        const openedStr = r.opened_iso || r.opened_at;
        if (openedStr) {
          const openedMs = getAbsoluteMs(openedStr);
          if (openedMs > 0 && openedMs >= createdMs - 5000) {
            totalOpenedMs += Math.max(0, openedMs - createdMs);
            openedCount++;
          }
        }
        const actionStr = r.action_iso || r.action_at;
        if (actionStr) {
          const actionedMs = getAbsoluteMs(actionStr);
          if (actionedMs > 0 && actionedMs >= createdMs - 5000) {
            totalActionedMs += Math.max(0, actionedMs - createdMs);
            actionedCount++;
          }
        }
      }
    });

    const avgOpenTimeMs = openedCount > 0 ? Math.floor(totalOpenedMs / openedCount) : 0;
    const avgActionTimeMs = actionedCount > 0 ? Math.floor(totalActionedMs / actionedCount) : 0;

    return {
      total,
      acked,
      actionLogged,
      opened,
      noResponse,
      ackRate,
      actionRate,
      openedRate,
      noResponseRate,
      overallResponseRate,
      avgOpenTimeMs,
      avgActionTimeMs,
      openedCount,
      actionedCount
    };
  };

  const stats = getStats();

  const getDailyBreakdown = () => {
    if (!queryResult || !queryResult.records || queryResult.records.length === 0) {
      return [];
    }

    const groups: { [key: string]: SmartAlertResponse[] } = {};

    queryResult.records.forEach((record) => {
      try {
        let dateKey = "";
        const ts = record.timestamp_cst;

        if (ts.includes(',')) {
          const datePart = ts.split(',')[0].trim();
          const parts = datePart.split('/');
          if (parts.length === 3) {
            const m = String(parts[0]).padStart(2, '0');
            const d = String(parts[1]).padStart(2, '0');
            const y = parts[2];
            dateKey = `${y}-${m}-${d}`;
          }
        } else if (ts.includes(' ')) {
          dateKey = ts.split(' ')[0].trim();
        } else if (ts.includes('T')) {
          dateKey = ts.split('T')[0].trim();
        }

        if (!dateKey) {
          const d = new Date(ts);
          if (!isNaN(d.getTime())) {
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            dateKey = `${year}-${month}-${day}`;
          }
        }

        if (dateKey) {
          if (!groups[dateKey]) {
            groups[dateKey] = [];
          }
          groups[dateKey].push(record);
        }
      } catch (e) {
        // Safe check
      }
    });

    const sortedKeys = Object.keys(groups).sort();

    return sortedKeys.map((key) => {
      const records = groups[key];
      const parts = key.split('-');
      const dateObj = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
      const dateStr = dateObj.toLocaleDateString("en-US", { 
        month: "short", 
        day: "numeric",
        timeZone: "UTC"
      });

      const total = records.length;
      const acked = records.filter(r => r.current_final_status === 'ACKED').length;
      const actionLogged = records.filter(r => r.current_final_status === 'ACTION_LOGGED').length;
      const opened = records.filter(r => r.current_final_status === 'OPENED').length;
      const noResponse = records.filter(r => !r.current_final_status || r.current_final_status === 'NO_RESPONSE').length;

      const ackRate = total > 0 ? (acked / total) * 100 : 0;
      const actionAckRate = total > 0 ? ((acked + actionLogged) / total) * 100 : 0;

      return {
        dateStr,
        total,
        acked,
        actionLogged,
        opened,
        noResponse,
        ackRate,
        actionAckRate
      };
    });
  };

  const getTimezoneOffsetLabel = () => {
    const tz = queryResult?.timezone || timezone;
    switch (tz) {
      case "America/Chicago": return "CST/CDT, UTC-5";
      case "America/New_York": return "EST/EDT, UTC-4";
      case "America/Los_Angeles": return "PST/PDT, UTC-7";
      case "Asia/Kolkata": return "IST, UTC+5:30";
      case "UTC": return "UTC";
      default: return tz;
    }
  };

  const getOrgSqlFilter = () => {
    if (activeOrgId.startsWith("group:")) {
      const groupName = activeOrgId.substring(6);
      const group = FACILITY_GROUPS.find(g => g.name === groupName);
      if (group) {
        const idListStr = group.ids.map(id => `'${id}'`).join(", ");
        return `IN (${idListStr})`;
      }
    }
    return `= '${activeOrgId}'`;
  };

  const getRawQueryText = () => {
    return `SELECT 
    body_log_data_timestamptz AT TIME ZONE 'UTC' AT TIME ZONE '${timezone}' AS timestamp_cst,
    body_log_data_smartalertid AS unique_alert_id,
    COALESCE(x.status, 'NO_RESPONSE') AS current_final_status
FROM "default" c
LEFT JOIN (
    SELECT 
        body_log_data_smartalertid AS alert_id,
        body_log_data_status AS status,
        ROW_NUMBER() OVER (
            PARTITION BY body_log_data_smartalertid 
            ORDER BY CASE body_log_data_status 
                WHEN 'ACKED' THEN 3 
                WHEN 'ACTION_LOGGED' THEN 2 
                WHEN 'OPENED' THEN 1 
                ELSE 0 
            END DESC
        ) AS rn
    FROM "default"
    WHERE body_app_name = 'xalerts'
      AND body_organization_id ${getOrgSqlFilter()}
) x ON c.body_log_data_smartalertid = x.alert_id AND x.rn = 1
WHERE c.body_app_name = 'smartalertsworker'
  AND c.body_log_data_status = 'CREATED'
  AND c.body_organization_id ${getOrgSqlFilter()};`;
  };

  const getSummaryQueryText = () => {
    return `-- ============================================================
-- Dozee Smart Alert Analysis — Timezone Adjusted (${timezone})
-- ============================================================
WITH created AS (
    SELECT 
        body_log_data_smartalertid AS alert_id,
        body_log_data_timestamptz AT TIME ZONE 'UTC' AT TIME ZONE '${timezone}' AS created_local,
        (body_log_data_timestamptz AT TIME ZONE 'UTC' AT TIME ZONE '${timezone}')::date AS created_date
    FROM "default"
    WHERE body_app_name = 'smartalertsworker'
      AND body_log_data_status = 'CREATED'
      AND body_organization_id ${getOrgSqlFilter()}
),

xalerts_final AS (
    SELECT alert_id, status, action_local FROM (
        SELECT 
            body_log_data_smartalertid AS alert_id,
            body_log_data_status AS status,
            body_log_data_statustimestamp AT TIME ZONE 'UTC' AT TIME ZONE '${timezone}' AS action_local,
            ROW_NUMBER() OVER (
                PARTITION BY body_log_data_smartalertid
                ORDER BY 
                    CASE body_log_data_status
                        WHEN 'ACKED'         THEN 3
                        WHEN 'ACTION_LOGGED' THEN 2
                        WHEN 'OPENED'        THEN 1
                        ELSE 0
                    END DESC
            ) AS rn
        FROM "default"
        WHERE body_app_name = 'xalerts'
          AND body_organization_id ${getOrgSqlFilter()}
    ) WHERE rn = 1
),

alerts AS (
    SELECT 
        c.created_date,
        COALESCE(x.status, 'NO_RESPONSE') AS final_status,
        x.action_local,
        c.created_local
    FROM created c
    LEFT JOIN xalerts_final x ON c.alert_id = x.alert_id
)

SELECT 
    created_date AS alert_generation_date,
    COUNT(*) AS total_alerts,
    COUNT(CASE WHEN final_status = 'ACKED' THEN 1 END) AS acked,
    COUNT(CASE WHEN final_status = 'ACTION_LOGGED' THEN 1 END) AS action_logged,
    COUNT(CASE WHEN final_status = 'OPENED' THEN 1 END) AS opened_only,
    COUNT(CASE WHEN final_status = 'NO_RESPONSE' THEN 1 END) AS no_response,
    ROUND((COUNT(CASE WHEN final_status = 'ACKED' THEN 1 END)::numeric / COUNT(*)) * 100, 1) AS ack_rate_pct,
    ROUND((COUNT(CASE WHEN final_status IN ('ACKED', 'ACTION_LOGGED') THEN 1 END)::numeric / COUNT(*)) * 100, 1) AS combined_action_or_ack_pct
FROM alerts
GROUP BY created_date
ORDER BY created_date DESC;`;
  };

  const handleCopyQuery = (query: string) => {
    navigator.clipboard.writeText(query);
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 2000);
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const dailyBreakdown = getDailyBreakdown();

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Simple Filter Form (4 cols on desktop) */}
      <section className="lg:col-span-4 flex flex-col gap-6">
        <div className={`rounded-2xl border p-5 shadow-lg transition-all duration-300 ${
          themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/80"
        }`}>
          <div className={`flex items-center gap-2 mb-4 border-b pb-3 ${
            themeMode === "excelLight" ? "border-zinc-150 text-zinc-800" : "border-zinc-800 text-zinc-200"
          }`}>
            <Activity className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"} size={18} />
            <h2 className="text-sm font-semibold tracking-wide">Query Filter Parameters</h2>
          </div>

          <div className="flex flex-col gap-5">
            {/* Organization Picker */}
            <div>
              <label className={`block text-[11px] font-bold tracking-wider uppercase mb-1.5 flex items-center gap-1.5 ${
                themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"
              }`}>
                <Building2 size={12} className="text-zinc-700" /> Organization (Name / ID)
              </label>
              <select
                value={orgIdSelection}
                onChange={(e) => setOrgIdSelection(e.target.value)}
                className={`w-full rounded-xl border p-2.5 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
                  themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-800" : "bg-zinc-950 border-zinc-800 text-white"
                }`}
              >
                <optgroup label="Facility Groups">
                  {FACILITY_GROUPS.map((group) => (
                    <option key={`group:${group.name}`} value={`group:${group.name}`}>
                      Group: {group.name} ({group.ids.length} facilities)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Individual Facilities">
                  {FACILITY_LIST.map((fac) => (
                    <option key={fac.id} value={fac.id}>
                      {fac.name} ({fac.city}, {fac.state})
                    </option>
                  ))}
                </optgroup>
                <option value="custom">-- Enter Custom Org UUID --</option>
              </select>
            </div>

            {/* Custom Org ID Textbox */}
            {orgIdSelection === "custom" && (
              <div className="animate-in fade-in slide-in-from-top-1 duration-250">
                <label className={`block text-[10px] font-bold tracking-wider uppercase mb-1 ${
                  themeMode === "excelLight" ? "text-zinc-400" : "text-zinc-500"
                }`}>
                  Custom Organization UUID
                </label>
                <input
                  type="text"
                  value={customOrgId}
                  onChange={(e) => setCustomOrgId(e.target.value)}
                  placeholder="Enter 36-char string (e.g. 90409a9f-...)"
                  className={`w-full rounded-xl border p-2.5 text-xs font-mono transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
                    themeMode === "excelLight" ? "bg-white border-zinc-250 text-emerald-700 placeholder-zinc-300" : "bg-zinc-950 border-zinc-800 text-[#35EFC1] placeholder-zinc-650"
                  }`}
                />
              </div>
            )}

            {/* Date Filters */}
            <div>
              <label className={`block text-[11px] font-bold tracking-wider uppercase mb-1.5 flex items-center gap-1.5 ${
                themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"
              }`}>
                <Calendar size={12} className="text-zinc-700" /> Start Date
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className={`w-full rounded-xl border p-2.5 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
                  themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-800" : "bg-zinc-950 border-zinc-800 text-white [color-scheme:dark]"
                }`}
              />
            </div>

            <div>
              <label className={`block text-[11px] font-bold tracking-wider uppercase mb-1.5 flex items-center gap-1.5 ${
                themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"
              }`}>
                <Calendar size={12} className="text-zinc-700" /> End Date
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className={`w-full rounded-xl border p-2.5 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
                  themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-800" : "bg-zinc-950 border-zinc-800 text-white [color-scheme:dark]"
                }`}
              />
            </div>

            <div className={`p-2.5 rounded-lg border text-[10px] font-sans flex items-start gap-1.5 leading-relaxed ${
              themeMode === "excelLight" ? "bg-amber-50/70 border-amber-200/60 text-amber-800" : "bg-amber-950/25 border-amber-900/40 text-amber-400"
            }`}>
              <Info size={11} className="mt-0.5 shrink-0" />
              <span>The maximum allowed single org analysis window is 10 weeks. Ranges over 10 weeks are automatically capped to 70 days.</span>
            </div>

            {/* Customizable Target Timezone Selector */}
            <div>
              <label className={`block text-[11px] font-bold tracking-wider uppercase mb-1.5 flex items-center gap-1.5 ${
                themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"
              }`}>
                <Sliders size={12} className="text-zinc-700" /> Target Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={`w-full rounded-xl border p-2.5 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
                  themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-800" : "bg-zinc-950 border-zinc-800 text-white"
                }`}
              >
                <option value="America/Chicago">Central Time US (CST/CDT)</option>
                <option value="America/New_York">Eastern Time US (EST/EDT)</option>
                <option value="America/Los_Angeles">Pacific Time US (PST/PDT)</option>
                <option value="Asia/Kolkata">India Standard Time (IST - Asia/Kolkata)</option>
                <option value="UTC">Coordinated Universal (UTC)</option>
              </select>
            </div>

            {/* Presets */}
            <div className={`border-t pt-3 ${themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800"}`}>
              <span className="block text-[10px] font-bold text-zinc-500 tracking-wider uppercase mb-2">Quick Date Ranges</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handlePreset(1)}
                  className={`p-2 border rounded-xl text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                    themeMode === "excelLight" 
                      ? "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-650" 
                      : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/50 text-zinc-300"
                  }`}
                >
                  24 Hours
                </button>
                <button
                  onClick={() => handlePreset(7)}
                  className={`p-2 border rounded-xl text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                    themeMode === "excelLight" 
                      ? "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-650" 
                      : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/50 text-zinc-300"
                  }`}
                >
                  7 Days
                </button>
                <button
                  onClick={() => handlePreset(30)}
                  className={`p-2 border rounded-xl text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                    themeMode === "excelLight" 
                      ? "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-650" 
                      : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/50 text-zinc-300"
                  }`}
                >
                  30 Days
                </button>
                <button
                  onClick={() => handlePreset(70)}
                  className={`p-2 border rounded-xl text-[10px] font-semibold transition-colors cursor-pointer text-center ${
                    themeMode === "excelLight" 
                      ? "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50 text-zinc-650" 
                      : "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-800/50 text-zinc-300"
                  }`}
                >
                  10 Weeks
                </button>
              </div>
            </div>

            {/* Fetch Trigger */}
            <button
              onClick={handleFetchResults}
              disabled={isLoading}
              className={`w-full mt-2 py-3 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border transition-all cursor-pointer ${
                themeMode === "excelLight" 
                  ? "bg-[#0055D2] hover:bg-[#004dc4] border-transparent text-white shadow-sm" 
                  : "bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700"
              }`}
            >
              {isLoading && <RefreshCw size={12} className="animate-spin" />}
              Apply Filters & Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Right Column: Query Results & SQL Viewer (8 cols) */}
      <section className="lg:col-span-8 flex flex-col gap-6">
        {/* General Error Notification */}
        {error && (
          <div className={`p-4 rounded-2xl border text-xs flex gap-3 ${
            themeMode === "excelLight" ? "bg-red-50 border-red-200 text-red-700" : "bg-red-950/20 border-red-900/30 text-red-400"
          }`}>
            <AlertOctagon size={16} className="shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold">Execution Failed</h4>
              <p className="mt-0.5 leading-relaxed">{error}</p>
            </div>
          </div>
        )}

        {/* SQL Code Accordion */}
        <div className={`rounded-2xl border overflow-hidden ${
          themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/50"
        }`}>
          <button
            onClick={() => setShowSqlDetail(!showSqlDetail)}
            className={`w-full flex items-center justify-between p-4 border-b text-left transition-colors cursor-pointer ${
              themeMode === "excelLight" 
                ? "bg-zinc-50 hover:bg-zinc-100 border-zinc-200 text-zinc-800" 
                : "bg-zinc-900/80 hover:bg-zinc-900 border-b border-zinc-800/80 text-zinc-300"
            }`}
          >
            <div className="flex items-center gap-2.5">
              <FileCode className={themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"} size={16} />
              <span className={`text-xs font-bold tracking-wide uppercase ${themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"}`}>
                Target SQL Query Construction
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] font-normal text-zinc-500">
                {showSqlDetail ? "Hide Query" : "Show Query Statement"}
              </span>
              <span className={themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"}>
                {showSqlDetail ? "−" : "+"}
              </span>
            </div>
          </button>

          {showSqlDetail && (
            <div className={`border-t text-left relative ${
              themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border-zinc-800"
            }`}>
              {/* Tabs switcher header */}
              <div className={`flex border-b px-4 ${
                themeMode === "excelLight" ? "border-zinc-200 bg-zinc-100/50" : "border-zinc-900 bg-zinc-900/40"
              }`}>
                <button
                  onClick={() => setSqlTab("summary")}
                  className={`px-4 py-3 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                    sqlTab === "summary"
                      ? (themeMode === "excelLight" ? "border-[#0055D2] text-[#0055D2]" : "border-[#0055D2] text-[#35EFC1]")
                      : (themeMode === "excelLight" ? "border-transparent text-zinc-500 hover:text-zinc-800" : "border-transparent text-zinc-400 hover:text-zinc-200")
                  }`}
                >
                  Daily Summary CTE
                </button>
                <button
                  onClick={() => setSqlTab("raw")}
                  className={`px-4 py-3 text-xs font-semibold border-b-2 transition-all cursor-pointer ${
                    sqlTab === "raw"
                      ? (themeMode === "excelLight" ? "border-[#0055D2] text-[#0055D2]" : "border-[#0055D2] text-[#35EFC1]")
                      : (themeMode === "excelLight" ? "border-transparent text-zinc-500 hover:text-zinc-800" : "border-transparent text-zinc-400 hover:text-zinc-200")
                  }`}
                >
                  Raw Log Rows (Left Join)
                </button>
              </div>

              <div className="p-4 relative group">
                <button
                  onClick={() => handleCopyQuery(sqlTab === "summary" ? getSummaryQueryText() : getRawQueryText())}
                  className={`absolute top-3 right-3 p-1.5 rounded border transition-all text-[11px] flex items-center gap-1 z-10 ${
                    themeMode === "excelLight"
                      ? "bg-white hover:bg-zinc-100 border-zinc-250 text-zinc-600 hover:text-zinc-900"
                      : "bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 text-zinc-400 hover:text-white"
                  }`}
                >
                  {copiedQuery ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  {copiedQuery ? "Copied!" : "Copy SQL"}
                </button>
                <pre className={`text-[11px] font-mono leading-relaxed overflow-x-auto whitespace-pre p-2 rounded select-all max-h-[350px] ${
                  themeMode === "excelLight" ? "bg-white border border-zinc-200 text-zinc-800" : "bg-zinc-950 text-zinc-300"
                }`}>
{sqlTab === "summary" ? getSummaryQueryText() : getRawQueryText()}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Results Block */}
        <div className={`rounded-2xl border p-5 shadow-lg transition-colors duration-300 ${
          themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900"
        }`}>
          {/* Engine Header / Tracker */}
          <div className={`flex flex-col sm:flex-row sm:items-center justify-between border-b pb-4 mb-4 gap-3 ${
            themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800"
          }`}>
            <div className="flex items-center gap-2.5">
              <Database className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1] animate-pulse"} size={18} />
              <div>
                <h3 className={`text-sm font-semibold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"}`}>Execution Results</h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Viewing alerts mapped for {activeOrgId.startsWith("group:") ? `${activeOrgId.substring(6)} (Group Analysis)` : (ORG_MAPPING[activeOrgId] || `Custom (ID: ${activeOrgId.slice(0, 8)}...)`)}
                </p>
              </div>
            </div>

            {queryResult && !queryResult.isSimulated && (
              <div className="flex items-center gap-2 self-start">
                <span className={`px-2.5 py-1 rounded text-[10px] font-extrabold tracking-wider uppercase border ${
                  themeMode === "excelLight"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-[#35EFC1]/10 border-[#35EFC1]/20 text-[#35EFC1]"
                }`}>
                  Live OpenObserve Connected
                </span>
              </div>
            )}
          </div>

          {/* Results Table */}
          {isLoading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <div className={`animate-spin rounded-full h-8 w-8 border-2 border-t-transparent ${
                themeMode === "excelLight" ? "border-[#0055D2]" : "border-[#35EFC1]"
              }`}></div>
              <span className="text-xs font-semibold text-zinc-400 tracking-wider">Executing Query & Resolving Log Partitions...</span>
            </div>
          ) : queryResult && queryResult.records.length > 0 ? (
            <div className="flex flex-col gap-6">
              
              {/* Aggregate Ack Rate KPI Tables */}
              <div id="ack-rate-metrics-grid" className="grid grid-cols-1 md:grid-cols-12 gap-5 animate-in fade-in slide-in-from-bottom-2 duration-300">
                
                {/* Left KPI Callout Box with Action Times */}
                <div className="md:col-span-4 flex flex-col gap-4">
                  <div className={`rounded-xl border p-5 flex flex-col justify-between shadow-sm flex-1 ${
                    themeMode === "excelLight"
                      ? "border-blue-100 bg-blue-50/70"
                      : "border-[#0055D2]/30 bg-[#0055D2]/5"
                  }`}>
                    <div>
                      <span className={`text-[10px] uppercase font-extrabold tracking-wider flex items-center gap-1.5 ${
                        themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"
                      }`}>
                        <Activity size={12} /> Total Acked
                      </span>
                      <h4 className={`text-4xl font-extrabold mt-2.5 font-mono ${
                        themeMode === "excelLight" ? "text-[#0055D2]" : "text-white"
                      }`}>
                        {stats.acked}
                      </h4>
                      <p className={`text-[11px] leading-relaxed mt-2.5 ${
                        themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"
                      }`}>
                        The absolute count of generated smart alerts that received an explicit <span className={`font-bold font-mono ${
                          themeMode === "excelLight" ? "text-emerald-700" : "text-[#35EFC1]"
                        }`}>ACKED</span> log verification status.
                      </p>
                    </div>
                    <div className={`mt-4 pt-4 border-t flex items-center justify-between text-[11px] font-mono ${
                      themeMode === "excelLight" ? "border-blue-100/85 text-zinc-500" : "border-zinc-800/65 text-zinc-500"
                    }`}>
                      <span>Total Alerts: {stats.total}</span>
                      <span>True Ack Rate: {stats.ackRate.toFixed(1)}%</span>
                    </div>
                  </div>

                  {/* Action Times Callout Boxes */}
                  <div className="grid grid-cols-2 gap-3">
                    {/* Avg Time to Open */}
                    <div className={`rounded-xl border p-4 shadow-sm flex flex-col justify-between ${
                      themeMode === "excelLight" ? "border-zinc-200 bg-zinc-50/50" : "border-zinc-800 bg-zinc-950/20"
                    }`}>
                      <div>
                        <span className="text-[9px] uppercase font-bold text-zinc-500 tracking-wider block">Avg Time to Open</span>
                        <span className={`text-lg font-extrabold font-mono mt-1 block ${
                          themeMode === "excelLight" ? "text-blue-700" : "text-blue-400"
                        }`}>{formatMsToDuration(stats.avgOpenTimeMs)}</span>
                      </div>
                      <span className={`text-[9px] mt-1 block font-mono ${themeMode === "excelLight" ? "text-zinc-600 font-bold" : "text-zinc-400"}`}>{stats.openedCount} alerts opened</span>
                    </div>

                    {/* Avg Time to Action */}
                    <div className={`rounded-xl border p-4 shadow-sm flex flex-col justify-between ${
                      themeMode === "excelLight" ? "border-zinc-200 bg-zinc-50/50" : "border-zinc-800 bg-zinc-950/20"
                    }`}>
                      <div>
                        <span className="text-[9px] uppercase font-bold text-zinc-500 tracking-wider block">Avg Time to Action</span>
                        <span className={`text-lg font-extrabold font-mono mt-1 block ${
                          themeMode === "excelLight" ? "text-emerald-700" : "text-[#35EFC1]"
                        }`}>{formatMsToDuration(stats.avgActionTimeMs)}</span>
                      </div>
                      <span className={`text-[9px] mt-1 block font-mono ${themeMode === "excelLight" ? "text-zinc-600 font-bold" : "text-zinc-400"}`}>{stats.actionedCount} action logged</span>
                    </div>
                  </div>
                </div>

                {/* Ack Rate & Response metrics Table Format */}
                <div className={`md:col-span-8 rounded-xl border p-5 shadow-sm ${
                  themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-950/40"
                }`}>
                  <div className={`flex items-center justify-between mb-3 border-b pb-2 ${
                    themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-850"
                  }`}>
                    <span className={`text-[11px] uppercase tracking-wider font-extrabold flex items-center gap-2 ${
                      themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"
                    }`}>
                      <Sliders size={13} className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"} /> State-by-State Ack Rate Distribution
                    </span>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                      themeMode === "excelLight"
                        ? "bg-zinc-100 text-zinc-600 border-zinc-200"
                        : "bg-zinc-800/40 text-zinc-500 border-zinc-800"
                    }`}>
                      Metrics Table
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table id="ack-rate-summary-table" className="w-full text-left text-xs border-collapse font-mono">
                      <thead>
                        <tr className={`border-b text-[9px] font-bold uppercase tracking-wider ${
                          themeMode === "excelLight" ? "border-zinc-200 text-zinc-400" : "border-zinc-800/80 text-zinc-500"
                        }`}>
                          <th className="py-2.5 px-3">Resolved State Status</th>
                          <th className="py-2.5 px-3 text-center">Alerts Count</th>
                          <th className="py-2.5 px-3 text-center">Dist ratio</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${
                        themeMode === "excelLight" ? "divide-zinc-100" : "divide-zinc-900"
                      }`}>
                        <tr className={themeMode === "excelLight" ? "hover:bg-zinc-50/55" : "hover:bg-zinc-900/30"}>
                          <td className={`py-2.5 px-3 font-semibold flex items-center gap-2 ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-300"
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                            ACTION_LOGGED
                          </td>
                          <td className={`py-2.5 px-3 text-center font-bold ${
                            themeMode === "excelLight" ? "text-teal-600" : "text-teal-400"
                          }`}>{stats.actionLogged}</td>
                          <td className={`py-2.5 px-3 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>{stats.actionRate.toFixed(1)}%</td>
                        </tr>
                        <tr className={themeMode === "excelLight" ? "hover:bg-zinc-50/55" : "hover:bg-zinc-900/30"}>
                          <td className={`py-2.5 px-3 font-semibold flex items-center gap-2 ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-300"
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            Only Acked
                          </td>
                          <td className={`py-2.5 px-3 text-center font-bold ${
                            themeMode === "excelLight" ? "text-emerald-600" : "text-[#35EFC1]"
                          }`}>{stats.acked}</td>
                          <td className={`py-2.5 px-3 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>{stats.ackRate.toFixed(1)}%</td>
                        </tr>
                        <tr className={themeMode === "excelLight" ? "hover:bg-zinc-50/55" : "hover:bg-zinc-900/30"}>
                          <td className={`py-2.5 px-3 font-semibold flex items-center gap-2 ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-300"
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                            Only opened
                          </td>
                          <td className={`py-2.5 px-3 text-center font-bold ${
                            themeMode === "excelLight" ? "text-blue-600" : "text-blue-400"
                          }`}>{stats.opened}</td>
                          <td className={`py-2.5 px-3 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>{stats.openedRate.toFixed(1)}%</td>
                        </tr>
                        <tr className={themeMode === "excelLight" ? "hover:bg-zinc-50/55" : "hover:bg-zinc-900/30"}>
                          <td className={`py-2.5 px-3 font-semibold flex items-center gap-2 ${
                            themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"
                          }`}>
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                            NO_RESPONSE
                          </td>
                          <td className={`py-2.5 px-3 text-center font-bold ${
                            themeMode === "excelLight" ? "text-orange-600" : "text-orange-400"
                          }`}>{stats.noResponse}</td>
                          <td className={`py-2.5 px-3 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>{stats.noResponseRate.toFixed(1)}%</td>
                        </tr>
                        {/* Grand summary row */}
                        <tr className={themeMode === "excelLight" ? "bg-zinc-100/80 font-sans" : "bg-zinc-900/40 font-sans"}>
                          <td className={`py-3 px-3 font-bold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"}`}>Combined Response Rate</td>
                          <td className={`py-3 px-3 text-center font-bold ${themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"}`}>
                            {stats.acked + stats.actionLogged} <span className="text-[10px] text-zinc-500 font-normal">/ {stats.total} alerts</span>
                          </td>
                          <td className={`py-3 px-3 text-center font-bold text-[13px] ${
                            themeMode === "excelLight" ? "text-purple-700" : "text-purple-400"
                          }`}>{stats.overallResponseRate.toFixed(1)}% Total Acked</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>

              {/* Daily Aggregated Resolution Analytics Table (Excel-Like Format) */}
              <div className={`border-t pt-5 mt-2 ${themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800/80"}`}>
                <div className="flex items-center justify-between mb-3.5">
                  <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 font-sans ${
                    themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"
                  }`}>
                    <Sliders size={13} className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-blue-400"} /> Daily Resolution Analytics Table
                  </h4>
                  <span className="text-[10px] text-zinc-500 font-mono">Date-wise Partition Aggregates</span>
                </div>

                <div className={`overflow-x-auto rounded-xl border ${
                  themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-850 bg-zinc-950/40"
                }`}>
                  <table id="daily-aggregates-excel-table" className="w-full text-left border-collapse text-xs font-mono">
                    <thead>
                      <tr className={`border-b text-[10px] uppercase tracking-wider ${
                        themeMode === "excelLight" ? "border-zinc-200 bg-zinc-50 text-zinc-500" : "border-zinc-805 bg-zinc-900/40 text-zinc-400"
                      }`}>
                        <th className={`py-3 px-4 font-semibold ${themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-350"}`}>Date ({getTimezoneOffsetLabel()})</th>
                        <th className="py-3 px-4 text-center">Total alerts</th>
                        <th className="py-3 px-4 text-center">Acked</th>
                        <th className="py-3 px-4 text-center">Action logged</th>
                        <th className="py-3 px-4 text-center">Opened only</th>
                        <th className="py-3 px-4 text-center">No response</th>
                        <th className="py-3 px-4 text-right">Ack rate</th>
                        <th className={`py-3 px-4 text-right font-bold border-l ${
                          themeMode === "excelLight" ? "bg-blue-50/70 text-blue-700 border-l-zinc-200" : "bg-blue-950/40 text-blue-300 border-l-zinc-800"
                        }`}>Action+ack rate</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${themeMode === "excelLight" ? "divide-zinc-150" : "divide-zinc-850"}`}>
                      {dailyBreakdown.map((row, index) => (
                        <tr key={index} className={`transition-colors ${
                          themeMode === "excelLight" ? "hover:bg-zinc-50/55" : "hover:bg-zinc-850/20"
                        }`}>
                          <td className={`py-2.5 px-4 font-medium ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"}`}>{row.dateStr}</td>
                          <td className={`py-2.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"}`}>{row.total}</td>
                          <td className={`py-2.5 px-4 text-center font-semibold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-300"}`}>{row.acked}</td>
                          <td className={`py-2.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"}`}>{row.actionLogged}</td>
                          <td className={`py-2.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"}`}>{row.opened}</td>
                          <td className={`py-2.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-400" : "text-zinc-500"}`}>{row.noResponse}</td>
                          <td className={`py-2.5 px-4 text-right font-semibold ${
                            themeMode === "excelLight" ? "text-emerald-600" : "text-[#35EFC1]"
                          }`}>{Math.round(row.ackRate)}%</td>
                          <td className={`py-2.5 px-4 text-right font-bold border-l ${
                            themeMode === "excelLight" ? "bg-blue-50/50 text-blue-650 border-l-zinc-200" : "bg-blue-900/10 text-blue-400 border-l-zinc-800"
                          }`}>{Math.round(row.actionAckRate)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Clinician Action Logs & Operator Insights */}
              <div className={`border-t pt-5 mt-2 ${themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800/80"}`}>
                <div className="flex items-center justify-between mb-3.5">
                  <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 font-sans ${
                    themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"
                  }`}>
                    <User size={13} className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-blue-400"} /> Clinician Action Logs & Operator Insights
                  </h4>
                  <span className="text-[10px] text-zinc-500 font-mono">Clinician Feed & Metric Insights</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Operator breakdown & Tags (5 columns) */}
                  <div className="lg:col-span-5 flex flex-col gap-4">
                    {/* Responders Breakdown */}
                    <div className={`rounded-xl border p-4 shadow-sm flex flex-col justify-between ${
                      themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/40"
                    }`}>
                      <div>
                        <span className={`text-[10px] uppercase font-bold tracking-wider mb-3 block ${
                          themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"
                        }`}>
                          Action Logs by Responder Type
                        </span>

                        {/* Search input with similar match */}
                        <div className="relative mb-3">
                          <Search size={13} className="absolute left-3 top-2.5 text-zinc-400 dark:text-zinc-500" />
                          <input
                            type="text"
                            placeholder="Search responder (matches similar/typos)..."
                            value={responderSearchText}
                            onChange={(e) => setResponderSearchText(e.target.value)}
                            className={`w-full text-xs pl-8 pr-3 py-1.5 rounded-lg border focus:outline-none focus:ring-1 ${
                              themeMode === "excelLight" 
                                ? "border-zinc-200 bg-zinc-50/50 text-zinc-800 placeholder-zinc-400 focus:border-blue-500 focus:ring-blue-500" 
                                : "border-zinc-800 bg-zinc-950/40 text-zinc-100 placeholder-zinc-500 focus:border-[#35EFC1] focus:ring-[#35EFC1]"
                            }`}
                          />
                        </div>
                        
                        {(() => {
                          const operatorMap: Record<string, { count: number; orgs: Set<string> }> = {};
                          let totalWithOperator = 0;
                          queryResult.records.forEach(r => {
                            if (r.action_logged_by) {
                              if (!isSimilarName(r.action_logged_by, responderSearchText)) {
                                return;
                              }
                              if (!operatorMap[r.action_logged_by]) {
                                operatorMap[r.action_logged_by] = { count: 0, orgs: new Set<string>() };
                              }
                              operatorMap[r.action_logged_by].count++;
                              if (r.org_id) {
                                const orgName = ORG_MAPPING[r.org_id] || r.org_id;
                                operatorMap[r.action_logged_by].orgs.add(orgName);
                              }
                              totalWithOperator++;
                            }
                          });

                          const ops = Object.entries(operatorMap).sort((a, b) => b[1].count - a[1].count);

                          if (ops.length === 0) {
                            return (
                              <div className="text-center py-6 text-xs text-zinc-400 italic">
                                {responderSearchText ? "No matching responders found." : "No operator attribution logged in this window."}
                              </div>
                            );
                          }

                          return (
                            <div className="flex flex-col gap-3 max-h-[220px] overflow-y-auto pr-1.5 custom-scrollbar">
                              {ops.map(([opName, val]) => {
                                const pct = totalWithOperator > 0 ? (val.count / totalWithOperator) * 100 : 0;
                                const orgsStr = Array.from(val.orgs).join(", ");
                                return (
                                  <div key={opName} className="flex flex-col gap-1">
                                    <div className="flex justify-between items-center text-xs font-mono">
                                      <span className={themeMode === "excelLight" ? "text-zinc-700 font-semibold" : "text-zinc-300"}>
                                        {opName}
                                        {orgsStr && (
                                          <span className="text-[10px] text-zinc-400 font-normal ml-1.5 font-sans">
                                            ({orgsStr})
                                          </span>
                                        )}
                                      </span>
                                      <span className="text-zinc-400 text-[11px]">
                                        {val.count} logs ({pct.toFixed(0)}%)
                                      </span>
                                    </div>
                                    <div className={`w-full h-1.5 rounded-full ${
                                      themeMode === "excelLight" ? "bg-zinc-100" : "bg-zinc-800"
                                    }`}>
                                      <div 
                                        className={`h-full rounded-full ${
                                          themeMode === "excelLight" ? "bg-blue-600" : "bg-[#35EFC1]"
                                        }`}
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
                    <div className={`rounded-xl border p-4 shadow-sm ${
                      themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/40"
                    }`}>
                      <span className={`text-[10px] uppercase font-bold tracking-wider mb-3 block ${
                        themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"
                      }`}>
                        Action Resolution Tags
                      </span>

                      {(() => {
                        const tagMap: Record<string, number> = {};
                        let totalTags = 0;
                        queryResult.records.forEach(r => {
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
                            <div className="text-center py-6 text-xs text-zinc-400 italic">
                              No resolution tags associated with logs.
                            </div>
                          );
                        }

                        return (
                          <div className="flex flex-wrap gap-2">
                            {tags.map(([tagName, count]) => (
                              <span 
                                key={tagName} 
                                className={`px-2 py-1 rounded-lg text-[10px] border font-mono flex items-center gap-1.5 ${
                                  themeMode === "excelLight" 
                                    ? "bg-zinc-50 border-zinc-200 text-zinc-700" 
                                    : "bg-zinc-900/40 border-zinc-805 text-zinc-350"
                                }`}
                              >
                                <Tag size={10} className="text-zinc-400" />
                                <span>{tagName}</span>
                                <strong className={`rounded-full px-1 text-[9px] ${
                                  themeMode === "excelLight" ? "bg-zinc-200 text-zinc-800" : "bg-zinc-800 text-white"
                                }`}>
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
                    <div className={`rounded-xl border p-4 shadow-sm flex-1 flex flex-col ${
                      themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-800 bg-zinc-900/40"
                    }`}>
                      <div className="flex items-center justify-between border-b pb-2 mb-3 border-zinc-200/50 dark:border-zinc-800/50">
                        <span className={`text-[10px] uppercase font-bold tracking-wider ${
                          themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"
                        }`}>
                          Recent Action Notes Feed
                        </span>
                        {(() => {
                          const count = queryResult.records.filter(r => r.action_logged_note).length;
                          return (
                            <span className="text-[10px] font-mono text-zinc-400">
                              {count} comments found
                            </span>
                          );
                        })()}
                      </div>

                      <div className="max-h-[290px] overflow-y-auto pr-1 flex flex-col gap-3 custom-scrollbar">
                        {(() => {
                          const recordsWithNotes = queryResult.records.filter(r => r.action_logged_note || r.action_logged_by);
                          
                          if (recordsWithNotes.length === 0) {
                            return (
                              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center text-zinc-400 italic text-xs gap-1">
                                <MessageSquare size={18} className="text-zinc-300" />
                                <span>No resolution comments or operators logged.</span>
                              </div>
                            );
                          }

                          return recordsWithNotes.slice(0, 15).map((record, index) => {
                            const dateStr = record.timestamp_cst;
                            return (
                              <div 
                                key={record.unique_alert_id || index}
                                className={`p-3 rounded-lg border text-left transition-all ${
                                  themeMode === "excelLight" 
                                    ? "bg-zinc-50/50 hover:bg-zinc-50 border-zinc-150" 
                                    : "bg-zinc-900/30 hover:bg-zinc-900/50 border-zinc-805"
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className={`font-bold font-mono ${
                                      themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"
                                    }`}>
                                      {record.action_logged_by || "Anonymous Nurse"}
                                    </span>
                                    <span className="text-zinc-400 font-bold text-[10px] font-sans">on</span>
                                    <span className={`font-mono text-[10px] font-bold ${
                                      themeMode === "excelLight" ? "text-blue-700 bg-blue-50 border border-blue-150" : "text-blue-400 bg-blue-950/20 border border-blue-900/30"
                                    } px-1.5 py-0.5 rounded`}>
                                      {record.device_name || "Unknown Device"}
                                    </span>
                                    <span className={`text-[9px] px-1.5 py-0.2 rounded font-mono ${
                                      record.current_final_status === "ACTION_LOGGED"
                                        ? "bg-teal-50 border border-teal-150 text-teal-600 dark:bg-teal-950/20 dark:border-teal-900/30 dark:text-teal-400"
                                        : "bg-emerald-50 border border-emerald-150 text-emerald-600 dark:bg-emerald-950/20 dark:border-emerald-900/30 dark:text-[#35EFC1]"
                                    }`}>
                                      {record.current_final_status}
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-zinc-400 font-mono">
                                    {dateStr}
                                  </span>
                                </div>
                                
                                {record.action_logged_note ? (
                                  <p className="text-xs text-zinc-650 dark:text-zinc-300 italic pl-1 leading-relaxed border-l-2 border-zinc-200 dark:border-zinc-800 mb-2">
                                    "{record.action_logged_note}"
                                  </p>
                                ) : (
                                  <p className="text-xs text-zinc-400 dark:text-zinc-500 italic pl-1 leading-relaxed border-l-2 border-zinc-200 dark:border-zinc-800 mb-2">
                                    "{record.current_final_status === "ACKED" ? "Acknowledged via quick resolved action." : "No explicit action note logged."}"
                                  </p>
                                )}

                                {record.action_logged_tags && (
                                  <div className="flex flex-wrap gap-1">
                                    {record.action_logged_tags.split(',').map((tag, tIdx) => (
                                      <span 
                                        key={tIdx} 
                                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${
                                          themeMode === "excelLight" 
                                            ? "bg-zinc-100 border-zinc-200 text-zinc-600" 
                                            : "bg-zinc-950 border-zinc-800 text-zinc-400"
                                        }`}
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
              </div>

              {/* Raw Detailed Table Rows below */}
              <div className={`border-t pt-5 mt-2 ${themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800/80"}`}>
                <div className="flex items-center justify-between mb-3.5">
                  <h4 className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 font-sans ${
                    themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-400"
                  }`}>
                    <Database size={13} className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"} /> Row-by-Row SQL Outputs
                  </h4>
                  <span className="text-[10px] text-zinc-500 font-mono">Order of Execution Result</span>
                </div>

                <div className={`overflow-x-auto rounded-xl border ${
                  themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-850 bg-zinc-950/20"
                }`}>
                  <table id="query-raw-outputs-table" className="w-full text-left border-collapse">
                    <thead>
                      <tr className={`border-b text-[10px] font-bold uppercase tracking-widest ${
                        themeMode === "excelLight" ? "border-zinc-200 bg-zinc-50 text-zinc-500" : "border-zinc-800/80 text-zinc-400 bg-zinc-950/30"
                      }`}>
                        <th className="py-3 px-3 w-10 text-center"></th>
                        <th className="py-3 px-4">SmartAlert Generation Time</th>
                        <th className="py-3 px-4">Smartalert unique UUID</th>
                        <th className="py-3 px-4 text-center font-sans">Category</th>
                        <th className="py-3 px-4 text-center">Duration (Open)</th>
                        <th className="py-3 px-4 text-center">Duration (Action)</th>
                        <th className="py-3 px-4 text-right">Resolved Status</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y text-xs font-mono ${
                      themeMode === "excelLight" ? "divide-zinc-100 text-zinc-800" : "divide-zinc-850 text-zinc-300"
                    }`}>
                      {queryResult.records.map((record, idx) => {
                        const stat = record.current_final_status;
                        const cat = record.alert_category || "VITALS";
                        const isExpanded = !!expandedRows[record.unique_alert_id];
                        let badgeClass = "";
                        if (stat === "ACKED") {
                          badgeClass = themeMode === "excelLight" ? "bg-emerald-50 border-emerald-105 text-emerald-700" : "bg-emerald-950/30 border-emerald-900/30 text-emerald-400";
                        } else if (stat === "ACTION_LOGGED") {
                          badgeClass = themeMode === "excelLight" ? "bg-teal-50 border-teal-105 text-teal-700" : "bg-teal-950/30 border-teal-900/30 text-teal-400";
                        } else if (stat === "OPENED") {
                          badgeClass = themeMode === "excelLight" ? "bg-blue-50 border-blue-105 text-blue-700" : "bg-blue-950/30 border-blue-900/30 text-blue-400";
                        } else {
                          badgeClass = themeMode === "excelLight" ? "bg-red-50/50 border-red-105 text-red-650" : "bg-red-950/15 border-red-950/35 text-red-400";
                        }

                        let catClass = "";
                        if (cat === "VITALS") {
                          catClass = themeMode === "excelLight" ? "bg-rose-50 border-rose-200 text-rose-700 font-bold" : "bg-rose-950/30 border-rose-900/30 text-rose-400 font-bold";
                        } else {
                          catClass = themeMode === "excelLight" ? "bg-zinc-100 border-zinc-200 text-zinc-650" : "bg-zinc-900 border-zinc-800 text-zinc-400";
                        }

                        return (
                          <React.Fragment key={record.unique_alert_id || idx}>
                            <tr 
                              className={`transition-all hover:bg-zinc-100/30 cursor-pointer ${
                                themeMode === "excelLight" 
                                  ? (isExpanded ? "bg-zinc-50/70" : "hover:bg-zinc-50/50") 
                                  : (isExpanded ? "bg-zinc-900/40" : "hover:bg-zinc-900/20")
                              }`}
                              onClick={() => toggleRowExpand(record.unique_alert_id)}
                            >
                              <td className="py-3.5 px-3 text-center">
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleRowExpand(record.unique_alert_id);
                                  }}
                                  className={`p-1 rounded transition-all ${
                                    themeMode === "excelLight" ? "text-zinc-400 hover:bg-zinc-150 hover:text-zinc-700" : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                                  }`}
                                >
                                  {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                </button>
                              </td>
                              <td className="py-3.5 px-4 text-left font-medium">
                                {record.timestamp_cst}
                              </td>
                              <td className="py-3.5 px-4 text-left">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[10px] text-zinc-500 bg-zinc-100 dark:bg-zinc-900 px-1 py-0.5 rounded border border-zinc-150 dark:border-zinc-800">{record.unique_alert_id}</span>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleCopyId(record.unique_alert_id);
                                    }}
                                    className={`p-1.5 rounded hover:bg-zinc-150 transition-all ${
                                      themeMode === "excelLight" ? "text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100" : "text-zinc-500 hover:text-zinc-200 hover:bg-zinc-800"
                                    }`}
                                    title="Copy Alert UUID"
                                  >
                                    {copiedId === record.unique_alert_id ? (
                                      <Check size={12} className="text-emerald-600" />
                                    ) : (
                                      <Copy size={12} />
                                    )}
                                  </button>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-center font-sans">
                                <span className={`px-2 py-0.5 rounded text-[10px] uppercase border tracking-wider ${catClass}`}>
                                  {cat}
                                </span>
                              </td>
                              <td className={`py-3.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>
                                {formatDuration(record.timestamp_iso || record.timestamp_cst, record.opened_iso || record.opened_at)}
                              </td>
                              <td className={`py-3.5 px-4 text-center ${themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"}`}>
                                {formatDuration(record.timestamp_iso || record.timestamp_cst, record.action_iso || record.action_at)}
                              </td>
                              <td className="py-3.5 px-4 text-right">
                                <span className={`px-2.5 py-1 rounded text-[10px] font-bold border ${badgeClass}`}>
                                  {stat}
                                </span>
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className={themeMode === "excelLight" ? "bg-zinc-50/30" : "bg-zinc-950/40"}>
                                <td colSpan={7} className="py-4 px-6">
                                  <div className={`rounded-xl border p-4 font-sans ${
                                    themeMode === "excelLight" ? "border-zinc-200 bg-zinc-50 text-zinc-800" : "border-zinc-800/80 bg-zinc-900/20 text-zinc-300"
                                  }`}>
                                    <div className="flex items-center justify-between border-b pb-2 mb-3 border-zinc-200/50 dark:border-zinc-800/50">
                                      <div className="flex items-center gap-2">
                                        <Activity size={14} className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"} />
                                        <span className="text-xs font-bold tracking-wide uppercase">SmartAlert Acknowledgment & Action Log Details</span>
                                      </div>
                                      <span className="text-[10px] font-mono text-zinc-400">UUID: {record.unique_alert_id}</span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                      {/* Column 1: Operator / User */}
                                      <div className="flex flex-col gap-1.5 p-3 rounded-lg border border-zinc-150 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-950/10">
                                        <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                                          <User size={12} />
                                          Attended By
                                        </div>
                                        <span className="text-sm font-semibold font-mono text-zinc-800 dark:text-zinc-100">
                                          {record.action_logged_by || <span className="italic text-zinc-400 text-xs">Not logged / Anonymous</span>}
                                        </span>
                                      </div>

                                      {/* Column 2: Note / Message */}
                                      <div className="flex flex-col gap-1.5 p-3 rounded-lg border border-zinc-150 dark:border-zinc-800/60 bg-white/50 dark:bg-zinc-950/10 md:col-span-2">
                                        <div className="flex items-center gap-1.5 text-zinc-400 text-[10px] font-bold uppercase tracking-wider">
                                          <MessageSquare size={12} />
                                          Action / Resolution Note
                                        </div>
                                        <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
                                          {record.action_logged_note || (
                                            <span className="italic text-zinc-400">
                                              {stat === "ACKED" ? "Acknowledged via quick resolved action." : "No explicit action note logged."}
                                            </span>
                                          )}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Subtag/Metadata tags */}
                                    <div className="mt-4 pt-3 border-t border-zinc-200/40 dark:border-zinc-800/40 flex flex-wrap items-center gap-3 text-[11px]">
                                      <div className="flex items-center gap-1 text-zinc-400">
                                        <Tag size={11} />
                                        <span className="font-bold uppercase tracking-wider text-[9px]">Logged Tags:</span>
                                      </div>
                                      <div className="flex flex-wrap gap-1.5">
                                        {record.action_logged_tags ? (
                                          record.action_logged_tags.split(",").map((t, tid) => (
                                            <span key={tid} className={`px-2 py-0.5 rounded text-[10px] border font-mono ${
                                              themeMode === "excelLight" ? "bg-zinc-100 border-zinc-200 text-zinc-700" : "bg-zinc-850 border-zinc-800 text-zinc-300"
                                            }`}>
                                              {t.trim()}
                                            </span>
                                          ))
                                        ) : (
                                          <span className="text-zinc-400 italic font-mono text-[10px]">None</span>
                                        )}
                                      </div>

                                      <div className="ml-auto flex items-center gap-4 text-[10px] text-zinc-400 font-mono">
                                        {record.opened_at && (
                                          <span>Opened At: <strong className="text-zinc-600 dark:text-zinc-300">{record.opened_at}</strong></span>
                                        )}
                                        {record.action_at && (
                                          <span>Action At: <strong className="text-zinc-600 dark:text-zinc-300">{record.action_at}</strong></span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className={`border-t pt-3 flex items-center justify-between text-[10px] text-zinc-500 font-mono ${
                themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-850"
              }`}>
                <span>Showing {queryResult.records.length} resolved alerts</span>
                <span>Parameters: org={activeOrgId.substring(0, 8)}...</span>
              </div>
            </div>
          ) : (
            <div className="py-16 text-center">
              <HelpCircle size={24} className="mx-auto text-zinc-650 mb-2" />
              <p className="text-zinc-400 text-xs font-semibold">No Log Events Match This Selected Window</p>
              <p className="text-zinc-500 text-[11px] mt-1">Try expanding the date range query or choosing a different organization.</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
