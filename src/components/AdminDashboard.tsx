/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  Building2, 
  Calendar, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  RefreshCw, 
  Database, 
  Play, 
  Search, 
  Layers, 
  Terminal, 
  Filter, 
  CheckSquare, 
  Square,
  Zap,
  Activity,
  FileCheck2
} from 'lucide-react';
import { FACILITY_LIST, FacilityDetails } from '../constants';

interface AdminDashboardProps {
  onBack: () => void;
}

export interface CompletenessRecord {
  facility_id: string;
  facility_name: string;
  city?: string;
  state?: string;
  date: string;
  dar_status: 'COMPLETE' | 'PARTIAL' | 'MISSING';
  total_devices: number;
  computed_devices: number;
  complete_devices: number;
  ack_status: 'COMPLETE' | 'MISSING';
  ack_count: number;
  updated_at?: string;
}

export default function AdminDashboard({ onBack }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<'completeness' | 'fetcher'>('completeness');

  // Fetcher state
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>([]);
  const [facilitySearch, setFacilitySearch] = useState('');
  const [fetchTargetType, setFetchTargetType] = useState<'ALL' | 'DAR' | 'ACK'>('ALL');
  const [startDate, setStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  // Ingestion execution state
  const [ingesting, setIngesting] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [currentStatusMsg, setCurrentStatusMsg] = useState('');
  const [ingestionLogs, setIngestionLogs] = useState<string[]>([]);
  const [ingestionResult, setIngestionResult] = useState<any | null>(null);

  // Completeness Matrix state
  const [completenessRecords, setCompletenessRecords] = useState<CompletenessRecord[]>([]);
  const [loadingCompleteness, setLoadingCompleteness] = useState(false);
  const [completenessSearch, setCompletenessSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'MISSING_DAR' | 'MISSING_ACK' | 'COMPLETE'>('ALL');
  const [matrixStartDate, setMatrixStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toISOString().split('T')[0];
  });
  const [matrixEndDate, setMatrixEndDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [fetchingRowId, setFetchingRowId] = useState<string | null>(null);

  // Filtered facility list for selector
  const filteredFacilities = useMemo(() => {
    if (!facilitySearch.trim()) return FACILITY_LIST;
    const q = facilitySearch.toLowerCase();
    return FACILITY_LIST.filter(f => 
      f.name.toLowerCase().includes(q) || 
      f.city.toLowerCase().includes(q) || 
      f.state.toLowerCase().includes(q) || 
      f.id.toLowerCase().includes(q)
    );
  }, [facilitySearch]);

  const handleSelectAllFacilities = () => {
    setSelectedFacilityIds(FACILITY_LIST.map(f => f.id));
  };

  const handleDeselectAllFacilities = () => {
    setSelectedFacilityIds([]);
  };

  const toggleFacilitySelection = (id: string) => {
    setSelectedFacilityIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  // Preset Date Helper
  const setPresetDateRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    const startStr = start.toISOString().split('T')[0];
    const endStr = end.toISOString().split('T')[0];
    setStartDate(startStr);
    setEndDate(endStr);
    setMatrixStartDate(startStr);
    setMatrixEndDate(endStr);
  };

  // Load Completeness Records from API
  const loadCompletenessMatrix = async () => {
    setLoadingCompleteness(true);
    try {
      const res = await fetch(`/api/admin/completeness?startDate=${matrixStartDate}&endDate=${matrixEndDate}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.records)) {
        setCompletenessRecords(data.records);
      } else {
        console.error("Failed loading completeness records:", data);
      }
    } catch (err) {
      console.error("Error fetching completeness matrix:", err);
    } finally {
      setLoadingCompleteness(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'completeness') {
      loadCompletenessMatrix();
    }
  }, [activeTab, matrixStartDate, matrixEndDate]);

  // Handle single row on-demand fetch (DAR or ACK)
  const handleFetchSingleDayRow = async (facilityId: string, facilityName: string, dateStr: string, type: 'DAR' | 'ACK') => {
    const rowKey = `${facilityId}_${dateStr}_${type}`;
    setFetchingRowId(rowKey);
    try {
      const endpoint = type === 'DAR' ? '/api/admin/fetch-dar' : '/api/admin/fetch-ack';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          facilityIds: [facilityId],
          startDate: dateStr,
          endDate: dateStr
        })
      });
      const data = await res.json();
      if (data.success) {
        await loadCompletenessMatrix();
      } else {
        alert(`Failed to fetch ${type} for ${facilityName}: ${data.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error fetching ${type}: ${err.message || err}`);
    } finally {
      setFetchingRowId(null);
    }
  };

  // Helper: Select facilities with missing data based on current completeness evaluation
  const handleSelectMissingFacilities = (type: 'DAR' | 'ACK' | 'BOTH') => {
    const missingSet = new Set<string>();
    completenessRecords.forEach(r => {
      if (type === 'DAR' && r.dar_status !== 'COMPLETE') missingSet.add(r.facility_id);
      if (type === 'ACK' && r.ack_status !== 'COMPLETE') missingSet.add(r.facility_id);
      if (type === 'BOTH' && (r.dar_status !== 'COMPLETE' || r.ack_status !== 'COMPLETE')) missingSet.add(r.facility_id);
    });
    setSelectedFacilityIds(Array.from(missingSet));
  };

  // Handle Bulk Fetch directly from Completeness Matrix
  const handleBulkFetchFromMatrix = async () => {
    const missingRows = filteredCompletenessRecords.filter(r => r.dar_status !== 'COMPLETE' || r.ack_status !== 'COMPLETE');
    if (missingRows.length === 0) {
      alert("No missing data rows found in current filtered view!");
      return;
    }

    const uniqueFacilityIds: string[] = Array.from(new Set(missingRows.map(r => r.facility_id)));
    const dates = missingRows.map(r => r.date).sort();
    const minDate = dates[0];
    const maxDate = dates[dates.length - 1];

    if (!confirm(`Bulk Fetch missing DAR & ACK data for ${uniqueFacilityIds.length} facility(ies) between ${minDate} and ${maxDate}?`)) {
      return;
    }

    // Populate fetcher state and switch tab
    setSelectedFacilityIds(uniqueFacilityIds);
    setStartDate(minDate);
    setEndDate(maxDate);
    setFetchTargetType('ALL');
    setActiveTab('fetcher');

    // Trigger batch ingestion immediately
    setTimeout(() => {
      handleStartBatchIngestionWithParams(uniqueFacilityIds, minDate, maxDate, 'ALL');
    }, 100);
  };

  // Trigger batch ingestion with parameters
  const handleStartBatchIngestionWithParams = async (
    targetIds: string[], 
    startD: string, 
    endD: string, 
    targetType: 'ALL' | 'DAR' | 'ACK'
  ) => {
    const idsToRun = targetIds.length > 0 ? targetIds : FACILITY_LIST.map(f => f.id);
    if (idsToRun.length === 0) {
      alert("Please select at least one facility to fetch.");
      return;
    }

    setIngesting(true);
    setProgressPercent(2);
    setCurrentStatusMsg(`Initializing chunked bulk ingestion (${targetType}) for ${idsToRun.length} facilities...`);
    setIngestionLogs([
      `[${new Date().toLocaleTimeString()}] 🚀 Bulk Fetch Started`,
      `-> Target Data: ${targetType}`,
      `-> Total Facilities: ${idsToRun.length}`,
      `-> Date Range: ${startD} to ${endD}`
    ]);
    setIngestionResult(null);

    let aggregatedDarRecords = 0;
    let aggregatedAckAlerts = 0;
    let aggregatedDevices = 0;
    let processedFacilitiesTotal = 0;

    try {
      const CHUNK_SIZE = 4; // Process in chunks of 4 facilities for smooth execution & live feedback
      const totalChunks = Math.ceil(idsToRun.length / CHUNK_SIZE);

      for (let i = 0; i < idsToRun.length; i += CHUNK_SIZE) {
        const chunkIds = idsToRun.slice(i, i + CHUNK_SIZE);
        const chunkNum = Math.floor(i / CHUNK_SIZE) + 1;
        const currentPct = Math.round((chunkNum / totalChunks) * 100);

        setCurrentStatusMsg(`[Chunk ${chunkNum}/${totalChunks}] Fetching data for ${chunkIds.length} facilities (${currentPct}%)...`);

        // Fetch DAR
        if (targetType === 'DAR' || targetType === 'ALL') {
          const res = await fetch('/api/admin/fetch-dar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              facilityIds: chunkIds,
              startDate: startD,
              endDate: endD
            })
          });
          const darData = await res.json();
          if (darData.success) {
            aggregatedDarRecords += (darData.recordsCreated || 0);
            aggregatedDevices += (darData.totalDevices || 0);
            processedFacilitiesTotal += (darData.processedFacilities || 0);
            setIngestionLogs(prev => [
              ...prev,
              `[${new Date().toLocaleTimeString()}] ✅ Chunk ${chunkNum}/${totalChunks} DAR: ${darData.processedFacilities} facilities, ${darData.totalDevices} devices, ${darData.recordsCreated} records synced.`
            ]);
          } else {
            setIngestionLogs(prev => [
              ...prev,
              `[${new Date().toLocaleTimeString()}] ⚠️ Chunk ${chunkNum}/${totalChunks} DAR Error: ${darData.error}`
            ]);
          }
        }

        // Fetch ACK
        if (targetType === 'ACK' || targetType === 'ALL') {
          const res = await fetch('/api/admin/fetch-ack', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              facilityIds: chunkIds,
              startDate: startD,
              endDate: endD
            })
          });
          const ackData = await res.json();
          if (ackData.success) {
            aggregatedAckAlerts += (ackData.totalAlertsFetched || 0);
            setIngestionLogs(prev => [
              ...prev,
              `[${new Date().toLocaleTimeString()}] ✅ Chunk ${chunkNum}/${totalChunks} ACK: ${ackData.processedFacilities} facilities, ${ackData.totalAlertsFetched} alerts fetched.`
            ]);
          } else {
            setIngestionLogs(prev => [
              ...prev,
              `[${new Date().toLocaleTimeString()}] ⚠️ Chunk ${chunkNum}/${totalChunks} ACK Error: ${ackData.error}`
            ]);
          }
        }

        setProgressPercent(currentPct);
      }

      setProgressPercent(100);
      setCurrentStatusMsg(`🎉 Bulk ingestion complete! All records saved to Firestore.`);
      setIngestionResult({
        processedFacilities: processedFacilitiesTotal || idsToRun.length,
        totalDevices: aggregatedDevices,
        recordsCreated: aggregatedDarRecords,
        alertsFetched: aggregatedAckAlerts
      });
      setIngestionLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] 🎉 Bulk Job Finished Successfully!`,
        `-> Total Facilities Processed: ${idsToRun.length}`,
        `-> Total Devices Checked: ${aggregatedDevices}`,
        `-> DAR Hourly Records Created: ${aggregatedDarRecords}`,
        `-> ACK Alerts Fetched: ${aggregatedAckAlerts}`,
        `-> Status: Permanently Stored in Firestore DB`
      ]);

      // Reload matrix table
      await loadCompletenessMatrix();
    } catch (err: any) {
      setCurrentStatusMsg(`Batch ingestion failed: ${err.message || err}`);
      setIngestionLogs(prev => [
        ...prev,
        `[${new Date().toLocaleTimeString()}] ❌ Network/Server exception: ${err.message || err}`
      ]);
    } finally {
      setIngesting(false);
    }
  };

  const handleStartBatchIngestion = () => {
    const idsToRun = selectedFacilityIds.length > 0 ? selectedFacilityIds : FACILITY_LIST.map(f => f.id);
    handleStartBatchIngestionWithParams(idsToRun, startDate, endDate, fetchTargetType);
  };

  // Filter completeness records
  const filteredCompletenessRecords = useMemo(() => {
    return completenessRecords.filter(r => {
      // Text search
      if (completenessSearch.trim()) {
        const q = completenessSearch.toLowerCase();
        const nameMatch = r.facility_name.toLowerCase().includes(q);
        const cityMatch = (r.city || '').toLowerCase().includes(q);
        const stateMatch = (r.state || '').toLowerCase().includes(q);
        const dateMatch = r.date.includes(q);
        if (!nameMatch && !cityMatch && !stateMatch && !dateMatch) return false;
      }
      // Status filter
      if (statusFilter === 'MISSING_DAR' && r.dar_status === 'COMPLETE') return false;
      if (statusFilter === 'MISSING_ACK' && r.ack_status === 'COMPLETE') return false;
      if (statusFilter === 'COMPLETE' && (r.dar_status !== 'COMPLETE' || r.ack_status !== 'COMPLETE')) return false;

      return true;
    });
  }, [completenessRecords, completenessSearch, statusFilter]);

  // Overall metrics
  const totalEvaluated = completenessRecords.length;
  const completeDarCount = completenessRecords.filter(r => r.dar_status === 'COMPLETE').length;
  const partialDarCount = completenessRecords.filter(r => r.dar_status === 'PARTIAL').length;
  const missingDarCount = completenessRecords.filter(r => r.dar_status === 'MISSING').length;
  const completeAckCount = completenessRecords.filter(r => r.ack_status === 'COMPLETE').length;
  const missingAckCount = completenessRecords.filter(r => r.ack_status === 'MISSING').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur sticky top-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className="p-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              title="Go Back"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white">DAR & ACK Admin Manager</h1>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                  <Database size={12} /> Firebase Firestore
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Fetch and permanently ingest facility DAR telemetry into Firestore, and verify day-wise data completeness.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                window.location.pathname = '/darhourly';
              }}
              className="px-3.5 py-2 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/30 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
            >
              <Activity size={14} /> Open DAR Hourly View (/darhourly)
            </button>
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="border-b border-slate-800 bg-slate-900/50 px-6">
        <div className="max-w-7xl mx-auto flex gap-4">
          <button
            onClick={() => setActiveTab('completeness')}
            className={`py-3.5 px-4 text-xs font-bold uppercase tracking-wider border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'completeness'
                ? 'border-cyan-400 text-cyan-400 bg-cyan-950/20'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCheck2 size={15} /> Data Completeness Matrix (DAR & Ack)
          </button>
          <button
            onClick={() => setActiveTab('fetcher')}
            className={`py-3.5 px-4 text-xs font-bold uppercase tracking-wider border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'fetcher'
                ? 'border-cyan-400 text-cyan-400 bg-cyan-950/20'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Zap size={15} /> Batch DAR Data Fetcher & Ingester
          </button>
        </div>
      </div>

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {/* TAB 1: DATA COMPLETENESS MATRIX */}
        {activeTab === 'completeness' && (
          <div className="space-y-6">
            {/* Filter Bar */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
                  <Calendar size={14} className="text-cyan-400" />
                  <span className="text-xs text-slate-400 font-medium">From:</span>
                  <input
                    type="date"
                    value={matrixStartDate}
                    onChange={(e) => setMatrixStartDate(e.target.value)}
                    className="bg-transparent text-xs text-white outline-none font-mono"
                  />
                  <span className="text-xs text-slate-400 font-medium ml-1">To:</span>
                  <input
                    type="date"
                    value={matrixEndDate}
                    onChange={(e) => setMatrixEndDate(e.target.value)}
                    className="bg-transparent text-xs text-white outline-none font-mono"
                  />
                </div>

                <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1">
                  <button
                    onClick={() => setPresetDateRange(3)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    3 Days
                  </button>
                  <button
                    onClick={() => setPresetDateRange(7)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    7 Days
                  </button>
                  <button
                    onClick={() => setPresetDateRange(14)}
                    className="px-2.5 py-1 text-[11px] font-medium rounded text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  >
                    14 Days
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-end">
                <div className="relative flex-1 sm:w-64">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search facility name, city, state..."
                    value={completenessSearch}
                    onChange={(e) => setCompletenessSearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500 transition"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="MISSING_DAR">Missing DAR Only</option>
                  <option value="MISSING_ACK">Missing ACK Only</option>
                  <option value="COMPLETE">100% Complete Only</option>
                </select>

                <button
                  onClick={handleBulkFetchFromMatrix}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-cyan-950/50"
                  title="Bulk fetch all missing DAR & ACK rows currently shown in table"
                >
                  <Zap size={13} /> Bulk Fetch Missing
                </button>

                <button
                  onClick={loadCompletenessMatrix}
                  disabled={loadingCompleteness}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer border border-slate-700 disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loadingCompleteness ? 'animate-spin' : ''} />
                  Refresh
                </button>
              </div>
            </div>

            {/* Summary Metrics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-4">
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Evaluated</p>
                <p className="text-2xl font-mono font-bold text-white mt-1">{totalEvaluated}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Facility-Day Rows</p>
              </div>

              <div className="bg-slate-900/60 border border-emerald-500/20 rounded-xl p-4">
                <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                  <CheckCircle2 size={12} /> Complete DAR Days
                </p>
                <p className="text-2xl font-mono font-bold text-emerald-400 mt-1">
                  {completeDarCount} <span className="text-xs text-slate-400 font-normal">({totalEvaluated > 0 ? Math.round((completeDarCount / totalEvaluated) * 100) : 0}%)</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{partialDarCount} Partial, {missingDarCount} Missing</p>
              </div>

              <div className="bg-slate-900/60 border border-purple-500/20 rounded-xl p-4">
                <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider flex items-center gap-1">
                  <CheckCircle2 size={12} /> Complete ACK Days
                </p>
                <p className="text-2xl font-mono font-bold text-purple-300 mt-1">
                  {completeAckCount} <span className="text-xs text-slate-400 font-normal">({totalEvaluated > 0 ? Math.round((completeAckCount / totalEvaluated) * 100) : 0}%)</span>
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">{missingAckCount} Days Missing Ack</p>
              </div>

              <div className="bg-slate-900/60 border border-rose-500/20 rounded-xl p-4">
                <p className="text-xs font-semibold text-rose-400 uppercase tracking-wider flex items-center gap-1">
                  <AlertTriangle size={12} /> Missing Data Days
                </p>
                <p className="text-2xl font-mono font-bold text-rose-400 mt-1">
                  {missingDarCount + missingAckCount}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Requires Ingestion</p>
              </div>
            </div>

            {/* Matrix Table */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Building2 size={16} className="text-cyan-400" /> Facility Daily Telemetry Completeness
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Showing day-wise breakdown of DAR computation and ACK alert tracking stored permanently in Firestore.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  Showing {filteredCompletenessRecords.length} / {completenessRecords.length} records
                </span>
              </div>

              {loadingCompleteness ? (
                <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center gap-3">
                  <RefreshCw className="animate-spin text-cyan-400 w-6 h-6" />
                  <p className="text-sm font-medium">Evaluating facility database completeness from Firestore & SQLite...</p>
                </div>
              ) : filteredCompletenessRecords.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-semibold text-slate-200">No records found matching filters</p>
                  <p className="text-xs text-slate-500 mt-1">Try expanding the date range above or clearing search query.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/80 text-slate-400 font-mono border-b border-slate-800 uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Facility Name</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-center">Total Devices</th>
                        <th className="py-3 px-4 text-center">DAR Telemetry Status</th>
                        <th className="py-3 px-4 text-center">ACK Alerts Status</th>
                        <th className="py-3 px-4 text-center">Firestore DB Sync</th>
                        <th className="py-3 px-4 text-right">Quick Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono text-xs bg-slate-900/40">
                      {filteredCompletenessRecords.map((r) => {
                        const rowKey = `${r.facility_id}_${r.date}`;
                        const isRowFetching = fetchingRowId === rowKey;

                        return (
                          <tr key={rowKey} className="hover:bg-slate-800/40 transition">
                            <td className="py-3 px-4 font-sans font-medium text-slate-200">
                              <div className="font-bold text-white text-xs">{r.facility_name}</div>
                              {(r.city || r.state) && (
                                <div className="text-[11px] text-slate-400">{r.city}, {r.state}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono text-slate-300 font-semibold">{r.date}</td>
                            <td className="py-3 px-4 text-center font-mono font-bold text-slate-200">{r.total_devices}</td>

                            {/* DAR Status */}
                            <td className="py-3 px-4 text-center">
                              {r.dar_status === 'COMPLETE' ? (
                                <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                                  <CheckCircle2 size={12} /> Complete ({r.complete_devices}/{r.total_devices})
                                </span>
                              ) : r.dar_status === 'PARTIAL' ? (
                                <span className="inline-flex items-center gap-1.5 bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                                  <AlertTriangle size={12} /> Partial ({r.computed_devices}/{r.total_devices})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 bg-rose-500/15 text-rose-300 border border-rose-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                                  <XCircle size={12} /> Missing (0/{r.total_devices})
                                </span>
                              )}
                            </td>

                            {/* ACK Status */}
                            <td className="py-3 px-4 text-center">
                              {r.ack_status === 'COMPLETE' ? (
                                <span className="inline-flex items-center gap-1.5 bg-purple-500/15 text-purple-300 border border-purple-500/40 text-[11px] font-bold px-2.5 py-0.5 rounded-full">
                                  <CheckCircle2 size={12} /> Complete ({r.ack_count} alerts)
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 bg-slate-800 text-slate-400 border border-slate-700 text-[11px] font-medium px-2.5 py-0.5 rounded-full">
                                  <XCircle size={12} /> No Ack Data
                                </span>
                              )}
                            </td>

                            {/* Firestore Status */}
                            <td className="py-3 px-4 text-center">
                              <span className="text-[11px] text-emerald-400 font-semibold inline-flex items-center gap-1">
                                <Database size={11} /> Saved
                              </span>
                            </td>

                            {/* Quick Action */}
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleFetchSingleDayRow(r.facility_id, r.facility_name, r.date, 'DAR')}
                                  disabled={isRowFetching}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                                    r.dar_status === 'COMPLETE'
                                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                      : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md'
                                  } disabled:opacity-50`}
                                >
                                  {fetchingRowId === `${r.facility_id}_${r.date}_DAR` ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <Zap size={11} />
                                  )}
                                  {r.dar_status === 'COMPLETE' ? 'Re-fetch DAR' : 'Fetch DAR'}
                                </button>

                                <button
                                  onClick={() => handleFetchSingleDayRow(r.facility_id, r.facility_name, r.date, 'ACK')}
                                  disabled={isRowFetching}
                                  className={`px-2 py-1 rounded text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                                    r.ack_status === 'COMPLETE'
                                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                                      : 'bg-purple-600 hover:bg-purple-500 text-white shadow-md'
                                  } disabled:opacity-50`}
                                >
                                  {fetchingRowId === `${r.facility_id}_${r.date}_ACK` ? (
                                    <RefreshCw size={11} className="animate-spin" />
                                  ) : (
                                    <CheckCircle2 size={11} />
                                  )}
                                  {r.ack_status === 'COMPLETE' ? 'Re-fetch ACK' : 'Fetch ACK'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: BATCH DAR DATA FETCHER */}
        {activeTab === 'fetcher' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left Column: Facility & Date Configuration */}
            <div className="lg:col-span-1 space-y-6">
              {/* Facility Selector Box */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Building2 size={16} className="text-cyan-400" /> Select Target Facilities
                  </h3>
                  <span className="text-xs font-mono text-cyan-400 font-bold">
                    {selectedFacilityIds.length > 0 ? `${selectedFacilityIds.length} Selected` : 'All (46)'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleSelectAllFacilities}
                      className="text-[11px] text-cyan-400 hover:underline font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <CheckSquare size={11} /> Select All
                    </button>
                    <button
                      onClick={handleDeselectAllFacilities}
                      className="text-[11px] text-slate-400 hover:underline font-semibold cursor-pointer flex items-center gap-1"
                    >
                      <Square size={11} /> Clear
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleSelectMissingFacilities('DAR')}
                      className="text-[10px] bg-cyan-950/80 text-cyan-300 border border-cyan-800/80 hover:border-cyan-500 px-2 py-0.5 rounded font-semibold cursor-pointer"
                      title="Select only facilities with missing DAR telemetry"
                    >
                      Missing DAR
                    </button>
                    <button
                      onClick={() => handleSelectMissingFacilities('ACK')}
                      className="text-[10px] bg-purple-950/80 text-purple-300 border border-purple-800/80 hover:border-purple-500 px-2 py-0.5 rounded font-semibold cursor-pointer"
                      title="Select only facilities with missing ACK alerts"
                    >
                      Missing ACK
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search size={14} className="absolute left-3 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search facility name or location..."
                    value={facilitySearch}
                    onChange={(e) => setFacilitySearch(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="max-h-60 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                  {filteredFacilities.map((f) => {
                    const isSelected = selectedFacilityIds.includes(f.id);
                    return (
                      <div
                        key={f.id}
                        onClick={() => toggleFacilitySelection(f.id)}
                        className={`p-2 rounded-lg border text-xs cursor-pointer transition flex items-center justify-between ${
                          isSelected
                            ? 'bg-cyan-950/40 border-cyan-500/40 text-cyan-200'
                            : 'bg-slate-950/50 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="font-semibold">{f.name}</div>
                          <div className="text-[10px] text-slate-500">{f.city}, {f.state}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          className="accent-cyan-500 pointer-events-none"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Data Type Target Selector Box */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-2.5 flex items-center gap-2">
                  <Database size={16} className="text-purple-400" /> Ingestion Target Data
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => setFetchTargetType('ALL')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition cursor-pointer flex flex-col items-center gap-1 ${
                      fetchTargetType === 'ALL'
                        ? 'bg-gradient-to-r from-cyan-950 to-purple-950 border-cyan-500 text-white shadow-lg'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Zap size={14} className="text-cyan-400" />
                    Both (DAR & ACK)
                  </button>

                  <button
                    onClick={() => setFetchTargetType('DAR')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition cursor-pointer flex flex-col items-center gap-1 ${
                      fetchTargetType === 'DAR'
                        ? 'bg-cyan-950/80 border-cyan-500 text-cyan-300 shadow-lg'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Zap size={14} className="text-cyan-400" />
                    DAR Telemetry
                  </button>

                  <button
                    onClick={() => setFetchTargetType('ACK')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition cursor-pointer flex flex-col items-center gap-1 ${
                      fetchTargetType === 'ACK'
                        ? 'bg-purple-950/80 border-purple-500 text-purple-300 shadow-lg'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <CheckCircle2 size={14} className="text-purple-400" />
                    ACK Alerts
                  </button>
                </div>
              </div>

              {/* Date Range Selector Box */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-bold text-white border-b border-slate-800 pb-3 flex items-center gap-2">
                  <Calendar size={16} className="text-cyan-400" /> Date Range Selection
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Start Date</label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">End Date</label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-500 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setPresetDateRange(1)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-slate-300 transition cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    onClick={() => setPresetDateRange(3)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-slate-300 transition cursor-pointer"
                  >
                    Last 3 Days
                  </button>
                  <button
                    onClick={() => setPresetDateRange(7)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-slate-300 transition cursor-pointer"
                  >
                    Last 7 Days
                  </button>
                  <button
                    onClick={() => setPresetDateRange(14)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-slate-300 transition cursor-pointer"
                  >
                    Last 14 Days
                  </button>
                  <button
                    onClick={() => setPresetDateRange(30)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded text-slate-300 transition cursor-pointer"
                  >
                    Last 30 Days
                  </button>
                </div>
              </div>

              {/* Start Ingestion Button */}
              <button
                onClick={handleStartBatchIngestion}
                disabled={ingesting}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold text-sm shadow-xl shadow-cyan-950/50 flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 border border-cyan-400/40"
              >
                {ingesting ? (
                  <>
                    <RefreshCw className="animate-spin w-4 h-4" /> Executing Chunked Bulk Ingestion...
                  </>
                ) : (
                  <>
                    <Play size={16} /> Bulk Fetch & Store {fetchTargetType === 'ALL' ? 'DAR & ACK Data' : fetchTargetType === 'DAR' ? 'DAR Telemetry' : 'ACK Alerts'}
                  </>
                )}
              </button>
            </div>

            {/* Right Column: Execution Progress & Real-time Console */}
            <div className="lg:col-span-2 space-y-6">
              {/* Progress & Status Card */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Activity size={16} className="text-cyan-400" /> Execution Status & Progress
                  </h3>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                    ingesting 
                      ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 animate-pulse'
                      : ingestionResult 
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400'
                  }`}>
                    {ingesting ? 'Running Ingestion' : ingestionResult ? 'Ingestion Complete' : 'Idle'}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono text-slate-400">
                    <span>{currentStatusMsg || 'Ready to trigger batch fetch job.'}</span>
                    <span className="font-bold text-cyan-400">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-slate-950 rounded-full h-2.5 border border-slate-800 overflow-hidden">
                    <div
                      className="bg-cyan-500 h-2.5 transition-all duration-300 rounded-full"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {ingestionResult && (
                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg text-center">
                      <p className="text-[11px] text-slate-400 uppercase">Facilities</p>
                      <p className="text-lg font-mono font-bold text-white">{ingestionResult.processedFacilities}</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg text-center">
                      <p className="text-[11px] text-slate-400 uppercase">Devices</p>
                      <p className="text-lg font-mono font-bold text-cyan-400">{ingestionResult.totalDevices}</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 p-3 rounded-lg text-center">
                      <p className="text-[11px] text-slate-400 uppercase">Hourly Records Synced</p>
                      <p className="text-lg font-mono font-bold text-emerald-400">{ingestionResult.recordsCreated}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Execution Console Logs */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-800 bg-slate-950 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <Terminal size={14} className="text-cyan-400" /> Real-time Execution Output
                  </h3>
                  <button
                    onClick={() => setIngestionLogs([])}
                    className="text-[11px] text-slate-500 hover:text-slate-300 transition"
                  >
                    Clear Console
                  </button>
                </div>
                <div className="p-4 font-mono text-xs text-slate-300 bg-slate-950 h-80 overflow-y-auto space-y-1 custom-scrollbar">
                  {ingestionLogs.length === 0 ? (
                    <p className="text-slate-600 italic">No execution logs generated yet. Select facilities and click "Fetch & Store DAR Telemetry" above.</p>
                  ) : (
                    ingestionLogs.map((log, idx) => (
                      <div key={idx} className="whitespace-pre-wrap leading-relaxed border-b border-slate-900/50 pb-0.5">
                        {log}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
