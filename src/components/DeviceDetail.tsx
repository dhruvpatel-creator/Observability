import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'motion/react';
import { auth, googleProvider } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { DeviceRecord, TimelineEvent, UserRecord, FsrProperties } from '../types';
import { peakPreservingDownsample, eventPreservingDownsample } from '../utils';
import { DeeperDeepDive } from './DeeperDeepDive';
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
  Folder
} from 'lucide-react';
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
}
const FSRConfigForm: React.FC<FSRConfigFormProps> = ({ 
  initialProps, 
  device, 
  onPropsChange 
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

  // Dynamic state for self-contained Google spreadsheet logging auth
  const [localGoogleToken, setLocalGoogleToken] = useState<string | null>(localStorage.getItem('google_access_token'));
  const [isConnecting, setIsConnecting] = useState(false);

  const handleSheetAuth = async () => {
    setIsConnecting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
        setLocalGoogleToken(credential.accessToken);
      }
    } catch (e: any) {
      console.error("Google linking error in FSR component:", e);
    } finally {
      setIsConnecting(false);
    }
  };

  // Sync ONLY when the selected device's recorderId changes to prevent parent updates from wiping out active user typing
  useEffect(() => {
    setLocalFSR({
      baseline: String(initialProps.FsrBaseline ?? '1024'),
      threshold: String(initialProps.FsrThreshold ?? '874'),
      occBaseline: String(initialProps.OccupancyFsrBaseline ?? '400'),
      occDelta: String(initialProps.OccupancyFsrDelta ?? '200')
    });
    setShowConfirm(false); // Reset inline confirm when device changes
    fetchLogs(); // Load FSR change logs for the selected device
  }, [device.recorderId]);

  const parseSafeInt = (str: string, fallback: number = 0) => {
    const val = parseInt(str, 10);
    return isNaN(val) ? fallback : val;
  };

  // Debounce FSR props update on the outer component to prevent frame drops
  useEffect(() => {
    const timer = setTimeout(() => {
      onPropsChange({
        FsrBaseline: parseSafeInt(localFSR.baseline),
        FsrThreshold: parseSafeInt(localFSR.threshold),
        OccupancyFsrBaseline: parseSafeInt(localFSR.occBaseline),
        OccupancyFsrDelta: parseSafeInt(localFSR.occDelta)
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
      FsrBaseline: parseSafeInt(localFSR.baseline),
      FsrThreshold: parseSafeInt(localFSR.threshold),
      OccupancyFsrBaseline: parseSafeInt(localFSR.occBaseline),
      OccupancyFsrDelta: parseSafeInt(localFSR.occDelta)
    };

    const token = localStorage.getItem('google_access_token');

    try {
      const response = await fetch('/api/update-fsr-properties', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          deviceId: device.recorderId,
          userEmail: auth.currentUser?.email || 'unknown@dozee.io',
          ...targetProps
        })
      });

      if (response.ok) {
        const data = await response.json();
        let successMessage = 'FSR properties updated successfully!';
        
        if (data.loggedToFirestore) {
          successMessage += ' (Logged securely to Database ✅)';
        }
        
        if (data.loggedToSheet) {
          successMessage += ' (Sheet logged ✅)';
        } else if (token) {
          successMessage += ` (Sheet log warning: ${data.sheetMsg || 'not updated'})`;
        }
        
        setUpdateStatus({ type: 'success', message: successMessage });
        setTimeout(() => setUpdateStatus(null), 8000);
        
        // Refresh the FSR audit log list from Firestore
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
        <h4 className="text-xs font-black uppercase tracking-widest text-white/50 flex items-center gap-2">
          <Settings2 size={16} />
          Update FSR Thresholds
        </h4>
        {updateStatus && (
          <div className={`text-[10px] font-bold px-3 py-1 rounded-full ${
            updateStatus.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
          }`}>
            {updateStatus.message}
          </div>
        )}
      </div>
      
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1 opacity-60">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/20 flex justify-between">
            <span>Fsr Baseline</span>
            <span className="text-[8px] font-bold tracking-normal text-rose-500/80 uppercase">Read Only</span>
          </label>
          <input 
            type="number"
            disabled
            value={localFSR.baseline}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, baseline: e.target.value }))}
            className="w-full px-3 py-2 bg-zinc-800/50 border border-white/5 rounded-xl text-xs text-white/40 outline-none transition-all font-mono cursor-not-allowed"
          />
        </div>
        <div className="space-y-1 opacity-60">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/20 flex justify-between">
            <span>Fsr Threshold</span>
            <span className="text-[8px] font-bold tracking-normal text-rose-500/80 uppercase">Read Only</span>
          </label>
          <input 
            type="number"
            disabled
            value={localFSR.threshold}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, threshold: e.target.value }))}
            className="w-full px-3 py-2 bg-zinc-800/50 border border-white/5 rounded-xl text-xs text-white/40 outline-none transition-all font-mono cursor-not-allowed"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/30">Occupancy Baseline</label>
          <input 
            type="number"
            value={localFSR.occBaseline}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, occBaseline: e.target.value }))}
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[9px] font-black uppercase tracking-widest text-white/30">Occupancy Delta</label>
          <input 
            type="number"
            value={localFSR.occDelta}
            onChange={(e) => setLocalFSR(prev => ({ ...prev, occDelta: e.target.value }))}
            className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-xs focus:ring-1 focus:ring-emerald-500 outline-none transition-all font-mono"
          />
        </div>
      </div>

      <div className="mt-6 flex justify-end items-center gap-3">
        {showConfirm ? (
          <>
            <span className="text-[10px] text-amber-400 font-bold animate-pulse">
              Are you sure? Confirm changes:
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
              Confirm & Save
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

      {/* Google Sheets Logging indicator */}
      <div className="mt-5 pt-4 border-t border-white/5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className={`h-1.5 w-1.5 rounded-full ${localGoogleToken ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-600'}`} />
          <span className="text-[10px] text-white/50 font-medium">
            {localGoogleToken 
              ? `Google Sheets Logging Active (as ${auth.currentUser?.email || 'Dozee Tech User'})` 
              : 'Log changes to Google Sheets'}
          </span>
        </div>
        {!localGoogleToken ? (
          <button
            onClick={handleSheetAuth}
            disabled={isConnecting}
            className="text-[9px] font-black uppercase tracking-wider text-emerald-400 hover:text-emerald-300 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isConnecting ? 'Linking...' : 'Link Sheet'}
          </button>
        ) : (
          <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400">
            Linked
          </span>
        )}
      </div>

      {/* FSR Update Audit Logs History */}
      <div className="mt-6 pt-6 border-t border-white/5">
        <h5 className="text-[10px] font-black uppercase tracking-widest text-white/50 mb-3 flex items-center gap-2">
          <History size={14} className="text-emerald-500" />
          FSR Calibration Audit Trail (Firestore Database)
        </h5>
        
        {isLoadingLogs ? (
          <div className="text-[10px] text-white/30 animate-pulse py-2">Loading audit trail...</div>
        ) : logs.length === 0 ? (
          <div className="text-[10px] text-white/30 italic py-2">No persistent logs recorded for this device yet. Logs will appear here once saved.</div>
        ) : (
          <div className="max-h-40 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-zinc-800">
            {logs.map((log) => (
              <div key={log.id} className="bg-white/5 border border-white/5 rounded-xl p-3 text-[10px] hover:bg-white/10 transition-colors">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-semibold text-emerald-400">{log.userEmail}</span>
                  <span className="text-white/40 font-mono text-[9px]">{new Date(log.timestamp).toLocaleString()}</span>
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

  const [showTable, setShowTable] = useState<boolean>(true);

  const processedData = useMemo(() => {
    if (!pairLogs || pairLogs.length === 0) {
      return { sortedLogs: [], lineSegments: [], anomalyCount: 0, timeSpanMs: safeMaxTime - safeMinTime };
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

    const timeSpan = Math.max(1, safeMaxTime - safeMinTime);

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

      const fromPct = Math.max(0, Math.min(100, ((curr.timestamp - safeMinTime) / timeSpan) * 100));
      const toPct = Math.max(0, Math.min(100, ((next.timestamp - safeMinTime) / timeSpan) * 100));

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

    // Handle ongoing active paired session extending to the end of the timeline window (safeMaxTime)
    if (sorted.length > 0) {
      const lastLog = sorted[sorted.length - 1];
      if (lastLog.action === 'PAIRED') {
        const fromPct = Math.max(0, Math.min(100, ((lastLog.timestamp - safeMinTime) / timeSpan) * 100));
        const toPct = 100;
        if (fromPct < 100) {
          lineSegments.push({
            id: `seg_active_ongoing`,
            fromTs: lastLog.timestamp,
            toTs: safeMaxTime,
            fromPct,
            toPct,
            fromUser: lastLog.userId,
            toUser: lastLog.userId,
            isAnomaly: false,
          });
        }
      }

      // Handle case where device was already paired prior to safeMinTime up to first UNPAIRED log
      const firstLog = sorted[0];
      if (firstLog.action === 'UNPAIRED' && firstLog.timestamp > safeMinTime) {
        const toPct = Math.max(0, Math.min(100, ((firstLog.timestamp - safeMinTime) / timeSpan) * 100));
        if (toPct > 0) {
          lineSegments.push({
            id: `seg_initial_prior_paired`,
            fromTs: safeMinTime,
            toTs: firstLog.timestamp,
            fromPct: 0,
            toPct,
            fromUser: firstLog.userId,
            toUser: firstLog.userId,
            isAnomaly: false,
          });
        }
      }
    }

    return {
      sortedLogs: sortedLogsWithAnomaly,
      lineSegments,
      anomalyCount,
      timeSpanMs: timeSpan,
    };
  }, [pairLogs, safeMinTime, safeMaxTime]);

  const { sortedLogs, lineSegments, anomalyCount, timeSpanMs } = processedData;

  if (!pairLogs || pairLogs.length === 0) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <h4 className="text-xs font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2 mb-2">
          <LinkIcon size={14} className="text-emerald-500" />
          Pairing Status Timeline
        </h4>
        <div className="p-4 bg-zinc-50 rounded-xl text-center text-xs font-mono text-zinc-500 border border-zinc-200/80">
          No pairing or unpairing log events found within this analysis timeframe.
        </div>
      </div>
    );
  }

  const yAxisDateLabel = new Date(safeMinTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) + ' UTC';

  const xTicks = useMemo(() => {
    const ticks = [];
    for (let i = 0; i <= 3; i++) {
      const ts = safeMinTime + (timeSpanMs * (i / 3));
      const date = new Date(ts);
      const timeStr = date.toISOString().substring(11, 16);
      const dateStr = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
      ticks.push({ pct: (i / 3) * 100, label: `${dateStr} ${timeStr}` });
    }
    return ticks;
  }, [safeMinTime, timeSpanMs]);

  return (
    <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-zinc-100">
        <div className="flex items-center gap-3">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-900 flex items-center gap-2">
            <LinkIcon size={14} className="text-emerald-500" />
            Pairing Status Timeline
          </h4>

          {anomalyCount > 0 ? (
            <div className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-700 border border-amber-500/30 flex items-center gap-1.5 animate-pulse">
              <AlertTriangle size={13} className="text-amber-500 shrink-0" />
              <span>Consecutive Pair Anomaly Flagged ({anomalyCount})</span>
            </div>
          ) : (
            <div className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
              <CheckCircle size={11} className="text-emerald-500" />
              <span>Normal Sequence</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 text-[11px] font-medium text-zinc-600">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
            <span>PAIRED</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
            <span>UNPAIRED</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-4 h-0.5 bg-emerald-500 inline-block" />
            <span>Active Paired Session</span>
          </div>
          {anomalyCount > 0 && (
            <div className="flex items-center gap-1.5 text-amber-700 font-bold">
              <span className="w-4 h-0.5 bg-amber-500 border-b border-dashed border-amber-600 inline-block" />
              <span>Consecutive Pair Anomaly</span>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-stretch gap-3 mb-4">
        <div className="w-28 shrink-0 flex flex-col justify-between py-2 px-2.5 bg-zinc-50 border border-zinc-200/80 rounded-xl text-[10px] font-mono text-zinc-600">
          <div className="font-bold text-zinc-800 flex items-center gap-1">
            <Clock size={11} className="text-emerald-600" />
            <span>Y: Timeline</span>
          </div>
          <div className="my-auto font-bold text-emerald-700 bg-emerald-100/60 px-1.5 py-1 rounded text-center border border-emerald-200/60 leading-tight">
            Single Line<br />
            <span className="text-[9px] text-zinc-600 font-normal">{yAxisDateLabel}</span>
          </div>
          <div className="text-zinc-400 text-[9px] text-right truncate">
            {new Date(safeMinTime).toISOString().substring(0, 10)}
          </div>
        </div>

        <div className="flex-1 bg-zinc-50 rounded-xl p-4 border border-zinc-200/80 relative flex flex-col justify-between min-h-[110px]">
          <div className="relative w-full my-auto h-8 flex items-center">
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
                const pct = Math.max(0, Math.min(100, ((log.timestamp - safeMinTime) / timeSpanMs) * 100));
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

                    <div className={`w-3.5 h-3.5 rounded-full transition-transform group-hover/dot:scale-150 border-2 border-white shadow-md ${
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
                className="absolute bottom-full mb-3 -translate-x-1/2 bg-zinc-900 text-white p-2.5 rounded-xl text-[11px] shadow-xl z-30 border border-zinc-700 pointer-events-none min-w-[200px]"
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
                  <div className="mt-1.5 p-1 rounded bg-amber-950/80 border border-amber-700/60 text-amber-300 text-[10px] font-medium flex items-center gap-1">
                    <AlertTriangle size={11} className="shrink-0 text-amber-400" />
                    <span>{hoveredLog.anomalyNote}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="relative w-full pt-2 border-t border-zinc-200/60 flex items-center justify-between text-[10px] font-mono text-zinc-500">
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

      {/* Expandable Pairing Logs History Table */}
      <div className="pt-2 border-t border-zinc-100">
        <button
          type="button"
          onClick={() => setShowTable(!showTable)}
          className="w-full py-2 px-3 bg-zinc-50 hover:bg-zinc-100/80 transition-colors rounded-xl flex items-center justify-between text-xs font-bold text-zinc-700 border border-zinc-200/80 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <LinkIcon size={14} className="text-emerald-600" />
            <span>Pairing Events History Log ({sortedLogs.length} Records)</span>
          </div>
          <span className="text-[10px] text-zinc-500 font-mono">
            {showTable ? 'Hide Table ▲' : 'Show Table ▼'}
          </span>
        </button>

        {showTable && (
          <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200/80 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50/90 text-zinc-500 font-semibold border-b border-zinc-200/80 text-[11px]">
                <tr>
                  <th className="p-2.5 pl-3 font-mono">Timestamp (UTC)</th>
                  <th className="p-2.5">Action</th>
                  <th className="p-2.5 font-mono">User ID / Patient</th>
                  <th className="p-2.5 font-mono">Recorder ID</th>
                  <th className="p-2.5 pr-3">Status Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 font-mono text-[11px] text-zinc-700">
                {sortedLogs.slice().reverse().map((log, idx) => (
                  <tr key={idx} className="hover:bg-emerald-50/30 transition-colors">
                    <td className="p-2.5 pl-3 font-bold text-zinc-800 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                    </td>
                    <td className="p-2.5">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-bold text-[10px] ${
                        log.action === 'PAIRED' 
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300/80' 
                          : 'bg-rose-100 text-rose-800 border border-rose-300/80'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${log.action === 'PAIRED' ? 'bg-emerald-600' : 'bg-rose-600'}`} />
                        {log.action}
                      </span>
                    </td>
                    <td className="p-2.5 text-zinc-600 font-medium truncate max-w-[180px]">
                      {log.userId}
                    </td>
                    <td className="p-2.5 text-zinc-500 truncate max-w-[180px]">
                      {log.recorderId}
                    </td>
                    <td className="p-2.5 pr-3 text-zinc-500 font-sans text-[11px]">
                      {idx === 0 && log.action === 'PAIRED' ? (
                        <span className="text-emerald-700 font-bold flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Active Session
                        </span>
                      ) : (
                        <span>Logged Event</span>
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

const DeviceDetail: React.FC<DeviceDetailProps> = ({ device }) => {
  const [logFidelityMode, setLogFidelityMode] = useState<'peak_preserved' | 'high_detail' | 'raw'>('peak_preserved');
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
  const [sqlQueryInput, setSqlQueryInput] = useState(`SELECT body_timestamp, body_app_name, body_log_data_eventname, body_log_summary
FROM "default"
WHERE body_log_data_devicename = '${device.devicename}'
ORDER BY body_timestamp DESC
LIMIT 100`);
  const [isRunningSqlAnalysis, setIsRunningSqlAnalysis] = useState(false);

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
      const timestamp = d.unixTimestamp ? d.unixTimestamp * 1000 : new Date(d.Timestamp).getTime();
      let avg = d.values ? d.values.reduce((a, b: number) => a + b, 0) / d.values.length : d.FsrValue;
      if (isNaN(avg)) avg = 0;
      return {
        timestamp: isNaN(timestamp) ? 0 : timestamp,
        avg,
        avgHigh: (!isNaN(avg) && !isNaN(fsrFilter) && avg > fsrFilter) ? avg : null,
      };
    }).filter(d => d.timestamp !== 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.fsrData, fsrProps.FsrBaseline, fsrProps.FsrThreshold]);

  // Process Vitals Data (Memoized)
  const vitalsData = useMemo(() => {
    const userRecords = device.telemetry?.userRecords || device.deepDive?.userRecords || [];
    return userRecords.map((d: UserRecord) => {
      const timestamp = new Date(d.Timestamp).getTime();
      return {
        timestamp: isNaN(timestamp) ? 0 : timestamp,
        hr: d.HeartRate || d.SelectedHeartRate || 0,
        br: d.BreathRate || 0,
        hrConf: d.HeartRateConfidence || 0,
        brConf: d.BreathRateConfidence || 0,
      };
    }).filter(d => d.timestamp !== 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.telemetry?.userRecords, device.deepDive?.userRecords]);

  // Process Events for Graph (Memoized)
  const eventData = useMemo(() => {
    return device.events.map((e: TimelineEvent) => {
      let y = 1;
      let color = '#71717a'; // Default Zinc
      const type = (e.type || '').toLowerCase();
      const category = e.category;
      const text = (e.text || '').toLowerCase();

      // Grouping by Pipeline Order (Layered)
      if (category === 'ALERT' || type === 'alert_gen') {
        y = 9;
        color = '#ef4444'; // Red
      } else if (category === 'MONITORING' || type === 'monitoring') {
        y = 8;
        if (text.includes('occupancy')) color = '#eab308'; // Yellow
        else if (text.includes('resident')) color = '#f97316'; // Orange
        else color = '#ec4899'; // Pink
      } else if (type === 'postcompute') {
        y = 7;
        color = '#059669'; // Emerald 600
      } else if (type === 'compute' || type === 'computeworker' || type === 'low_confidence' || type === 'low_fsr') {
        y = 6;
        if (type === 'low_confidence') color = '#a855f7'; // Purple
        else if (type === 'low_fsr') color = '#eab308'; // Yellow
        else color = '#10b981'; // Emerald 500
      } else if (type === 'precompute') {
        y = 5;
        color = '#34d399'; // Emerald 400
      } else if (category === 'UPLOAD' || type === 'upload') {
        y = 4;
        if (text.includes('file stuck')) color = '#f97316'; // Red-orange (Orange 500)
        else color = '#3b82f6'; // Blue
      } else if (category === 'NETWORK' || type === 'network' || type === 'wifi_issue') {
        y = 3;
        if (text.includes('weak wifi')) color = '#ef4444'; // Red
        else if (text.includes('online')) color = '#86efac'; // Very light green (Green 300)
        else color = '#f97316'; // Orange
      } else if (category === 'STORAGE' || type === 'storage' || type === 'file_stuck') {
        y = 2;
        color = '#6366f1'; // Indigo
      } else if (category === 'SENSOR' || type === 'sensor') {
        y = 1;
        if (text.includes('sheet disconnected')) color = '#ef4444'; // Red
        else color = '#d946ef'; // Fuchsia
      }

      const timestamp = e.timestamp * 1000;

      return {
        timestamp: isNaN(timestamp) ? 0 : timestamp,
        type: e.type,
        category: e.category,
        text: e.text,
        body_log_summary: e.body_log_summary,
        y: y,
        color: color
      };
    }).filter(d => d.timestamp !== 0).sort((a, b) => a.timestamp - b.timestamp);
  }, [device.events]);

  // Compute boundaries for charts (Memoized)
  const bounds = useMemo(() => {
    const minTimes: number[] = [];
    const maxTimes: number[] = [];

    if (device.analysisStart && device.analysisEnd) {
      minTimes.push(device.analysisStart * 1000);
      maxTimes.push(device.analysisEnd * 1000);
    }

    if (fsrData.length > 0) {
      if (fsrData[0].timestamp > 0) minTimes.push(fsrData[0].timestamp);
      if (fsrData[fsrData.length - 1].timestamp > 0) maxTimes.push(fsrData[fsrData.length - 1].timestamp);
    }
    if (vitalsData.length > 0) {
      if (vitalsData[0].timestamp > 0) minTimes.push(vitalsData[0].timestamp);
      if (vitalsData[vitalsData.length - 1].timestamp > 0) maxTimes.push(vitalsData[vitalsData.length - 1].timestamp);
    }
    if (eventData.length > 0) {
      if (eventData[0].timestamp > 0) minTimes.push(eventData[0].timestamp);
      if (eventData[eventData.length - 1].timestamp > 0) maxTimes.push(eventData[eventData.length - 1].timestamp);
    }

    const pairLogsArr = (device.telemetry?.pairLogs || device.deepDive?.pairLogs || []);
    pairLogsArr.forEach((p: any) => {
      const ts = new Date(p.CreatedAt || p.created_at || p.timestamp || p.time || 0).getTime();
      if (!isNaN(ts) && ts > 0) {
        minTimes.push(ts);
        maxTimes.push(ts);
      }
    });

    const minTime = minTimes.length > 0 ? Math.min(...minTimes) : Date.now() - 86400000;
    const maxTime = maxTimes.length > 0 ? Math.max(...maxTimes) : Date.now();

    return {
      safeMinTime: isNaN(minTime) || minTime <= 0 ? Date.now() - 86400000 : minTime,
      safeMaxTime: isNaN(maxTime) || maxTime <= 0 ? Date.now() : maxTime,
    };
  }, [fsrData, vitalsData, eventData, device.analysisStart, device.analysisEnd, device.telemetry?.pairLogs, device.deepDive?.pairLogs]);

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

  // Process WiFi trends (Memoized)
  const wifiData = useMemo(() => {
    return (device.wifiData || []).map(d => ({
      time: new Date(d.timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }),
      rssi: d.rssi,
      bandwidth: d.bandwidth / 1000 // Mbps
    }));
  }, [device.wifiData]);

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
        weakWifiCount: device.weak_wifi_count,
        wifiDisconnectCount: device.wifi_disconnect_count,
        latestUploadQueue: device.latest_upload_queue,
        latestOnlineStatus: device.latest_online_status,
      },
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

  return (
    <div className="space-y-6 animate-in fade-in duration-500 relative">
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
            {(device.bed || device.model) && (
              <div className="flex flex-wrap gap-2 mt-1.5">
                {device.bed && (
                  <span className="text-[10/pixel] text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold px-2 py-0.5 rounded-md">
                    {device.ward ? `${device.ward} | ` : ''}Bed {device.bed}
                  </span>
                )}
                {device.model && (
                  <span className="text-[10/pixel] text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-bold px-2 py-0.5 rounded-md font-mono">
                    Model: {device.model}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[10px] uppercase tracking-widest text-zinc-400 mb-1">Last Seen</p>
          <div className="flex items-center gap-2 justify-end text-sm font-bold text-zinc-600">
            <Clock size={14} />
            {device.lastSeenLog ? new Date(device.lastSeenLog * 1000).toLocaleString(undefined, { timeZone: 'UTC' }) + ' UTC' : 'Never'}
          </div>
        </div>
      </div>


      {/* Technical Health Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7 gap-1.5">
        {[
          { label: 'Alerts', value: device.alert_count, icon: ShieldAlert, color: 'text-red-500' },
          { label: 'Low Conf', value: device.low_confidence_count, icon: ShieldAlert, color: 'text-purple-500' },
          { label: 'Low FSR', value: device.low_fsr_count, icon: Activity, color: 'text-yellow-500' },
          { label: 'Occ. Events', value: device.occupancy_events, icon: Activity, color: 'text-emerald-500' },
          { label: 'Sample Drops', value: device.sample_drop_count, icon: TrendingDown, color: 'text-amber-500' },
          { label: 'Sheet Disconn.', value: device.sheet_disconnect_count, icon: LinkIcon, color: 'text-rose-500' },
          { label: 'WiFi strength', value: device.latest_wifi_rssi || 'N/A', subValue: `${device.weak_wifi_count || 0} weak`, icon: Wifi, color: 'text-orange-500' },
          { label: 'WiFi Disconn.', value: device.wifi_disconnect_count, icon: WifiOff, color: 'text-rose-600' },
          { label: 'WiFi Retries', value: device.retry_events, icon: RotateCcw, color: 'text-indigo-500' },
          { label: 'File Stuck', value: device.file_stuck_count, icon: Database, color: 'text-blue-700' },
          { label: 'Online Status', value: device.latest_online_status || 'N/A', subValue: device.last_online_status_time ? new Date(device.last_online_status_time * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC' : undefined, icon: Globe, color: 'text-emerald-600' },
          { label: 'Online Events', value: device.online_status_events, icon: Activity, color: 'text-emerald-400' },
          { label: 'Backlog Events', value: device.file_backlog_events, icon: Database, color: 'text-blue-500' },
          { label: 'Queue Depth', value: device.latest_upload_queue || '0', icon: TrendingUp, color: 'text-blue-600' },
        ].map((stat, i) => (
          <div key={i} className="bg-white hover:bg-zinc-50 border border-zinc-100 p-2 rounded-xl flex flex-col justify-between min-w-0 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-1 min-w-0 mb-1">
              <stat.icon size={11} className={cn(stat.color, "shrink-0")} />
              <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 truncate leading-none">{stat.label}</span>
            </div>
            <div className="flex items-baseline justify-between gap-1 leading-none">
              <span className="text-sm font-black text-zinc-800 tracking-tight">{stat.value}</span>
              {stat.subValue && (
                <span className="text-[8px] text-zinc-400 font-medium truncate leading-none max-w-[55%]">
                  {stat.subValue}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Pairing Status Timeline - Restored */}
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

      {/* Warnings Timeline - Match Reference Image */}
      <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm overflow-hidden">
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
                onClick={() => setLogFidelityMode('peak_preserved')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  logFidelityMode === 'peak_preserved'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                }`}
                title="Peak-Preserved Min/Max: Extracts local peaks & drops (0% spike loss) at 60 FPS"
              >
                <Zap size={12} />
                <span>Peak-Preserved</span>
              </button>

              <button
                type="button"
                onClick={() => setLogFidelityMode('high_detail')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  logFidelityMode === 'high_detail'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                }`}
                title="High Precision: ~3,500 points density for fine-grained inspection"
              >
                <Activity size={12} />
                <span>High Precision</span>
              </button>

              <button
                type="button"
                onClick={() => setLogFidelityMode('raw')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  logFidelityMode === 'raw'
                    ? 'bg-amber-500 text-zinc-950 font-black shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-200/60'
                }`}
                title="100% Raw Stream: Unscaled telemetry log points"
              >
                <Database size={12} />
                <span>Raw Stream</span>
              </button>

              {/* Info Icon with hover popover */}
              <div className="relative group ml-0.5 pr-1">
                <button
                  type="button"
                  className="p-1 text-zinc-400 hover:text-emerald-600 rounded-full hover:bg-zinc-200/80 transition-colors flex items-center justify-center"
                  aria-label="Resolution details"
                >
                  <Info size={14} />
                </button>
                <div className="absolute right-0 top-full mt-2 w-72 bg-zinc-900 text-white text-[11px] p-3 rounded-xl shadow-xl border border-zinc-800 opacity-0 group-hover:opacity-100 transition-all pointer-events-none z-50 leading-relaxed">
                  <div className="font-bold text-emerald-400 mb-1 flex items-center gap-1">
                    <Zap size={12} /> Log Stream Resolution
                  </div>
                  {logFidelityMode === 'peak_preserved' && (
                    <span><strong>⚡ Peak-Preserved:</strong> Smart Min-Max bucketing extracts local peaks & drops so no spikes or alert flags are missed while staying silky smooth at 60 FPS.</span>
                  )}
                  {logFidelityMode === 'high_detail' && (
                    <span><strong>🔍 High Precision:</strong> Higher point density (~3,500 points per signal) for fine-grained waveform inspection.</span>
                  )}
                  {logFidelityMode === 'raw' && (
                    <span><strong>🔥 100% Raw Stream:</strong> Renders 100% of all raw unscaled telemetry log points directly.</span>
                  )}
                </div>
              </div>
            </div>

            {/* Legend Items */}
            <div className="flex items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-[#ef4444]" />
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Issues/Alerts</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-[#10b981]" />
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Compute</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-[#3b82f6]" />
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Activity</span>
              </div>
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
                  domain={[0.5, 9.5]} 
                  ticks={[1, 2, 3, 4, 5, 6, 7, 8, 9]}
                  tickFormatter={(val) => {
                    if (val === 9) return 'ALERT';
                    if (val === 8) return 'Monitoring';
                    if (val === 7) return 'Post-Comp';
                    if (val === 6) return 'Compute';
                    if (val === 5) return 'Pre-Comp';
                    if (val === 4) return 'Upload';
                    if (val === 3) return 'Network';
                    if (val === 2) return 'Storage';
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

      {/* Vital Trends Chart */}
      <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 mb-6 flex items-center gap-2">
          <Heart size={14} className="text-rose-500" />
          Vitals (HR & BR)
        </h4>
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

      {/* FSR Signal Chart - Main Focus */}
      <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 flex items-center gap-2">
            <Activity size={14} className="text-amber-500" />
            FSR Signal Trend
          </h4>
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

      {/* Deeper Deep Dive for Authorized Users (dhruvpatel@dozee.io) */}
      <DeeperDeepDive device={device} />

      {/* FSR Configuration Form - REQUIRED */}
      <FSRConfigForm initialProps={fsrProps} device={device} onPropsChange={setFsrProps} />

      {/* AI Diagnostics Copilot Card */}
      <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-6 shadow-sm">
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
      <div className="bg-white p-6 rounded-2xl border border-zinc-100 shadow-sm">
        <h4 className="text-xs font-black uppercase tracking-widest text-zinc-400 mb-6 flex items-center gap-2">
          <Clock size={14} />
          Recent Activity
        </h4>
        {device.isLoadingLogs ? (
          <EventLogSkeleton />
        ) : (
          <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
            {device.events.slice().reverse().slice(0, 100).map((event, i) => (
              <div key={i} className="flex gap-3 text-xs leading-relaxed p-2 hover:bg-zinc-50 rounded-lg transition-colors">
                <span className="text-zinc-400 font-mono shrink-0">
                  {new Date(event.timestamp * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC
                </span>
                <span className={`font-bold shrink-0 text-[10px] uppercase tracking-wider ${
                  event.type === 'critical' || event.type === 'alert_gen' || event.category === 'ALERT'
                    ? 'text-red-600 bg-red-50 px-1.5 py-0.5 rounded' 
                    : event.type === 'warning' 
                      ? 'text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded' 
                      : 'text-zinc-600 bg-zinc-100 px-1.5 py-0.5 rounded'
                }`}>
                  {event.type === 'alert_gen' ? 'ALERT' : event.type}
                </span>
                <span className="text-zinc-600">{event.text}</span>
              </div>
            ))}
            {device.events.length === 0 && (
              <div className="text-center py-6 text-zinc-400 text-xs italic bg-zinc-50/50 rounded-xl border border-dashed border-zinc-200">
                No activity logs recorded for this period.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

};

export default DeviceDetail;
