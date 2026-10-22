import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { auth, googleProvider } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { DeviceRecord, TimelineEvent, UserRecord, FsrProperties } from '../types';
import { peakPreservingDownsample, eventPreservingDownsample, parseWifiRssiAndSpeed } from '../utils';
import { DeeperDeepDive } from './DeeperDeepDive';
import { SmartIssueRCAModal } from './SmartIssueRCAModal';
import { 
  Activity, 
  Wifi, 
  WifiOff,
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Database, 
  ShieldAlert,
  Info,
  TrendingDown,
  TrendingUp,
  Zap,
  Heart,
  Wind,
  Settings2,
  Save,
  RotateCcw,
  Check,
  History,
  Link as LinkIcon,
  Loader2,
  Globe,
  MessageSquare,
  Sparkles,
  Send,
  BookOpen,
  Plus,
  Trash,
  ChevronDown,
  ChevronUp,
  FileText,
  Folder,
  Gauge,
  Download,
  FileSpreadsheet,
  Wrench,
  ShieldCheck
} from 'lucide-react';
import { exportSingleDeviceToExcel, exportAllDevicesToExcel, exportSingleDeviceToCsv, exportAllDevicesToCsv, exportSingleDeviceToJson, exportAllDevicesToJson } from '../utils/exportAnalysis';
import { FW_EVENTS_CATALOG, getFwEventByEventId, getFwEventByMetadata, resolvePipeline } from '../utils/fwEventsCatalog';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceArea,
  ReferenceLine
} from 'recharts';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Cell } from 'recharts';

function toEpochMs(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') {
    if (isNaN(val) || val <= 0) return 0;
    if (val > 1e14) return Math.round(val / 1000); // microseconds -> ms
    if (val < 1e10) return Math.round(val * 1000); // seconds -> ms
    return Math.round(val); // milliseconds -> ms
  }
  if (typeof val === 'string') {
    const num = Number(val);
    if (!isNaN(num) && num > 0) {
      return toEpochMs(num);
    }
    const parsed = new Date(val).getTime();
    return isNaN(parsed) || parsed <= 0 ? 0 : parsed;
  }
  return 0;
}

function downsampleData<T>(arr: T[], maxPoints = 150): T[] {
  if (!arr || arr.length <= maxPoints) return arr;
  const result: T[] = [];
  const step = arr.length / maxPoints;
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(Math.floor(i * step), arr.length - 1);
    result.push(arr[idx]);
  }
  return result;
}

const CollapsibleArticle: React.FC<{ article: any; onDelete: (id: string) => void }> = ({ article, onDelete }) => {
  const [isOpen, setIsOpen] = useState(false);

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'FSR': return 'bg-amber-50 text-amber-700 border-amber-200/50';
      case 'WiFi': return 'bg-blue-50 text-blue-700 border-blue-200/50';
      case 'Hardware': return 'bg-emerald-50 text-emerald-700 border-emerald-200/50';
      case 'Alerts': return 'bg-red-50 text-red-700 border-red-200/50';
      default: return 'bg-zinc-100/60 text-zinc-700 border-zinc-200/50';
    }
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-xl transition-all hover:border-zinc-300">
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3.5 text-left text-xs font-bold font-sans select-none cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${getCategoryColor(article.category)}`}>
            {article.category}
          </span>
          <span className="text-zinc-800 text-xs tracking-tight font-black">{article.title}</span>
        </div>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {article.id !== 'fsr-principles' && 
           article.id !== 'sheet-disconnects' && 
           article.id !== 'upload-queue-stuck' && 
           article.id !== 'low-vitals-confidence' && 
           article.id !== 'pipeline-latency' && (
            <button 
              onClick={() => onDelete(article.id)}
              className="p-1 hover:bg-red-50 text-zinc-400 hover:text-red-600 rounded-md transition-all cursor-pointer border-none bg-transparent"
              title="Delete Article"
            >
              <Trash size={12} />
            </button>
          )}
          <button 
            onClick={() => setIsOpen(!isOpen)}
            className="p-1 hover:bg-zinc-100 text-zinc-500 rounded-md transition-all cursor-pointer border-none bg-transparent"
          >
            {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-4 pb-4 border-t border-zinc-100 pt-3 text-[11px] leading-relaxed text-zinc-600 font-sans font-medium whitespace-pre-wrap select-text animate-in fade-in duration-150">
          {article.content}
          <div className="mt-2.5 pt-2.5 border-t border-zinc-50 flex items-center justify-between text-[10px] font-mono text-zinc-400">
            <span>By: {article.createdBy}</span>
            <span>Sync: {new Date(article.updatedAt).toLocaleDateString(undefined, { timeZone: 'UTC' })} (UTC)</span>
          </div>
        </div>
      )}
    </div>
  );
};

interface DeviceDetailProps {
  device: DeviceRecord;
  onUpdateDevice?: (updatedDevice: DeviceRecord) => void;
  allDevices?: DeviceRecord[];
  analysisStart?: number;
  analysisEnd?: number;
}

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// 1. Isolated Chat Input Component (eliminates outer layout chart re-rendering lags completely)
interface ChatInputBarProps {
  onSend: (text: string) => void;
  disabled: boolean;
}
const ChatInputBar: React.FC<ChatInputBarProps> = ({ onSend, disabled }) => {
  const [value, setValue] = useState("");
  return (
    <div className="flex gap-2">
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const trimmed = value.trim();
            if (trimmed) {
              onSend(trimmed);
              setValue("");
            }
          }
        }}
        placeholder="Ask anything about the vitals, FSR signals, or logs..."
        disabled={disabled}
        className="flex-1 px-4 py-2 text-xs bg-white border border-zinc-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500 font-medium transition-all text-zinc-800"
      />
      <button
        onClick={() => {
          const trimmed = value.trim();
          if (trimmed) {
            onSend(trimmed);
            setValue("");
          }
        }}
        disabled={disabled || !value.trim()}
        className="px-4 py-2 bg-zinc-900 text-white hover:bg-zinc-800 active:scale-95 disabled:bg-zinc-100 disabled:text-zinc-300 rounded-xl transition-all flex items-center justify-center shrink-0 shadow-sm"
      >
        <Send size={14} />
      </button>
    </div>
  );
};

// 2. Isolated FSR Configuration Component (decouples rapid user typing from heavy chart visualizations)
interface FSRConfigFormProps {
  initialProps: FsrProperties;
  device: DeviceRecord;
  onPropsChange: (props: FsrProperties) => void;
  onSavedProps?: (props: FsrProperties) => void;
}
const FSRConfigForm: React.FC<FSRConfigFormProps> = ({ 
  initialProps, 
  device, 
  onPropsChange,
  onSavedProps
}) => {
  const [localFSR, setLocalFSR] = useState({
    baseline: String(initialProps.FsrBaseline),
    threshold: String(initialProps.FsrThreshold),
    occBaseline: String(initialProps.OccupancyFsrBaseline),
    occDelta: String(initialProps.OccupancyFsrDelta)
  });

  const [isUpdating, setIsUpdating] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<{type: 'success' | 'error', message: string} | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showFSRLogs, setShowFSRLogs] = useState(false);

  // Firestore FSR update audit trail logs
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  const fetchLogs = async () => {
    if (!device.recorderId) return;
    setIsLoadingLogs(true);
    try {
      const res = await fetch(`/api/fsr-threshold-logs?deviceId=${device.recorderId}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data || []);
      }
    } catch (e) {
      console.error("Failed to fetch FSR threshold logs:", e);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    setLocalFSR({
      baseline: String(initialProps.FsrBaseline ?? '1024'),
      threshold: String(initialProps.FsrThreshold ?? '874'),
      occBaseline: String(initialProps.OccupancyFsrBaseline ?? '400'),
      occDelta: String(initialProps.OccupancyFsrDelta ?? '200')
    });
    setShowConfirm(false);
    fetchLogs();
  }, [device.recorderId]);

  const parseSafeInt = (str: string, fallback: number = 0) => {
    const val = parseInt(str, 10);
    return isNaN(val) ? fallback : val;
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      onPropsChange({
        FsrBaseline: parseSafeInt(localFSR.baseline, 1024),
        FsrThreshold: parseSafeInt(localFSR.threshold, 874),
        OccupancyFsrBaseline: parseSafeInt(localFSR.occBaseline, 400),
        OccupancyFsrDelta: parseSafeInt(localFSR.occDelta, 200)
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [localFSR, onPropsChange]);

  const handleUpdateProps = async () => {
    if (!device.recorderId) return;
    if (!showConfirm) {
      setShowConfirm(true);
      return;
    }

    setIsUpdating(true);
    setUpdateStatus(null);
    setShowConfirm(false);

    const targetProps = {
      FsrBaseline: parseSafeInt(localFSR.baseline, 1024),
      FsrThreshold: parseSafeInt(localFSR.threshold, 874),
      OccupancyFsrBaseline: parseSafeInt(localFSR.occBaseline, 400),
      OccupancyFsrDelta: parseSafeInt(localFSR.occDelta, 200)
    };

    try {
      const response = await fetch('/api/update-fsr-properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: device.recorderId,
          userEmail: auth.currentUser?.email || 'unknown@dozee.io',
          ...targetProps
        })
      });

      if (response.ok) {
        setUpdateStatus({ type: 'success', message: 'FSR properties updated successfully! (Logged securely to Database ✅)' });
        setTimeout(() => setUpdateStatus(null), 8000);
        onPropsChange(targetProps);
        onSavedProps?.(targetProps);
        fetchLogs();
      } else {
        const err = await response.json();
        throw new Error(err.error || 'Failed to update properties');
      }
    } catch (error: any) {
      setUpdateStatus({ type: 'error', message: error.message });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleReset = () => {
    const fallbackProps = device.fsrProperties || { FsrBaseline: 1024, FsrThreshold: 874, OccupancyFsrBaseline: 400, OccupancyFsrDelta: 200 };
    setLocalFSR({
      baseline: String(fallbackProps.FsrBaseline),
      threshold: String(fallbackProps.FsrThreshold),
      occBaseline: String(fallbackProps.OccupancyFsrBaseline),
      occDelta: String(fallbackProps.OccupancyFsrDelta)
    });
  };

  return (
    <div className="bg-zinc-900 text-white p-6 rounded-2xl shadow-xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h4 className="text-xs font-black uppercase tracking-widest text-white/70 flex items-center gap-2">
            <Settings2 size={16} className="text-emerald-400" />
            Update FSR Thresholds
          </h4>
          <p className="text-[10px] text-white/40 mt-0.5">
            Configure hardware baseline resistance, sensitivity thresholds, and bed occupancy triggers.
          </p>
        </div>
        {updateStatus && (
          <div className={`text-[10px] font-bold px-3 py-1 rounded-full ${
            updateStatus.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
          }`}>
            {updateStatus.message}
          </div>
        )}
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* FSR Baseline */}
        <div className="space-y-1 bg-white/[0.02] p-3 rounded-xl border border-white/5">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/50 flex justify-between items-center">
            <span>Fsr Baseline</span>
          </label>
          <input 
            type="number"
            value={localFSR.baseline}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, baseline: e.target.value }))}
            placeholder="1024"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>

        {/* FSR Threshold */}
        <div className="space-y-1 bg-white/[0.02] p-3 rounded-xl border border-white/5">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/50 flex justify-between items-center">
            <span>Fsr Threshold</span>
          </label>
          <input 
            type="number"
            value={localFSR.threshold}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, threshold: e.target.value }))}
            placeholder="874"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>

        {/* Occupancy Baseline */}
        <div className="space-y-1 bg-white/[0.02] p-3 rounded-xl border border-white/5">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/50 flex justify-between items-center">
            <span>Occupancy Baseline</span>
          </label>
          <input 
            type="number"
            value={localFSR.occBaseline}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, occBaseline: e.target.value }))}
            placeholder="400"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>

        {/* Occupancy Delta */}
        <div className="space-y-1 bg-white/[0.02] p-3 rounded-xl border border-white/5">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/50 flex justify-between items-center">
            <span>Occupancy Delta</span>
          </label>
          <input 
            type="number"
            value={localFSR.occDelta}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, occDelta: e.target.value }))}
            placeholder="200"
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs text-white focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>
      </div>

      <div className="mt-6 flex justify-end items-center gap-3">
        <button
          type="button"
          onClick={() => setShowFSRLogs(!showFSRLogs)}
          className="mr-auto px-3 py-1.5 text-[10px] font-black uppercase text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
        >
          <History size={12} />
          <span>{showFSRLogs ? "Hide Logs ▲" : "Show Change Log ▼"}</span>
        </button>

        {showConfirm ? (
          <>
            <span className="text-[10px] text-amber-400 font-bold animate-pulse">
              Confirm changes:
            </span>
            <button 
              onClick={() => setShowConfirm(false)}
              className="px-3 py-1.5 bg-white/10 hover:bg-white/15 text-white text-[10px] font-bold rounded-lg transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button 
              onClick={handleUpdateProps}
              disabled={isUpdating}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition-all shadow-md shadow-amber-950 cursor-pointer"
            >
              <Check size={12} />
              Confirm
            </button>
          </>
        ) : (
          <>
            <button 
              onClick={handleReset}
              className="px-3 py-2 text-[10px] font-bold text-white/40 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={12} />
              Reset
            </button>
            <button 
              onClick={handleUpdateProps}
              disabled={isUpdating || !device.recorderId}
              className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-[10px] font-bold flex items-center gap-2 hover:bg-emerald-500 transition-all disabled:opacity-50 shadow-lg shadow-emerald-900/40 cursor-pointer"
            >
              <Save size={12} />
              {isUpdating ? 'Updating...' : 'Save Config'}
            </button>
          </>
        )}
      </div>

      {/* FSR Update Audit Logs History */}
      {showFSRLogs && (
        <div className="mt-6 pt-6 border-t border-white/5">
          <h5 className="text-[10px] font-black uppercase tracking-widest text-white/50 mb-3 flex items-center gap-2">
            <History size={14} className="text-emerald-500" />
            FSR Calibration Audit Trail (Firestore Database)
          </h5>
          
          {isLoadingLogs ? (
            <div className="text-[10px] text-white/30 animate-pulse py-2">Loading audit trail...</div>
          ) : logs.length === 0 ? (
            <div className="text-[10px] text-white/30 italic py-2">No persistent logs recorded for this device yet.</div>
          ) : (
            <div className="max-h-40 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-zinc-800">
              {logs.map((log) => (
                <div key={log.id} className="bg-white/5 border border-white/5 rounded-xl p-3 text-[10px] hover:bg-white/10 transition-colors">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-semibold text-emerald-400">{log.userEmail}</span>
                    <span className="text-white/40 font-mono text-[9px]">{new Date(log.timestamp).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-white/80 font-mono text-[9px] mt-1 bg-black/20 p-1.5 rounded-lg">
                    <div>
                      <span className="text-white/30 block uppercase text-[7px] font-sans">Baseline</span>
                      <span className="font-bold text-amber-400">{log.FsrBaseline}</span>
                    </div>
                    <div>
                      <span className="text-white/30 block uppercase text-[7px] font-sans">Threshold</span>
                      <span className="font-bold text-amber-400">{log.FsrThreshold}</span>
                    </div>
                    <div>
                      <span className="text-white/30 block uppercase text-[7px] font-sans">Occ Base</span>
                      <span className="font-bold text-emerald-400">{log.OccupancyFsrBaseline}</span>
                    </div>
                    <div>
                      <span className="text-white/30 block uppercase text-[7px] font-sans">Occ Delta</span>
                      <span className="font-bold text-emerald-400">{log.OccupancyFsrDelta}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// --- Animated Skeleton Screen Components ---
const TimelineChartSkeleton = () => (
  <div className="h-80 w-full bg-zinc-50/70 rounded-xl p-6 border border-zinc-100 flex flex-col justify-between relative overflow-hidden">
    <motion.div 
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      className="absolute inset-0 bg-gradient-to-r from-transparent via-zinc-200/40 to-transparent pointer-events-none animate-shimmer"
    />
    <div className="flex items-center justify-between mb-4 z-10">
      <div className="h-4 w-40 bg-zinc-200/80 rounded-md animate-pulse" />
      <div className="flex gap-3">
        <div className="h-3 w-16 bg-zinc-200/80 rounded-full animate-pulse" />
        <div className="h-3 w-16 bg-zinc-200/80 rounded-full animate-pulse" />
        <div className="h-3 w-16 bg-zinc-200/80 rounded-full animate-pulse" />
      </div>
    </div>
    <div className="flex-1 flex flex-col justify-around py-3 space-y-3 z-10">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="h-3 w-16 bg-zinc-200/80 rounded shrink-0 animate-pulse" />
          <div className="flex-1 h-2.5 bg-zinc-200/50 rounded relative overflow-hidden">
            <motion.div 
              animate={{ x: ['-100%', '100%'] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: "linear", delay: i * 0.2 }}
              className="absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent"
            />
          </div>
        </div>
      ))}
    </div>
    <div className="flex justify-between items-center text-[10px] text-zinc-400 pt-2 z-10">
      <div className="h-3 w-20 bg-zinc-200/80 rounded animate-pulse" />
      <div className="h-3 w-32 bg-zinc-200/80 rounded animate-pulse" />
      <div className="h-3 w-20 bg-zinc-200/80 rounded animate-pulse" />
    </div>
  </div>
);

const FsrChartSkeleton = () => (
  <div className="h-64 w-full bg-zinc-50/70 rounded-xl p-6 border border-zinc-100 flex flex-col justify-between relative overflow-hidden">
    <motion.div 
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-200/20 to-transparent pointer-events-none animate-shimmer"
    />
    <div className="flex items-center justify-between mb-2 z-10">
      <div className="h-4 w-36 bg-zinc-200/80 rounded-md animate-pulse" />
      <div className="h-3 w-20 bg-zinc-200/80 rounded-full animate-pulse" />
    </div>
    <div className="flex-1 my-3 bg-zinc-100/60 rounded-lg p-3 relative flex items-end gap-1.5 overflow-hidden z-10">
      {[...Array(28)].map((_, idx) => {
        const heightPercent = 25 + Math.sin(idx * 0.4) * 35 + (idx % 3) * 12;
        return (
          <motion.div
            key={idx}
            className="flex-1 bg-amber-400/35 rounded-t"
            style={{ height: `${heightPercent}%` }}
            animate={{ opacity: [0.3, 0.9, 0.3], height: [`${heightPercent}%`, `${Math.min(90, heightPercent + 15)}%`, `${heightPercent}%`] }}
            transition={{ duration: 1.6, repeat: Infinity, delay: idx * 0.05 }}
          />
        );
      })}
    </div>
    <div className="flex justify-between items-center text-[10px] text-zinc-400 z-10">
      <div className="h-3 w-16 bg-zinc-200/80 rounded animate-pulse" />
      <div className="h-3 w-16 bg-zinc-200/80 rounded animate-pulse" />
      <div className="h-3 w-16 bg-zinc-200/80 rounded animate-pulse" />
    </div>
  </div>
);

const VitalsChartSkeleton = () => (
  <div className="h-48 w-full bg-zinc-50/70 rounded-xl p-5 border border-zinc-100 flex flex-col justify-between relative overflow-hidden">
    <motion.div 
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      className="absolute inset-0 bg-gradient-to-r from-transparent via-rose-100/30 to-transparent pointer-events-none animate-shimmer"
    />
    <div className="flex items-center justify-between mb-2 z-10">
      <div className="h-3.5 w-28 bg-zinc-200/80 rounded-md animate-pulse" />
      <div className="flex gap-2">
        <div className="h-3 w-12 bg-rose-200/80 rounded-full animate-pulse" />
        <div className="h-3 w-12 bg-blue-200/80 rounded-full animate-pulse" />
      </div>
    </div>
    <div className="flex-1 my-2 bg-zinc-100/60 rounded-lg p-2 relative flex items-center justify-around overflow-hidden z-10">
      <div className="w-full h-12 flex items-center justify-between gap-1">
        {[...Array(22)].map((_, idx) => (
          <motion.div
            key={idx}
            className="w-1.5 bg-rose-400/40 rounded-full"
            style={{ height: `${30 + (idx % 5) * 15}%` }}
            animate={{ opacity: [0.2, 0.8, 0.2] }}
            transition={{ duration: 1.2, repeat: Infinity, delay: idx * 0.06 }}
          />
        ))}
      </div>
    </div>
    <div className="flex justify-between items-center text-[10px] text-zinc-400 z-10">
      <div className="h-2.5 w-14 bg-zinc-200/80 rounded animate-pulse" />
      <div className="h-2.5 w-14 bg-zinc-200/80 rounded animate-pulse" />
    </div>
  </div>
);

const EventLogSkeleton = () => (
  <div className="space-y-3">
    {[1, 2, 3, 4, 5].map((idx) => (
      <motion.div
        key={idx}
        initial={{ opacity: 0.5 }}
        animate={{ opacity: [0.4, 0.85, 0.4] }}
        transition={{ duration: 1.3, repeat: Infinity, delay: idx * 0.12 }}
        className="flex items-center gap-3 p-2.5 bg-zinc-50 border border-zinc-100 rounded-xl"
      >
        <div className="h-3.5 w-16 bg-zinc-200/90 rounded shrink-0 animate-pulse" />
        <div className="h-4 w-14 bg-zinc-200/90 rounded shrink-0 animate-pulse" />
        <div className="h-3.5 w-full bg-zinc-200/70 rounded animate-pulse" />
      </motion.div>
    ))}
  </div>
);

const PairingStatusSkeleton = () => (
  <div className="h-20 bg-zinc-50/80 rounded-xl p-3 border border-zinc-100 flex items-center justify-between relative overflow-hidden">
    <motion.div 
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
      className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald-100/30 to-transparent pointer-events-none"
    />
    <div className="w-full flex items-center gap-3 z-10">
      <div className="h-3 w-20 bg-zinc-200 rounded animate-pulse" />
      <div className="flex-1 h-2 bg-zinc-200/60 rounded relative overflow-hidden">
        <motion.div
          animate={{ x: ['-100%', '100%'] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
          className="absolute inset-y-0 w-16 bg-emerald-400/50 rounded-full"
        />
      </div>
      <div className="h-3 w-16 bg-zinc-200 rounded animate-pulse" />
    </div>
  </div>
);

const PairingStatusTimeline: React.FC<{
  pairLogs: Array<{
    Action?: string;
    action?: string;
    CreatedAt?: string;
    created_at?: string;
    timestamp?: string | number;
    time?: string | number;
    RecorderId?: string;
    recorder_id?: string;
    recorderId?: string;
    UserId?: string;
    user_id?: string;
    userId?: string;
  }>;
  safeMinTime: number;
  safeMaxTime: number;
}> = ({ pairLogs, safeMinTime, safeMaxTime }) => {
  const [hoveredLog, setHoveredLog] = useState<{
    x: number;
    action: string;
    createdAt: string;
    userId: string;
    recorderId: string;
    isAnomaly?: boolean;
    anomalyNote?: string;
  } | null>(null);

  const [showTable, setShowTable] = useState<boolean>(false);

  const processedData = useMemo(() => {
    if (!pairLogs || pairLogs.length === 0) {
      return { 
        sortedLogs: [], 
        lineSegments: [], 
        anomalyCount: 0, 
        timeSpanMs: Math.max(1, safeMaxTime - safeMinTime),
        timelineMinTime: safeMinTime,
        timelineMaxTime: safeMaxTime,
        analysisWindowRange: { fromPct: 0, toPct: 100 }
      };
    }

    const sorted = [...pairLogs]
      .map(log => {
        const rawCreatedAt = log.CreatedAt || log.created_at || log.timestamp || log.time;
        const ts = new Date(rawCreatedAt || 0).getTime();
        const rawAction = log.Action || log.action || 'PAIRED';
        const rawUserId = log.UserId || log.user_id || log.userId || 'Unknown User';
        const rawRecorderId = log.RecorderId || log.recorder_id || log.recorderId || 'Unknown Recorder';

        return {
          timestamp: isNaN(ts) ? 0 : ts,
          createdAt: rawCreatedAt ? String(rawCreatedAt) : new Date(ts).toISOString(),
          action: String(rawAction).toUpperCase(),
          userId: String(rawUserId),
          recorderId: String(rawRecorderId),
        };
      })
      .filter(d => d.timestamp > 0)
      .sort((a, b) => a.timestamp - b.timestamp);

    const allTimestamps = sorted.map(d => d.timestamp);
    const earliestTs = allTimestamps.length > 0 ? Math.min(...allTimestamps) : safeMinTime;
    const latestTs = allTimestamps.length > 0 ? Math.max(...allTimestamps) : safeMaxTime;
    const lastLog = sorted[sorted.length - 1];
    const isCurrentlyPaired = lastLog?.action === 'PAIRED';

    // Whole history domain: from earliest recorded event across all time up to now (if paired) or max
    const timelineMinTime = earliestTs;
    const timelineMaxTime = Math.max(latestTs, isCurrentlyPaired ? Date.now() : safeMaxTime);
    const timeSpan = Math.max(1000, timelineMaxTime - timelineMinTime);

    const analysisWindowRange = {
      fromPct: Math.max(0, Math.min(100, ((safeMinTime - timelineMinTime) / timeSpan) * 100)),
      toPct: Math.max(0, Math.min(100, ((safeMaxTime - timelineMinTime) / timeSpan) * 100)),
    };

    const lineSegments: Array<{
      id: string;
      fromTs: number;
      toTs: number;
      fromPct: number;
      toPct: number;
      fromUser: string;
      toUser: string;
      isAnomaly: boolean;
    }> = [];

    let anomalyCount = 0;
    const sortedLogsWithAnomaly = sorted.map(l => ({ ...l, isAnomaly: false }));

    for (let i = 0; i < sorted.length - 1; i++) {
      const curr = sorted[i];
      const next = sorted[i + 1];

      const fromPct = Math.max(0, Math.min(100, ((curr.timestamp - timelineMinTime) / timeSpan) * 100));
      const toPct = Math.max(0, Math.min(100, ((next.timestamp - timelineMinTime) / timeSpan) * 100));

      if (curr.action === 'PAIRED' && next.action === 'UNPAIRED') {
        lineSegments.push({
          id: `seg_${i}_${i + 1}`,
          fromTs: curr.timestamp,
          toTs: next.timestamp,
          fromPct,
          toPct,
          fromUser: curr.userId,
          toUser: next.userId,
          isAnomaly: false,
        });
      } else if (curr.action === 'PAIRED' && next.action === 'PAIRED') {
        anomalyCount++;
        sortedLogsWithAnomaly[i].isAnomaly = true;
        sortedLogsWithAnomaly[i + 1].isAnomaly = true;

        lineSegments.push({
          id: `anomaly_${i}_${i + 1}`,
          fromTs: curr.timestamp,
          toTs: next.timestamp,
          fromPct,
          toPct,
          fromUser: curr.userId,
          toUser: next.userId,
          isAnomaly: true,
        });
      }
    }

    // Handle ongoing active paired session extending to the end of the whole history window
    if (sorted.length > 0 && lastLog && lastLog.action === 'PAIRED') {
      const fromPct = Math.max(0, Math.min(100, ((lastLog.timestamp - timelineMinTime) / timeSpan) * 100));
      const toPct = 100;
      if (fromPct < 100) {
        lineSegments.push({
          id: `seg_active_ongoing`,
          fromTs: lastLog.timestamp,
          toTs: timelineMaxTime,
          fromPct,
          toPct,
          fromUser: lastLog.userId,
          toUser: lastLog.userId,
          isAnomaly: false,
        });
      }
    }

    return {
      sortedLogs: sortedLogsWithAnomaly,
      lineSegments,
      anomalyCount,
      timeSpanMs: timeSpan,
      timelineMinTime,
      timelineMaxTime,
      analysisWindowRange
    };
  }, [pairLogs, safeMinTime, safeMaxTime]);

  const { sortedLogs, lineSegments, anomalyCount, timeSpanMs, timelineMinTime, timelineMaxTime, analysisWindowRange } = processedData;

  if (!pairLogs || pairLogs.length === 0) {
    return (
      <div className="bg-white p-4 rounded-2xl border border-zinc-100 shadow-sm">
        <h4 className="text-xs font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2 mb-1.5">
          <LinkIcon size={14} className="text-emerald-500" />
          Pairing Status Timeline
        </h4>
        <div className="p-3 bg-zinc-50 rounded-xl text-center text-xs font-mono text-zinc-500 border border-zinc-200/80">
          No pairing or unpairing log events found across device history.
        </div>
      </div>
    );
  }

  const xTicks = useMemo(() => {
    const ticks = [];
    const count = 4;
    for (let i = 0; i <= count; i++) {
      const ts = timelineMinTime + (timeSpanMs * (i / count));
      const date = new Date(ts);
      const isMultiYear = timeSpanMs > 300 * 86400000;
      const dateStr = date.toLocaleDateString(undefined, { 
        day: 'numeric', 
        month: 'short', 
        year: isMultiYear ? '2-digit' : undefined, 
        timeZone: 'UTC' 
      });
      const timeStr = date.toISOString().substring(11, 16);
      ticks.push({ 
        pct: (i / count) * 100, 
        label: `${dateStr} ${timeStr}` 
      });
    }
    return ticks;
  }, [timelineMinTime, timeSpanMs]);

  return (
    <div className="bg-white p-4 rounded-2xl border border-zinc-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 pb-2 border-b border-zinc-100">
        <div className="flex items-center gap-2.5">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2">
            <LinkIcon size={14} className="text-emerald-500" />
            Pairing Status Timeline
          </h4>

          {anomalyCount > 0 ? (
            <div className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-700 border border-amber-500/30 flex items-center gap-1 animate-pulse">
              <AlertTriangle size={12} className="text-amber-500 shrink-0" />
              <span>Consecutive Pair Anomaly ({anomalyCount})</span>
            </div>
          ) : (
            <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <CheckCircle size={11} className="text-emerald-500" />
              <span>Normal Sequence</span>
            </div>
          )}
          <span className="text-[10px] font-bold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md border border-zinc-200/60 font-mono">
            Whole History
          </span>
        </div>

        <div className="flex items-center gap-3 text-[10.5px] font-medium text-zinc-600">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>PAIRED</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
            <span>UNPAIRED</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-emerald-500 inline-block" />
            <span>Active Session</span>
          </div>
          {anomalyCount > 0 && (
            <div className="flex items-center gap-1 text-amber-700 font-bold">
              <span className="w-3.5 h-0.5 bg-amber-500 border-b border-dashed border-amber-600 inline-block" />
              <span>Anomaly</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-stretch gap-2.5 mb-2.5">
        <div className="w-24 sm:w-28 shrink-0 flex flex-col justify-between py-1.5 px-2 bg-zinc-50 border border-zinc-200/80 rounded-xl text-[9px] font-mono text-zinc-600">
          <div className="font-bold text-zinc-800 flex items-center gap-1">
            <Clock size={10} className="text-emerald-600" />
            <span>Whole History</span>
          </div>
          <div className="my-auto font-bold text-emerald-700 bg-emerald-100/60 px-1 py-0.5 rounded text-center border border-emerald-200/60 leading-tight text-[8px]">
            Full Span<br />
            <span className="text-[7.5px] text-zinc-600 font-normal">
              {new Date(timelineMinTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })} – {new Date(timelineMaxTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}
            </span>
          </div>
          <div className="text-zinc-400 text-[8px] text-right truncate">
            {sortedLogs.length} events
          </div>
        </div>

        <div className="flex-1 bg-zinc-50 rounded-xl p-3 border border-zinc-200/80 relative flex flex-col justify-between min-h-[84px]">
          <div className="relative w-full my-auto h-6 flex items-center">
            {/* Analysis Window Indicator Overlay */}
            {analysisWindowRange && analysisWindowRange.toPct > analysisWindowRange.fromPct && (
              <div
                style={{ 
                  left: `${analysisWindowRange.fromPct}%`, 
                  width: `${Math.max(1, analysisWindowRange.toPct - analysisWindowRange.fromPct)}%` 
                }}
                className="absolute inset-y-0 bg-emerald-500/10 border-x border-emerald-500/30 rounded pointer-events-none"
                title="Active Analysis Window Duration"
              />
            )}

            <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-0.5 bg-zinc-200 rounded-full" />

            <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
              {lineSegments.map(seg => (
                <line
                  key={seg.id}
                  x1={`${seg.fromPct}%`}
                  y1="50%"
                  x2={`${seg.toPct}%`}
                  y2="50%"
                  stroke={seg.isAnomaly ? "#f59e0b" : "#10b981"}
                  strokeWidth={seg.isAnomaly ? "2.5" : "2.5"}
                  strokeDasharray={seg.isAnomaly ? "4 3" : "none"}
                />
              ))}
            </svg>

            <div className="absolute inset-0 w-full h-full flex items-center">
              {sortedLogs.map((log, idx) => {
                const pct = Math.max(0, Math.min(100, ((log.timestamp - timelineMinTime) / timeSpanMs) * 100));
                const isPaired = log.action === 'PAIRED';

                return (
                  <div
                    key={idx}
                    style={{ left: `${pct}%` }}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 group/dot cursor-pointer z-10"
                    onMouseEnter={() => setHoveredLog({
                      x: pct,
                      action: log.action,
                      createdAt: log.createdAt,
                      userId: log.userId,
                      recorderId: log.recorderId,
                      isAnomaly: log.isAnomaly,
                      anomalyNote: log.isAnomaly ? 'Consecutive PAIRED events without an UNPAIRED event in between' : undefined
                    })}
                    onMouseLeave={() => setHoveredLog(null)}
                  >
                    {log.isAnomaly && (
                      <span className="absolute -inset-1.5 rounded-full bg-amber-400/50 animate-ping" />
                    )}

                    <div className={`w-3 h-3 rounded-full transition-transform group-hover/dot:scale-150 border-2 border-white shadow-md ${
                      isPaired 
                        ? log.isAnomaly ? 'bg-amber-500 ring-2 ring-amber-400' : 'bg-emerald-500'
                        : 'bg-rose-500'
                    }`} />
                  </div>
                );
              })}
            </div>

            {hoveredLog && (
              <div 
                style={{ left: `${Math.min(85, Math.max(15, hoveredLog.x))}%` }}
                className="absolute bottom-full mb-2.5 -translate-x-1/2 bg-zinc-900 text-white p-2 rounded-xl text-[10.5px] shadow-xl z-30 border border-zinc-700 pointer-events-none min-w-[190px]"
              >
                <div className="font-bold font-mono text-zinc-300 border-b border-zinc-800 pb-1 mb-1">
                  {new Date(hoveredLog.createdAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                </div>
                <div className="flex items-center gap-2 font-bold my-0.5">
                  <span className={`w-2 h-2 rounded-full ${hoveredLog.action === 'PAIRED' ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                  <span className={hoveredLog.action === 'PAIRED' ? 'text-emerald-400' : 'text-rose-400'}>
                    {hoveredLog.action}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-400">
                  <div>User ID: <span className="text-zinc-200 font-mono">{hoveredLog.userId}</span></div>
                  <div>Recorder ID: <span className="text-zinc-200 font-mono">{hoveredLog.recorderId}</span></div>
                </div>
                {hoveredLog.isAnomaly && (
                  <div className="mt-1 p-1 rounded bg-amber-950/80 border border-amber-700/60 text-amber-300 text-[9.5px] font-medium flex items-center gap-1">
                    <AlertTriangle size={10} className="shrink-0 text-amber-400" />
                    <span>{hoveredLog.anomalyNote}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="relative w-full pt-1.5 border-t border-zinc-200/60 flex items-center justify-between text-[9px] font-mono text-zinc-500">
            {xTicks.map((tick, i) => (
              <span 
                key={i} 
                style={{ left: `${tick.pct}%` }} 
                className={`absolute transform -translate-x-1/2 whitespace-nowrap ${
                  i === 0 ? 'translate-x-0' : i === xTicks.length - 1 ? '-translate-x-full' : ''
                }`}
              >
                {tick.label} UTC
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Condense Pairing Events History Log */}
      <div className="pt-1.5 border-t border-zinc-100">
        <button
          type="button"
          onClick={() => setShowTable(!showTable)}
          className="w-full py-1.5 px-2.5 bg-zinc-50 hover:bg-zinc-100/80 transition-colors rounded-xl flex items-center justify-between text-xs font-bold text-zinc-700 border border-zinc-200/80 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <LinkIcon size={12} className="text-emerald-600" />
            <span className="text-[11px]">Pairing Events History ({sortedLogs.length} Records)</span>
            <span className="text-[10px] text-zinc-400 font-normal hidden sm:inline">
              • {sortedLogs.filter(l => l.action === 'PAIRED').length} Paired, {sortedLogs.filter(l => l.action === 'UNPAIRED').length} Unpaired
              {anomalyCount > 0 && <span className="text-amber-600 font-semibold ml-1">• {anomalyCount} Anomaly</span>}
            </span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono">
            {showTable ? 'Hide Logs ▲' : 'Show Logs ▼'}
          </span>
        </button>

        {showTable && (
          <div className="mt-2 overflow-x-auto rounded-xl border border-zinc-200/80 bg-white shadow-xs max-h-48 overflow-y-auto">
            <table className="w-full text-left text-[10.5px]">
              <thead className="bg-zinc-50/90 text-zinc-500 font-semibold border-b border-zinc-200/80 text-[10px] sticky top-0 bg-zinc-50 z-10">
                <tr>
                  <th className="py-1 px-2.5 font-mono">Timestamp (UTC)</th>
                  <th className="py-1 px-2">Action</th>
                  <th className="py-1 px-2 font-mono">User ID / Patient</th>
                  <th className="py-1 px-2 font-mono">Recorder ID</th>
                  <th className="py-1 px-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 font-mono text-[10px] text-zinc-700">
                {sortedLogs.slice().reverse().map((log, idx) => (
                  <tr key={idx} className="hover:bg-emerald-50/30 transition-colors">
                    <td className="py-1 px-2.5 font-semibold text-zinc-800 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString(undefined, { 
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' 
                      })} UTC
                    </td>
                    <td className="py-1 px-2 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold ${
                        log.action === 'PAIRED' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300/80' 
                          : 'bg-rose-100 text-rose-800 border border-rose-300/80'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${log.action === 'PAIRED' ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                        {log.action}
                      </span>
                    </td>
                    <td className="py-1 px-2 text-zinc-600 font-medium truncate max-w-[160px]">
                      {log.userId}
                    </td>
                    <td className="py-1 px-2 text-zinc-500 truncate max-w-[140px]">
                      {log.recorderId}
                    </td>
                    <td className="py-1 px-2.5 text-zinc-500 font-sans text-[10px] whitespace-nowrap">
                      {idx === 0 && log.action === 'PAIRED' ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Active
                        </span>
                      ) : (
                        <span className="text-zinc-400">Logged</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const DeviceDetail: React.FC<DeviceDetailProps> = ({ 
  device, 
  onUpdateDevice,
  allDevices,
  analysisStart,
  analysisEnd
}) => {
  const [logFidelityMode, setLogFidelityMode] = useState<'scale_downed' | 'high_detail' | 'raw'>('scale_downed');
  const [selectedPipeline, setSelectedPipeline] = useState<string>('All');
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [fsrProps, setFsrProps] = useState<FsrProperties>(device.fsrProperties || {
    FsrBaseline: 1024,
    FsrThreshold: 874,
    OccupancyFsrBaseline: 400,
    OccupancyFsrDelta: 200
  });

  // Diagnostics Chatbot State
  const [selectedAgent, setSelectedAgent] = useState<'general' | 'fsr' | 'issue'>('general');
  const [agentChats, setAgentChats] = useState<{
    general: Array<{ role: 'user' | 'model'; text: string }>;
    fsr: Array<{ role: 'user' | 'model'; text: string }>;
    issue: Array<{ role: 'user' | 'model'; text: string }>;
  }>({
    general: [
      { role: 'model', text: "Hello! I am your AI Diagnostics Copilot. Ask me anything about this device's telemetry, vital signals, alerts, or user assignment event logs. 🩺💡" }
    ],
    fsr: [
      { role: 'model', text: "Hello! I am your FSR Calibration Advisor. Let's analyze mattress offsets, piezo-signals, out-of-bed thresholds, or calibration baselines. 🛌🎯" }
    ],
    issue: [
      { role: 'model', text: "Hello! I am your Issue Analysis Agent. Let's troubleshoot connectivity issues, WiFi dropouts, upload queues, or low confidence records. 📶⚙️" }
    ]
  });

  const chatMessages = agentChats[selectedAgent];
  const [isSendingChat, setIsSendingChat] = useState(false);

  // custom SQL query module
  const [showSqlEditor, setShowSqlEditor] = useState(false);
  const [showSmartRcaModal, setShowSmartRcaModal] = useState(false);
  const [sqlQueryInput, setSqlQueryInput] = useState(`SELECT body_timestamp, body_app_name, body_log_data_eventname, body_log_data_eventtype, body_log_summary
FROM "default"
WHERE body_log_data_devicename = '${device.devicename}'
ORDER BY body_timestamp DESC
LIMIT 100`);
  const [isRunningSqlAnalysis, setIsRunningSqlAnalysis] = useState(false);

  // Device Firmware Version state (GIT_TAG)
  const [currentFwVersion, setCurrentFwVersion] = useState<string | null>(device.fwVersion || null);
  const [isLoadingFw, setIsLoadingFw] = useState(false);

  useEffect(() => {
    if (device.fwVersion) {
      setCurrentFwVersion(device.fwVersion);
      return;
    }
    if (!device.devicename) return;

    let isMounted = true;
    setIsLoadingFw(true);
    fetch(`/api/device-fw-version?devicename=${encodeURIComponent(device.devicename)}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (isMounted && data && data.fwVersion) {
          setCurrentFwVersion(data.fwVersion);
          device.fwVersion = data.fwVersion;
        }
      })
      .catch(err => console.warn("Failed to fetch FW version:", err))
      .finally(() => {
        if (isMounted) setIsLoadingFw(false);
      });

    return () => { isMounted = false; };
  }, [device.devicename, device.fwVersion]);

  // RAG Grounding Knowledge Base State
  const [knowledgeArticles, setKnowledgeArticles] = useState<any[]>([]);
  const [isLoadingArticles, setIsLoadingArticles] = useState(false);
  const [isAddingArticle, setIsAddingArticle] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<'FSR'|'Alerts'|'WiFi'|'Hardware'|'General'>('General');
  const [newContent, setNewContent] = useState('');

  const [activeSyncTab, setActiveSyncTab] = useState<'google' | 'confluence'>('google');

  // Google Drive & Docs Sync States
  const [googleToken, setGoogleToken] = useState<string | null>(localStorage.getItem('google_access_token'));
  const [importDocId, setImportDocId] = useState('');
  const [importFolderId, setImportFolderId] = useState('');
  const [importCategory, setImportCategory] = useState<'FSR'|'Alerts'|'WiFi'|'Hardware'|'General'>('General');
  const [isImportingGDoc, setIsImportingGDoc] = useState(false);
  const [isImportingGFolder, setIsImportingGFolder] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isAuthenticatingGoogle, setIsAuthenticatingGoogle] = useState(false);

  // Atlassian Confluence Wiki Sync States
  const [confluenceDomain, setConfluenceDomain] = useState('turtleshelltech.atlassian.net');
  const [confluencePageId, setConfluencePageId] = useState('');
  const [confluenceFolderId, setConfluenceFolderId] = useState('833748993');
  const [confluenceEmail, setConfluenceEmail] = useState(localStorage.getItem('confluence_email') || '');
  const [confluenceApiToken, setConfluenceApiToken] = useState(localStorage.getItem('confluence_api_token') || '');
  const [isImportingConfPage, setIsImportingConfPage] = useState(false);
  const [isImportingConfFolder, setIsImportingConfFolder] = useState(false);

  const handleImportConfluencePage = async () => {
    if (!confluenceDomain.trim() || !confluencePageId.trim() || !confluenceEmail.trim() || !confluenceApiToken.trim()) {
      setImportError("Please enter all Confluence fields (Domain, Page ID, Email, and API Token).");
      return;
    }
    setIsImportingConfPage(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      localStorage.setItem('confluence_email', confluenceEmail.trim());
      localStorage.setItem('confluence_api_token', confluenceApiToken.trim());

      const res = await fetch('/api/import-confluence-page', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: confluenceDomain.trim(),
          pageId: confluencePageId.trim(),
          email: confluenceEmail.trim(),
          apiToken: confluenceApiToken.trim(),
          category: importCategory
        })
      });

      const data = await res.json();
      if (res.ok) {
        setImportSuccess(`Successfully imported Confluence Wiki page: "${data.article.title}"`);
        setConfluencePageId('');
        await fetchArticles();
      } else {
        throw new Error(data.error || "Failed to fetch Confluence Page content");
      }
    } catch (err: any) {
      console.error(err);
      setImportError(err.message || "Failed to import Confluence document");
    } finally {
      setIsImportingConfPage(false);
    }
  };

  const handleImportConfluenceFolder = async () => {
    if (!confluenceDomain.trim() || !confluenceFolderId.trim() || !confluenceEmail.trim() || !confluenceApiToken.trim()) {
      setImportError("Please enter all Confluence fields (Domain, Parent/Folder ID, Email, and API Token).");
      return;
    }
    setIsImportingConfFolder(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      localStorage.setItem('confluence_email', confluenceEmail.trim());
      localStorage.setItem('confluence_api_token', confluenceApiToken.trim());

      const res = await fetch('/api/import-confluence-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: confluenceDomain.trim(),
          folderId: confluenceFolderId.trim(),
          email: confluenceEmail.trim(),
          apiToken: confluenceApiToken.trim(),
          category: importCategory
        })
      });

      const data = await res.json();
      if (res.ok) {
        if (data.count > 0) {
          setImportSuccess(`Successfully listed, parsed, and cached ${data.count} pages under the Confluence Folder/Parent!`);
          await fetchArticles();
        } else {
          setImportSuccess("Confluence folder imported with 0 children: No child pages found.");
        }
      } else {
        throw new Error(data.error || "Failed to sync Confluence folder content");
      }
    } catch (err: any) {
      console.error(err);
      setImportError(err.message || "Failed to sync Confluence wiki space");
    } finally {
      setIsImportingConfFolder(false);
    }
  };

  const handleGoogleAuth = async () => {
    setIsAuthenticatingGoogle(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
        setGoogleToken(credential.accessToken);
        setImportSuccess("Successfully authorized Google Drive & Documents access!");
      } else {
        throw new Error("Failed to obtain access token for Google Drive integration. Please try again.");
      }
    } catch (err: any) {
      console.error(err);
      setImportError(err.message || "Failed to authenticate with Google");
    } finally {
      setIsAuthenticatingGoogle(false);
    }
  };

  const handleImportDoc = async () => {
    if (!importDocId.trim()) return;
    const token = localStorage.getItem('google_access_token');
    if (!token) {
      setImportError("Please sign in or authorize Google access first.");
      return;
    }
    setIsImportingGDoc(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const res = await fetch('/api/import-google-doc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          documentId: importDocId.trim(),
          category: importCategory
        })
      });

      const data = await res.json();
      if (res.ok) {
        setImportSuccess(`Successfully imported brand document: "${data.article.title}"`);
        setImportDocId('');
        await fetchArticles();
      } else {
        throw new Error(data.error || "Failed to import Google Document");
      }
    } catch (err: any) {
      console.error(err);
      setImportError(err.message || "Failed to import Google Document content");
    } finally {
      setIsImportingGDoc(false);
    }
  };

  const handleImportFolder = async () => {
    if (!importFolderId.trim()) return;
    const token = localStorage.getItem('google_access_token');
    if (!token) {
      setImportError("Please sign in or authorize Google access first.");
      return;
    }
    setIsImportingGFolder(true);
    setImportError(null);
    setImportSuccess(null);
    try {
      const res = await fetch('/api/import-drive-folder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          folderId: importFolderId.trim(),
          category: importCategory
        })
      });

      const data = await res.json();
      if (res.ok) {
        if (data.count > 0) {
          setImportSuccess(`Successfully listed and imported/updated ${data.count} technical document(s) from Drive folder!`);
          setImportFolderId('');
          await fetchArticles();
        } else {
          setImportSuccess("Import complete: No Google Documents found in that folder.");
        }
      } else {
        throw new Error(data.error || "Failed to import from Google Drive folder");
      }
    } catch (err: any) {
      console.error(err);
      setImportError(err.message || "Failed to import folder manuals");
    } finally {
      setIsImportingGFolder(false);
    }
  };

  const fetchArticles = async () => {
    setIsLoadingArticles(true);
    try {
      const res = await fetch('/api/knowledge-base');
      if (res.ok) {
        const data = await res.json();
        setKnowledgeArticles(data);
      }
    } catch (err) {
      console.error("Failed to load knowledge articles:", err);
    } finally {
      setIsLoadingArticles(false);
    }
  };

  useEffect(() => {
    fetchArticles();
  }, []);

  const handleAddArticle = async () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    try {
      const res = await fetch('/api/knowledge-base', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: newCategory,
          title: newTitle.trim(),
          content: newContent.trim(),
          createdBy: "engineer@dozee.io"
        })
      });
      if (res.ok) {
        setNewTitle('');
        setNewContent('');
        setIsAddingArticle(false);
        await fetchArticles();
      }
    } catch (err) {
      console.error("Failed to add instruction manual:", err);
    }
  };

  const handleDeleteArticle = async (id: string) => {
    try {
      const res = await fetch(`/api/knowledge-base/${id}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        await fetchArticles();
      }
    } catch (err) {
      console.error("Failed to delete grounding article:", err);
    }
  };

  useEffect(() => {
    if (device.fsrProperties) {
      setFsrProps(device.fsrProperties);
    }
  }, [device.recorderId, device.fsrProperties]);

  // Process FSR Data (Memoized)
  const fsrFilter = fsrProps.FsrBaseline - fsrProps.FsrThreshold;
  const fsrData = useMemo(() => {
    return (device.fsrData || []).map(d => {
      const rawTs = d.unixTimestamp ?? (d.time !== undefined ? d.time : d.Timestamp);
      const timestamp = toEpochMs(rawTs);
      let avg = d.values ? d.values.reduce((a: number, b: number) => a + b, 0) / d.values.length : (d.FsrValue ?? d.fsr);
      if (isNaN(avg)) avg = 0;
      return {
        timestamp,
        avg,
        avgHigh: (!isNaN(avg) && !isNaN(fsrFilter) && avg > fsrFilter) ? avg : null,
      };
    }).filter(d => d.timestamp > 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.fsrData, fsrProps.FsrBaseline, fsrProps.FsrThreshold, fsrFilter]);

  // Process Vitals Data (Memoized)
  const vitalsData = useMemo(() => {
    const userRecords = device.telemetry?.userRecords || device.deepDive?.userRecords || [];
    return userRecords.map((d: UserRecord) => {
      const rawTs = d.Timestamp || (d as any).unixTimestamp || (d as any).time;
      const timestamp = toEpochMs(rawTs);
      return {
        timestamp,
        hr: d.HeartRate || d.SelectedHeartRate || 0,
        br: d.BreathRate || 0,
        hrConf: d.HeartRateConfidence || 0,
        brConf: d.BreathRateConfidence || 0,
      };
    }).filter(d => d.timestamp > 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.telemetry?.userRecords, device.deepDive?.userRecords]);

  // Process Events for Graph (Memoized)
  const eventData = useMemo(() => {
    return device.events.map((e: TimelineEvent) => {
      let y = 1;
      let color = '#71717a'; // Default Zinc
      const type = (e.type || '').toLowerCase();
      let category: any = e.category;
      const text = (e.text || '').toLowerCase();

      // Check catalog lookup
      let lookupEvent = e.eventId ? getFwEventByEventId(e.eventId) : undefined;
      if (!lookupEvent) {
        const cleanText = (e.text || '').trim();
        const cleanLabel = (e.label || '').trim();
        lookupEvent = getFwEventByEventId(cleanText) || getFwEventByEventId(cleanLabel);
      }
      if (!lookupEvent && (e.eventName || e.eventType)) {
        lookupEvent = getFwEventByMetadata(e.eventName, e.eventType);
      }

      const resolvedPipe = resolvePipeline(e.eventName, e.eventType, lookupEvent, e.category);
      
      const nameUpper = String(e.eventName || lookupEvent?.eventName || '').toUpperCase();
      const typeUpper = String(e.eventType || lookupEvent?.eventType || '').toUpperCase();
      const valUpper = String(lookupEvent?.value || '').toUpperCase();
      
      const isSheet1 = nameUpper === 'SHEET1' || typeUpper === 'SHEET1' || text.includes('sheet 1') || text.includes('sheet1');
      const isSheet2 = nameUpper === 'SHEET2' || typeUpper === 'SHEET2' || text.includes('sheet 2') || text.includes('sheet2');
      const isOnlineStatus = nameUpper === 'ONLINE_STATUS' || typeUpper === 'ONLINE_STATUS' || text.includes('online status') || text.includes('online_status');
      
      const isDisconnected = 
        text.includes('disconnected') || 
        text.includes('disconnect') || 
        valUpper === 'DISCONNECTED' ||
        type === 'disconnected';

      const isOnBed = 
        e.eventId === 'EVN_ON_BED_ID' || 
        lookupEvent?.eventId === 'EVN_ON_BED_ID' || 
        valUpper === 'ON_BED' ||
        text.includes('on bed') || 
        text.includes('on_bed') || 
        text.includes('on-bed');

      const isOffBed = 
        e.eventId === 'EVN_OFF_BED_ID' || 
        lookupEvent?.eventId === 'EVN_OFF_BED_ID' || 
        valUpper === 'OFF_BED' ||
        text.includes('off bed') || 
        text.includes('off_bed') || 
        text.includes('off-bed') || 
        text.includes('out of bed') || 
        text.includes('out_of_bed');

      if (category === 'ALERT' || type === 'alert_gen') {
        y = 10; // Shifting ALERT to Y = 10
        color = '#ef4444'; // Red
        category = 'ALERT';
      } else if ((isSheet1 || isSheet2 || isOnlineStatus) && isDisconnected) {
        y = 1; // Sensor
        color = '#ef4444'; // Red
        category = 'SENSOR';
      } else if (isOnBed) {
        y = 9; // Monitoring
        color = '#38bdf8'; // Light blue
        category = 'MONITORING';
      } else if (isOffBed) {
        y = 9; // Monitoring
        color = '#f97316'; // Orange
        category = 'MONITORING';
      } else if (lookupEvent || e.eventName || e.eventType) {
        const isBedOccupancy = e.eventId === 'EVN_ON_BED_ID' || e.eventId === 'EVN_OFF_BED_ID' || 
                             (lookupEvent?.eventId === 'EVN_ON_BED_ID' || lookupEvent?.eventId === 'EVN_OFF_BED_ID') ||
                             (e.eventName === 'BED_OCCUPANCY') || (e.eventType === 'BED_OCCUPANCY');

        if (isBedOccupancy) {
          category = 'MONITORING';
          y = 9;
          color = '#eab308'; // Yellow (Occupancy)
        } else {
          category = resolvedPipe === 'FW Diagnostics' ? 'FW_DIAGNOSTICS' : resolvedPipe.toUpperCase() as any;
          const level = lookupEvent?.level || (type === 'critical' || type === 'error' || type === 'alert_gen' ? 'ERROR' : type === 'warning' ? 'WARN' : 'INFO');
          const isCriticalOrError = level === 'ERROR' || level === 'CRITICAL';

          if (resolvedPipe === 'Sensor') {
            y = 1;
            color = isCriticalOrError ? '#ef4444' : '#d946ef';
          } else if (resolvedPipe === 'FW Diagnostics') {
            y = 2;
            color = isCriticalOrError ? '#ef4444' : '#8b5cf6'; // Violet
          } else if (resolvedPipe === 'Storage') {
            y = 3;
            color = isCriticalOrError ? '#ef4444' : '#6366f1';
          } else if (resolvedPipe === 'Network') {
            y = 4;
            color = isCriticalOrError ? '#ef4444' : '#f97316';
          } else if (resolvedPipe === 'Upload') {
            y = 5;
            color = isCriticalOrError ? '#ef4444' : '#3b82f6';
          }
        }
      } else {
        // Fallback for standard/legacy events
        // Grouping by Pipeline Order (Layered)
        if (category === 'ALERT' || type === 'alert_gen') {
          y = 10; // Shifting ALERT to Y = 10
          color = '#ef4444'; // Red
        } else if (category === 'FW_DIAGNOSTICS' || type === 'fw_diagnostics') {
          y = 2;
          color = '#8b5cf6'; // Violet
        } else if (category === 'MONITORING' || type === 'monitoring') {
          y = 9;
          if (text.includes('occupancy')) color = '#eab308'; // Yellow
          else if (text.includes('resident')) color = '#f97316'; // Orange
          else color = '#ec4899'; // Pink
        } else if (type === 'postcompute') {
          y = 8;
          color = '#059669'; // Emerald 600
        } else if (type === 'compute' || type === 'computeworker' || type === 'low_confidence' || type === 'low_fsr') {
          y = 7;
          if (type === 'low_confidence') color = '#a855f7'; // Purple
          else if (type === 'low_fsr') color = '#eab308'; // Yellow
          else color = '#10b981'; // Emerald 500
        } else if (type === 'precompute') {
          y = 6;
          color = '#34d399'; // Emerald 400
        } else if (category === 'UPLOAD' || type === 'upload') {
          y = 5;
          if (text.includes('file stuck')) color = '#f97316'; // Red-orange (Orange 500)
          else color = '#3b82f6'; // Blue
        } else if (category === 'NETWORK' || type === 'network' || type === 'wifi_issue') {
          y = 4;
          if (text.includes('weak wifi')) color = '#ef4444'; // Red
          else if (text.includes('online')) color = '#86efac'; // Very light green (Green 300)
          else color = '#f97316'; // Orange
        } else if (category === 'STORAGE' || type === 'storage' || type === 'file_stuck') {
          y = 3;
          color = '#6366f1'; // Indigo
        } else if (category === 'SENSOR' || type === 'sensor') {
          y = 1;
          if (text.includes('sheet disconnected')) color = '#ef4444'; // Red
          else color = '#d946ef'; // Fuchsia
        }
      }

      const timestamp = toEpochMs(e.timestamp);

      return {
        timestamp,
        type: e.type,
        category: category,
        text: e.text,
        body_log_summary: e.body_log_summary || (lookupEvent ? `[${lookupEvent.eventId}] Type: ${lookupEvent.eventType}, Name: ${lookupEvent.eventName}, Data Type: ${lookupEvent.dataType}, Value: ${lookupEvent.value}, Category: ${lookupEvent.category}, Priority: ${lookupEvent.priority}, Level: ${lookupEvent.level} - ${lookupEvent.logSummary}` : ''),
        y: y,
        color: color,
        eventName: e.eventName || lookupEvent?.eventName,
        eventType: e.eventType || lookupEvent?.eventType
      };
    }).filter(d => d.timestamp > 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.events]);

  // Process WiFi trends (Memoized with dual RSSI & Speed metrics)
  const wifiChartData = useMemo(() => {
    const list: Array<{
      timestamp: number;
      rssi: number;
      speedKbps: number;
      speedMbps: number;
      speedFormatted: string;
      raw?: string;
    }> = [];

    if (Array.isArray(device.wifiData) && device.wifiData.length > 0) {
      device.wifiData.forEach(d => {
        if (d && typeof d.rssi === 'number') {
          list.push({
            timestamp: d.timestamp,
            rssi: d.rssi,
            speedKbps: d.bandwidth || 0,
            speedMbps: d.bandwidth ? Math.round((d.bandwidth / 1000) * 10) / 10 : 0,
            speedFormatted: d.speedFormatted || (d.bandwidth ? `${d.bandwidth} Kbps` : ''),
            raw: d.raw
          });
        }
      });
    }

    // Check device.rcaOutcome?.wifiSamples or device.telemetry?.wifiSamples
    const extraSamples = (device as any).rcaOutcome?.wifiSamples || (device as any).telemetry?.wifiSamples || [];
    if (Array.isArray(extraSamples) && extraSamples.length > 0) {
      extraSamples.forEach((w: any) => {
        const ts = (w.time ? w.time * 1000 : (w.timestamp || 0));
        if (ts > 0 && typeof w.rssi === 'number' && !list.some(item => Math.abs(item.timestamp - ts) < 2000)) {
          list.push({
            timestamp: ts,
            rssi: w.rssi,
            speedKbps: w.speedKbps || 0,
            speedMbps: w.speedKbps ? Math.round((w.speedKbps / 1000) * 10) / 10 : 0,
            speedFormatted: w.speed || (w.speedKbps ? `${w.speedKbps} Kbps` : ''),
            raw: w.raw
          });
        }
      });
    }

    // If still empty but we have latest_wifi_rssi and latest_wifi_speed with a timestamp
    if (list.length === 0 && device.latest_wifi_rssi) {
      const parsed = parseWifiRssiAndSpeed(device.latest_wifi_raw || device.latest_wifi_rssi);
      if (parsed.rawRssiNum !== null) {
        const ts = (device.lastSeenLog ? device.lastSeenLog * 1000 : Date.now());
        list.push({
          timestamp: ts,
          rssi: parsed.rawRssiNum,
          speedKbps: device.latest_wifi_speed_kbps || parsed.speedKbps || 0,
          speedMbps: (device.latest_wifi_speed_kbps || parsed.speedKbps) ? Math.round(((device.latest_wifi_speed_kbps || parsed.speedKbps!) / 1000) * 10) / 10 : 0,
          speedFormatted: device.latest_wifi_speed || parsed.speed || '',
          raw: device.latest_wifi_raw
        });
      }
    }

    return list.sort((a, b) => a.timestamp - b.timestamp);
  }, [device.wifiData, (device as any).rcaOutcome?.wifiSamples, device.latest_wifi_rssi, device.latest_wifi_speed, device.latest_wifi_raw, device.latest_wifi_speed_kbps, device.lastSeenLog]);

  // Compute boundaries for charts (Memoized)
  const bounds = useMemo(() => {
    const minTimes: number[] = [];
    const maxTimes: number[] = [];

    if (device.analysisStart && device.analysisEnd) {
      const startMs = toEpochMs(device.analysisStart);
      const endMs = toEpochMs(device.analysisEnd);
      if (startMs > 0) minTimes.push(startMs);
      if (endMs > 0) maxTimes.push(endMs);
    }

    if (fsrData.length > 0) {
      minTimes.push(fsrData[0].timestamp);
      maxTimes.push(fsrData[fsrData.length - 1].timestamp);
    }
    if (vitalsData.length > 0) {
      minTimes.push(vitalsData[0].timestamp);
      maxTimes.push(vitalsData[vitalsData.length - 1].timestamp);
    }
    if (eventData.length > 0) {
      minTimes.push(eventData[0].timestamp);
      maxTimes.push(eventData[eventData.length - 1].timestamp);
    }
    if (wifiChartData.length > 0) {
      minTimes.push(wifiChartData[0].timestamp);
      maxTimes.push(wifiChartData[wifiChartData.length - 1].timestamp);
    }

    let minTime = minTimes.length > 0 ? Math.min(...minTimes) : Date.now() - 86400000;
    let maxTime = maxTimes.length > 0 ? Math.max(...maxTimes) : Date.now();

    if (isNaN(minTime) || minTime <= 0) minTime = Date.now() - 86400000;
    if (isNaN(maxTime) || maxTime <= 0 || maxTime <= minTime) maxTime = minTime + 86400000;

    return {
      safeMinTime: minTime,
      safeMaxTime: maxTime,
    };
  }, [fsrData, vitalsData, eventData, wifiChartData, device.analysisStart, device.analysisEnd]);

  const { safeMinTime, safeMaxTime } = bounds;

  // Process chart arrays dynamically with Peak-Preserving Min/Max algorithm for fast 60FPS UI without losing spikes or drops
  const downsampledFsrDataForChart = useMemo(() => {
    if (!fsrData) return [];
    if (logFidelityMode === 'raw') return fsrData;
    if (logFidelityMode === 'high_detail') return peakPreservingDownsample(fsrData, 3500);
    return peakPreservingDownsample(fsrData, 1500);
  }, [fsrData, logFidelityMode]);

  const downsampledVitalsDataForChart = useMemo(() => {
    if (!vitalsData) return [];
    if (logFidelityMode === 'raw') return vitalsData;
    if (logFidelityMode === 'high_detail') return peakPreservingDownsample(vitalsData, 3000);
    return peakPreservingDownsample(vitalsData, 1200);
  }, [vitalsData, logFidelityMode]);

  const downsampledEventDataForChart = useMemo(() => {
    if (!eventData) return [];
    if (logFidelityMode === 'raw') return eventData;
    if (logFidelityMode === 'high_detail') return eventPreservingDownsample(eventData, 1000);
    return eventPreservingDownsample(eventData, 400);
  }, [eventData, logFidelityMode]);

  // Backward compatibility alias
  const wifiData = wifiChartData;

  // Pre-compile anonymized context for the Gemini chatbot to preserve privacy (Memoized)
  const getAnonymizedContext = () => {
    return {
      fsrThresholds: {
        FsrBaseline: fsrProps.FsrBaseline,
        FsrThreshold: fsrProps.FsrThreshold,
        OccupancyFsrBaseline: fsrProps.OccupancyFsrBaseline,
        OccupancyFsrDelta: fsrProps.OccupancyFsrDelta,
        lowFsrLimit: fsrProps.FsrBaseline - fsrProps.FsrThreshold,
      },
      technicalStats: {
        alertCount: device.alert_count,
        lowConfidenceCount: device.low_confidence_count,
        lowFsrCount: device.low_fsr_count,
        occupancyEvents: device.occupancy_events,
        sampleDropCount: device.sample_drop_count,
        sheetDisconnectCount: device.sheet_disconnect_count,
        latestWifiRssi: device.latest_wifi_rssi,
        latestWifiSpeed: device.latest_wifi_speed,
        latestWifiSpeedKbps: device.latest_wifi_speed_kbps,
        weakWifiCount: device.weak_wifi_count,
        wifiDisconnectCount: device.wifi_disconnect_count,
        latestUploadQueue: device.latest_upload_queue,
        latestOnlineStatus: device.latest_online_status,
      },
      wifiDataSample: wifiChartData.slice(-35).map((w: any) => ({
        timeOffsetMinutes: Math.round((w.timestamp - safeMinTime) / 60000),
        rssi: w.rssi,
        speedKbps: w.speedKbps,
        speedFormatted: w.speedFormatted,
      })),
      fsrDataSample: fsrData.slice(-35).map((d: any) => ({
        timeOffsetMinutes: Math.round((d.timestamp - safeMinTime) / 60000),
        avg: parseFloat(d.avg.toFixed(1)),
      })),
      vitalsDataSample: vitalsData.slice(-35).map((d: any) => ({
        timeOffsetMinutes: Math.round((d.timestamp - safeMinTime) / 60000),
        hr: d.hr,
        br: d.br,
        hrConf: d.hrConf,
        brConf: d.brConf,
      })),
      recentLogs: eventData.slice(-35).map((e: any) => ({
        timeOffsetMinutes: Math.round((e.timestamp - safeMinTime) / 60000),
        type: e.type,
        text: e.text,
      })),
      pairLogs: ((device.telemetry?.pairLogs || device.deepDive?.pairLogs) || []).map((p: any) => ({
        Action: p.Action,
        CreatedAt: p.CreatedAt,
        RecorderId: p.RecorderId,
        UserId: p.UserId
      })),
    };
  };

  const handleSendMessage = async (messageText: string) => {
    const textToSend = messageText.trim();
    if (!textToSend || isSendingChat) return;

    const currentAgentHistory = agentChats[selectedAgent];
    const newMessages = [...currentAgentHistory, { role: 'user' as const, text: textToSend }];
    
    setAgentChats(prev => ({
      ...prev,
      [selectedAgent]: newMessages
    }));
    setIsSendingChat(true);

    try {
      const response = await fetch('/api/device-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          deviceContext: getAnonymizedContext(),
          agentRole: selectedAgent
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to analyze data");
      }

      const resData = await response.json();
      setAgentChats(prev => ({
        ...prev,
        [selectedAgent]: [...newMessages, { role: 'model', text: resData.text || "No response received." }]
      }));
    } catch (err: any) {
      setAgentChats(prev => ({
        ...prev,
        [selectedAgent]: [...newMessages, { role: 'model', text: `⚠️ Error trying to analyze telemetry: ${err.message}` }]
      }));
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleRunSqlAnalysis = async () => {
    if (isRunningSqlAnalysis || isSendingChat) return;
    
    const queryToExecute = sqlQueryInput.trim();
    if (!queryToExecute) return;

    // Append user command explaining the query execution
    const userMsg = {
      role: 'user' as const,
      text: `💻 Executing SQL Cluster Query & Generating Technical Assessment Report...\n\n\`\`\`sql\n${queryToExecute}\n\`\`\``
    };

    setAgentChats(prev => ({
      ...prev,
      [selectedAgent]: [...prev[selectedAgent], userMsg]
    }));
    setIsRunningSqlAnalysis(true);
    setIsSendingChat(true);

    try {
      const response = await fetch('/api/execute-sql-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceName: device.devicename,
          sqlQuery: queryToExecute
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || "Failed to execute query analysis");
      }

      const resData = await response.json();
      const prefixText = `📊 **Telemetry Query Success** (Source: ${resData.source}):\n\n`;
      
      setAgentChats(prev => ({
        ...prev,
        [selectedAgent]: [...prev[selectedAgent], userMsg, {
          role: 'model',
          text: prefixText + resData.text
        }]
      }));
      setShowSqlEditor(false); // Collapse on successful run
    } catch (err: any) {
      setAgentChats(prev => ({
        ...prev,
        [selectedAgent]: [...prev[selectedAgent], userMsg, {
          role: 'model',
          text: `⚠️ **SQL Analysis Failed**:\n\n${err.message}`
        }]
      }));
    } finally {
      setIsRunningSqlAnalysis(false);
      setIsSendingChat(false);
    }
  };

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const highFsr = payload.find((p: any) => p.name === 'FSR (High)');
      
      return (
        <div className="bg-white border-2 border-black/5 p-3 rounded-xl shadow-xl backdrop-blur-md bg-white/90">
          <p className="text-[10px] font-black uppercase tracking-widest text-black/30 mb-2">{new Date(label).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</p>
          {payload
            .filter((p: any) => p.name !== 'FSR (High)')
            .map((p: any, i: number) => (
              <div key={i} className="flex items-center gap-2 mb-1">
                <div 
                  className="w-2 h-2 rounded-full" 
                  style={{ backgroundColor: (p.name === 'FSR Value' && highFsr) ? highFsr.color : p.color }} 
                />
                <p className="text-xs font-bold text-zinc-900">{p.name}: <span className="text-zinc-600 font-mono">{typeof p.value === 'number' && !isNaN(p.value) ? p.value.toFixed(1) : '0.0'}</span></p>
              </div>
            ))}
        </div>
      );
    }
    return null;
  };

  const EventTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-zinc-900 border border-zinc-850 text-white p-3.5 rounded-xl shadow-2xl max-w-[300px] space-y-2">
          <div>
            <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-0.5">{new Date(data.timestamp).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</p>
            <p className="text-xs font-bold leading-tight text-white">{data.text}</p>
          </div>
          {data.body_log_summary && (
            <div className="pt-2 border-t border-zinc-800">
              <span className="text-[8px] font-black uppercase tracking-widest text-zinc-550 block mb-1">Metrics / Log Summary</span>
              <p className="text-[10px] font-mono leading-normal text-zinc-350 bg-zinc-950/80 p-2 rounded border border-zinc-850 break-all overflow-x-hidden whitespace-normal">
                {data.body_log_summary}
              </p>
            </div>
          )}
          <div className="flex items-center gap-1.5 pt-1">
            <span className={`text-[8px] font-black uppercase px-2 py-0.5 rounded ${
              data.type === 'critical' ? 'bg-red-500/20 text-red-100' : 'bg-amber-500/20 text-amber-200'
            }`}>{data.type}</span>
            {data.category && (
              <span className="text-[8px] font-black uppercase px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                {data.category}
              </span>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  // Dynamic card calculations
  const dynamicCardData = useMemo(() => {
    // 1. Sheet Disconnection Events
    let sheetDisconns: string | number = 'Insufficient data';
    if (device.sheet_disconnect_count !== undefined && device.sheet_disconnect_count !== null) {
      sheetDisconns = device.sheet_disconnect_count;
    } else if (Array.isArray(device.events)) {
      sheetDisconns = device.events.filter(e => e.category === 'SENSOR' && (e.text || '').toLowerCase().includes('disconnect')).length;
    }

    // 2. Wifi Speed
    let wifiSpeed: string = 'Insufficient data';
    if (device.latest_wifi_speed) {
      wifiSpeed = device.latest_wifi_speed;
    } else if (device.latest_wifi_speed_kbps !== undefined && device.latest_wifi_speed_kbps !== null && device.latest_wifi_speed_kbps > 0) {
      wifiSpeed = `${device.latest_wifi_speed_kbps} Kbps`;
    }

    // 3. Wifi RSSI
    const wifiRssi: string = device.latest_wifi_rssi || 'Insufficient data';

    // 4. Online Status (Offline Events and Online Minutes/Hours)
    let offlineEvents: string | number = 'Insufficient data';
    let onlineSub: string | undefined = undefined;

    if (Array.isArray(device.events)) {
      offlineEvents = device.events.filter(e => {
        const text = (e.text || '').toLowerCase();
        const type = e.type || '';
        return type === 'offline' || text.includes('offline') || (e.category === 'NETWORK' && text.includes('disconnected'));
      }).length;

      // Online events count
      const onlineEventsCount = device.events.filter(e => {
        const text = (e.text || '').toLowerCase();
        const type = e.type || '';
        return type === 'online' || text.includes('online') || (e.category === 'NETWORK' && text.includes('connected') && !text.includes('disconnected'));
      }).length;

      // 1 online event = 2 minutes online
      const finalOnlineCount = (device.online_status_events !== undefined && device.online_status_events !== null)
        ? device.online_status_events
        : onlineEventsCount;
      const onlineMinutes = finalOnlineCount * 2;
      
      if (onlineMinutes >= 60) {
        const h = Math.floor(onlineMinutes / 60);
        const m = onlineMinutes % 60;
        onlineSub = `${onlineMinutes} min (${h}h ${m}m)`;
      } else {
        onlineSub = `${onlineMinutes} min`;
      }
    } else if (device.online_status_events !== undefined && device.online_status_events !== null) {
      // Fallback if no events array but online_status_events exists
      offlineEvents = 0;
      const onlineMinutes = device.online_status_events * 2;
      if (onlineMinutes >= 60) {
        const h = Math.floor(onlineMinutes / 60);
        const m = onlineMinutes % 60;
        onlineSub = `${onlineMinutes} min (${h}h ${m}m)`;
      } else {
        onlineSub = `${onlineMinutes} min`;
      }
    }

    // 5. File Stuck (upload queue event number and Queue Depth (range))
    let queueRangeStr = 'N/A';
    if (Array.isArray(device.events)) {
      const depths = device.events
        .map(e => {
          const text = (e.text || '');
          const m = text.match(/queue=(\d+)/i) || text.match(/queue_depth=(\d+)/i) || text.match(/depth=(\d+)/i);
          return m ? parseInt(m[1], 10) : null;
        })
        .filter((v): v is number => v !== null && !isNaN(v));
      if (depths.length > 0) {
        const minQ = Math.min(...depths);
        const maxQ = Math.max(...depths);
        queueRangeStr = minQ === maxQ ? `${minQ}` : `${minQ} - ${maxQ}`;
      } else if (device.latest_upload_queue) {
        const num = parseInt(device.latest_upload_queue.replace(/[^\d]/g, ''), 10);
        if (!isNaN(num)) queueRangeStr = `${num}`;
      }
    }
    
    let fileStuckVal: string | number = 'Insufficient data';
    if (device.file_stuck_count !== undefined && device.file_stuck_count !== null) {
      fileStuckVal = device.file_stuck_count;
    } else if (Array.isArray(device.events)) {
      fileStuckVal = device.events.filter(e => e.type === 'file_stuck' || (e.text || '').toLowerCase().includes('file stuck')).length;
    }

    const uploadQueueEventNumber = device.file_backlog_events ?? 0;

    // 6. files received on server (measured by number of precompute logs)
    let filesReceivedVal: string | number = 'Insufficient data';
    let filesReceivedSub: string | undefined = undefined;
    if (Array.isArray(device.events)) {
      const precomputeLogs = device.events.filter(e => {
        const text = (e.text || '').toLowerCase();
        const type = (e.type || '').toLowerCase();
        const eventName = (e.eventName || '').toLowerCase();
        return type === 'precompute' || text.includes('precompute') || eventName.includes('precompute');
      });
      const count = precomputeLogs.length;
      filesReceivedVal = `${count} logs`;
      const mins = count * 2;
      if (mins >= 60) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        filesReceivedSub = `${mins} min (${h}h ${m}m)`;
      } else {
        filesReceivedSub = `${mins} min`;
      }
    }

    // 7. FSR range (min FSR - max FSR taken from FSR signal trend chart data)
    let fsrRangeVal: string = 'Insufficient data';
    const fsrPoints = fsrData.map(d => d.avg).filter((v): v is number => typeof v === 'number' && !isNaN(v));

    if (fsrPoints.length > 0) {
      const minFsr = Math.min(...fsrPoints);
      const maxFsr = Math.max(...fsrPoints);
      fsrRangeVal = `${Math.round(minFsr)} - ${Math.round(maxFsr)}`;
    }

    // 8. Vital counts (number of vitals with minutes/hours, if any one or both vital present, then its 30 sec)
    let vitalsVal: string | number = 'Insufficient data';
    let vitalsSub: string | undefined = undefined;

    const validVitals = vitalsData.filter(d => d.hr > 0 || d.br > 0);
    const userRecords = device.telemetry?.userRecords || device.deepDive?.userRecords || [];

    if (userRecords.length > 0 || (device.telemetry && !device.telemetry.isLoading)) {
      const vitalCount = validVitals.length;
      vitalsVal = `${vitalCount} vitals`;
      const mins = vitalCount * 0.5; // 30 sec per event = 0.5 min
      if (mins >= 60) {
        const h = Math.floor(mins / 60);
        const m = Math.round(mins % 60);
        vitalsSub = `${mins} min (${h}h ${m}m)`;
      } else {
        vitalsSub = `${mins} min`;
      }
    }

    return {
      sheetDisconns,
      wifiSpeed,
      wifiRssi,
      offlineEvents,
      onlineSub,
      fileStuckVal,
      uploadQueueEventNumber,
      queueRangeStr,
      filesReceivedVal,
      filesReceivedSub,
      fsrRangeVal,
      vitalsVal,
      vitalsSub
    };
  }, [device, fsrData, vitalsData]);

  return (
    <div className="flex flex-col xl:flex-row gap-6 items-start relative animate-in fade-in duration-500">
      {/* Main Column */}
      <div className="flex-1 min-w-0 space-y-6 w-full">
      {/* Non-blocking loading indicator at the very top */}
      {(device.telemetry?.isLoading || device.deepDive?.isLoading) && (
        <div className="absolute -top-12 left-0 right-0 h-1 overflow-hidden rounded-full bg-zinc-100">
          <motion.div 
            className="h-full bg-emerald-500"
            initial={{ x: "-100%" }}
            animate={{ x: "100%" }}
            transition={{ 
              duration: 1.5, 
              repeat: Infinity, 
              ease: "linear" 
            }}
          />
        </div>
      )}

      {/* Header Info */}
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-4">
          <div className={cn(
            "w-12 h-12 rounded-xl flex items-center justify-center shrink-0",
            device.status === 'Critical' || device.status === 'Sheet Disconnected' ? 'bg-red-50 text-red-600' : 
            device.status === 'WiFi Disconnected' ? 'bg-orange-50 text-orange-600' :
            device.status === 'Warning' || device.status === 'Low FSR (Not Occupied)' ? 'bg-amber-50 text-amber-600' : 
            'bg-green-50 text-green-600'
          )}>
            {device.status === 'Healthy' ? <CheckCircle size={24} /> : <AlertTriangle size={24} />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-2xl font-bold tracking-tight">{device.devicename}</h3>
              {(device.telemetry?.isLoading || device.deepDive?.isLoading) && (
                <Loader2 size={16} className="animate-spin text-emerald-500" />
              )}
            </div>
            <p className="text-xs text-zinc-500 font-medium">{device.facility || device.orgName || 'N/A'} • {device.orgName || 'N/A'}</p>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {device.bed && (
                <span className="text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold px-2 py-0.5 rounded-md">
                  {device.ward ? `${device.ward} | ` : ''}Bed {device.bed}
                </span>
              )}
              {device.model && (
                <span className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold px-2 py-0.5 rounded-md font-mono">
                  Model: {device.model}
                </span>
              )}
              <span 
                className={cn(
                  "text-[10px] font-bold px-2 py-0.5 rounded-md font-mono flex items-center gap-1.5 transition-colors",
                  currentFwVersion 
                    ? "bg-purple-500/10 text-purple-600 border border-purple-500/20" 
                    : "bg-zinc-100 text-zinc-500 border border-zinc-200"
                )}
                title="Firmware version reported by GIT_TAG or ESP_VERSION telemetry in OpenObserve"
              >
                <Database size={10} className={currentFwVersion ? "text-purple-500" : "text-zinc-400"} />
                {isLoadingFw ? (
                  <span className="flex items-center gap-1">FW: <Loader2 size={10} className="animate-spin" /></span>
                ) : (
                  <span>FW: {currentFwVersion || 'N/A'}</span>
                )}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSmartRcaModal(true)}
            className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
            title="Launch Smart 3-Tier Issue Root Cause Analysis"
          >
            <Sparkles size={13} className="text-emerald-200" />
            <span>Smart RCA</span>
          </button>

          {/* Export Analysis Excel Workbook / CSV */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowExportMenu(prev => !prev)}
              className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer transition-all hover:scale-[1.02] active:scale-[0.98]"
              title="Export complete device analysis or fleet summary"
            >
              <FileSpreadsheet size={13} className="text-emerald-400" />
              <span>Export Analysis</span>
              <ChevronDown size={11} className="text-zinc-400 ml-0.5" />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 p-1 text-xs">
                {/* Section 1: This Device */}
                <div className="px-2.5 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">This Device ({device.devicename})</div>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    const enriched: DeviceRecord = {
                      ...device,
                      fsrProperties: fsrProps,
                      fwVersion: currentFwVersion || device.fwVersion
                    };
                    exportSingleDeviceToExcel(enriched, {
                      analysisStart: analysisStart || device.analysisStart,
                      analysisEnd: analysisEnd || device.analysisEnd,
                      facilityName: device.facility || device.orgName
                    });
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">Excel Workbook (.xlsx)</div>
                    <div className="text-[10px] text-zinc-400">Full telemetry tabs & timeline</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    const enriched: DeviceRecord = {
                      ...device,
                      fsrProperties: fsrProps,
                      fwVersion: currentFwVersion || device.fwVersion
                    };
                    exportSingleDeviceToCsv(enriched, {
                      analysisStart: analysisStart || device.analysisStart,
                      analysisEnd: analysisEnd || device.analysisEnd,
                      facilityName: device.facility || device.orgName
                    });
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileText size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">CSV Document (.csv)</div>
                    <div className="text-[10px] text-zinc-400">Inventory metrics overview</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenu(false);
                    const enriched: DeviceRecord = {
                      ...device,
                      fsrProperties: fsrProps,
                      fwVersion: currentFwVersion || device.fwVersion
                    };
                    exportSingleDeviceToJson(enriched, {
                      analysisStart: analysisStart || device.analysisStart,
                      analysisEnd: analysisEnd || device.analysisEnd,
                      facilityName: device.facility || device.orgName
                    });
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileText size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">JSON Document (.json)</div>
                    <div className="text-[10px] text-zinc-400">Inventory metrics JSON</div>
                  </div>
                </button>

                {/* Section 2: All Devices */}
                {allDevices && allDevices.length > 1 && (
                  <>
                    <div className="border-t border-zinc-100 my-1"></div>
                    <div className="px-2.5 py-1 text-[10px] font-bold text-zinc-400 uppercase tracking-wider">All Devices ({allDevices.length})</div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        exportAllDevicesToExcel(allDevices, {
                          analysisStart: analysisStart || device.analysisStart,
                          analysisEnd: analysisEnd || device.analysisEnd,
                          facilityName: device.facility || device.orgName
                        });
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-zinc-900">Excel Workbook (.xlsx)</div>
                        <div className="text-[10px] text-zinc-400">Complete fleet telemetry workbook</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        exportAllDevicesToCsv(allDevices, {
                          analysisStart: analysisStart || device.analysisStart,
                          analysisEnd: analysisEnd || device.analysisEnd,
                          facilityName: device.facility || device.orgName
                        });
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                    >
                      <FileText size={14} className="text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-zinc-900">CSV Document (.csv)</div>
                        <div className="text-[10px] text-zinc-400">Complete fleet inventory & health</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        exportAllDevicesToJson(allDevices, {
                          analysisStart: analysisStart || device.analysisStart,
                          analysisEnd: analysisEnd || device.analysisEnd,
                          facilityName: device.facility || device.orgName
                        });
                      }}
                      className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                    >
                      <FileText size={14} className="text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-zinc-900">JSON Document (.json)</div>
                        <div className="text-[10px] text-zinc-400">Complete fleet inventory & health JSON</div>
                      </div>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="text-right pl-3 border-l border-zinc-200">
            <p className="text-[10px] uppercase tracking-widest text-zinc-400 mb-0.5">Last Seen</p>
            <div className="flex items-center gap-1.5 justify-end text-xs font-bold text-zinc-600">
              <Clock size={12} />
              {device.lastSeenLog ? new Date(device.lastSeenLog * 1000).toLocaleString(undefined, { timeZone: 'UTC' }) + ' UTC' : 'Never'}
            </div>
          </div>
        </div>
      </div>


      {/* Technical Health Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
        {[
          { 
            label: 'Sheet Disconnections', 
            value: dynamicCardData.sheetDisconns, 
            icon: LinkIcon, 
            color: 'text-rose-500' 
          },
          { 
            label: 'WiFi Speed', 
            value: dynamicCardData.wifiSpeed, 
            icon: Gauge, 
            color: 'text-cyan-600' 
          },
          { 
            label: 'WiFi RSSI', 
            value: dynamicCardData.wifiRssi, 
            icon: Wifi, 
            color: 'text-orange-500' 
          },
          { 
            label: 'Online Status', 
            value: typeof dynamicCardData.offlineEvents === 'number' ? `${dynamicCardData.offlineEvents} offline` : dynamicCardData.offlineEvents, 
            subValue: dynamicCardData.onlineSub ? `Online: ${dynamicCardData.onlineSub}` : undefined,
            icon: Activity, 
            color: 'text-emerald-500' 
          },
          { 
            label: 'File Stuck', 
            value: dynamicCardData.fileStuckVal, 
            subValue: dynamicCardData.fileStuckVal !== 'Insufficient data' ? `Backlog: ${dynamicCardData.uploadQueueEventNumber} • Queue: ${dynamicCardData.queueRangeStr}` : undefined, 
            icon: Database, 
            color: 'text-blue-700' 
          },
          { 
            label: 'Files Received', 
            value: dynamicCardData.filesReceivedVal, 
            subValue: dynamicCardData.filesReceivedSub, 
            icon: CheckCircle, 
            color: 'text-indigo-600' 
          },
          { 
            label: 'FSR Range', 
            value: dynamicCardData.fsrRangeVal, 
            icon: Activity, 
            color: 'text-yellow-500' 
          },
          { 
            label: 'Vital Counts', 
            value: dynamicCardData.vitalsVal, 
            subValue: dynamicCardData.vitalsSub, 
            icon: Heart, 
            color: 'text-red-500' 
          },
        ].map((stat, i) => (
          <div key={i} className="bg-white hover:bg-zinc-50 border border-zinc-100 p-2 rounded-xl flex flex-col justify-between min-w-0 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-1 min-w-0 mb-1">
              <stat.icon size={11} className={cn(stat.color, "shrink-0")} />
              <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 truncate leading-none">{stat.label}</span>
            </div>
            <div className="flex flex-col justify-between leading-none mt-1">
              <span className="text-sm font-black text-zinc-800 tracking-tight">{stat.value}</span>
              {stat.subValue && (
                <span className="text-[8.5px] text-zinc-400 font-medium leading-normal mt-0.5" title={stat.subValue}>
                  {stat.subValue}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Pairing Status Timeline - Restored */}
      <div id="pairing-timeline">
        {(device.telemetry?.isLoading || device.deepDive?.isLoading) ? (
          <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
            <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 mb-6 flex items-center gap-2">
              <LinkIcon size={14} className="text-emerald-500" />
              Pairing Status Timeline
            </h4>
            <PairingStatusSkeleton />
          </div>
        ) : (
          <PairingStatusTimeline
            pairLogs={device.telemetry?.pairLogs || device.deepDive?.pairLogs || []}
            safeMinTime={safeMinTime}
            safeMaxTime={safeMaxTime}
          />
        )}
      </div>

      {/* Warnings Timeline - Match Reference Image */}
      <div id="pipeline-health" className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 mb-6 pb-3 border-b border-zinc-100">
          <h4 className="text-sm font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2 shrink-0">
            <AlertTriangle size={18} className="text-emerald-500" />
            Pipeline Health
          </h4>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Concise Inline Log Stream Resolution Switcher */}
            <div className="flex items-center gap-1 bg-zinc-100/90 p-1 rounded-xl border border-zinc-200/90 text-xs">
              <button
                type="button"
                onClick={() => setLogFidelityMode('scale_downed')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  logFidelityMode === 'scale_downed'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                }`}
                title="Scale downed Min/Max: Extracts local peaks & drops (0% spike loss) at 60 FPS"
              >
                <Zap size={12} />
                <span>Scale downed</span>
              </button>

              <button
                type="button"
                onClick={() => setLogFidelityMode('raw')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  logFidelityMode === 'raw'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                }`}
                title="Raw Full Resolution: Renders 100% of the ingested event log stream chronologically"
              >
                <Clock size={12} />
                <span>Raw Stream</span>
              </button>
            </div>
          </div>
        </div>

        {device.isLoadingLogs || device.isLoadingMeta ? (
          <TimelineChartSkeleton />
        ) : downsampledEventDataForChart.length === 0 ? (
          <div className="h-80 bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200 flex flex-col items-center justify-center text-zinc-400 text-xs font-medium gap-2">
            <Clock size={24} className="text-zinc-300" />
            <span>No timeline events or logs found for this device in the selected period.</span>
          </div>
        ) : (
          <div className="h-80 border-l border-zinc-200">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 30, bottom: 0, left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ccc" opacity={0.2} />
                <XAxis 
                  dataKey="timestamp" 
                  type="number" 
                  domain={[safeMinTime, safeMaxTime]} 
                  hide
                />
                <YAxis 
                  type="number" 
                  dataKey="y" 
                  domain={[0.5, 10.5]} 
                  ticks={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
                  tickFormatter={(val) => {
                    if (val === 10) return 'ALERT';
                    if (val === 9) return 'Monitoring';
                    if (val === 8) return 'Post-Comp';
                    if (val === 7) return 'Compute';
                    if (val === 6) return 'Pre-Comp';
                    if (val === 5) return 'Upload';
                    if (val === 4) return 'Network';
                    if (val === 3) return 'Storage';
                    if (val === 2) return 'FW Diagnostics';
                    if (val === 1) return 'Sensor';
                    return '';
                  }}
                  stroke="#71717a"
                  fontSize={9}
                  fontWeight="500"
                  axisLine={false}
                  tickLine={false}
                  width={80}
                />
                <ZAxis type="number" range={[60, 60]} />
                <Tooltip content={<EventTooltip />} />
                <Scatter name="Events" data={downsampledEventDataForChart}>
                  {downsampledEventDataForChart.map((entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* FSR Signal Chart - Main Focus */}
      <div id="fsr-signal" className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
            <Activity size={14} className="text-amber-500" />
            FSR Signal Trend
          </h4>
          {(device.fsrSource || (downsampledFsrDataForChart.length > 0 ? 'OpenObserve' : null)) && (
            <span className="text-[10px] font-medium text-zinc-400 bg-zinc-50 border border-zinc-100 px-2 py-0.5 rounded">
              Source: {device.fsrSource || 'OpenObserve'}
            </span>
          )}
        </div>
        <div className="h-64">
          {device.isLoadingLogs || device.isLoadingMeta || device.fsrData === undefined ? (
            <FsrChartSkeleton />
          ) : downsampledFsrDataForChart.length === 0 ? (
            <div className="h-full bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200 flex flex-col items-center justify-center text-zinc-400 text-xs font-medium gap-1.5">
              <Activity size={24} className="text-zinc-300" />
              <span>No FSR signal data found for the selected time range.</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={downsampledFsrDataForChart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                <XAxis 
                  dataKey="timestamp" 
                  type="number" 
                  domain={[safeMinTime, safeMaxTime]} 
                  tick={{fontSize: 9, fill: '#999'}}
                  tickFormatter={(ts) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 9, fill: '#999'}} domain={[0, 1100]} />
                
                {/* Reference Lines as requested */}
                {!isNaN(fsrFilter) && (
                  <ReferenceLine 
                    y={fsrFilter} 
                    stroke="#d4d4d8" 
                    strokeWidth={2}
                    label={{ 
                      value: `FSR Filter (${fsrFilter})`, 
                      position: 'insideTopRight', 
                      fill: '#71717a', 
                      fontSize: 10, 
                      fontWeight: 'bold' 
                    }} 
                  />
                )}
                {fsrProps.OccupancyFsrBaseline !== undefined && !isNaN(fsrProps.OccupancyFsrBaseline) && (
                  <ReferenceLine 
                    y={fsrProps.OccupancyFsrBaseline} 
                    stroke="#10b981" 
                    strokeWidth={2}
                    label={{ 
                      value: `Upper threshold (${fsrProps.OccupancyFsrBaseline})`, 
                      position: 'insideTopRight', 
                      fill: '#059669', 
                      fontSize: 10, 
                      fontWeight: 'bold' 
                    }} 
                  />
                )}
                {fsrProps.OccupancyFsrDelta !== undefined && !isNaN(fsrProps.OccupancyFsrDelta) && (
                  <ReferenceLine 
                    y={fsrProps.OccupancyFsrDelta} 
                    stroke="#f43f5e" 
                    strokeWidth={2}
                    label={{ 
                      value: `Lower Threshold (${fsrProps.OccupancyFsrDelta})`, 
                      position: 'insideTopRight', 
                      fill: '#e11d48', 
                      fontSize: 10, 
                      fontWeight: 'bold' 
                    }} 
                  />
                )}

                <Tooltip content={<CustomTooltip />} />
                
                {/* Dark gray dotted line for below filter */}
                <Line 
                  dataKey="avg" 
                  name="FSR Value" 
                  stroke="#3f3f46" 
                  strokeWidth={2} 
                  strokeDasharray="4 4" 
                  dot={false} 
                  isAnimationActive={false} 
                />
                {/* Solid green line for above filter */}
                <Line 
                  dataKey="avgHigh" 
                  name="FSR (High)" 
                  stroke="#22c55e" 
                  strokeWidth={3} 
                  dot={false} 
                  isAnimationActive={false} 
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* FSR Configuration Form - REQUIRED */}
      <div id="fsr-config">
        <FSRConfigForm 
          initialProps={fsrProps} 
          device={device} 
          onPropsChange={setFsrProps} 
          onSavedProps={(newProps) => {
            setFsrProps(newProps);
            if (onUpdateDevice) {
              const lowerThreshold = newProps.FsrBaseline - newProps.FsrThreshold;
              const updatedFsrData = (device.fsrData || []).map((d: any) => {
                const val = d.FsrValue !== undefined ? d.FsrValue : (d.fsr ?? d.values?.[0]);
                const isLow = val < lowerThreshold;
                return {
                  ...d,
                  isLowFsr: isLow,
                  occupiedFsrValue: isLow ? null : val
                };
              });
              onUpdateDevice({
                ...device,
                fsrProperties: newProps,
                fsrData: updatedFsrData
              });
            }
          }}
        />
      </div>





      {/* Vital Trends Chart */}
      <div id="vitals-trends" className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
            <Heart size={14} className="text-rose-500" />
            Vitals (HR & BR)
          </h4>
          {(device.vitalsSource || device.telemetry?.vitalsSource || (downsampledVitalsDataForChart.length > 0 ? 'OpenObserve' : null)) && (
            <span className="text-[10px] font-medium text-zinc-400 bg-zinc-50 border border-zinc-100 px-2 py-0.5 rounded">
              Source: {device.vitalsSource || device.telemetry?.vitalsSource || 'OpenObserve'}
            </span>
          )}
        </div>
        <div className="h-48">
          {device.isLoadingLogs || device.telemetry?.isLoading || device.deepDive?.isLoading ? (
            <VitalsChartSkeleton />
          ) : downsampledVitalsDataForChart.length === 0 ? (
            <div className="h-full bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200 flex flex-col items-center justify-center text-zinc-400 text-xs font-medium gap-1.5">
              <Heart size={20} className="text-zinc-300" />
              <span>No vitals telemetry data recorded in this period.</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={downsampledVitalsDataForChart} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                <XAxis 
                  dataKey="timestamp" 
                  type="number" 
                  domain={[safeMinTime, safeMaxTime]} 
                  tick={{fontSize: 9, fill: '#999'}}
                  tickFormatter={(ts) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis yAxisId="hr" axisLine={false} tickLine={false} tick={{fontSize: 9, fill: '#f43f5e'}} domain={[0, 220]} width={35} />
                <YAxis yAxisId="br" orientation="right" axisLine={false} tickLine={false} tick={{fontSize: 9, fill: '#3b82f6'}} domain={[0, 60]} width={35} />
                <Tooltip content={<CustomTooltip />} />
                <Line yAxisId="hr" name="HR" dataKey="hr" stroke="#f43f5e" strokeWidth={0} dot={{ r: 1.5, fill: '#f43f5e' }} activeDot={{ r: 4 }} isAnimationActive={false} />
                <Line yAxisId="br" name="BR" dataKey="br" stroke="#3b82f6" strokeWidth={0} dot={{ r: 1.5, fill: '#3b82f6' }} activeDot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* WiFi Telemetry (RSSI & Speed) Chart */}
      <div id="wifi-telemetry" className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
          <div className="flex items-center gap-3">
            <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
              <Wifi size={14} className="text-cyan-500" />
              WiFi Telemetry (RSSI & Speed)
            </h4>
            {wifiChartData.length > 0 && (
              <span className="text-[10px] font-semibold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-full">
                {wifiChartData.length} sample{wifiChartData.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
              <span className="text-zinc-600 font-semibold">RSSI (dBm)</span>
              {device.latest_wifi_rssi && (
                <span className="text-zinc-400 font-normal">[{device.latest_wifi_rssi}]</span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500 inline-block" />
              <span className="text-zinc-600 font-semibold">Speed</span>
              {device.latest_wifi_speed && (
                <span className="text-zinc-400 font-normal">[{device.latest_wifi_speed}]</span>
              )}
            </div>
          </div>
        </div>
        <div className="h-56">
          {wifiChartData.length === 0 ? (
            <div className="h-full bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200 flex flex-col items-center justify-center text-zinc-400 text-xs font-medium gap-1.5 p-4 text-center">
              <Wifi size={24} className="text-zinc-300" />
              <span>No WiFi signal (RSSI) or speed telemetry recorded in this period.</span>
              <span className="text-[10px] text-zinc-400 font-mono">Telemetry event: WIFI_RSSI ("-RSSI,Speed")</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={wifiChartData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f5f5f5" />
                <XAxis 
                  dataKey="timestamp" 
                  type="number" 
                  domain={[safeMinTime, safeMaxTime]} 
                  tick={{fontSize: 9, fill: '#999'}}
                  tickFormatter={(ts) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC'}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis 
                  yAxisId="rssi" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fontSize: 9, fill: '#f97316'}} 
                  domain={[-100, -20]} 
                  unit=" dBm"
                  width={55} 
                />
                <YAxis 
                  yAxisId="speed" 
                  orientation="right" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fontSize: 9, fill: '#06b6d4'}} 
                  domain={[0, 'auto']} 
                  unit=" Kbps"
                  width={60} 
                />
                <ReferenceLine 
                  yAxisId="rssi" 
                  y={-80} 
                  stroke="#ef4444" 
                  strokeDasharray="4 4" 
                  strokeWidth={1.5}
                  label={{ 
                    value: 'Weak Signal (-80 dBm)', 
                    position: 'insideBottomLeft', 
                    fill: '#ef4444', 
                    fontSize: 9,
                    fontWeight: 600
                  }} 
                />
                <Tooltip 
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div className="bg-white p-3 rounded-xl border border-zinc-200 shadow-xl text-xs space-y-1.5">
                          <p className="font-semibold text-zinc-800">
                            {new Date(data.timestamp).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                          </p>
                          <div className="flex items-center justify-between gap-4 text-orange-600">
                            <span>RSSI:</span>
                            <span className="font-bold">{data.rssi} dBm {data.rssi <= -80 ? '(Weak)' : '(Good)'}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-cyan-600">
                            <span>WiFi Speed:</span>
                            <span className="font-bold">{data.speedFormatted || `${data.speedKbps} Kbps`}</span>
                          </div>
                          {data.speedMbps > 0 && (
                            <div className="flex items-center justify-between gap-4 text-zinc-400 text-[10px]">
                              <span>Mbps equiv:</span>
                              <span>{data.speedMbps} Mbps</span>
                            </div>
                          )}
                          {data.raw && (
                            <div className="text-[9px] text-zinc-400 pt-1 border-t border-zinc-100 font-mono">
                              Raw: {data.raw}
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }} 
                />
                <Line 
                  yAxisId="rssi" 
                  name="RSSI (dBm)" 
                  dataKey="rssi" 
                  stroke="#f97316" 
                  strokeWidth={2} 
                  dot={{ r: 3, fill: '#f97316' }} 
                  activeDot={{ r: 5 }} 
                  isAnimationActive={false} 
                />
                <Line 
                  yAxisId="speed" 
                  name="WiFi Speed (Kbps)" 
                  dataKey="speedKbps" 
                  stroke="#06b6d4" 
                  strokeWidth={2} 
                  dot={{ r: 3, fill: '#06b6d4' }} 
                  activeDot={{ r: 5 }} 
                  isAnimationActive={false} 
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>


      {/* 🤖 Systematic Deterministic Diagnostic Board */}
      {device.report && (
        <div id="diagnostic-pipeline" className="bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-950 text-zinc-100 p-6 rounded-2xl border border-zinc-800 shadow-xl space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between border-b border-zinc-800 pb-4 gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20">
                <Sparkles size={20} className="animate-pulse" />
              </div>
              <div>
                <h4 className="text-sm font-black uppercase tracking-widest text-white flex items-center gap-2">
                  Systematic Diagnostic Pipeline Audit
                </h4>
                <p className="text-xs text-zinc-400 font-medium mt-0.5">
                  12-stage sequential deterministic root-cause investigation
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-2 flex-wrap">
              {device.analysisResult?.earliestFailure?.stage && device.analysisResult.earliestFailure.stage !== 'NONE' && (
                <div className="flex items-center gap-1.5 px-3 py-1 bg-red-500/10 border border-red-500/20 text-red-400 rounded-full text-[10px] font-black uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  Earliest Failure: {device.analysisResult.earliestFailure.stage}
                </div>
              )}
              {device.primaryStatus && (
                <span className={cn(
                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border",
                  device.primaryStatus === 'HEALTHY' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                  device.primaryStatus === 'WARNING' || device.primaryStatus === 'DEGRADED' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' :
                  'bg-red-500/10 text-red-400 border-red-500/20'
                )}>
                  {device.primaryStatus}
                </span>
              )}
            </div>
          </div>

          {/* 12-Stage Visual Sequential Pipeline Track */}
          <div className="space-y-3">
            <h5 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Sequential Ingestion & Diagnostics Pipeline</h5>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 lg:grid-cols-12 gap-2 text-center">
              {(() => {
                const stages = [
                  { key: 'SHEET', label: '1. Sheet', res: device.analysisResult?.deviceSide?.sheet },
                  { key: 'POD', label: '2. Pod', res: { state: device.analysisResult?.deviceSide?.restarts?.state === 'EXCESSIVE' ? 'CRITICAL' : 'HEALTHY' } },
                  { key: 'STORAGE', label: '3. Storage', res: device.analysisResult?.deviceSide?.storage },
                  { key: 'WIFI', label: '4. WiFi', res: device.analysisResult?.connectivity?.wifi },
                  { key: 'UPLOAD', label: '5. Upload', res: device.analysisResult?.connectivity?.upload },
                  { key: 'DAQ', label: '6. DAQ', res: device.analysisResult?.pipeline?.daq },
                  { key: 'PRECOMPUTE', label: '7. Pre-Comp', res: device.analysisResult?.pipeline?.precompute },
                  { key: 'COMPUTE', label: '8. Compute', res: device.analysisResult?.pipeline?.computeworker },
                  { key: 'POSTCOMPUTE', label: '9. Post-Comp', res: device.analysisResult?.pipeline?.postcompute },
                  { key: 'XDB', label: '10. xDB', res: device.analysisResult?.pipeline?.xdb },
                  { key: 'VITALSINT', label: '11. Vitals Int', res: device.analysisResult?.pipeline?.vitalsint },
                  { key: 'OUTPUT', label: '12. Output', res: device.analysisResult?.outputs?.dashboardOutput || { state: 'HEALTHY' } },
                ];

                const earliestFailureStage = (device.analysisResult?.earliestFailure?.stage || '').toUpperCase();

                return stages.map((stg) => {
                  const state = stg.res?.state || 'HEALTHY';
                  const isEarliest = earliestFailureStage === stg.key;

                  let colorClass = 'bg-emerald-500 text-emerald-950 border-emerald-400/30';
                  let bgClass = 'bg-emerald-500/10 border-emerald-500/20';
                  if (state === 'CRITICAL' || state === 'ERROR' || state === 'DISCONNECTED') {
                    colorClass = 'bg-red-500 text-red-950 border-red-400/30';
                    bgClass = 'bg-red-500/10 border-red-500/20';
                  } else if (state === 'WARNING' || state === 'DEGRADED' || state === 'LOW') {
                    colorClass = 'bg-yellow-500 text-yellow-950 border-yellow-400/30';
                    bgClass = 'bg-yellow-500/10 border-yellow-500/20';
                  } else if (state === 'UNKNOWN') {
                    colorClass = 'bg-zinc-600 text-zinc-100 border-zinc-500/30';
                    bgClass = 'bg-zinc-800/20 border-zinc-800';
                  }

                  return (
                    <div 
                      key={stg.key} 
                      className={cn(
                        "relative flex flex-col justify-between p-2.5 rounded-xl border text-center transition-all duration-300",
                        isEarliest ? "ring-2 ring-red-500/60 ring-offset-2 ring-offset-zinc-950 scale-[1.03] border-red-500 bg-red-500/10 shadow-[0_0_15px_rgba(239,68,68,0.25)]" : bgClass
                      )}
                    >
                      {isEarliest && (
                        <div className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[8px] font-extrabold px-1.5 py-0.5 rounded-full uppercase tracking-wider animate-bounce">
                          ROOT
                        </div>
                      )}
                      <span className="text-[10px] font-bold text-zinc-400 block truncate">{stg.label}</span>
                      <div className="mt-1.5 flex items-center justify-center">
                        <span className={cn("w-3.5 h-3.5 rounded-full flex items-center justify-center text-[8px] font-black border", colorClass)}>
                          ✓
                        </span>
                      </div>
                      <span className="text-[9px] font-extrabold tracking-wider mt-1 uppercase block truncate text-zinc-300 font-mono">
                        {state}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>

          {/* Main Content Grid: Investigation Metrics + Dynamic Action Guidance */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Device-Side & Telemetry Audits */}
            <div className="bg-zinc-900/40 p-4 rounded-xl border border-zinc-800/60 space-y-3">
              <h5 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 border-b border-zinc-800 pb-1.5">
                📟 Physical & System Vitals
              </h5>
              <div className="space-y-2.5 text-xs">
                {/* Sheet */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Sheet Connection</span>
                  <span className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase",
                    device.analysisResult?.deviceSide?.sheet?.state === 'CONNECTED' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                  )}>
                    {device.analysisResult?.deviceSide?.sheet?.state || 'CONNECTED'}
                  </span>
                </div>
                {/* FSR */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">FSR Avg Pressure</span>
                  <span className="text-zinc-200 font-mono">
                    {device.analysisResult?.deviceSide?.fsr?.average ? `${Math.round(device.analysisResult.deviceSide.fsr.average)} / 1024` : 'Healthy'}
                  </span>
                </div>
                {/* Storage */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Local Storage State</span>
                  <span className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase",
                    device.analysisResult?.deviceSide?.storage?.state === 'HEALTHY' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-yellow-500/10 text-yellow-400'
                  )}>
                    {device.analysisResult?.deviceSide?.storage?.state || 'HEALTHY'}
                  </span>
                </div>
                {/* Restarts */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Boot & Restarts</span>
                  <span className={cn(
                    "font-mono px-1.5 py-0.5 rounded text-[10px] font-extrabold",
                    (device.analysisResult?.deviceSide?.restarts?.count || 0) > 5 ? 'bg-red-500/10 text-red-400' : 'text-zinc-300'
                  )}>
                    {device.analysisResult?.deviceSide?.restarts?.count || 0} reboots
                  </span>
                </div>
              </div>
            </div>

            {/* Column 2: Connectivity & Ingestion Metrics */}
            <div className="bg-zinc-900/40 p-4 rounded-xl border border-zinc-800/60 space-y-3">
              <h5 className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 border-b border-zinc-800 pb-1.5">
                📡 Connectivity & Ingestion
              </h5>
              <div className="space-y-2.5 text-xs">
                {/* WiFi */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">WiFi Signal Quality</span>
                  <span className="text-zinc-200 font-mono">
                    {device.analysisResult?.connectivity?.wifi?.avgRssi ? `${device.analysisResult.connectivity.wifi.avgRssi} dBm` : 'Stable'}
                  </span>
                </div>
                {/* Upload Queue */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Upload Queue backlog</span>
                  <span className={cn(
                    "font-mono px-1.5 py-0.5 rounded text-[10px] font-bold",
                    (device.analysisResult?.connectivity?.upload?.queueLength || 0) > 10 ? 'bg-yellow-500/10 text-yellow-400' : 'text-zinc-300'
                  )}>
                    {device.analysisResult?.connectivity?.upload?.queueLength || 0} pkts
                  </span>
                </div>
                {/* DAQ delay */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">DAQ Ingest Delay</span>
                  <span className="text-zinc-200 font-mono">
                    {device.analysisResult?.pipeline?.daq?.delaySeconds !== undefined ? `${device.analysisResult.pipeline.daq.delaySeconds}s` : '0s'}
                  </span>
                </div>
                {/* ComputeWorker */}
                <div className="flex items-center justify-between">
                  <span className="text-zinc-400">Compute Threads</span>
                  <span className={cn(
                    "px-2 py-0.5 rounded text-[10px] font-extrabold uppercase",
                    device.analysisResult?.pipeline?.computeworker?.state === 'HEALTHY' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'
                  )}>
                    {device.analysisResult?.pipeline?.computeworker?.state || 'HEALTHY'}
                  </span>
                </div>
              </div>
            </div>

            {/* Column 3: Maintenance Action Card */}
            <div className="bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-transparent p-5 rounded-xl border border-emerald-500/20 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-emerald-400/10 text-emerald-400 rounded-lg">
                    <Wrench size={16} />
                  </div>
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                    Action Plan & Field Recommendation
                  </h5>
                </div>
                
                <p className="text-xs text-zinc-300 font-semibold mt-3 leading-relaxed">
                  {(() => {
                    const stg = (device.analysisResult?.earliestFailure?.stage || '').toUpperCase();
                    if (stg === 'SHEET') {
                      return "ACTION REQUIRED: Inspect physical sheet connector. Re-seat sheet 1 and sheet 2 cabling securely at the pod base.";
                    }
                    if (stg === 'STORAGE' || stg === 'POD') {
                      return "ACTION REQUIRED: Local pod SD card read/write failure. Replace or re-format the pod micro-SD storage card instantly.";
                    }
                    if (stg === 'WIFI' || stg === 'NETWORK') {
                      return "ACTION REQUIRED: Weak network coverage detected. Reposition the pod closer to the Access Point or install a local WiFi range booster.";
                    }
                    if (stg === 'UPLOAD') {
                      return "ACTION REQUIRED: Upload queue is blocked. Check local router firewall rules preventing outbound secure HTTP data streams to Dozee endpoints.";
                    }
                    if (stg === 'XDB' || stg === 'VITALSINT' || stg === 'POSTCOMPUTE') {
                      return "ACTION REQUIRED: Database write failure. Verify local network storage write permissions, database disk bounds, and schema compatibility.";
                    }
                    return "ACTION REQUIRED: Core components verified healthy. Proceed with standard scheduled telemetry maintenance and baseline validation.";
                  })()}
                </p>
              </div>

              <div className="text-[10px] text-zinc-400 font-medium mt-4 border-t border-zinc-800/60 pt-2 flex items-center gap-1.5">
                <ShieldCheck size={12} className="text-emerald-400" />
                Deterministic RCA compiled automatically
              </div>
            </div>
          </div>

          {/* Classified Issues Log */}
          {device.analysisResult?.issues && device.analysisResult.issues.length > 0 && (
            <div className="bg-zinc-950/50 p-4 rounded-xl border border-zinc-800/80 space-y-2.5">
              <h5 className="text-[10px] font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                ⚠️ Identified Pipeline Warnings & Faults ({device.analysisResult.issues.length})
              </h5>
              <div className="divide-y divide-zinc-800 text-xs">
                {device.analysisResult.issues.map((iss: any, idx: number) => (
                  <div key={idx} className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start gap-2 justify-between">
                    <span className="font-bold text-zinc-200 font-mono sm:w-1/3 truncate">
                      {iss.issue}
                    </span>
                    <span className="text-zinc-400 font-sans leading-relaxed text-[11px] sm:w-2/3">
                      {iss.evidence.join(' | ') || 'No additional parameters.'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AI Diagnostics Copilot Card */}
      <div id="ai-copilot" className="bg-zinc-50 border border-zinc-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="p-1 px-2.5 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center gap-1.5 text-xs font-black uppercase tracking-widest">
              <Sparkles size={12} className="animate-pulse" />
              AI Diagnostics Copilot Hub
            </div>
          </div>
          <span className="text-[10px] font-bold text-zinc-500 bg-zinc-200/60 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
            {selectedAgent === 'general' ? "General Specialist" : selectedAgent === 'fsr' ? "Calibrations Specialist" : "Observability Specialist"} Active
          </span>
        </div>

        <p className="text-xs text-zinc-500 mb-5 font-medium leading-relaxed">
          Talk to specialized AI expert agents optimized with targeted contexts, custom thresholds, and dedicated knowledge bases. 🩺💡
        </p>

        {/* Agent Role Selection Grid */}
        <div className="mb-5">
          <label className="block text-[10px] font-black uppercase text-zinc-400 tracking-wider mb-2.5">
            Select Active AI Specialist agent:
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { 
                id: 'general' as const, 
                title: "Full Copilot", 
                desc: "Coordinates FSR trends, processing alerts, and user pairing log histories.", 
                icon: Sparkles, 
                badge: "Core" 
              },
              { 
                id: 'fsr' as const, 
                title: "FSR Calibration Advisor", 
                desc: "Analyzes off-bed limits, baselines, and spring/memory foam compliance.", 
                icon: Settings2, 
                badge: "Hardware" 
              },
              { 
                id: 'issue' as const, 
                title: "Issue Analysis Expert", 
                desc: "Analyzes WiFi dropouts, upload queues, log backlogs, and vital confid. indexes.", 
                icon: ShieldAlert, 
                badge: "Network" 
              }
            ].map((agent) => {
              const isActive = selectedAgent === agent.id;
              const IconComp = agent.icon;
              return (
                <button
                  key={agent.id}
                  onClick={() => setSelectedAgent(agent.id)}
                  disabled={isSendingChat}
                  className={cn(
                    "relative text-left p-4 rounded-xl border text-xs transition-all hover:bg-white hover:border-zinc-300 hover:shadow-sm cursor-pointer disabled:opacity-50 flex flex-col justify-between min-h-[96px]",
                    isActive 
                      ? "border-zinc-900 bg-white ring-2 ring-zinc-900/5 shadow-md scale-[1.01]"
                      : "border-zinc-200 bg-zinc-100/60 text-zinc-600"
                  )}
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-black text-zinc-800 mb-1">
                      <IconComp size={13} className={cn(isActive ? "text-emerald-500 animate-pulse" : "text-zinc-400")} />
                      <span>{agent.title}</span>
                    </div>
                    <p className="text-[10px] leading-relaxed text-zinc-500 font-medium">
                      {agent.desc}
                    </p>
                  </div>
                  <span className={cn(
                    "absolute top-2 right-2 text-[8px] font-black uppercase px-2 py-0.5 rounded-full tracking-widest border",
                    isActive ? "bg-zinc-900 text-white border-zinc-900" : "bg-zinc-200/50 text-zinc-500 border-zinc-200"
                  )}>
                    {agent.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Chat History Box */}
        <div className="bg-white border border-zinc-200 rounded-xl p-4 min-h-[192px] max-h-72 overflow-y-auto mb-4 flex flex-col gap-3 custom-scrollbar">
          {chatMessages.map((msg, idx) => (
            <div 
              key={idx} 
              className={cn(
                "max-w-[85%] rounded-2xl p-3 text-xs leading-relaxed transition-all",
                msg.role === 'user' 
                  ? "bg-zinc-900 text-white rounded-br-none self-end"
                  : "bg-zinc-100 text-zinc-800 rounded-bl-none self-start"
              )}
            >
              <div className="whitespace-pre-wrap font-medium">
                {msg.text}
              </div>
            </div>
          ))}
          {isSendingChat && (
            <div className="bg-zinc-100 text-zinc-500 rounded-2xl rounded-bl-none p-3 text-xs self-start max-w-[80%] flex items-center gap-2 font-mono">
              <Loader2 size={12} className="animate-spin text-emerald-500" />
              Specialist is thinking...
            </div>
          )}
        </div>

        {/* Suggested Prompts */}
        <div className="flex flex-wrap gap-2 mb-4">
          {(selectedAgent === 'general' ? [
            { label: "🔍 Run general checkup", prompt: "Run a general diagnostic check on this device based on recent logs, user assignments, and thresholds." },
            { label: "🗄️ Analyze swap events", prompt: "Look at the device pairing and unpairing historic timeline. Has user assignment behavior interacted with telemetry trends?" },
            { label: "🩺 Overview pipeline audit", prompt: "Run a full audit of pipeline computational alerts and alerts over the telemetry period." }
          ] : selectedAgent === 'fsr' ? [
            { label: "🛌 Safety Calibration Engine", prompt: "Perform a Safety-Critical FSR Bed Occupancy Calibration analysis over the 24-hour time series according to the system specification rules, and output the calibrated threshold parameters in the desired JSON format." },
            { label: "⚠️ Analyze FSR anomalies", prompt: "Analyze the FSR signal trends. Are they hovering near the baseline, or are we seeing abnormal drops compared to the threshold?" },
            { label: "📦 Mattress physics inquiry", prompt: "Explain how thick memory-foam mattresses vs spring beds influence Dozee BCG piezo sensors under bed sheets." }
          ] : [
            { label: "📶 Examine WiFi & dropouts", prompt: "Look at the WiFi metrics and retry logs. Are there any network dropouts or weak levels that explain issues?" },
            { label: "📥 Micro-backlog queue analysis", prompt: "Analyze the upload queue backlog trend size and WiFi disconnect events." },
            { label: "🚫 Confidence HR/BR checks", prompt: "Check for any confidence dropouts (when HR/BR shows -1) and explain how noise rejection algorithms act on user motion." }
          ]).map((item, i) => (
            <button
              key={i}
              onClick={() => handleSendMessage(item.prompt)}
              disabled={isSendingChat}
              className="text-[10px] font-bold px-3 py-1.5 bg-zinc-200/60 text-zinc-700 hover:text-black hover:bg-zinc-200 rounded-full transition-all border border-zinc-200 disabled:opacity-50 cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Custom SQL Logs Compiler & Grounded AI Analysis Terminal */}
        <div className="mb-4">
          <button
            onClick={() => setShowSqlEditor(!showSqlEditor)}
            disabled={isSendingChat}
            className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-500/5 px-3 py-1.5 rounded-lg border border-emerald-500/10 transition-all hover:bg-emerald-500/10 cursor-pointer disabled:opacity-50"
          >
            <Database size={13} />
            <span>{showSqlEditor ? "Hide SQL Terminal" : "💻 Open SQL Diagnostics Terminal"}</span>
          </button>

          {showSqlEditor && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              className="mt-3 p-4 bg-zinc-950 text-zinc-100 rounded-xl border border-zinc-800 space-y-3 font-mono shadow-inner overflow-hidden text-left"
            >
              <div className="flex justify-between items-center text-[10px] text-zinc-400 pb-2 border-b border-zinc-900 font-bold">
                <span className="text-emerald-400 uppercase tracking-widest flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                  Active SQL Console
                </span>
                <span>Target: {device.devicename}</span>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Observability Log Query (Editable):</label>
                <textarea
                  value={sqlQueryInput}
                  onChange={(e) => setSqlQueryInput(e.target.value)}
                  rows={4}
                  className="w-full text-xs font-semibold bg-zinc-900 border border-zinc-800 rounded-lg p-3 text-emerald-300 font-mono outline-none focus:border-zinc-700 focus:bg-zinc-900/80 tracking-wide leading-relaxed custom-scrollbar"
                  placeholder="SELECT * FROM logs"
                />
              </div>

              <div className="flex justify-end pt-1 gap-2">
                <button
                  type="button"
                  onClick={() => setShowSqlEditor(false)}
                  className="px-3 py-1.5 text-[10px] font-black uppercase text-zinc-400 bg-transparent hover:bg-zinc-900 hover:text-zinc-100 rounded-lg border border-zinc-800 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRunSqlAnalysis}
                  disabled={isRunningSqlAnalysis || isSendingChat}
                  className="px-3.5 py-1.5 text-[10px] font-black uppercase text-zinc-900 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-all flex items-center gap-1.5 hover:shadow-lg hover:shadow-emerald-500/10 cursor-pointer disabled:opacity-50"
                >
                  {isRunningSqlAnalysis ? (
                    <>
                      <Loader2 size={12} className="animate-spin text-zinc-900" />
                      Executing...
                    </>
                  ) : (
                    <>
                      <Zap size={11} className="fill-current" />
                      Execute SQL Log Analysis
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Input area */}
        <ChatInputBar onSend={handleSendMessage} disabled={isSendingChat} />
      </div>

      {/* Event Log */}
      <div id="activity-logs" className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
            <Clock size={14} />
            Recent Activity Log (Pipeline Health & Diagnostics)
          </h4>

          {/* Color legend guide for values and levels */}
          <div className="flex items-center gap-3 text-[10px] text-zinc-400 bg-zinc-50/80 px-2.5 py-1 rounded-lg border border-zinc-100 shrink-0">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Positive / Connected
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> Error / Fail
            </span>
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Warn / Paused
            </span>
          </div>
        </div>

        {device.isLoadingLogs ? (
          <EventLogSkeleton />
        ) : (() => {
          // Compute enriched events with resolved pipeline categorization
          const enrichedEvents = device.events.slice().reverse().map(event => {
            let lookupEvent = event.eventId ? getFwEventByEventId(event.eventId) : undefined;
            if (!lookupEvent && (event.eventName || event.eventType)) {
              lookupEvent = getFwEventByMetadata(event.eventName, event.eventType);
            }
            return {
              ...event,
              lookupEvent,
              pipeline: resolvePipeline(event.eventName, event.eventType, lookupEvent, event.category)
            };
          });

          const filteredEvents = selectedPipeline === 'All'
            ? enrichedEvents.slice(0, 100)
            : enrichedEvents.filter(e => e.pipeline === selectedPipeline).slice(0, 100);

          const getLevelBadgeStyle = (level?: string) => {
            const lvl = level?.toUpperCase() || 'INFO';
            switch (lvl) {
              case 'DEBUG':
                return 'bg-zinc-50 text-zinc-500 border border-zinc-200';
              case 'INFO':
                return 'bg-blue-50 text-blue-700 border border-blue-200';
              case 'WARN':
                return 'bg-amber-50 text-amber-700 border border-amber-200';
              case 'ERROR':
                return 'bg-rose-50 text-rose-700 border border-rose-200';
              case 'CRITICAL':
                return 'bg-red-100 text-red-800 border border-red-300 font-black animate-pulse';
              default:
                return 'bg-zinc-50 text-zinc-500 border border-zinc-200';
            }
          };

          const getValueBadgeStyle = (value?: string, name?: string) => {
            const val = value?.toUpperCase() || '';
            const nm = name?.toUpperCase() || '';
            
            if (!val || val === '—') return '';
            
            if (['FAIL', 'FAILED', 'ERROR', 'SD_DEGRADED_MODE', 'RTC_DEGRADED_MODE'].includes(val)) {
              return 'bg-rose-50 text-rose-700 border border-rose-200 font-bold';
            }
            if (val === 'DISCONNECTED' && (nm === 'SHEET1' || nm === 'SHEET2' || nm === 'ONLINE_STATUS' || nm === 'SHEET')) {
              return 'bg-red-50 text-red-700 border border-red-200 font-bold';
            }
            if (val === 'ON_BED') {
              return 'bg-sky-50 text-sky-700 border border-sky-200 font-bold';
            }
            if (val === 'OFF_BED') {
              return 'bg-orange-50 text-orange-700 border border-orange-200';
            }
            if (['CONNECTED', 'SUCCESS', 'COMPLETED', 'OK', 'ONLINE'].includes(val)) {
              return 'bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold';
            }
            if (['DISCONNECTED', 'PAUSED'].includes(val)) {
              return 'bg-orange-50 text-orange-700 border border-orange-200';
            }
            if (['STARTED', 'RESUMED'].includes(val)) {
              return 'bg-sky-50 text-sky-700 border border-sky-200';
            }
            return 'bg-purple-50 text-purple-700 border border-purple-200';
          };

          const pipelines = ['All', 'Sensor', 'FW Diagnostics', 'Storage', 'Network', 'Upload'];

          return (
            <div className="space-y-4">
              {/* Pipeline Category Selection Tabs */}
              <div className="flex gap-1.5 flex-wrap border-b border-zinc-100 pb-4">
                {pipelines.map(pipeline => {
                  const count = pipeline === 'All'
                    ? enrichedEvents.length
                    : enrichedEvents.filter(e => e.pipeline === pipeline).length;

                  const isActive = selectedPipeline === pipeline;
                  return (
                    <button
                      key={pipeline}
                      type="button"
                      onClick={() => setSelectedPipeline(pipeline)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
                        isActive
                          ? "bg-zinc-900 text-white shadow-sm"
                          : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200/80"
                      )}
                    >
                      <span>{pipeline}</span>
                      <span className={cn(
                        "px-1.5 py-0.2 text-[9px] rounded-full",
                        isActive ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-500"
                      )}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Categorized Activity Stream */}
              <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {filteredEvents.map((event, i) => {
                  const evName = event.eventName || event.lookupEvent?.eventName;
                  const evType = event.eventType || event.lookupEvent?.eventType;
                  const evVal = event.lookupEvent?.value;
                  const evLvl = event.level || event.lookupEvent?.level || event.type;

                  return (
                    <div 
                      key={i} 
                      className="flex flex-col sm:flex-row sm:items-start gap-3 text-xs p-3 hover:bg-zinc-50 border border-zinc-100/50 rounded-xl transition-colors bg-white/50"
                    >
                      {/* Time and Severity badge panel */}
                      <div className="flex sm:flex-col items-center sm:items-start gap-2 shrink-0 sm:w-28">
                        <span className="text-zinc-400 font-mono text-[10.5px]">
                          {new Date(event.timestamp * 1000).toLocaleTimeString(undefined, { 
                            hour: '2-digit', 
                            minute: '2-digit', 
                            second: '2-digit', 
                            timeZone: 'UTC' 
                          })} UTC
                        </span>
                        <span className={cn(
                          "font-bold text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border",
                          getLevelBadgeStyle(evLvl)
                        )}>
                          {evLvl}
                        </span>
                      </div>

                      {/* Log text and resolved parameters */}
                      <div className="flex-1 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-4">
                          <span className="text-zinc-700 font-medium">{event.text}</span>
                          <span className="text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-md bg-zinc-100 text-zinc-500 border border-zinc-200/60 shrink-0">
                            {event.pipeline}
                          </span>
                        </div>

                        {/* Property badges: Name, Type, Value, ID */}
                        {(evName || evType || event.eventId || (evVal && evVal !== '—')) && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {evName && (
                              <span className="text-[9px] font-mono bg-indigo-50/80 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-100">
                                Name: {evName}
                              </span>
                            )}
                            {evType && (
                              <span className="text-[9px] font-mono bg-purple-50/80 text-purple-700 px-1.5 py-0.5 rounded border border-purple-100">
                                Type: {evType}
                              </span>
                            )}
                            {evVal && evVal !== '—' && (
                              <span className={cn(
                                "text-[9px] font-mono px-1.5 py-0.5 rounded border",
                                getValueBadgeStyle(evVal, evName)
                              )}>
                                Value: {evVal}
                              </span>
                            )}
                            {event.eventId && (
                              <span className="text-[9px] font-mono bg-amber-50/80 text-amber-700 px-1.5 py-0.5 rounded border border-amber-100">
                                ID: {event.eventId}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Human-friendly log description fallback */}
                        {(event.body_log_summary || event.lookupEvent?.logSummary) && (
                          <p className="text-zinc-400 text-[11px] italic pl-2 border-l border-zinc-200 mt-0.5">
                            Summary: {event.body_log_summary || event.lookupEvent?.logSummary}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {filteredEvents.length === 0 && (
                  <div className="text-center py-10 text-zinc-400 text-xs italic bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200">
                    No logs found matching the "{selectedPipeline}" pipeline filter.
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Smart Issue RCA Modal */}
      <SmartIssueRCAModal
        isOpen={showSmartRcaModal}
        onClose={() => setShowSmartRcaModal(false)}
        initialDeviceName={device.devicename}
        initialRecorderId={device.recorderId}
      />
      </div>

      {/* Quick Navigation Panel */}
      <div className="hidden xl:block w-36 shrink-0 sticky top-6 z-20">
        <div className="bg-zinc-50 border border-zinc-200/80 p-2.5 rounded-2xl space-y-0.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
          <p className="text-[9px] font-black uppercase tracking-widest text-zinc-400 mb-1.5 px-1.5">Quick Jump</p>
          {[
            { id: 'pairing-timeline', label: 'Pairing Status', icon: LinkIcon },
            { id: 'pipeline-health', label: 'Pipeline Health', icon: AlertTriangle },
            { id: 'fsr-signal', label: 'FSR Trend', icon: Activity },
            { id: 'vitals-trends', label: 'Vitals (HR/BR)', icon: Heart },
            { id: 'wifi-telemetry', label: 'WiFi Signal', icon: Wifi },
            { id: 'diagnostic-pipeline', label: 'Pipeline Audit', icon: ShieldCheck },
            { id: 'ai-copilot', label: 'AI Diagnostics', icon: Sparkles },
            { id: 'activity-logs', label: 'Activity Logs', icon: Clock }
          ].map((sec) => (
            <button
              key={sec.id}
              onClick={() => {
                const el = document.getElementById(sec.id);
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              className="w-full text-left px-2 py-1 rounded-lg hover:bg-zinc-200/60 text-[11px] font-semibold text-zinc-600 hover:text-zinc-900 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <sec.icon size={11} className="text-zinc-400 shrink-0" />
              <span className="truncate">{sec.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

};

export default DeviceDetail;
