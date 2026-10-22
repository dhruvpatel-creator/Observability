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
  Check, 
  Copy, 
  Database, 
  Activity, 
  Search, 
  TrendingUp, 
  Download,
  Clock,
  Info,
  Eye,
  EyeOff,
  RotateCcw,
  Filter
} from 'lucide-react';
import { FACILITY_LIST, FACILITY_GROUPS, getFacilityTimezone } from '../constants';

interface AckMultiOrgProps {
  themeMode: "classicDark" | "excelLight";
  timezone: string;
}

const EXCEL_FACILITIES = FACILITY_LIST.map(fac => ({
  id: fac.id,
  name: fac.name,
  city: fac.city,
  state: fac.state,
  timezone: fac.timezone,
  account: fac.name.match(/^(Fox|GC|Autumn|JAG)/)?.[0] || fac.name.split(" ")[0] || "Clinical Partner"
}));

export default function AckMultiOrg({ themeMode, timezone }: AckMultiOrgProps) {
  const formatDateForInput = (d: Date) => d.toISOString().split('T')[0];

  const defaultFromDateMulti = new Date();
  defaultFromDateMulti.setDate(defaultFromDateMulti.getDate() - 70); // 10 weeks default

  const [fromDateMulti, setFromDateMulti] = useState<string>(formatDateForInput(defaultFromDateMulti));
  const [toDateMulti, setToDateMulti] = useState<string>(formatDateForInput(new Date()));

  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [multiOrgData, setMultiOrgData] = useState<any | null>(null);
  const [isMultiLoading, setIsMultiLoading] = useState<boolean>(false);
  const [multiError, setMultiError] = useState<string | null>(null);
  const [multiMetric, setMultiMetric] = useState<"ack" | "actionAck" | "opened" | "volume">("actionAck");
  const [multiSearch, setMultiSearch] = useState<string>("");
  const [selectedGroupMulti, setSelectedGroupMulti] = useState<string>("All Groups");
  const [selectedCell, setSelectedCell] = useState<{ orgId: string; weekIdx: number } | null>(null);
  const [alertCategoryFilter, setAlertCategoryFilter] = useState<"ALL" | "VITALS" | "NONVITAL">("VITALS");
  const [hiddenFacilityIds, setHiddenFacilityIds] = useState<string[]>([]);
  const [hideEmptyFacilities, setHideEmptyFacilities] = useState<boolean>(false);
  const [showHiddenModal, setShowHiddenModal] = useState<boolean>(false);

  const toggleHideFacility = (id: string) => {
    setHiddenFacilityIds(prev =>
      prev.includes(id) ? prev.filter(fId => fId !== id) : [...prev, id]
    );
  };

  const unhideAllFacilities = () => {
    setHiddenFacilityIds([]);
  };

  const isFacilityAllEmpty = (facilityId: string, colsCount: number) => {
    for (let i = 0; i < colsCount; i++) {
      const stats = getCellStats(facilityId, i);
      if (stats.total > 0) return false;
    }
    return true;
  };

  const handleFetchMultiOrgResults = async (customStart?: string, customEnd?: string, customViewMode?: "weekly" | "monthly") => {
    setIsMultiLoading(true);
    setMultiError(null);
    try {
      const actualFrom = customStart || fromDateMulti;
      const actualTo = customEnd || toDateMulti;
      const actualMode = customViewMode || viewMode;

      const url = `/api/ack-multi-org-heatmap?fromDate=${actualFrom}&toDate=${actualTo}&timezone=${encodeURIComponent(timezone)}&viewMode=${actualMode}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`API Error: ${res.status} - Failed to process Multi-Org Heatmap`);
      }
      const data = await res.json();
      setMultiOrgData(data);
    } catch (err: any) {
      console.error(err);
      setMultiError(err.message || "An unexpected error occurred while fetching multi-organization analytics");
    } finally {
      setIsMultiLoading(false);
    }
  };

  const getLast2MonthsStartDate = () => {
    const now = new Date();
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    return formatDateForInput(d);
  };

  const handleViewModeChange = (newMode: "weekly" | "monthly") => {
    if (newMode === viewMode) return;
    setViewMode(newMode);
    setSelectedCell(null);

    let startToUse = fromDateMulti;
    let endToUse = toDateMulti;

    if (newMode === "monthly") {
      startToUse = getLast2MonthsStartDate();
      endToUse = formatDateForInput(new Date());
      setFromDateMulti(startToUse);
      setToDateMulti(endToUse);
    } else {
      const d = new Date();
      d.setDate(d.getDate() - 56);
      startToUse = formatDateForInput(d);
      endToUse = formatDateForInput(new Date());
      setFromDateMulti(startToUse);
      setToDateMulti(endToUse);
    }
    handleFetchMultiOrgResults(startToUse, endToUse, newMode);
  };

  useEffect(() => {
    handleFetchMultiOrgResults();
  }, [timezone]);

  // Generate dynamic Friday-to-Thursday weekly columns for heatmap comparison from DB response
  const getWeeklyColumns = () => {
    if (multiOrgData && multiOrgData.columns && multiOrgData.columns.length > 0) {
      return multiOrgData.columns;
    }
    return [];
  };

  const getCellStats = (facilityId: string, colIdx: number) => {
    if (!multiOrgData || !multiOrgData.gridStats) {
      return { total: 0, acked: 0, actionLogged: 0, opened: 0, noResponse: 0, value: 0 };
    }

    const cat = alertCategoryFilter || "ALL"; // "ALL", "VITALS", "NONVITAL"
    const stats = multiOrgData.gridStats[cat]?.[facilityId]?.[colIdx] || { total: 0, acked: 0, actionLogged: 0, opened: 0, noResponse: 0 };
    
    const total = stats.total || 0;
    const acked = stats.acked || 0;
    const actionLogged = stats.actionLogged || 0;
    const opened = stats.opened || 0;
    const noResponse = stats.noResponse || 0;

    let value = 0;
    if (multiMetric === "ack") {
      value = total > 0 ? (acked / total) * 100 : 0;
    } else if (multiMetric === "actionAck") {
      value = total > 0 ? ((acked + actionLogged) / total) * 100 : 0;
    } else if (multiMetric === "opened") {
      value = total > 0 ? (opened / total) * 100 : 0;
    } else if (multiMetric === "volume") {
      value = total;
    }

    return { total, acked, actionLogged, opened, noResponse, value };
  };

  const handleDownloadCSV = () => {
    try {
      const cols = getWeeklyColumns();
      let header = "Organization Name,Account Type";
      cols.forEach(c => {
        header += `,${c.label} (${multiMetric === "volume" ? "Count" : "Rate %"})`;
      });
      header += "\n";

      let rows = "";
      filteredFacilities.forEach(f => {
        let rowStr = `"${f.name}","${f.account}"`;
        cols.forEach((c, colIdx) => {
          const stats = getCellStats(f.id, colIdx);
          const formattedVal = stats.total === 0
            ? ""
            : (multiMetric === "volume" ? stats.value : `${stats.value.toFixed(1)}%`);
          rowStr += `,${formattedVal}`;
        });
        rows += rowStr + "\n";
      });

      const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Dozee_Smart_Alerts_Ack_Worksheet_${multiMetric}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export failure: ", err);
    }
  };

  const weeklyCols = getWeeklyColumns();
  const emptyFacilityCount = EXCEL_FACILITIES.filter(f => isFacilityAllEmpty(f.id, weeklyCols.length)).length;

  const filteredFacilities = EXCEL_FACILITIES.filter(f => {
    // 1. Manually hidden facilities
    if (hiddenFacilityIds.includes(f.id)) {
      return false;
    }
    // 2. Hide facilities where all cells are empty
    if (hideEmptyFacilities && isFacilityAllEmpty(f.id, weeklyCols.length)) {
      return false;
    }
    // 3. Group filter
    if (selectedGroupMulti !== "All Groups") {
      const group = FACILITY_GROUPS.find(g => g.name === selectedGroupMulti);
      if (group && !group.ids.includes(f.id)) {
        return false;
      }
    }
    // 4. Search filter
    if (!multiSearch) return true;
    const s = multiSearch.toLowerCase();
    return f.name.toLowerCase().includes(s) || f.account.toLowerCase().includes(s) || f.id.toLowerCase().includes(s);
  });

  return (
    <main className={`flex-1 w-full mx-auto p-4 md:p-6 flex flex-col gap-6 max-w-7xl transition-colors duration-300 ${
      themeMode === "excelLight" ? "bg-zinc-50 text-zinc-900" : "bg-zinc-950 text-zinc-100"
    }`}>
      {/* Interactive Controls & Tab Toolbar */}
      <div className={`p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm transition-all duration-300 ${
        themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-850"
      }`}>
        <div className="flex flex-wrap items-center gap-4">
          {/* Search Facility Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-zinc-500" size={14} />
            <input
              type="text"
              value={multiSearch}
              onChange={(e) => setMultiSearch(e.target.value)}
              placeholder="Search name, city, state..."
              className={`pl-9 pr-4 py-2 w-64 text-xs rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] font-sans ${
                themeMode === "excelLight" ? "bg-white border border-zinc-250 text-zinc-800 placeholder-zinc-400" : "bg-zinc-950 border border-zinc-800 text-zinc-100 placeholder-zinc-500"
              }`}
            />
          </div>

          {/* Group Filter Dropdown */}
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-bold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"}`}>
              Facility Group:
            </span>
            <select
              value={selectedGroupMulti}
              onChange={(e) => setSelectedGroupMulti(e.target.value)}
              className={`px-3 py-1.5 text-xs rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] font-semibold font-sans border ${
                themeMode === "excelLight"
                  ? "bg-white border-zinc-250 text-zinc-800"
                  : "bg-zinc-950 border-zinc-800 text-zinc-100"
              }`}
            >
              <option value="All Groups">All Groups / Facilities</option>
              {FACILITY_GROUPS.map((g) => (
                <option key={g.name} value={g.name}>
                  {g.name} ({g.ids.length} facilities)
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter Dropdown */}
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-bold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"}`}>
              Alert Category:
            </span>
            <select
              value={alertCategoryFilter}
              onChange={(e) => setAlertCategoryFilter(e.target.value as any)}
              className={`px-3 py-1.5 text-xs rounded-lg focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] font-semibold font-sans border ${
                themeMode === "excelLight"
                  ? "bg-white border-zinc-250 text-zinc-800"
                  : "bg-zinc-950 border-zinc-800 text-zinc-100"
              }`}
            >
              <option value="ALL">All Alerts</option>
              <option value="VITALS">Vitals Only (Heart/Breath Rate)</option>
              <option value="NONVITAL">Non-Vitals Only (Fall Prevention)</option>
            </select>
          </div>

          {/* Hide All-Empty Facilities Toggle */}
          <label className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
            hideEmptyFacilities 
              ? (themeMode === "excelLight" ? "bg-amber-50 border-amber-300 text-amber-900 shadow-xs" : "bg-amber-950/40 border-amber-800 text-amber-300 shadow-xs")
              : (themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-700 hover:bg-zinc-50" : "bg-zinc-950 border-zinc-800 text-zinc-300 hover:bg-zinc-900")
          }`}>
            <input
              type="checkbox"
              checked={hideEmptyFacilities}
              onChange={(e) => setHideEmptyFacilities(e.target.checked)}
              className="rounded text-[#0055D2] focus:ring-[#0055D2] cursor-pointer"
            />
            <EyeOff size={13} className={hideEmptyFacilities ? (themeMode === "excelLight" ? "text-amber-600" : "text-amber-400") : "text-zinc-400"} />
            <span>Hide Empty Facilities</span>
            {emptyFacilityCount > 0 && (
              <span className={`px-1.5 py-0.2 text-[10px] rounded-full font-bold ${
                hideEmptyFacilities
                  ? (themeMode === "excelLight" ? "bg-amber-200 text-amber-900" : "bg-amber-900 text-amber-200")
                  : (themeMode === "excelLight" ? "bg-zinc-200 text-zinc-700" : "bg-zinc-800 text-zinc-300")
              }`}>
                {emptyFacilityCount}
              </span>
            )}
          </label>

          {/* Manually Hidden Facilities Badge & Dropdown */}
          {hiddenFacilityIds.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowHiddenModal(!showHiddenModal)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  themeMode === "excelLight"
                    ? "bg-red-50 border-red-200 text-red-700 hover:bg-red-100"
                    : "bg-red-950/40 border-red-900/60 text-red-300 hover:bg-red-950/70"
                }`}
                title="View manually hidden facilities"
              >
                <EyeOff size={13} />
                <span>{hiddenFacilityIds.length} Hidden</span>
              </button>

              {/* Popover list of hidden facilities */}
              {showHiddenModal && (
                <div className={`absolute top-full left-0 mt-2 w-72 p-3 rounded-xl border shadow-xl z-50 flex flex-col gap-2.5 ${
                  themeMode === "excelLight" ? "bg-white border-zinc-200 text-zinc-800" : "bg-zinc-900 border-zinc-800 text-zinc-100"
                }`}>
                  <div className="flex items-center justify-between border-b pb-2">
                    <span className="font-bold text-xs">Hidden Facilities ({hiddenFacilityIds.length})</span>
                    <button
                      type="button"
                      onClick={unhideAllFacilities}
                      className="text-[11px] font-bold text-[#0055D2] dark:text-[#35EFC1] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <RotateCcw size={11} /> Unhide All
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto flex flex-col gap-1.5 pr-1">
                    {hiddenFacilityIds.map(id => {
                      const fac = EXCEL_FACILITIES.find(f => f.id === id);
                      return (
                        <div key={id} className={`flex items-center justify-between p-2 rounded-lg text-xs ${
                          themeMode === "excelLight" ? "bg-zinc-100" : "bg-zinc-950 border border-zinc-850"
                        }`}>
                          <span className="font-medium truncate max-w-[170px]">{fac?.name || id}</span>
                          <button
                            type="button"
                            onClick={() => toggleHideFacility(id)}
                            className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
                          >
                            <Eye size={11} /> Unhide
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {/* Timeframe View Mode Toggle: Weekly vs Monthly */}
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] font-bold ${themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"}`}>
              Granularity:
            </span>
            <div className="flex rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 text-[11px]">
              <button
                type="button"
                onClick={() => handleViewModeChange("weekly")}
                className={`px-3 py-1.5 font-bold cursor-pointer transition-all ${
                  viewMode === "weekly"
                    ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                    : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
                }`}
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => handleViewModeChange("monthly")}
                className={`px-3 py-1.5 font-bold cursor-pointer transition-all border-l border-zinc-200 dark:border-zinc-800 ${
                  viewMode === "monthly"
                    ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                    : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="flex rounded-lg overflow-hidden border border-zinc-200 dark:border-zinc-800 text-[11px]">
            <button
              onClick={() => setMultiMetric("actionAck")}
              className={`px-3 py-1.5 font-bold cursor-pointer transition-all ${
                multiMetric === "actionAck"
                  ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                  : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
              }`}
            >
              Action+Ack %
            </button>
            <button
              onClick={() => setMultiMetric("ack")}
              className={`px-3 py-1.5 font-bold cursor-pointer transition-all border-l border-zinc-200 dark:border-zinc-800 ${
                multiMetric === "ack"
                  ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                  : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
              }`}
            >
              Ack % Only
            </button>
            <button
              onClick={() => setMultiMetric("opened")}
              className={`px-3 py-1.5 font-bold cursor-pointer transition-all border-l border-zinc-200 dark:border-zinc-800 ${
                multiMetric === "opened"
                  ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                  : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
              }`}
            >
              Opened %
            </button>
            <button
              onClick={() => setMultiMetric("volume")}
              className={`px-3 py-1.5 font-bold cursor-pointer transition-all border-l border-zinc-200 dark:border-zinc-800 ${
                multiMetric === "volume"
                  ? (themeMode === "excelLight" ? "bg-[#0055D2] text-white" : "bg-[#0055D2] text-white")
                  : (themeMode === "excelLight" ? "bg-white text-zinc-650 hover:bg-zinc-100" : "bg-zinc-950 text-zinc-400 hover:bg-zinc-900")
              }`}
            >
              Volume (Count)
            </button>
          </div>

          <button
            onClick={handleDownloadCSV}
            className={`p-2 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-semibold shadow-sm transition-all cursor-pointer ${
              themeMode === "excelLight"
                ? "bg-white hover:bg-zinc-50 border-zinc-200 text-zinc-700 hover:text-[#0055D2]"
                : "bg-zinc-950 hover:bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-[#35EFC1]"
            }`}
            title="Download full grid as standard CSV"
          >
            <Download size={13} /> Export Excel CSV
          </button>
        </div>
      </div>

      {/* Date Pickers for Multi-Org Workspace */}
      <div className={`p-4 rounded-xl border grid grid-cols-1 md:grid-cols-3 gap-4 shadow-sm ${
        themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-850"
      }`}>
        <div>
          <label className={`block text-[11px] font-bold tracking-wider uppercase mb-1.5 flex items-center gap-1.5 ${
            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-400"
          }`}>
            <Calendar size={12} className="text-zinc-700" /> Start Date
          </label>
          <input
            type="date"
            value={fromDateMulti}
            onChange={(e) => setFromDateMulti(e.target.value)}
            className={`w-full rounded-xl border p-2 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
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
            value={toDateMulti}
            onChange={(e) => setToDateMulti(e.target.value)}
            className={`w-full rounded-xl border p-2 text-xs transition-all focus:outline-none focus:ring-1 focus:ring-[#0055D2] focus:border-[#0055D2] ${
              themeMode === "excelLight" ? "bg-white border-zinc-250 text-zinc-800" : "bg-zinc-950 border-zinc-800 text-white [color-scheme:dark]"
            }`}
          />
        </div>

        <div className="flex items-end">
          <button
            onClick={() => handleFetchMultiOrgResults()}
            disabled={isMultiLoading}
            className={`w-full py-2 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border transition-all cursor-pointer ${
              themeMode === "excelLight" 
                ? "bg-[#0055D2] hover:bg-[#004dc4] border-transparent text-white shadow-sm" 
                : "bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700"
            }`}
          >
            {isMultiLoading && <RefreshCw size={12} className="animate-spin" />}
            Refresh Overview Grid
          </button>
        </div>
      </div>

      {/* Multi-Org Errors */}
      {multiError && (
        <div className={`p-4 rounded-xl border text-xs flex gap-3 ${
          themeMode === "excelLight" ? "bg-red-50 border-red-200 text-red-700" : "bg-red-950/20 border-red-900/30 text-red-400"
        }`}>
          <AlertOctagon size={15} className="shrink-0 mt-0.5" />
          <p className="leading-relaxed">{multiError}</p>
        </div>
      )}

      {/* Interactive Sheet Grid Card */}
      {isMultiLoading ? (
        <div className={`p-20 rounded-2xl border text-center flex flex-col items-center justify-center gap-3 ${
          themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-850"
        }`}>
          <div className={`animate-spin rounded-full h-8 w-8 border-2 border-t-transparent ${
            themeMode === "excelLight" ? "border-[#0055D2]" : "border-[#35EFC1]"
          }`}></div>
          <span className="text-xs font-semibold text-zinc-400 tracking-wider">Aggregating Global Cohorts Across Facilities...</span>
        </div>
      ) : (
        <div className={`rounded-2xl border overflow-hidden shadow-md transition-all duration-300 ${
          themeMode === "excelLight" ? "border-zinc-200 bg-white" : "border-zinc-850 bg-zinc-900/40"
        }`}>
          <div className="overflow-x-auto">
            <table id="multi-org-heatmap-spreadsheet" className="w-full text-left border-collapse">
              <thead>
                <tr className={`border-b text-[10px] font-bold uppercase tracking-wider ${
                  themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200 text-zinc-400" : "bg-zinc-950 text-zinc-500 border-zinc-800"
                }`}>
                  <th className="py-3.5 px-4 font-bold">Facility / Clinical Partner Name</th>
                  <th className="py-3.5 px-3 text-center border-l border-zinc-200 dark:border-zinc-800">CST</th>
                  {getWeeklyColumns().map((col, idx) => (
                    <th key={idx} className="py-3.5 px-3 text-center border-l border-zinc-200 dark:border-zinc-800">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={`divide-y text-xs ${
                themeMode === "excelLight" ? "divide-zinc-200" : "divide-zinc-850"
              }`}>
                {filteredFacilities.length === 0 ? (
                  <tr>
                    <td colSpan={getWeeklyColumns().length + 2} className="py-12 text-center text-xs text-zinc-400">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <EyeOff size={24} className="text-zinc-400 opacity-60" />
                        <span className="font-semibold">No facilities match your active filters or hidden settings.</span>
                        {(hiddenFacilityIds.length > 0 || hideEmptyFacilities) && (
                          <div className="flex items-center gap-2 mt-2">
                            {hiddenFacilityIds.length > 0 && (
                              <button
                                type="button"
                                onClick={unhideAllFacilities}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0055D2] text-white hover:bg-[#004dc4] cursor-pointer"
                              >
                                Unhide {hiddenFacilityIds.length} Manually Hidden Facilities
                              </button>
                            )}
                            {hideEmptyFacilities && (
                              <button
                                type="button"
                                onClick={() => setHideEmptyFacilities(false)}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                              >
                                Show Empty Facilities ({emptyFacilityCount})
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredFacilities.map((fac) => {
                    const facilityTz = fac.timezone || "America/Chicago";
                    let timezoneAbbr = "CST";
                    if (facilityTz.includes("New_York")) timezoneAbbr = "EST";
                    if (facilityTz.includes("Los_Angeles")) timezoneAbbr = "PST";
                    if (facilityTz.includes("Kolkata")) timezoneAbbr = "IST";
                    if (facilityTz === "UTC") timezoneAbbr = "UTC";

                    return (
                      <tr key={fac.id} className={`group transition-all ${
                        themeMode === "excelLight" ? "hover:bg-zinc-50" : "hover:bg-zinc-850/20"
                      }`}>
                        <td className="py-3 px-4">
                          <div className="font-bold flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Building2 size={13} className="text-zinc-400 shrink-0" />
                              <span className="truncate">{fac.name}</span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleHideFacility(fac.id);
                              }}
                              className={`p-1 rounded transition-all cursor-pointer opacity-70 hover:opacity-100 shrink-0 ${
                                themeMode === "excelLight"
                                  ? "hover:bg-zinc-200 text-zinc-400 hover:text-red-600"
                                  : "hover:bg-zinc-800 text-zinc-500 hover:text-red-400"
                              }`}
                              title="Hide this facility from heatmap"
                            >
                              <EyeOff size={13} />
                            </button>
                          </div>
                          <div className="text-[10px] text-zinc-400 font-medium mt-0.5 flex items-center gap-1">
                            <span>{fac.city}, {fac.state}</span>
                            <span>•</span>
                            <span className="font-mono text-[9px] bg-zinc-100 dark:bg-zinc-950 px-1 py-0.2 rounded border border-zinc-150 dark:border-zinc-800">{fac.id.slice(0, 8)}...</span>
                          </div>
                        </td>
                      <td className="py-3 px-3 text-center border-l border-zinc-200 dark:border-zinc-800">
                        <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-extrabold tracking-wider ${
                          themeMode === "excelLight" ? "bg-zinc-100 text-zinc-650" : "bg-zinc-950 text-zinc-400 border border-zinc-800"
                        }`} title={fac.timezone}>
                          {timezoneAbbr}
                        </span>
                      </td>
                      {/* Cell values */}
                      {getWeeklyColumns().map((col, colIdx) => {
                        const stats = getCellStats(fac.id, colIdx);
                        
                        // Setup Cell Color based on threshold
                        let cellBg = "";
                        if (stats.total === 0) {
                          cellBg = themeMode === "excelLight"
                            ? "bg-zinc-50/50 text-zinc-400/80 border-zinc-150/60"
                            : "bg-zinc-900/20 text-zinc-650 border-zinc-800/40";
                        } else if (multiMetric === "volume") {
                          const val = stats.value;
                          if (val > 50) {
                            cellBg = themeMode === "excelLight"
                              ? "bg-blue-100 text-blue-800 font-bold border-blue-200"
                              : "bg-blue-950/40 text-blue-350 font-bold border-blue-900/50";
                          } else if (val > 10) {
                            cellBg = themeMode === "excelLight"
                              ? "bg-sky-50 text-sky-800 font-medium border-sky-100"
                              : "bg-sky-950/20 text-sky-300 font-medium border-sky-900/30";
                          } else {
                            cellBg = themeMode === "excelLight"
                              ? "bg-zinc-100 text-zinc-700 border-zinc-200"
                              : "bg-zinc-800/60 text-zinc-350 border-zinc-750";
                          }
                        } else {
                          const rate = stats.value;
                          if (rate > 50) {
                            cellBg = themeMode === "excelLight"
                              ? "bg-emerald-50 text-emerald-700 font-bold border-emerald-100"
                              : "bg-[#35EFC1]/10 text-[#35EFC1] font-bold border-[#35EFC1]/20";
                          } else if (rate >= 25) {
                            cellBg = themeMode === "excelLight"
                              ? "bg-amber-50 text-amber-700 font-bold border-amber-100"
                              : "bg-amber-950/25 text-amber-400 font-bold border-amber-900/50";
                          } else {
                            cellBg = themeMode === "excelLight"
                              ? "bg-red-50 text-red-700 font-bold border-red-105"
                              : "bg-rose-950/25 text-rose-400 font-bold border-rose-900/50";
                          }
                        }

                        const isCellSelected = selectedCell?.orgId === fac.id && selectedCell?.weekIdx === colIdx;

                        return (
                          <td
                            key={colIdx}
                            onClick={() => setSelectedCell({ orgId: fac.id, weekIdx: colIdx })}
                            className={`text-center py-3.5 px-3 border-l relative transition-all cursor-pointer select-none font-mono text-[11px] ${cellBg} ${
                              themeMode === "excelLight" ? "border-l-zinc-200/65" : "border-l-zinc-800"
                            } ${
                              isCellSelected ? "ring-2 ring-[#0055D2] shadow-inner scale-95 z-10" : ""
                            }`}
                          >
                            {stats.total === 0 ? (
                              <span className="opacity-40">-</span>
                            ) : (
                              <>
                                <span className="block font-bold">
                                  {multiMetric === "volume" ? `${stats.value}` : `${stats.value.toFixed(1)}%`}
                                </span>
                                <span className={`block text-[9px] opacity-75 mt-0.5 font-normal ${
                                  themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"
                                }`}>
                                  {multiMetric === "ack" ? stats.acked :
                                   multiMetric === "opened" ? stats.opened :
                                   multiMetric === "volume" ? stats.total :
                                   (stats.acked + stats.actionLogged)}/{stats.total}
                                </span>
                              </>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* In-Depth Cell Drill Down Panel */}
      {selectedCell && (
        <div className={`p-5 rounded-2xl border border-dashed animate-in slide-in-from-bottom-2 duration-300 relative overflow-hidden transition-all duration-300 ${
          themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
        }`}>
          <div className="absolute top-0 right-0 w-32 h-32 bg-[#0055D2]/5 rounded-full blur-2xl pointer-events-none" />
          
          <div className={`flex items-center justify-between border-b pb-3 mb-4 ${
            themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800"
          }`}>
            <div className="flex items-center gap-2">
              <Activity className={themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"} size={16} />
              <h3 className={`text-xs font-bold uppercase tracking-wider ${
                themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"
              }`}>Localized Cohort Inspection & Performance Breakdown</h3>
            </div>
            <button 
              onClick={() => setSelectedCell(null)}
              className={`text-xs font-bold leading-none transition-all ${
                themeMode === "excelLight" ? "text-zinc-450 hover:text-zinc-800" : "text-zinc-500 hover:text-zinc-200"
              }`}
            >
              &times; Clear Active Inspection
            </button>
          </div>

          {(() => {
            const fac = EXCEL_FACILITIES.find(f => f.id === selectedCell.orgId);
            const col = getWeeklyColumns()[selectedCell.weekIdx];
            if (!fac || !col) return null;
            const stats = getCellStats(fac.id, selectedCell.weekIdx);

            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-zinc-500">Facility Inspected</span>
                  <span className={`block text-sm font-bold mt-1 ${
                    themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"
                  }`}>{fac.name}</span>
                  <span className={`block text-xs mt-1 font-mono font-medium ${
                    themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-400"
                  }`}>
                    {fac.city}, {fac.state} ({fac.timezone})
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] uppercase font-bold text-zinc-500">Calculated Cycle Period</span>
                  <span className={`block text-sm font-bold mt-1 ${
                    themeMode === "excelLight" ? "text-zinc-800" : "text-white"
                  }`}>{col.subLabel || col.label}</span>
                  <span className={`block text-xs mt-1 font-sans ${
                    themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"
                  }`}>
                    {viewMode === "monthly" ? "Calendar Month (Facility Local Time)" : "Friday 00:00 to Thursday 23:59 (Facility Local Time)"}
                  </span>
                </div>

                <div>
                  <span className="block text-[10px] uppercase font-bold text-zinc-500">Consolidated Alert Load</span>
                  <span className={`block text-sm font-bold mt-1 ${
                    themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"
                  }`}>Total Signals: {stats.total} Alerts Ingested</span>
                  <span className={`block text-[11px] mt-1 font-mono ${
                    themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"
                  }`}>
                    Pure Ack rate: {stats.total > 0 ? ((stats.acked / stats.total) * 100).toFixed(1) : 0}% 
                  </span>
                </div>

                <div className={`md:col-span-3 grid grid-cols-2 md:grid-cols-5 gap-3 pt-3 border-t ${
                  themeMode === "excelLight" ? "border-zinc-150" : "border-zinc-800"
                }`}>
                  <div className={`p-3.5 rounded-xl border ${
                    themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border border-zinc-850"
                  }`}>
                    <span className="block text-[9px] uppercase tracking-wider font-extrabold text-zinc-500">Clinician Checked (ACKED)</span>
                    <span className={`block text-base font-bold mt-1 ${
                      themeMode === "excelLight" ? "text-emerald-700" : "text-[#35EFC1]"
                    }`}>{stats.acked}</span>
                    <span className="text-[10px] font-medium text-zinc-400">{stats.total > 0 ? ((stats.acked / stats.total) * 100).toFixed(1) : 0}%</span>
                  </div>
                  
                  <div className={`p-3.5 rounded-xl border ${
                    themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border border-zinc-850"
                  }`}>
                    <span className={`block text-[9px] uppercase tracking-wider font-extrabold ${
                      themeMode === "excelLight" ? "text-blue-700" : "text-blue-400"
                    }`}>Treatments Registered (ACTION)</span>
                    <span className={`block text-base font-bold mt-1 ${
                      themeMode === "excelLight" ? "text-blue-700" : "text-blue-400"
                    }`}>{stats.actionLogged}</span>
                    <span className="text-[10px] font-medium text-zinc-400">{stats.total > 0 ? ((stats.actionLogged / stats.total) * 100).toFixed(1) : 0}%</span>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border border-zinc-850"
                  }`}>
                    <span className="block text-[9px] uppercase tracking-wider font-extrabold text-zinc-500">Alerts Tapped & Viewed</span>
                    <span className={`block text-base font-bold mt-1 ${
                      themeMode === "excelLight" ? "text-purple-700" : "text-purple-400"
                    }`}>{stats.opened}</span>
                    <span className="text-[10px] font-medium text-zinc-400">{stats.total > 0 ? ((stats.opened / stats.total) * 100).toFixed(1) : 0}%</span>
                  </div>

                  <div className={`p-3.5 rounded-xl border ${
                    themeMode === "excelLight" ? "bg-red-50/55 border-red-105" : "bg-zinc-950 border border-[#ee4444]/20"
                  }`}>
                    <span className="block text-[9px] uppercase tracking-wider font-extrabold text-zinc-500">Unresolved Signals (NO_RESPONSE)</span>
                    <span className={`block text-base font-bold mt-1 ${
                      themeMode === "excelLight" ? "text-red-650" : "text-red-500"
                    }`}>{stats.noResponse}</span>
                    <span className="text-[10px] font-medium text-zinc-400">{stats.total > 0 ? ((stats.noResponse / stats.total) * 100).toFixed(1) : 0}%</span>
                  </div>

                  <div className={`p-3.5 rounded-xl border col-span-2 md:col-span-1 ${
                    themeMode === "excelLight" ? "bg-blue-50 border-blue-200" : "bg-[#0055D2]/10 border border-[#0055D2]/30"
                  }`}>
                    <span className={`block text-[9px] uppercase tracking-wider font-extrabold ${
                      themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"
                    }`}>Effective Ack Rate</span>
                    <span className={`block text-lg font-extrabold mt-0.5 ${
                      themeMode === "excelLight" ? "text-[#0055D2]" : "text-[#35EFC1]"
                    }`}>
                      {stats.total > 0 ? (((stats.acked + stats.actionLogged) / stats.total) * 100).toFixed(1) : 0}%
                    </span>
                    <p className={`text-[9.5px] mt-1 leading-tight ${
                      themeMode === "excelLight" ? "text-zinc-650" : "text-zinc-500"
                    }`}>Manual Acknowledgment plus Clinical Actions recorded.</p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </main>
  );
}
