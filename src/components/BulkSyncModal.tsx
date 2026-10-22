import React, { useState } from 'react';
import { 
  X, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  Calendar, 
  Building2, 
  Layers, 
  Zap, 
  Database,
  Search,
  Check
} from 'lucide-react';
import { FACILITY_LIST } from '../constants';

interface BulkSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncComplete?: () => void;
}

export default function BulkSyncModal({ isOpen, onClose, onSyncComplete }: BulkSyncModalProps) {
  if (!isOpen) return null;

  // Form State
  const [syncType, setSyncType] = useState<'ACK' | 'DAR'>('ACK');
  const [fetchOperationalIssue, setFetchOperationalIssue] = useState<boolean>(true);
  const [onlyOperationalIssues, setOnlyOperationalIssues] = useState<boolean>(false);
  
  // Date Range State (Default: Last 7 Days)
  const defaultEnd = new Date().toISOString().split('T')[0];
  const defaultStart = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return d.toISOString().split('T')[0];
  })();

  const [startDate, setStartDate] = useState<string>(defaultStart);
  const [endDate, setEndDate] = useState<string>(defaultEnd);

  // Facility Selection State
  const [facilitySearch, setFacilitySearch] = useState('');
  const [selectedFacilityIds, setSelectedFacilityIds] = useState<string[]>(FACILITY_LIST.map(f => f.id));

  // Execution State
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [currentStep, setCurrentStep] = useState<string>('');
  const [logs, setLogs] = useState<string[]>([]);
  const [syncSummary, setSyncSummary] = useState<{
    ackAlerts: number;
    darRecords: number;
    processedFacilities: number;
    datesCount: number;
  } | null>(null);

  // Filtered Facilities list
  const filteredFacilities = FACILITY_LIST.filter(f => 
    f.name.toLowerCase().includes(facilitySearch.toLowerCase()) || 
    f.id.toLowerCase().includes(facilitySearch.toLowerCase())
  );

  const handleSelectAllFacilities = () => {
    if (selectedFacilityIds.length === FACILITY_LIST.length) {
      setSelectedFacilityIds([]);
    } else {
      setSelectedFacilityIds(FACILITY_LIST.map(f => f.id));
    }
  };

  const handleToggleFacility = (id: string) => {
    setSelectedFacilityIds(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const applyPreset = (days: number) => {
    const end = new Date().toISOString().split('T')[0];
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    setStartDate(start.toISOString().split('T')[0]);
    setEndDate(end);
  };

  const addLog = (msg: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString(undefined, { timeZone: 'UTC' })} UTC] ${msg}`]);
  };

  const handleStopSync = async () => {
    try {
      addLog("Sending STOP request to backend...");
      await fetch('/api/admin/stop-sync', { method: 'POST' });
      addLog("🛑 Stop request sent. Halting synchronization...");
      setIsProcessing(false);
    } catch (err: any) {
      addLog(`Failed to stop sync: ${err.message}`);
    }
  };

  const handleStartSync = async () => {
    if (selectedFacilityIds.length === 0) {
      alert("Please select at least one facility to synchronize.");
      return;
    }

    setIsProcessing(true);
    setProgressPercent(5);
    setLogs([]);
    setSyncSummary(null);

    const targetFacilities = selectedFacilityIds;
    addLog(`Initiating Bulk Sync: ${syncType} mode for ${targetFacilities.length} facilities.`);
    addLog(`Date Range: ${startDate} to ${endDate}`);

    let totalAck = 0;
    let totalDar = 0;

    try {
      // 1. If ACK
      if (syncType === 'ACK') {
        setCurrentStep("Syncing Alert Acknowledgments (ACK)...");
        setProgressPercent(20);
        addLog("Sending request to backend /api/admin/fetch-ack...");

        const ackRes = await fetch('/api/admin/fetch-ack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            facilityIds: targetFacilities,
            startDate,
            endDate
          })
        });

        if (ackRes.ok) {
          const ackData = await ackRes.json();
          totalAck = ackData.alertsFetched || 0;
          addLog(`✓ ACK Sync Complete: ${totalAck.toLocaleString()} alerts cached across ${ackData.processedFacilities || targetFacilities.length} facilities.`);
        } else {
          const errText = await ackRes.text();
          addLog(`⚠ ACK Sync Warning: Backend returned status ${ackRes.status} (${errText})`);
        }
      }

      setProgressPercent(50);

      // 2. If DAR
      if (syncType === 'DAR') {
        setCurrentStep("Computing & Storing Device Activity Report (DAR)...");
        setProgressPercent(60);
        addLog("Sending request to backend /api/admin/fetch-dar...");

        const darRes = await fetch('/api/admin/fetch-dar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            facilityIds: targetFacilities,
            startDate,
            endDate,
            fetchOperationalIssue,
            onlyOperationalIssues
          })
        });

        if (darRes.ok) {
          const darData = await darRes.json();
          totalDar = darData.recordsCreated || 0;
          addLog(`✓ DAR Sync Complete: ${totalDar.toLocaleString()} hourly records generated & saved.`);
        } else {
          const errText = await darRes.text();
          addLog(`⚠ DAR Sync Warning: Backend returned status ${darRes.status} (${errText})`);
        }
      }

      setProgressPercent(100);
      setCurrentStep("Bulk Sync Complete!");
      addLog("All requested datasets successfully written and cached in database.");

      const datesCount = Math.max(1, Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / (1000 * 3600 * 24)) + 1);

      setSyncSummary({
        ackAlerts: totalAck,
        darRecords: totalDar,
        processedFacilities: targetFacilities.length,
        datesCount
      });

      if (onSyncComplete) {
        onSyncComplete();
      }
    } catch (err: any) {
      addLog(`❌ Sync Error: ${err.message || "Network failure during sync"}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col my-8">
        
        {/* Header */}
        <div className="p-6 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
              <Database size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                Bulk Data Ingestion & Sync
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono border border-cyan-500/30">
                  Fast DB Ingestion
                </span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Fetch and cache Alert Acknowledgments (ACK) and Device Activity Report (DAR) data directly into database storage.
              </p>
            </div>
          </div>
          
          <button 
            onClick={onClose}
            disabled={isProcessing}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">

          {/* 1. Sync Type Selector */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
              <Layers size={14} className="text-cyan-400" />
              1. Select Target Data Source
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSyncType('ACK')}
                disabled={isProcessing}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  syncType === 'ACK'
                    ? 'bg-purple-950/40 border-purple-500/80 ring-2 ring-purple-500/30 text-white'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm text-purple-300">Alert ACK Data</span>
                    {syncType === 'ACK' && <Check size={16} className="text-purple-400" />}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Fetches alert notification response times, open/action logs, and status history.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSyncType('DAR')}
                disabled={isProcessing}
                className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                  syncType === 'DAR'
                    ? 'bg-cyan-950/40 border-cyan-500/80 ring-2 ring-cyan-500/30 text-white'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800 hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-sm text-cyan-300">DAR Hourly Data</span>
                    {syncType === 'DAR' && <Check size={16} className="text-cyan-400" />}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Computes hourly device vitals, occupancy, uptime, and upload status metrics.
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* 2. Date Range Picker */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Calendar size={14} className="text-cyan-400" />
                2. Target Date Range
              </label>

              {/* Quick Presets */}
              <div className="flex items-center gap-1.5">
                <button 
                  type="button" 
                  onClick={() => applyPreset(1)}
                  disabled={isProcessing}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                >
                  Today
                </button>
                <button 
                  type="button" 
                  onClick={() => applyPreset(3)}
                  disabled={isProcessing}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                >
                  Last 3 Days
                </button>
                <button 
                  type="button" 
                  onClick={() => applyPreset(7)}
                  disabled={isProcessing}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                >
                  Last 7 Days
                </button>
                <button 
                  type="button" 
                  onClick={() => applyPreset(30)}
                  disabled={isProcessing}
                  className="px-2.5 py-1 text-xs rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
                >
                  Last 30 Days
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Start Date</label>
                <input 
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  disabled={isProcessing}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">End Date</label>
                <input 
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  disabled={isProcessing}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>
          </div>

          {/* 3. Facility Selection */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Building2 size={14} className="text-cyan-400" />
                3. Facilities / Organizations ({selectedFacilityIds.length} / {FACILITY_LIST.length} selected)
              </label>

              <button 
                type="button" 
                onClick={handleSelectAllFacilities}
                disabled={isProcessing}
                className="text-xs text-cyan-400 hover:text-cyan-300 font-medium transition-colors cursor-pointer"
              >
                {selectedFacilityIds.length === FACILITY_LIST.length ? 'Deselect All' : 'Select All Facilities'}
              </button>
            </div>

            {/* Search Box */}
            <div className="relative mb-2">
              <Search size={14} className="absolute left-3 top-3 text-slate-500" />
              <input 
                type="text"
                placeholder="Search facility name or ID..."
                value={facilitySearch}
                onChange={(e) => setFacilitySearch(e.target.value)}
                disabled={isProcessing}
                className="w-full bg-slate-800/80 border border-slate-700/80 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>

            {/* Facility Checkbox Grid */}
            <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 max-h-44 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2 custom-scrollbar">
              {filteredFacilities.map((fac) => {
                const isSelected = selectedFacilityIds.includes(fac.id);
                return (
                  <label 
                    key={fac.id} 
                    className={`flex items-center gap-2.5 p-2 rounded-lg cursor-pointer transition-colors text-xs ${
                      isSelected 
                        ? 'bg-slate-800/90 text-slate-200 font-medium' 
                        : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-300'
                    }`}
                  >
                    <input 
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => handleToggleFacility(fac.id)}
                      disabled={isProcessing}
                      className="rounded border-slate-700 bg-slate-800 text-cyan-500 focus:ring-cyan-500/20"
                    />
                    <span className="truncate">{fac.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 4. DAR Options (Conditional) */}
          {syncType === 'DAR' && (
            <div className="p-4 bg-slate-950/40 border border-slate-800 rounded-xl space-y-4">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                <Zap size={14} className="text-cyan-400" />
                4. DAR Optimization Options (Save OpenObserve API Traffic)
              </label>

              <div className="space-y-3">
                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={fetchOperationalIssue}
                    onChange={(e) => setFetchOperationalIssue(e.target.checked)}
                    disabled={isProcessing}
                    className="mt-1 rounded border-slate-700 bg-slate-800 text-cyan-500 focus:ring-cyan-500/20 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Fetch Operational Issue (Requires OpenObserve Logs Queries)
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      Queries OpenObserve to diagnose root causes (e.g., Bed Unoccupied, Low Vitals, Offline). Turn off to run simple, high-speed pairing-only syncs.
                    </span>
                  </div>
                </label>

                <label className={`flex items-start gap-3 cursor-pointer select-none transition-opacity ${!fetchOperationalIssue ? 'opacity-40 pointer-events-none' : ''}`}>
                  <input
                    type="checkbox"
                    checked={onlyOperationalIssues}
                    onChange={(e) => setOnlyOperationalIssues(e.target.checked)}
                    disabled={isProcessing || !fetchOperationalIssue}
                    className="mt-1 rounded border-slate-700 bg-slate-800 text-cyan-500 focus:ring-cyan-500/20 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-semibold text-slate-200 block">
                      Only Fetch Telemetry for Paired Devices (Extreme Optimization)
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-0.5">
                      Checks pairing first. If a device has never been paired, skips fetching telemetry logs entirely and automatically marks as UNPAIRED, saving up to 80% log-fetching volume.
                    </span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Progress & Logs Area */}
          {(isProcessing || logs.length > 0 || syncSummary) && (
            <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-3">
              {isProcessing && (
                <div>
                  <div className="flex justify-between items-center text-xs font-semibold mb-1.5">
                    <span className="text-cyan-400 flex items-center gap-2">
                      <RefreshCw size={12} className="animate-spin" />
                      {currentStep}
                    </span>
                    <span className="text-slate-400 font-mono">{progressPercent}%</span>
                  </div>
                  <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-gradient-to-r from-cyan-500 to-emerald-500 h-full transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Console Logs Box */}
              {logs.length > 0 && (
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 max-h-36 overflow-y-auto font-mono text-[11px] text-slate-300 space-y-1">
                  {logs.map((log, idx) => (
                    <div key={idx} className={log.includes('✓') ? 'text-emerald-400' : log.includes('⚠') ? 'text-amber-400' : ''}>
                      {log}
                    </div>
                  ))}
                </div>
              )}

              {/* Summary Results */}
              {syncSummary && (
                <div className="p-3 bg-emerald-950/30 border border-emerald-500/30 rounded-lg flex items-center justify-between text-xs text-emerald-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-400" />
                    <span>
                      Sync finished successfully across <strong>{syncSummary.processedFacilities}</strong> facilities!
                    </span>
                  </div>
                  <div className="flex gap-4 font-mono text-[11px]">
                    {syncSummary.ackAlerts > 0 && <span>ACK: {syncSummary.ackAlerts.toLocaleString()} alerts</span>}
                    {syncSummary.darRecords > 0 && <span>DAR: {syncSummary.darRecords.toLocaleString()} hourly records</span>}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-6 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
          <div className="text-xs text-slate-400 flex items-center gap-2">
            <Zap size={14} className="text-amber-400" />
            <span>Targeting <strong>{selectedFacilityIds.length}</strong> facilities over selected date range.</span>
          </div>

          <div className="flex items-center gap-3">
            {isProcessing ? (
              <button
                type="button"
                onClick={handleStopSync}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-lg shadow-rose-600/30 transition-all flex items-center gap-2 cursor-pointer"
              >
                <X size={14} />
                Stop Sync
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleStartSync}
                  disabled={selectedFacilityIds.length === 0}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 text-xs font-bold shadow-lg shadow-cyan-500/20 transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <Database size={14} />
                  Start Bulk Sync
                </button>
              </>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
