import React, { useState, useEffect } from 'react';
import { 
  X, 
  Sparkles, 
  Activity, 
  Bed, 
  CheckCircle2, 
  AlertTriangle, 
  AlertOctagon, 
  HelpCircle, 
  Clock, 
  Cpu, 
  RefreshCw, 
  Layers, 
  Wifi, 
  Search, 
  ShieldCheck, 
  ChevronRight,
  Info,
  Sliders,
  ExternalLink
} from 'lucide-react';
import { SmartRcaOutcome } from '../types';

interface SmartIssueRCAModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDeviceName?: string;
  initialRecorderId?: string;
}

export const SmartIssueRCAModal: React.FC<SmartIssueRCAModalProps> = ({
  isOpen,
  onClose,
  initialDeviceName = '',
  initialRecorderId = ''
}) => {
  const [deviceName, setDeviceName] = useState(initialDeviceName);
  const [recorderId, setRecorderId] = useState(initialRecorderId);
  const [windowHours, setWindowHours] = useState<number>(24);
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<SmartRcaOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'hourly' | 'logs'>('overview');

  useEffect(() => {
    if (initialDeviceName) setDeviceName(initialDeviceName);
    if (initialRecorderId) setRecorderId(initialRecorderId);
  }, [initialDeviceName, initialRecorderId]);

  useEffect(() => {
    if (isOpen && (initialDeviceName || initialRecorderId)) {
      runAnalysis(initialDeviceName || deviceName, initialRecorderId || recorderId, windowHours);
    }
  }, [isOpen]);

  const runAnalysis = async (targetDev?: string, targetRec?: string, hours?: number) => {
    const dev = (targetDev !== undefined ? targetDev : deviceName).trim();
    const rec = (targetRec !== undefined ? targetRec : recorderId).trim();
    const h = hours || windowHours;

    if (!dev && !rec) {
      setError('Please provide a Device Name or Recorder ID to run the Smart RCA tool.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/smart-issue-rca?deviceName=${encodeURIComponent(dev)}&recorderId=${encodeURIComponent(rec)}&windowHours=${h}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP error ${res.status}`);
      }
      const outcome: SmartRcaOutcome = await res.json();
      setData(outcome);
    } catch (err: any) {
      console.error('Smart RCA fetch error:', err);
      setError(err.message || 'Failed to analyze device telemetry');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const getStatusBadge = () => {
    if (!data) return null;

    if (data.status === 'NO_ISSUE' || data.primaryIssueCode === 'HEALTHY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          No Issue / Nominal
        </span>
      );
    }

    if (data.status === 'PATIENT_NOT_ON_BED' || data.primaryIssueCode === 'PATIENT_NOT_ON_BED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-blue-500/10 text-blue-600 border border-blue-500/20">
          <Bed className="w-3.5 h-3.5" />
          Patient Not On Bed
        </span>
      );
    }

    const isCritical = data.severity === 'CRITICAL' || data.severity === 'HIGH';
    return (
      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
        isCritical 
          ? 'bg-rose-500/10 text-rose-600 border border-rose-500/20' 
          : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
      }`}>
        <AlertOctagon className="w-3.5 h-3.5" />
        Issue Detected: {data.primaryIssueLabel}
      </span>
    );
  };

  const getRuleHighlight = () => {
    if (!data) return null;
    if (data.ruleMatched === 'RULE_1_ALL_HOURS_OVER_5_VITALS') {
      return {
        ruleNum: 1,
        title: 'Rule 1 Matched: > 5 Vitals / Hour Across All Hours',
        desc: 'Every single hourly bucket within the analysis window produced more than 5 vitals. Telemetry is continuous and completely healthy.',
        badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300'
      };
    }
    if (data.ruleMatched === 'RULE_2_OFF_BED_EVENT_LOW_FSR') {
      return {
        ruleNum: 2,
        title: 'Rule 2 Matched: Low FSR with Off-Bed Occupancy Event',
        desc: 'Zero/sparse vitals detected under low FSR pressure, and the last occupancy event confirms the patient is off bed. Not considered a hardware or pipeline defect.',
        badgeColor: 'bg-blue-100 text-blue-800 border-blue-300'
      };
    }
    return {
      ruleNum: 3,
      title: 'Rule 3 Matched: Precompute Pipeline & Previous RCA Method',
      desc: data.summary.hasPrecomputeLogs 
        ? 'Precompute raw logs exist. Analyzed postcompute vitals pipeline, signal confidence, and sensor calibration.'
        : 'Zero precompute logs exist. Analyzed pairing status, USB sheet connectivity, and network uplinks.',
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300'
    };
  };

  const ruleHighlight = getRuleHighlight();

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="bg-zinc-900 text-white px-6 py-4 flex items-center justify-between border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-tight">Smart Issue RCA Tool</h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
                  Smart Heuristic v2
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Intelligent 3-tier Root Cause Analysis evaluating hourly vitals throughput, FSR sensor occupancy events, and precompute pipelines.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Input Bar & Controls */}
        <div className="bg-zinc-50 border-b border-zinc-200 px-6 py-3.5 flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider shrink-0">Device Name:</label>
            <input
              type="text"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="e.g. Dozee-101 or UUID"
              className="px-3 py-1.5 text-xs font-mono font-bold bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 w-full"
            />
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[200px]">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider shrink-0">Recorder ID:</label>
            <input
              type="text"
              value={recorderId}
              onChange={(e) => setRecorderId(e.target.value)}
              placeholder="e.g. 642a8b9..."
              className="px-3 py-1.5 text-xs font-mono font-bold bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 w-full"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <label className="text-xs font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-1">Window:</label>
            {[6, 12, 24, 48].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setWindowHours(h);
                  runAnalysis(deviceName, recorderId, h);
                }}
                className={`px-2.5 py-1 text-xs font-bold rounded-lg border transition-all ${
                  windowHours === h
                    ? 'bg-zinc-900 text-white border-zinc-900 shadow-sm'
                    : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                }`}
              >
                {h}h
              </button>
            ))}
          </div>

          <button
            onClick={() => runAnalysis(deviceName, recorderId, windowHours)}
            disabled={isLoading || (!deviceName.trim() && !recorderId.trim())}
            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {isLoading ? 'Analyzing...' : 'Run Smart RCA'}
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Smart Decision Logic Flow Visualizer */}
          <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5" />
                Smart RCA Rule Decision Pipeline
              </span>
              {ruleHighlight && (
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${ruleHighlight.badgeColor}`}>
                  {ruleHighlight.title}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {/* Step 1 */}
              <div className={`p-3 rounded-lg border transition-all ${
                data?.ruleMatched === 'RULE_1_ALL_HOURS_OVER_5_VITALS'
                  ? 'bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-500/20'
                  : 'bg-white border-zinc-200 opacity-75'
              }`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-zinc-900">1. Hourly Vitals Check</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.2 rounded uppercase ${
                    data?.ruleMatched === 'RULE_1_ALL_HOURS_OVER_5_VITALS' ? 'bg-emerald-200 text-emerald-800' : 'bg-zinc-100 text-zinc-500'
                  }`}>
                    {data?.summary.allHoursHaveMoreThan5Vitals ? 'Passed' : 'Evaluated'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  If &gt; 5 vitals/hr across all hours in window &rarr; <strong className="text-emerald-700">No Issue</strong>.
                </p>
                {data && (
                  <div className="mt-2 text-[10px] font-mono text-zinc-500">
                    Healthy hours: {data.summary.hoursWithOver5Vitals}/{data.summary.totalHoursAnalyzed}
                  </div>
                )}
              </div>

              {/* Step 2 */}
              <div className={`p-3 rounded-lg border transition-all ${
                data?.ruleMatched === 'RULE_2_OFF_BED_EVENT_LOW_FSR'
                  ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-500/20'
                  : 'bg-white border-zinc-200 opacity-75'
              }`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-zinc-900">2. Low FSR + Off-Bed</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.2 rounded uppercase ${
                    data?.ruleMatched === 'RULE_2_OFF_BED_EVENT_LOW_FSR' ? 'bg-blue-200 text-blue-800' : 'bg-zinc-100 text-zinc-500'
                  }`}>
                    {data?.ruleMatched === 'RULE_2_OFF_BED_EVENT_LOW_FSR' ? 'Matched' : 'Evaluated'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  If no vitals + low FSR & last log is off-bed &rarr; <strong className="text-blue-700">Patient Not on Bed</strong>.
                </p>
                {data && (
                  <div className="mt-2 text-[10px] font-mono text-zinc-500">
                    Low FSR: {data.summary.isLowFsr ? 'Yes' : 'No'} | Off-Bed: {data.status === 'PATIENT_NOT_ON_BED' ? 'Yes' : 'No'}
                  </div>
                )}
              </div>

              {/* Step 3 */}
              <div className={`p-3 rounded-lg border transition-all ${
                data?.ruleMatched?.startsWith('RULE_3')
                  ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-500/20'
                  : 'bg-white border-zinc-200 opacity-75'
              }`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-bold text-zinc-900">3. Precompute RCA</span>
                  <span className={`text-[9px] font-black px-1.5 py-0.2 rounded uppercase ${
                    data?.ruleMatched?.startsWith('RULE_3') ? 'bg-amber-200 text-amber-800' : 'bg-zinc-100 text-zinc-500'
                  }`}>
                    {data?.ruleMatched?.startsWith('RULE_3') ? 'Matched' : 'Evaluated'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-600 leading-relaxed">
                  Check precompute logs & apply detailed previous RCA method rules.
                </p>
                {data && (
                  <div className="mt-2 text-[10px] font-mono text-zinc-500">
                    Precompute logs: {data.summary.hasPrecomputeLogs ? `${data.summary.totalFsrSamples} samples` : 'None'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Outcome Card */}
          {data && (
            <div className="border border-zinc-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="bg-zinc-900 text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h4 className="text-base font-black tracking-tight">{data.deviceName}</h4>
                    {getStatusBadge()}
                    {(data.summary as any)?.fwVersion && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono border border-purple-400/30">
                        FW: {(data.summary as any).fwVersion}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1 font-mono">
                    Time Window: {new Date(data.timeWindow.startTimeISO).toUTCString()} &rarr; {new Date(data.timeWindow.endTimeISO).toUTCString()} ({data.timeWindow.durationHours}h)
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] uppercase font-bold text-zinc-400">Confidence Score</div>
                    <div className="text-sm font-black text-emerald-400 font-mono">
                      {Math.round(data.confidenceScore * 100)}%
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase font-bold text-zinc-400">Category</div>
                    <div className="text-xs font-bold text-zinc-200 uppercase">
                      {data.category}
                    </div>
                  </div>
                </div>
              </div>

              {/* Diagnosis Details */}
              <div className="p-6 space-y-4">
                <div className="p-4 bg-zinc-50 rounded-xl border border-zinc-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-zinc-600">
                    <Info className="w-4 h-4 text-emerald-600" />
                    Root Cause Diagnosis
                  </div>
                  <p className="text-sm font-medium text-zinc-800 leading-relaxed">
                    {data.rootCauseExplanation}
                  </p>
                </div>

                <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Recommended Action
                  </div>
                  <p className="text-sm font-medium text-emerald-900 leading-relaxed">
                    {data.recommendedAction}
                  </p>
                </div>

                {/* Telemetry Summary Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Total Vitals</div>
                    <div className="text-base font-black text-zinc-900 font-mono mt-0.5">
                      {data.summary.totalVitalSamples}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Total FSR Samples</div>
                    <div className="text-base font-black text-zinc-900 font-mono mt-0.5">
                      {data.summary.totalFsrSamples}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Avg FSR / Cutoff</div>
                    <div className="text-base font-black text-zinc-900 font-mono mt-0.5">
                      {data.summary.avgFsr ?? 'N/A'} <span className="text-xs text-zinc-400">/ &lt;{data.summary.fsrLowerLimit}</span>
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 rounded-lg border border-zinc-200">
                    <div className="text-[10px] font-bold uppercase text-zinc-400">Pairing State</div>
                    <div className="text-base font-black text-zinc-900 font-mono mt-0.5">
                      {data.summary.isCurrentlyPaired ? 'Paired' : 'Unpaired'}
                    </div>
                  </div>
                </div>

                {/* Last Occupancy Event Preview (if available) */}
                {data.summary.lastOccupancyEvent && (
                  <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-lg text-xs space-y-1">
                    <div className="font-bold text-blue-900 flex items-center gap-1.5">
                      <Bed className="w-3.5 h-3.5 text-blue-600" />
                      Last Recorded Occupancy Event:
                    </div>
                    <div className="font-mono text-blue-800 text-[11px]">
                      [{new Date(data.summary.lastOccupancyEvent.timeISO).toUTCString()}] {data.summary.lastOccupancyEvent.label} - {data.summary.lastOccupancyEvent.summary || 'N/A'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Hourly Vitals Matrix */}
          {data && data.hourlyMetrics && (
            <div className="border border-zinc-200 rounded-xl overflow-hidden bg-white shadow-sm">
              <div className="bg-zinc-100 px-6 py-3 border-b border-zinc-200 flex items-center justify-between">
                <h5 className="text-xs font-black uppercase tracking-wider text-zinc-700 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-zinc-500" />
                  Hourly Telemetry Breakdown ({data.hourlyMetrics.length} Hours)
                </h5>
                <span className="text-[10px] font-bold text-zinc-500">
                  Target threshold: &gt;5 vitals/hr
                </span>
              </div>

              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-zinc-50 text-zinc-500 uppercase font-black text-[9px] tracking-wider sticky top-0 border-b border-zinc-200">
                    <tr>
                      <th className="px-4 py-2.5">Hour Index</th>
                      <th className="px-4 py-2.5">Time Interval (UTC)</th>
                      <th className="px-4 py-2.5">Vitals Count</th>
                      <th className="px-4 py-2.5">FSR Samples</th>
                      <th className="px-4 py-2.5">Low FSR Samples</th>
                      <th className="px-4 py-2.5">Rule 1 Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-mono text-[11px]">
                    {data.hourlyMetrics.map((h) => {
                      const isPassing = h.vitalsCount > 5;
                      return (
                        <tr key={h.hourIndex} className={`hover:bg-zinc-50/80 ${!isPassing ? 'bg-amber-50/30' : ''}`}>
                          <td className="px-4 py-2 font-bold text-zinc-700">Hour {h.hourIndex + 1}</td>
                          <td className="px-4 py-2 text-zinc-500">
                            {new Date(h.startTimeISO).toISOString().slice(11, 16)} &rarr; {new Date(h.endTimeISO).toISOString().slice(11, 16)} UTC
                          </td>
                          <td className="px-4 py-2">
                            <span className={`font-black ${isPassing ? 'text-emerald-600' : h.vitalsCount === 0 ? 'text-rose-600' : 'text-amber-600'}`}>
                              {h.vitalsCount} vitals
                            </span>
                          </td>
                          <td className="px-4 py-2 text-zinc-600">{h.fsrCount}</td>
                          <td className="px-4 py-2 text-zinc-600">{h.lowFsrCount}</td>
                          <td className="px-4 py-2">
                            {isPassing ? (
                              <span className="text-[10px] font-sans font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                                &gt; 5 Vitals (Pass)
                              </span>
                            ) : (
                              <span className="text-[10px] font-sans font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
                                &le; 5 Vitals (Fail)
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="bg-zinc-50 border-t border-zinc-200 px-6 py-3.5 flex items-center justify-between shrink-0">
          <div className="text-xs text-zinc-500 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Smart Issue RCA API Endpoint: <code className="font-mono text-zinc-700 font-bold">/api/smart-issue-rca</code>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold text-xs rounded-lg transition-colors"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};

export default SmartIssueRCAModal;
