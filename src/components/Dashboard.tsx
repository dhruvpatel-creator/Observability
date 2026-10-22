/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { 
  Upload, 
  Activity, 
  AlertTriangle, 
  WifiOff, 
  Database, 
  Search, 
  Filter, 
  ChevronRight, 
  Settings,
  X,
  Check,
  Clock,
  Info,
  RefreshCw,
  FileText,
  HelpCircle,
  SearchX,
  User,
  Unlink,
  Link as LinkIcon,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Building2,
  LogOut,
  BookOpen,
  Plus,
  Loader2,
  Folder,
  Trash2,
  Copy,
  Download,
  Table as TableIcon,
  FileSpreadsheet,
  FileCode,
  UploadCloud,
  Sparkles,
  ClipboardList,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  PieChart,
  Pie,
  Cell,
  Legend,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  ReferenceLine
} from 'recharts';
import { format } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { TableVirtuoso } from 'react-virtuoso';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Papa from 'papaparse';
import { auth, logActivity } from '../lib/firebase';
import { signOut } from 'firebase/auth';

import { DeviceRecord, Config, DashboardStats, DeviceStatus, PairLog, UserRecord, TelemetryData, FsrProperties } from '../types';
import { parseRawData, processDeviceData, eventPreservingDownsample } from '../utils';
import DeviceDetail from './DeviceDetail';
import { SmartIssueRCAModal } from './SmartIssueRCAModal';
import { 
  loadDeviceCategoryThresholds, 
  saveDeviceCategoryThresholds, 
  DeviceCategory, 
  DeviceTypeThresholds,
  getDeviceCategory
} from '../deviceSettings';
import { exportAllDevicesToExcel, exportAllDevicesToCsv, exportAllDevicesToJson } from '../utils/exportAnalysis';

// --- UI Components ---

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const Card = ({ children, className, ...props }: { children: React.ReactNode; className?: string; [key: string]: any }) => (
  <div className={cn("bg-white border border-zinc-200 rounded-xl shadow-sm", className)} {...props}>
    {children}
  </div>
);

const Badge = ({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'purple' | 'yellow' | 'orange' | 'sky' | 'red' | 'zinc' | 'indigo' }) => {
  const variants = {
    default: "bg-zinc-100 text-zinc-800",
    success: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
    error: "bg-rose-100 text-rose-800",
    info: "bg-blue-100 text-blue-800",
    purple: "bg-purple-100 text-purple-800",
    yellow: "bg-yellow-100 text-yellow-800",
    orange: "bg-orange-100 text-orange-800",
    sky: "bg-sky-100 text-sky-800",
    red: "bg-red-100 text-red-800",
    zinc: "bg-zinc-100 text-zinc-800",
    indigo: "bg-indigo-100 text-indigo-800",
  };
  return (
    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", variants[variant])}>
      {children}
    </span>
  );
};

const InfoIcon = ({ text, placement = 'top' }: { text: string, placement?: 'top' | 'bottom' }) => (
  <div className="group relative inline-block ml-1 align-middle">
    <div className="w-5 h-5 rounded-full bg-zinc-100 flex items-center justify-center hover:bg-emerald-50 transition-colors cursor-help">
      <Info size={12} className="text-zinc-500 group-hover:text-emerald-600" />
    </div>
    <div className={cn(
      "absolute left-1/2 -translate-x-1/2 w-48 p-2 bg-zinc-900 text-white text-[10px] rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-[100] shadow-xl",
      placement === 'top' ? "bottom-full mb-2" : "top-full mt-2"
    )}>
      {text}
      <div className={cn(
        "absolute left-1/2 -translate-x-1/2 border-8 border-transparent",
        placement === 'top' ? "top-full border-t-zinc-900" : "bottom-full border-b-zinc-900"
      )} />
    </div>
  </div>
);

function downsampleDataList<T>(arr: T[], maxPoints = 40): T[] {
  if (!arr || arr.length <= maxPoints) return arr;
  const result: T[] = [];
  const step = arr.length / maxPoints;
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(Math.floor(i * step), arr.length - 1);
    result.push(arr[idx]);
  }
  return result;
}

const Sparkline = ({ data: rawData, properties, isLoading, width = 160, height = 32 }: { data: any[], properties?: any, isLoading?: boolean, width?: number, height?: number }) => {
  if (isLoading || rawData === undefined) {
    return (
      <div className="w-full h-full bg-zinc-100 rounded animate-pulse relative overflow-hidden flex items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-200/20 to-transparent animate-shimmer" />
      </div>
    );
  }
  const data = React.useMemo(() => downsampleDataList(rawData || [], 45), [rawData]);
  if (!data || data.length === 0) return <div className="flex items-center justify-center h-full text-[10px] text-zinc-400 italic">No FSR data</div>;

  const values = data.map(d => d.FsrValue);
  // Use properties to define Y scale if available, otherwise auto-scale
  const baseline = properties?.FsrBaseline !== undefined ? properties.FsrBaseline : 1024;
  const lowFsrLimit = properties ? (properties.FsrBaseline - properties.FsrThreshold) : 150;
  const lowFsrY = lowFsrLimit;
  
  const validValues = values.filter(v => typeof v === 'number' && !isNaN(v));
  if (validValues.length === 0 && (isNaN(lowFsrY) || isNaN(baseline))) {
    return <div className="flex items-center justify-center h-full text-[10px] text-zinc-400 italic">Invalid FSR data</div>;
  }

  const minVal = Math.min(...(validValues.length > 0 ? validValues : [0]), !isNaN(lowFsrY) ? lowFsrY - 50 : 0);
  const maxVal = Math.max(...(validValues.length > 0 ? validValues : [0]), !isNaN(baseline) ? baseline + 50 : 1024);
  const range = maxVal - minVal || 1;

  const getX = (i: number) => (i / (data.length - 1)) * width;
  const getY = (val: number) => {
    if (isNaN(val) || isNaN(minVal) || isNaN(range)) return 0;
    return height - ((val - minVal) / range) * height;
  };

  const fullPoints = data.map((d, i) => {
    if (d.FsrValue === null || d.FsrValue === undefined) return null;
    return `${getX(i)},${getY(d.FsrValue)}`;
  }).filter(Boolean).join(' ');

  // Get continuous segments of occupied/active FSR values to avoid connecting dots over low FSR gaps
  const getOccupiedSegments = () => {
    const segments: string[] = [];
    let currentSegment: string[] = [];

    data.forEach((d, i) => {
      const val = d.occupiedFsrValue;
      if (val !== null && val !== undefined) {
        currentSegment.push(`${getX(i)},${getY(val)}`);
      } else {
        if (currentSegment.length > 0) {
          segments.push(currentSegment.join(' '));
          currentSegment = [];
        }
      }
    });
    if (currentSegment.length > 0) {
      segments.push(currentSegment.join(' '));
    }
    return segments;
  };

  return (
    <svg width={width} height={height} className="overflow-visible" preserveAspectRatio="none">
      {/* Reference Lines */}
      {properties && (
        <>
          <line 
            x1="0" y1={getY(lowFsrY)} 
            x2={width} y2={getY(lowFsrY)} 
            stroke="#f59e0b" strokeWidth="0.5" strokeDasharray="2,2" 
          />
        </>
      )}
      {/* Background line (grayed out) */}
      <polyline
        fill="none"
        stroke="#e4e4e7"
        strokeWidth="1"
        strokeLinejoin="round"
        points={fullPoints}
      />
      {/* Foreground line (occupied) as continuous segments */}
      {getOccupiedSegments().map((segPoints, idx) => (
        <polyline
          key={idx}
          fill="none"
          stroke="#10b981"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={segPoints}
        />
      ))}
    </svg>
  );
};

// --- Main Dashboard ---

export interface CsvBatchRow {
  id: string;
  deviceName: string;
  userId: string;
  startTimeStr: string;
  endTimeStr: string;
  startTime: number; // in microseconds
  endTime: number;   // in microseconds
}

export default function Dashboard({ onNavigateToFacility, initialDevices }: { onNavigateToFacility?: () => void, initialDevices?: string[] }) {
  const [data, setData] = useState<DeviceRecord[]>([]);
  const [isSmartRcaModalOpen, setIsSmartRcaModalOpen] = useState(false);
  const initialDevicesString = React.useMemo(() => initialDevices?.join(', ') || '', [initialDevices]);
  const [deviceInput, setDeviceInput] = useState(initialDevicesString);
  const [userInput, setUserInput] = useState('');
  const [sourceTab, setSourceTab] = useState<'device' | 'user' | 'csv'>('device');
  const [startDateTime, setStartDateTime] = useState(formatInTimeZone(new Date(Date.now() - 24 * 60 * 60 * 1000), 'UTC', "yyyy-MM-dd'T'HH:mm"));
  const [endDateTime, setEndDateTime] = useState(formatInTimeZone(new Date(), 'UTC', "yyyy-MM-dd'T'HH:mm"));
  const [isLoading, setIsLoading] = useState(false);
  const [config, setConfig] = useState<Config>({
    duplicateMergeWindow: 60,
    offlineThreshold: 30,
    disconnectDurationThreshold: 10,
    alertFrequencyThreshold: 5,
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [localSearchTerm, setLocalSearchTerm] = useState('');

  // Debounce search term to prevent expensive table re-renders on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(localSearchTerm);
    }, 400);
    return () => clearTimeout(timer);
  }, [localSearchTerm]);

  const [statusFilter, setStatusFilter] = useState<DeviceStatus | 'All'>('All');
  const [activeFilter, setActiveFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [selectedDevice, setSelectedDevice] = useState<DeviceRecord | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [showExportMenuTop, setShowExportMenuTop] = useState(false);
  const [showExportMenuBottom, setShowExportMenuBottom] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'thresholds' | 'deviceThresholds' | 'grounding'>('thresholds');
  const [deviceThresholds, setDeviceThresholds] = useState<Record<DeviceCategory, DeviceTypeThresholds>>(() => loadDeviceCategoryThresholds());
  const [selectedCat, setSelectedCat] = useState<DeviceCategory>('VS');
  const [rawHits, setRawHits] = useState<any[]>([]);

  const updateDeviceCategoryThresholdField = (cat: DeviceCategory, field: keyof DeviceTypeThresholds, value: number) => {
    const updated = {
      ...deviceThresholds,
      [cat]: {
        ...deviceThresholds[cat],
        [field]: value
      }
    };
    setDeviceThresholds(updated);
    saveDeviceCategoryThresholds(updated);
  };

  useEffect(() => {
    if (rawHits.length > 0) {
      const startTimestamp = new Date(startDateTime + 'Z').getTime();
      const endTimestamp = new Date(endDateTime + 'Z').getTime();
      const deviceNames = sourceTab === 'device' && csvBatch.length === 0
        ? deviceInput.split(/[,\s\n]+/).map(s => s.trim()).filter(Boolean)
        : [];
      const requestedDevices = sourceTab === 'csv'
        ? csvBatch.map(b => b.deviceName.trim() || b.userId.trim() || '').filter(Boolean)
        : sourceTab === 'device' ? deviceNames : undefined;

      const batchMap: Map<string, { startTime: number, endTime: number }> | undefined = sourceTab === 'csv' && csvBatch.length > 0 
        ? new Map()
        : undefined;

      if (batchMap && sourceTab === 'csv') {
        csvBatch.forEach(b => {
          const dName = b.deviceName.trim();
          const uId = b.userId.trim();
          if (dName) batchMap.set(dName, { startTime: b.startTime, endTime: b.endTime });
          if (uId) batchMap.set(uId, { startTime: b.startTime, endTime: b.endTime });
        });
      }

      const processed = processDeviceData(
        rawHits, 
        config, 
        Date.now() / 1000,
        { start: startTimestamp, end: endTimestamp },
        batchMap,
        requestedDevices
      );
      setData(processed);
    }
  }, [deviceThresholds]);
  const [gdocId1, setGdocId1] = useState('1IPJNLyqx-5DRZgMixsKRtiIpmGRlMpUAM2whb1cH4rA');
  const [gdocId2, setGdocId2] = useState('1rFFzeni2hZfI-36EeYXWcj2I2Mhqw7-nQC5FS0ALrF4');
  const [confluencePageId, setConfluencePageId] = useState('936116258');
  const [confluenceDomain, setConfluenceDomain] = useState('turtleshelltech.atlassian.net');
  const [confluenceEmail, setConfluenceEmail] = useState(localStorage.getItem('confluence_email') || '');
  const [confluenceApiToken, setConfluenceApiToken] = useState(localStorage.getItem('confluence_api_token') || '');
  const [googleAccessToken, setGoogleAccessToken] = useState(localStorage.getItem('google_access_token') || '');
  const [isSyncingGDoc1, setIsSyncingGDoc1] = useState(false);
  const [isSyncingGDoc2, setIsSyncingGDoc2] = useState(false);
  const [isSyncingConfPage, setIsSyncingConfPage] = useState(false);
  const [isSyncingConfFolder, setIsSyncingConfFolder] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  const handleSyncGDoc = async (documentId: string, whichDoc: 1 | 2) => {
    if (!googleAccessToken.trim()) {
      setSyncStatusMsg({ type: 'error', text: 'Please configure your Google Access Token for Google Docs sync.' });
      return;
    }
    const setLoader = whichDoc === 1 ? setIsSyncingGDoc1 : setIsSyncingGDoc2;
    setLoader(true);
    setSyncStatusMsg(null);
    try {
      localStorage.setItem('google_access_token', googleAccessToken.trim());
      const res = await fetch('/api/import-google-doc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${googleAccessToken.trim()}`
        },
        body: JSON.stringify({
          documentId: documentId.trim(),
          category: 'General'
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sync failed');
      }
      setSyncStatusMsg({ type: 'success', text: `Google Doc ${whichDoc} Synced Successfully: "${data.article?.title || 'Untitled'}"` });
    } catch (err: any) {
      console.error(err);
      setSyncStatusMsg({ type: 'error', text: err.message || 'Failed connecting to Google Drive Sync service.' });
    } finally {
      setLoader(false);
    }
  };

  const handleSyncConfluencePage = async () => {
    if (!confluenceEmail.trim() || !confluenceApiToken.trim()) {
      setSyncStatusMsg({ type: 'error', text: 'Atlassian Email and API Token are required for Confluence page sync.' });
      return;
    }
    setIsSyncingConfPage(true);
    setSyncStatusMsg(null);
    try {
      localStorage.setItem('confluence_email', confluenceEmail.trim());
      localStorage.setItem('confluence_api_token', confluenceApiToken.trim());
      const res = await fetch('/api/import-confluence-page', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          domain: confluenceDomain.trim(),
          pageId: confluencePageId.trim(),
          email: confluenceEmail.trim(),
          apiToken: confluenceApiToken.trim(),
          category: 'General'
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Confluence page sync failed');
      }
      setSyncStatusMsg({ type: 'success', text: `Confluence Page Synced: "${data.article?.title || 'Untitled'}"` });
    } catch (err: any) {
      console.error(err);
      setSyncStatusMsg({ type: 'error', text: err.message || 'Failed connecting to Confluence Sync service.' });
    } finally {
      setIsSyncingConfPage(false);
    }
  };

  const handleSyncConfluenceFolder = async () => {
    if (!confluenceEmail.trim() || !confluenceApiToken.trim()) {
      setSyncStatusMsg({ type: 'error', text: 'Atlassian Email and API Token are required for Confluence folder sync.' });
      return;
    }
    setIsSyncingConfFolder(true);
    setSyncStatusMsg(null);
    try {
      localStorage.setItem('confluence_email', confluenceEmail.trim());
      localStorage.setItem('confluence_api_token', confluenceApiToken.trim());
      const res = await fetch('/api/import-confluence-folder', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          domain: confluenceDomain.trim(),
          folderId: confluencePageId.trim(),
          email: confluenceEmail.trim(),
          apiToken: confluenceApiToken.trim(),
          category: 'General'
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Confluence folder sync failed');
      }
      setSyncStatusMsg({
        type: 'success',
        text: `Confluence Folder Sync Completed! Synced ${data.imported?.length || 0} pages.`
      });
    } catch (err: any) {
      console.error(err);
      setSyncStatusMsg({ type: 'error', text: err.message || 'Failed connecting to Confluence Folder Sync service.' });
    } finally {
      setIsSyncingConfFolder(false);
    }
  };
  const [csvBatch, setCsvBatch] = useState<CsvBatchRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isFetchingFsr, setIsFetchingFsr] = useState(false);
  const [isPasteModalOpen, setIsPasteModalOpen] = useState(false);
  const [pasteInputText, setPasteInputText] = useState('');
  const [batchFetchProgress, setBatchFetchProgress] = useState<{ current: number, total: number, device: string } | null>(null);

  useEffect(() => {
    if (initialDevicesString) {
      setDeviceInput(initialDevicesString);
      setSourceTab('device');
    }
  }, [initialDevicesString]);

  const parseUtc = (s: string) => {
    if (!s) return 0;
    const normalized = (s.includes('Z') || s.includes('+') || (s.includes('-') && s.split('-').length > 3)) 
      ? s 
      : `${s.replace(' ', 'T')}Z`;
    const d = new Date(normalized);
    return isNaN(d.getTime()) ? new Date(s).getTime() : d.getTime();
  };

  const fetchFsrData = async (device: DeviceRecord) => {
    if (!device.analysisStart || !device.analysisEnd || !device.recorderId) return;
    
    setIsFetchingFsr(true);
    try {
      // Fetch both FSR analysis (with fallback) and FSR properties safely in parallel!
      const fsrPromise = fetch(`/api/fsr-analysis?deviceName=${device.devicename}&startTime=${device.analysisStart}&endTime=${device.analysisEnd}&recorderId=${encodeURIComponent(device.recorderId)}`)
        .then(async res => {
          if (res.ok) {
            const json = await res.json();
            if (Array.isArray(json)) {
              return { data: json, source: 'OpenObserve' as const };
            }
            return {
              data: Array.isArray(json?.data) ? json.data : [],
              source: json?.source === 'production_api' ? ('Production API' as const) : (json?.source === 'openobserve' ? ('OpenObserve' as const) : ('none' as const))
            };
          }
          return { data: [], source: 'none' as const };
        })
        .catch(e => {
          console.error("Error fetching FSR analysis:", e);
          return { data: [], source: 'none' as const };
        });

      const propPromise = fetch(`/api/fsr-properties?deviceId=${device.recorderId}`)
        .then(async res => {
          if (res.ok) return res.json();
          return null;
        })
        .catch(e => {
          console.error("Error fetching FSR properties:", e);
          return null;
        });

      const [fsrRes, fsrProp] = await Promise.all([fsrPromise, propPromise]);
      let fsrData: any[] = [];
      const lowerThreshold = (fsrProp && fsrProp.FsrBaseline !== undefined && fsrProp.FsrThreshold !== undefined)
        ? (fsrProp.FsrBaseline - fsrProp.FsrThreshold)
        : 150;

      const safeRawData = Array.isArray(fsrRes.data) ? fsrRes.data : [];
      fsrData = safeRawData.map((d: any) => {
        const val = d.fsr ?? d.FsrValue;
        const isLow = val < lowerThreshold;
        return {
          ...d,
          FsrValue: val,
          unixTimestamp: d.time ?? d.unixTimestamp,
          isLowFsr: isLow,
          occupiedFsrValue: isLow ? null : val
        };
      });

      const fsrSource = fsrRes.source;

      // Update the device in the data array
      setData(prev => prev.map(d => d.devicename === device.devicename ? { ...d, fsrData, fsrProperties: fsrProp, fsrSource } : d));
      // Also update selected device if it's the same one
      if (selectedDevice?.devicename === device.devicename) {
        setSelectedDevice(prev => prev ? { ...prev, fsrData, fsrProperties: fsrProp, fsrSource } : null);
      }
    } catch (error) {
      console.error("Error fetching FSR data:", error);
    } finally {
      setIsFetchingFsr(false);
    }
  };

  const handleDeviceSelect = (device: DeviceRecord) => {
    setSelectedDevice(device);
    if (!device.fsrData) {
      fetchFsrData(device);
    }
    if ((!device.telemetry && !device.deepDive) || device.telemetry?.isLoading || device.deepDive?.isLoading) {
      fetchDeviceTelemetry(device);
    }
    if (!device.fwVersion && device.devicename) {
      fetch(`/api/device-fw-version?devicename=${encodeURIComponent(device.devicename)}`)
        .then(res => res.ok ? res.json() : null)
        .then(res => {
          if (res?.fwVersion) {
            setData(prev => prev.map(d => d.devicename === device.devicename ? { ...d, fwVersion: res.fwVersion } : d));
            setSelectedDevice(prev => prev && prev.devicename === device.devicename ? { ...prev, fwVersion: res.fwVersion } : prev);
          }
        })
        .catch(err => console.warn("Failed to fetch FW version for selected device:", err));
    }
  };

  // Batch backfill firmware versions for devices that don't have it yet
  useEffect(() => {
    const devicesNeedingFw = data.filter(d => d.devicename && !d.fwVersion).map(d => d.devicename);
    if (devicesNeedingFw.length === 0) return;

    const uniqueNames = Array.from(new Set(devicesNeedingFw)).slice(0, 100);
    let isCancelled = false;

    fetch('/api/device-fw-versions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ devicenames: uniqueNames })
    })
      .then(res => res.ok ? res.json() : null)
      .then(result => {
        if (!isCancelled && result && result.versions) {
          const versions = result.versions as Record<string, string>;
          setData(prev => prev.map(d => {
            const v = versions[d.devicename];
            return v && !d.fwVersion ? { ...d, fwVersion: v } : d;
          }));
          setSelectedDevice(prev => {
            if (prev && versions[prev.devicename] && !prev.fwVersion) {
              return { ...prev, fwVersion: versions[prev.devicename] };
            }
            return prev;
          });
        }
      })
      .catch(err => console.warn("Batch FW version fetch failed:", err));

    return () => { isCancelled = true; };
  }, [data.length]);

  const fetchDeviceTelemetry = async (device: DeviceRecord) => {
    if (!device.recorderId || !device.analysisStart || !device.analysisEnd) return;

    // Initialize telemetry state if not present
    setData(prev => prev.map(d => 
      d.devicename === device.devicename 
        ? { ...d, telemetry: { lastPairLog: null, userRecords: [], isLoading: true, error: null }, deepDive: { lastPairLog: null, userRecords: [], isLoading: true, error: null } } 
        : d
    ));
    if (selectedDevice?.devicename === device.devicename) {
      setSelectedDevice(prev => prev ? { ...prev, telemetry: { lastPairLog: null, userRecords: [], isLoading: true, error: null }, deepDive: { lastPairLog: null, userRecords: [], isLoading: true, error: null } } : null);
    }

    try {
      // 1. Fetch both Pair Logs and OpenObserve Vitals in parallel safely!
      const recIdOrName = device.recorderId || device.devicename;
      const pairLogsPromise = fetch(`/api/pair-logs?recorderId=${encodeURIComponent(recIdOrName)}&deviceName=${encodeURIComponent(device.devicename)}`)
        .then(async res => {
          if (!res.ok) return [];
          const data = await res.json();
          return Array.isArray(data) ? data : [];
        })
        .catch(e => {
          console.error("Error fetching pair logs:", e);
          return [];
        });

      const vitalsPromise = fetch(`/api/vitals-analysis?deviceName=${device.devicename}&startTime=${device.analysisStart}&endTime=${device.analysisEnd}`)
        .then(async res => {
          if (res.ok) {
            const data = await res.json();
            return Array.isArray(data) ? data : [];
          }
          return [];
        })
        .catch(e => {
          console.error("Error fetching OpenObserve vitals:", e);
          return [];
        });

      const [pairLogs, rawVitals] = await Promise.all([pairLogsPromise, vitalsPromise]);

      const safePairLogs = Array.isArray(pairLogs) ? pairLogs : [];
      const safeRawVitals = Array.isArray(rawVitals) ? rawVitals : [];

      // Find the state at the end of the analysis duration
      const analysisEndTime = device.analysisEnd; // epoch in seconds
      const logsBeforeEnd = safePairLogs.filter(l => new Date(l.CreatedAt).getTime() / 1000 <= analysisEndTime);
      const stateAtEnd = logsBeforeEnd.length > 0 ? logsBeforeEnd[0] : (safePairLogs.length > 0 ? safePairLogs[safePairLogs.length - 1] : null);
      
      const lastLog = safePairLogs.length > 0 ? safePairLogs[0] : null; 
      let userRecords: UserRecord[] = [];
      let vitalsSource: 'OpenObserve' | 'Production API' | 'none' = 'none';

      if (safeRawVitals.length > 0) {
        vitalsSource = 'OpenObserve';
        userRecords = safeRawVitals.map((v: any) => ({
          Timestamp: v.time,
          HeartRate: v.HR === -1 ? null : v.HR,
          HeartRateConfidence: v.HRConf === -1 ? null : v.HRConf,
          BreathRate: v.BR === -1 ? null : v.BR,
          BreathRateConfidence: v.BRConf === -1 ? null : v.BRConf,
          BpDia: null,
          BpSys: null,
          SelectedHeartRate: v.HR === -1 ? null : v.HR,
          Spo2: null,
          UserId: stateAtEnd?.UserId || "unknown"
        }));
      } else if (stateAtEnd?.UserId && stateAtEnd.Action === 'PAIRED') {
        // Fallback to existing legacy User Records if OpenObserve returned nothing and we have a UserId
        const from = formatInTimeZone(device.analysisStart * 1000, 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");
        const to = formatInTimeZone(device.analysisEnd * 1000, 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");
        
        try {
          const recordsResponse = await fetch(
            `/api/user-records?userId=${stateAtEnd.UserId}&from=${from}&to=${to}`
          );
          
          if (recordsResponse.ok) {
            const legacyRecords = await recordsResponse.json();
            const safeLegacy = Array.isArray(legacyRecords) ? legacyRecords : [];
            userRecords = safeLegacy.map((r: any) => ({
              ...r
            }));
            if (userRecords.length > 0) {
              vitalsSource = 'Production API';
            }
          }
        } catch (e) {
          console.error("Error fetching legacy vitals:", e);
        }
      }

      const telemetry: TelemetryData = {
        lastPairLog: lastLog,
        pairLogs: safePairLogs,
        userRecords: (userRecords || []).filter(r => 
          r.HeartRate !== null || 
          r.BreathRate !== null || 
          r.Spo2 !== null || 
          r.BpSys !== null || 
          r.BpDia !== null
        ),
        isLoading: false,
        error: null,
        vitalsSource
      };

      const operationalStatus: 'Active' | 'Inactive' | 'Unpaired' = 
        (!stateAtEnd || stateAtEnd.Action === 'UNPAIRED') 
          ? 'Unpaired' 
          : (telemetry.userRecords.length > 0 ? 'Active' : 'Inactive');

      setData(prev => prev.map(d => d.devicename === device.devicename ? { 
        ...d, 
        telemetry,
        deepDive: telemetry,
        operationalStatus,
        vitalCount: telemetry.userRecords.length,
        vitalsSource
      } : d));
      if (selectedDevice?.devicename === device.devicename) {
        setSelectedDevice(prev => prev ? { 
          ...prev, 
          telemetry,
          deepDive: telemetry,
          operationalStatus,
          vitalCount: telemetry.userRecords.length,
          vitalsSource
        } : null);
      }
    } catch (err: any) {
      const errorMsg = err.message || "Telemetry fetch failed";
      setData(prev => prev.map(d => 
        d.devicename === device.devicename 
          ? { ...d, telemetry: { ...(d.telemetry || { lastPairLog: null, userRecords: [], isLoading: false, error: null }), isLoading: false, error: errorMsg }, deepDive: { ...(d.deepDive || { lastPairLog: null, userRecords: [], isLoading: false, error: null }), isLoading: false, error: errorMsg } } 
          : d
      ));
      if (selectedDevice?.devicename === device.devicename) {
        setSelectedDevice(prev => prev ? { ...prev, telemetry: { ...(prev.telemetry || { lastPairLog: null, userRecords: [], isLoading: false, error: null }), isLoading: false, error: errorMsg }, deepDive: { ...(prev.deepDive || { lastPairLog: null, userRecords: [], isLoading: false, error: null }), isLoading: false, error: errorMsg } } : null);
      }
    }
  };

  const parseDateTimeToMicroseconds = (input: string | number, fallbackMs?: number): number => {
    if (!input) return fallbackMs ? fallbackMs * 1000 : Date.now() * 1000;
    if (typeof input === 'number') {
      if (input > 1000000000000000) return input; // already microseconds
      if (input > 1000000000000) return input * 1000; // milliseconds to microseconds
      if (input > 1000000000) return input * 1000000; // seconds to microseconds
      return input * 1000;
    }
    const str = String(input).trim();
    const num = Number(str);
    if (!isNaN(num) && str.length >= 10 && !str.includes('-') && !str.includes(':') && !str.includes('/')) {
      return parseDateTimeToMicroseconds(num, fallbackMs);
    }

    // Direct UTC-safe pattern parsing to avoid local timezone shifting
    const numbers = str.match(/\d+/g);
    if (numbers && numbers.length >= 3) {
      let year = 0;
      let month = 0;
      let day = 0;
      let hour = 0;
      let minute = 0;
      let second = 0;

      const n0 = parseInt(numbers[0], 10);
      const n1 = parseInt(numbers[1], 10);
      const n2 = parseInt(numbers[2], 10);

      if (n0 >= 1000) {
        // YYYY-MM-DD or YYYY/MM/DD
        year = n0;
        month = n1;
        day = n2;
      } else if (n2 >= 1000) {
        // DD-MM-YYYY or MM-DD-YYYY or DD/MM/YYYY
        year = n2;
        if (n0 > 12) {
          day = n0;
          month = n1;
        } else if (n1 > 12) {
          day = n1;
          month = n0;
        } else {
          // Default fallback to Day-Month-Year (standard Indian/European CSV format)
          day = n0;
          month = n1;
        }
      }

      if (numbers.length >= 6) {
        hour = parseInt(numbers[3], 10);
        minute = parseInt(numbers[4], 10);
        second = parseInt(numbers[5], 10);
      }

      if (year >= 1000 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return Date.UTC(year, month - 1, day, hour, minute, second) * 1000;
      }
    }

    // Fallback standard parse with 'Z' suffix to force UTC if needed
    const normalized = (str.includes('Z') || str.includes('+') || (str.includes('-') && str.split('-').length > 3)) 
      ? str 
      : `${str.replace(' ', 'T')}Z`;
    const d = new Date(normalized);
    const ms = isNaN(d.getTime()) ? new Date(str).getTime() : d.getTime();
    if (isNaN(ms)) return fallbackMs ? fallbackMs * 1000 : Date.now() * 1000;
    return ms * 1000;
  };

  const formatMicrosecondsToUtcStr = (microsec: number): string => {
    const ms = Math.floor(microsec / 1000);
    try {
      return formatInTimeZone(new Date(ms), 'UTC', 'yyyy-MM-dd HH:mm:ss');
    } catch {
      return new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
    }
  };

  const calculateDurationStr = (startMicro: number, endMicro: number): string => {
    if (!startMicro || !endMicro || endMicro <= startMicro) return 'Invalid';
    const hours = (endMicro - startMicro) / (1000000 * 3600);
    if (hours < 1) return `${Math.round(hours * 60)}m`;
    if (hours < 24) return `${hours.toFixed(1)}h`;
    const days = (hours / 24).toFixed(1);
    return `${days}d`;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent) => {
    let file: File | null = null;
    if ('files' in e.target && e.target.files) {
      file = e.target.files[0];
    } else if ('dataTransfer' in e && e.dataTransfer.files) {
      file = e.dataTransfer.files[0];
    }

    if (!file) return;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const defaultStartMs = new Date(startDateTime + 'Z').getTime() || Date.now() - 24 * 3600 * 1000;
        const defaultEndMs = new Date(endDateTime + 'Z').getTime() || Date.now();

        const parsed: CsvBatchRow[] = results.data.map((row: any) => {
          const userId = (row.userid || row.UserId || row.user_id || row.user || row['User ID'] || row['User Id'] || '').toString().trim();
          const deviceName = (row.devicename || row.DeviceName || row.device_name || row.device || row['Device Name'] || row['Device'] || '').toString().trim();
          const start = (row.start_time || row.StartTime || row.start || row['Start Time'] || row['start time'] || '').toString().trim();
          const end = (row.end_time || row.EndTime || row.end || row['End Time'] || row['end time'] || '').toString().trim();

          if (!deviceName && !userId) return null;

          const startTime = start ? parseDateTimeToMicroseconds(start, defaultStartMs) : defaultStartMs * 1000;
          const endTime = end ? parseDateTimeToMicroseconds(end, defaultEndMs) : defaultEndMs * 1000;

          return {
            id: Math.random().toString(36).substring(2, 9),
            userId,
            deviceName,
            startTimeStr: formatMicrosecondsToUtcStr(startTime),
            endTimeStr: formatMicrosecondsToUtcStr(endTime),
            startTime,
            endTime
          };
        }).filter(Boolean) as CsvBatchRow[];

        if (parsed.length > 0) {
          setCsvBatch(prev => [...prev, ...parsed]);
          setSourceTab('csv');
        } else {
          alert("Could not find valid rows (devicename / userid, start_time, end_time) in CSV.");
        }
      }
    });
  };

  const handleAddBatchRow = (count: number = 1) => {
    const defaultStartMs = new Date(startDateTime + 'Z').getTime() || Date.now() - 24 * 3600 * 1000;
    const defaultEndMs = new Date(endDateTime + 'Z').getTime() || Date.now();
    const newRows: CsvBatchRow[] = Array.from({ length: count }, () => ({
      id: Math.random().toString(36).substring(2, 9),
      deviceName: '',
      userId: '',
      startTimeStr: formatInTimeZone(new Date(defaultStartMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
      endTimeStr: formatInTimeZone(new Date(defaultEndMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
      startTime: defaultStartMs * 1000,
      endTime: defaultEndMs * 1000
    }));
    setCsvBatch(prev => [...prev, ...newRows]);
  };

  const handleUpdateBatchRow = (id: string, field: keyof CsvBatchRow, value: string) => {
    setCsvBatch(prev => prev.map(row => {
      if (row.id !== id) return row;
      const updated = { ...row, [field]: value };
      if (field === 'startTimeStr') {
        updated.startTime = parseDateTimeToMicroseconds(value, Math.floor(row.startTime / 1000));
      } else if (field === 'endTimeStr') {
        updated.endTime = parseDateTimeToMicroseconds(value, Math.floor(row.endTime / 1000));
      }
      return updated;
    }));
  };

  const handleRemoveBatchRow = (id: string) => {
    setCsvBatch(prev => prev.filter(r => r.id !== id));
  };

  const handleDuplicateBatchRow = (row: CsvBatchRow) => {
    const duplicated: CsvBatchRow = {
      ...row,
      id: Math.random().toString(36).substring(2, 9)
    };
    setCsvBatch(prev => [...prev, duplicated]);
  };

  const handleApplyGlobalDatesToAllRows = () => {
    const defaultStartMs = new Date(startDateTime + 'Z').getTime() || Date.now() - 24 * 3600 * 1000;
    const defaultEndMs = new Date(endDateTime + 'Z').getTime() || Date.now();
    setCsvBatch(prev => prev.map(row => ({
      ...row,
      startTimeStr: formatInTimeZone(new Date(defaultStartMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
      endTimeStr: formatInTimeZone(new Date(defaultEndMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
      startTime: defaultStartMs * 1000,
      endTime: defaultEndMs * 1000
    })));
  };

  const handleSetRowToGlobal = (id: string) => {
    const defaultStartMs = new Date(startDateTime + 'Z').getTime() || Date.now() - 24 * 3600 * 1000;
    const defaultEndMs = new Date(endDateTime + 'Z').getTime() || Date.now();
    setCsvBatch(prev => prev.map(row => {
      if (row.id !== id) return row;
      return {
        ...row,
        startTimeStr: formatInTimeZone(new Date(defaultStartMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        endTimeStr: formatInTimeZone(new Date(defaultEndMs), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        startTime: defaultStartMs * 1000,
        endTime: defaultEndMs * 1000
      };
    }));
  };

  const handleLoadSampleBatch = () => {
    const now = Date.now();
    const samples: CsvBatchRow[] = [
      {
        id: 'sample-1',
        deviceName: 'DOZ-10078',
        userId: '',
        startTimeStr: formatInTimeZone(new Date(now - 24 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        endTimeStr: formatInTimeZone(new Date(now), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        startTime: (now - 24 * 3600 * 1000) * 1000,
        endTime: now * 1000
      },
      {
        id: 'sample-2',
        deviceName: 'DOZ-10110',
        userId: '',
        startTimeStr: formatInTimeZone(new Date(now - 48 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        endTimeStr: formatInTimeZone(new Date(now - 24 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        startTime: (now - 48 * 3600 * 1000) * 1000,
        endTime: (now - 24 * 3600 * 1000) * 1000
      },
      {
        id: 'sample-3',
        deviceName: 'DOZ-10188',
        userId: '',
        startTimeStr: formatInTimeZone(new Date(now - 72 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        endTimeStr: formatInTimeZone(new Date(now), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        startTime: (now - 72 * 3600 * 1000) * 1000,
        endTime: now * 1000
      }
    ];
    setCsvBatch(samples);
  };

  const handleDownloadTemplate = () => {
    const templateRows = [
      {
        devicename: 'DOZ-10078',
        userid: '',
        start_time: formatInTimeZone(new Date(Date.now() - 24 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        end_time: formatInTimeZone(new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss')
      },
      {
        devicename: 'DOZ-10110',
        userid: '',
        start_time: formatInTimeZone(new Date(Date.now() - 48 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        end_time: formatInTimeZone(new Date(Date.now() - 24 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss')
      },
      {
        devicename: '',
        userid: 'eaa2cc7e-0aeb-4933-a838-1e5241ab7cf9',
        start_time: formatInTimeZone(new Date(Date.now() - 12 * 3600 * 1000), 'UTC', 'yyyy-MM-dd HH:mm:ss'),
        end_time: formatInTimeZone(new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss')
      }
    ];
    const csv = Papa.unparse(templateRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'batch_devices_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePasteData = (text: string, mode: 'append' | 'replace') => {
    if (!text.trim()) return;
    const lines = text.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const defaultStartMs = new Date(startDateTime + 'Z').getTime() || Date.now() - 24 * 3600 * 1000;
    const defaultEndMs = new Date(endDateTime + 'Z').getTime() || Date.now();

    const parsed: CsvBatchRow[] = [];
    lines.forEach(line => {
      const parts = line.split(/[\t,;]+/).map(p => p.trim().replace(/^["']|["']$/g, ''));
      if (parts.length === 0 || !parts[0]) return;

      const firstLower = parts[0].toLowerCase();
      if (firstLower === 'devicename' || firstLower === 'device_name' || firstLower === 'device name' || firstLower === 'userid' || firstLower === 'user_id') {
        return;
      }

      const identifier = parts[0];
      const isUuid = identifier.length > 25 && identifier.includes('-');
      const deviceName = isUuid ? '' : identifier;
      const userId = isUuid ? identifier : (parts[3] || '');
      
      const startStr = parts[1] || '';
      const endStr = parts[2] || '';

      const startTime = startStr ? parseDateTimeToMicroseconds(startStr, defaultStartMs) : defaultStartMs * 1000;
      const endTime = endStr ? parseDateTimeToMicroseconds(endStr, defaultEndMs) : defaultEndMs * 1000;

      parsed.push({
        id: Math.random().toString(36).substring(2, 9),
        deviceName,
        userId,
        startTimeStr: formatMicrosecondsToUtcStr(startTime),
        endTimeStr: formatMicrosecondsToUtcStr(endTime),
        startTime,
        endTime
      });
    });

    if (parsed.length > 0) {
      setCsvBatch(prev => mode === 'replace' ? parsed : [...prev, ...parsed]);
      setSourceTab('csv');
      setIsPasteModalOpen(false);
      setPasteInputText('');
    }
  };

  const handleExportAll = (format: 'excel' | 'csv' | 'json') => {
    const devicesToExport = filteredData.length > 0 ? filteredData : data;
    if (devicesToExport.length === 0) return;
    const startSec = Math.floor(new Date(startDateTime + 'Z').getTime() / 1000);
    const endSec = Math.floor(new Date(endDateTime + 'Z').getTime() / 1000);
    if (format === 'excel') {
      exportAllDevicesToExcel(devicesToExport, {
        analysisStart: startSec,
        analysisEnd: endSec,
        facilityName: 'Fleet Analysis',
        sourceTab
      });
    } else if (format === 'csv') {
      exportAllDevicesToCsv(devicesToExport, {
        analysisStart: startSec,
        analysisEnd: endSec,
        facilityName: 'Fleet Analysis',
        sourceTab
      });
    } else {
      exportAllDevicesToJson(devicesToExport, {
        analysisStart: startSec,
        analysisEnd: endSec,
        facilityName: 'Fleet Analysis',
        sourceTab
      });
    }
  };

  const stats = useMemo<DashboardStats>(() => {
    return {
      totalDevices: data.length,
      lowConfidenceDevices: data.filter(d => d.events.some(e => e.type === 'low_confidence')).length,
      lowFsrDevices: data.filter(d => d.events.some(e => e.type === 'low_fsr')).length,
      noLogsDevices: data.filter(d => d.status === 'No Compute Logs').length,
      sheetDisconnectedDevices: data.filter(d => d.status === 'Sheet Disconnected').length,
      wifiDisconnectedDevices: data.filter(d => d.status === 'WiFi Disconnected').length,
      fileStuckDevices: data.filter(d => d.status === 'File Stuck').length,
      noLogsFoundDevices: data.filter(d => d.status === 'No Logs Found').length,
      activeDevices: data.filter(d => d.operationalStatus === 'Active').length,
      inactiveDevices: data.filter(d => d.operationalStatus === 'Inactive').length,
      unpairedDevices: data.filter(d => d.operationalStatus === 'Unpaired').length,
    };
  }, [data]);

  const filteredData = useMemo(() => {
    return data
      .filter(d => {
        const matchesSearch = d.devicename.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'All' || d.status === statusFilter;
        const matchesActive = activeFilter === 'All' || d.operationalStatus === activeFilter;
        return matchesSearch && matchesStatus && matchesActive;
      })
      .sort((a, b) => {
        if (a.status === 'No Logs Found' && b.status !== 'No Logs Found') return 1;
        if (a.status !== 'No Logs Found' && b.status === 'No Logs Found') return -1;
        return 0;
      });
  }, [data, searchTerm, statusFilter]);

  const handleFetchData = async (overrideDeviceNames?: string[]) => {
    const activeMode = sourceTab === 'user' ? 'user-id' : 'specific';
    
    const deviceNames = overrideDeviceNames 
      ? overrideDeviceNames
      : (sourceTab === 'device' && csvBatch.length === 0
          ? deviceInput.split(/[,\s\n]+/).map(s => s.trim()).filter(Boolean)
          : []);

    const userIds = sourceTab === 'user'
      ? userInput.split(/[,\s\n]+/).map(s => s.trim()).filter(Boolean)
      : [];

    if (sourceTab === 'device' && deviceNames.length === 0 && csvBatch.length === 0) return;
    if (sourceTab === 'user' && userIds.length === 0) return;

    logActivity('ANALYSIS_RUN', `Mode: ${activeMode}, Start: ${startDateTime}, End: ${endDateTime}`);

    const startTimestampMs = new Date(startDateTime + 'Z').getTime();
    const endTimestampMs = new Date(endDateTime + 'Z').getTime();
    const startTimestampSec = Math.floor(startTimestampMs / 1000);
    const endTimestampSec = Math.floor(endTimestampMs / 1000);

    const requestedDevices = sourceTab === 'csv'
      ? csvBatch.map(b => b.deviceName.trim() || b.userId.trim() || '').filter(Boolean)
      : sourceTab === 'device' ? deviceNames : userIds;

    // 1. INSTANT SKELETON INITIALIZATION
    const initialSkeleton: DeviceRecord[] = requestedDevices.map(name => {
      const bItem = csvBatch.find(b => b.deviceName.trim() === name || b.userId.trim() === name);
      const devStartSec = (sourceTab === 'csv' && bItem) ? Math.floor(bItem.startTime / 1000000) : startTimestampSec;
      const devEndSec = (sourceTab === 'csv' && bItem) ? Math.floor(bItem.endTime / 1000000) : endTimestampSec;
      return {
        devicename: name,
        organizationId: null,
        status: 'Syncing...' as DeviceStatus,
        operationalStatus: 'Inactive' as const,
        lastUploadTime: null,
        lastSeenLog: null,
        lastComputeworkerLog: null,
        events: [],
        issues: [],
        wifiData: [],
        rawLogCount: 0,
        analysisStart: devStartSec,
        analysisEnd: devEndSec,
        isLoadingLogs: true,
        isLoadingMeta: true,
        vitalCount: 0
      };
    });

    // Instantly transition UI to main dashboard view!
    setData(initialSkeleton);
    setIsLoading(false);

    // 2. PARALLEL PIPELINE A: OpenObserve Logs Fetching
    const fetchOpenObservePipeline = async () => {
      try {
        const baseBody: any = {
          mode: activeMode,
          startTime: startTimestampMs * 1000, // Microseconds for OpenObserve!
          endTime: endTimestampMs * 1000      // Microseconds for OpenObserve!
        };

        const fetchWithRetry = async (body: any): Promise<any> => {
          for (let attempt = 1; attempt <= 2; attempt++) {
            const response = await fetch('/api/fetch-data', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body)
            });

            if (!response.ok) {
              if (attempt < 2) { await new Promise(r => setTimeout(r, 1500)); continue; }
              const text = await response.text();
              throw new Error(`Server error (${response.status})`);
            }
            return await response.json();
          }
        };

        let allHits: any[] = [];
        if (sourceTab === 'csv' && csvBatch.length > 0) {
          const validItems = csvBatch.filter(b => (b.deviceName || '').trim() || (b.userId || '').trim());
          for (let i = 0; i < validItems.length; i++) {
            const item = validItems[i];
            const itemBody = {
              ...baseBody,
              deviceName: item.deviceName ? item.deviceName.trim() : undefined,
              userId: item.userId ? item.userId.trim() : undefined,
              startTime: item.startTime,
              endTime: item.endTime
            };
            try {
              setBatchFetchProgress({ current: i + 1, total: validItems.length, device: item.deviceName || item.userId });
              const result = await fetchWithRetry(itemBody);
              if (result && result.hits && Array.isArray(result.hits)) {
                allHits = [...allHits, ...result.hits];
              }
            } catch (err) {
              console.error(`Failed to fetch batch item index ${i}`, err);
            }
          }
          setBatchFetchProgress(null);
        } else if (sourceTab === 'user') {
          const result = await fetchWithRetry({ ...baseBody, userIds });
          allHits = result.hits || [];
        } else {
          if (deviceNames.length > 20) {
            const CHUNK_SIZE = 20;
            for (let i = 0; i < deviceNames.length; i += CHUNK_SIZE) {
              const chunk = deviceNames.slice(i, i + CHUNK_SIZE);
              const result = await fetchWithRetry({ ...baseBody, deviceNames: chunk });
              if (result.hits) allHits = [...allHits, ...result.hits];
            }
          } else {
            const result = await fetchWithRetry({ ...baseBody, deviceNames });
            allHits = result.hits || [];
          }
        }

        setRawHits(allHits);

        const batchMap: Map<string, { startTime: number, endTime: number }> | undefined = sourceTab === 'csv' && csvBatch.length > 0 
          ? new Map()
          : undefined;

        if (batchMap && sourceTab === 'csv') {
          csvBatch.forEach(b => {
            const dName = (b.deviceName || '').trim();
            const uId = (b.userId || '').trim();
            if (dName) batchMap.set(dName, { startTime: b.startTime, endTime: b.endTime });
            if (uId) batchMap.set(uId, { startTime: b.startTime, endTime: b.endTime });
          });
        }

        const processed = processDeviceData(
          allHits, 
          config, 
          Date.now() / 1000,
          { start: startTimestampSec, end: endTimestampSec },
          batchMap,
          requestedDevices
        );

        // Merge processed log data into state
        setData(prev => {
          const merged = prev.map(existing => {
            const matched = processed.find(p => p.devicename.toLowerCase() === existing.devicename.toLowerCase());
            if (!matched) return { ...existing, isLoadingLogs: false, status: 'No Logs Found' as DeviceStatus };
            return {
              ...existing,
              ...matched,
              recorderId: existing.recorderId || matched.recorderId,
              ward: existing.ward || matched.ward,
              bed: existing.bed || matched.bed,
              model: existing.model || matched.model,
              orgName: existing.orgName && existing.orgName !== 'Unknown' ? existing.orgName : matched.orgName,
              fsrData: existing.fsrData && existing.fsrData.length > 0 ? existing.fsrData : matched.fsrData,
              fsrProperties: existing.fsrProperties || matched.fsrProperties,
              telemetry: existing.telemetry || matched.telemetry,
              deepDive: existing.deepDive || matched.deepDive,
              vitalCount: existing.vitalCount || matched.vitalCount,
              operationalStatus: existing.operationalStatus !== 'Inactive' ? existing.operationalStatus : matched.operationalStatus,
              isLoadingLogs: false
            };
          });

          // Include any newly resolved devices from user-id mode if not in initial skeleton
          const existingNames = new Set(prev.map(p => p.devicename.toLowerCase()));
          const extraDevices = processed
            .filter(p => !existingNames.has(p.devicename.toLowerCase()))
            .map(p => ({
              ...p,
              isLoadingLogs: false,
              isLoadingMeta: false
            }));

          return [...merged, ...extraDevices];
        });
      } catch (err: any) {
        console.error("Logs pipeline error:", err);
        setData(prev => prev.map(d => ({ ...d, isLoadingLogs: false, status: 'Fetch Error' })));
      }
    };

    // 3. PARALLEL PIPELINE B: Production Metadata & Telemetry Fetching
    const fetchMetadataPipeline = async () => {
      console.log(`Fetching metadata for ${initialSkeleton.length} devices...`);
      const CHUNK_SIZE = 10;

      const fetchWithRetry = async (url: string, options: any = {}, retries = 2) => {
        for (let i = 0; i <= retries; i++) {
          try {
            const response = await fetch(url, options);
            if (response.ok) return response;
            if (response.status === 429) {
              await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
              continue;
            }
          } catch (e) {
            if (i === retries) throw e;
            await new Promise(resolve => setTimeout(resolve, 500 * (i + 1)));
          }
        }
        return null;
      };

      for (let i = 0; i < initialSkeleton.length; i += CHUNK_SIZE) {
        const chunk = initialSkeleton.slice(i, i + CHUNK_SIZE);
        
        // 1. Fetch Recorder Info for chunk
        const chunkRecorderResults = await Promise.all(chunk.map(async (device) => {
          try {
            const response = await fetchWithRetry(`/api/recorder-info?devicename=${device.devicename}`);
            if (response && response.ok) {
              const info = await response.json();
              const collectorM = info.Model || info.Properties?.Model || info.Properties?.model || info.DeviceModel || '';
              const recorderM = info.Recorders?.[0]?.Properties?.Model || info.Recorders?.[0]?.Properties?.model || info.Recorders?.[0]?.Model || '';
              let combinedM = 'N/A';
              if (collectorM && recorderM) {
                if (collectorM.toLowerCase() === recorderM.toLowerCase()) {
                  combinedM = collectorM;
                } else {
                  combinedM = `${collectorM}, ${recorderM}`;
                }
              } else if (collectorM) {
                combinedM = collectorM;
              } else if (recorderM) {
                combinedM = recorderM;
              }

              return { 
                devicename: device.devicename, 
                recorderId: info.RecorderId,
                ward: info.Ward,
                bed: info.Bed,
                model: combinedM,
                org: info.OrganizationName || info.OrganizationId || info.orgName || null
              };
            }
          } catch (e) {
            console.error(`Error fetching recorder info for ${device.devicename}`, e);
          }
          return { devicename: device.devicename, recorderId: null, ward: null, bed: null, model: null, org: null };
        }));

        // 2. Fetch FSR data and properties for chunk
        const chunkFsrResults = await Promise.all(chunk.map(async (device) => {
          const info = chunkRecorderResults.find(r => r.devicename === device.devicename);
          if (!device.analysisStart || !device.analysisEnd || !info?.recorderId) {
            return { devicename: device.devicename, fsrData: [], fsrProperties: undefined, fsrSource: 'none' as const };
          }
          
          try {
            let fsrData = [];
            let fsrSource: 'OpenObserve' | 'Production API' | 'none' = 'none';
            try {
              const fsrResponse = await fetchWithRetry(`/api/fsr-analysis?deviceName=${device.devicename}&startTime=${device.analysisStart}&endTime=${device.analysisEnd}&recorderId=${encodeURIComponent(info.recorderId)}`);
              if (fsrResponse && fsrResponse.ok) {
                const json = await fsrResponse.json();
                if (Array.isArray(json)) {
                  fsrData = json.map((d: any) => ({
                    ...d,
                    FsrValue: d.fsr ?? d.FsrValue,
                    unixTimestamp: d.time ?? d.unixTimestamp
                  }));
                  fsrSource = 'OpenObserve';
                } else {
                  const safeRawData = Array.isArray(json?.data) ? json.data : [];
                  fsrData = safeRawData.map((d: any) => ({
                    ...d,
                    FsrValue: d.fsr ?? d.FsrValue,
                    unixTimestamp: d.time ?? d.unixTimestamp
                  }));
                  fsrSource = json?.source === 'production_api' ? 'Production API' : (json?.source === 'openobserve' ? 'OpenObserve' : 'none');
                }
              }
            } catch (e) {
              console.error(`Error fetching FSR data for ${device.devicename}`, e);
            }

            let fsrProp: any = undefined;
            try {
              const propResponse = await fetchWithRetry(`/api/fsr-properties?deviceId=${info.recorderId}`);
              if (propResponse && propResponse.ok) {
                fsrProp = await propResponse.json();
              }
            } catch (e) {
              console.error(`Error fetching FSR properties for ${device.devicename}`, e);
            }

            const lowerThreshold = (fsrProp && fsrProp.FsrBaseline !== undefined && fsrProp.FsrThreshold !== undefined)
              ? (fsrProp.FsrBaseline - fsrProp.FsrThreshold)
              : 150;
            const fsrDataWithOccupancy = fsrData.map((d: any) => {
              const val = d.FsrValue;
              const isLow = val < lowerThreshold;
              return {
                ...d,
                isLowFsr: isLow,
                occupiedFsrValue: isLow ? null : val
              };
            });

            return { devicename: device.devicename, fsrData: fsrDataWithOccupancy, fsrProperties: fsrProp, fsrSource };
          } catch (e) {
            console.error(`Error fetching FSR for ${device.devicename}`, e);
          }
          return { devicename: device.devicename, fsrData: [], fsrProperties: undefined, fsrSource: 'none' as const };
        }));

        // 3. Fetch Telemetry & Vitals for chunk
        const chunkTelemetryResults = await Promise.all(chunk.map(async (device) => {
          const info = chunkRecorderResults.find(r => r.devicename === device.devicename);
          const targetRecId = info?.recorderId || device.devicename;
          if (!device.analysisStart || !device.analysisEnd || !targetRecId) {
            return { devicename: device.devicename, telemetry: null, operationalStatus: 'Inactive' as const, vitalsSource: 'none' as const };
          }

          try {
            const pairLogsResponse = await fetchWithRetry(`/api/pair-logs?recorderId=${encodeURIComponent(targetRecId)}&deviceName=${encodeURIComponent(device.devicename)}`);
            let pairLogsData = [];
            if (pairLogsResponse && pairLogsResponse.ok) {
              pairLogsData = await pairLogsResponse.json();
            }
            const pairLogs: PairLog[] = Array.isArray(pairLogsData) ? pairLogsData : [];
            
            const analysisEndTime = device.analysisEnd;
            const logsBeforeEnd = pairLogs.filter(l => new Date(l.CreatedAt).getTime() / 1000 <= analysisEndTime);
            const stateAtEnd = logsBeforeEnd.length > 0 ? logsBeforeEnd[0] : (pairLogs.length > 0 ? pairLogs[pairLogs.length - 1] : null);
            const lastLog = pairLogs.length > 0 ? pairLogs[0] : null;

            let userRecords: UserRecord[] = [];
            let vitalsSource: 'OpenObserve' | 'Production API' | 'none' = 'none';
            
            try {
              const vitalsResponse = await fetchWithRetry(`/api/vitals-analysis?deviceName=${device.devicename}&startTime=${device.analysisStart}&endTime=${device.analysisEnd}`);
              if (vitalsResponse && vitalsResponse.ok) {
                const rawVitals = await vitalsResponse.json();
                const safeRawVitals = Array.isArray(rawVitals) ? rawVitals : [];
                if (safeRawVitals.length > 0) {
                  vitalsSource = 'OpenObserve';
                  userRecords = safeRawVitals.map((v: any) => ({
                    Timestamp: v.time,
                    HeartRate: v.HR === -1 ? null : v.HR,
                    HeartRateConfidence: v.HRConf === -1 ? null : v.HRConf,
                    BreathRate: v.BR === -1 ? null : v.BR,
                    BreathRateConfidence: v.BRConf === -1 ? null : v.BRConf,
                    BpDia: null,
                    BpSys: null,
                    SelectedHeartRate: v.HR === -1 ? null : v.HR,
                    Spo2: null,
                    UserId: stateAtEnd?.UserId || "unknown"
                  }));
                }
              }
            } catch (e) {
              console.error(`Error fetching OpenObserve vitals for ${device.devicename}`, e);
            }

            if (userRecords.length === 0 && stateAtEnd?.UserId && stateAtEnd.Action === 'PAIRED') {
              const fromStr = formatInTimeZone(device.analysisStart * 1000, 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");
              const toStr = formatInTimeZone(device.analysisEnd * 1000, 'UTC', "yyyy-MM-dd'T'HH:mm:ss'Z'");
              const recordsResponse = await fetchWithRetry(`/api/user-records?userId=${stateAtEnd.UserId}&from=${fromStr}&to=${toStr}`);
              if (recordsResponse && recordsResponse.ok) {
                const legacyRecords = await recordsResponse.json();
                userRecords = Array.isArray(legacyRecords) ? legacyRecords : [];
                if (userRecords.length > 0) {
                  vitalsSource = 'Production API';
                }
              }
            }

            const filteredRecords = (userRecords || []).filter(r => 
              r.HeartRate !== null || 
              r.BreathRate !== null || 
              r.Spo2 !== null || 
              r.BpSys !== null || 
              r.BpDia !== null
            );

            const operationalStatus: 'Active' | 'Inactive' | 'Unpaired' = 
              (!stateAtEnd || stateAtEnd.Action === 'UNPAIRED') 
                ? 'Unpaired' 
                : (filteredRecords.length > 0 ? 'Active' : 'Inactive');

            const telemetry: TelemetryData = {
              lastPairLog: lastLog,
              pairLogs: pairLogs,
              userRecords: filteredRecords,
              isLoading: false,
              error: null,
              vitalsSource
            };

            return {
              devicename: device.devicename,
              operationalStatus,
              telemetry,
              vitalsSource
            };
          } catch (e) {
            console.error(`Error fetching telemetry for ${device.devicename}`, e);
          }
          return { devicename: device.devicename, telemetry: null, operationalStatus: 'Inactive' as const, vitalsSource: 'none' as const };
        }));

        // Update state incrementally per chunk
        setData(prev => prev.map(d => {
          const recInfo = chunkRecorderResults.find(r => r.devicename === d.devicename);
          const fsrInfo = chunkFsrResults.find(r => r.devicename === d.devicename);
          const telemetryInfo = chunkTelemetryResults.find(r => r.devicename === d.devicename);
          
          if (!recInfo && !fsrInfo && !telemetryInfo) return d;
          
          return { 
            ...d, 
            recorderId: recInfo?.recorderId || d.recorderId,
            ward: recInfo?.ward || d.ward,
            bed: recInfo?.bed || d.bed,
            model: recInfo?.model || d.model,
            orgName: recInfo?.org || d.orgName,
            fsrData: fsrInfo?.fsrData || d.fsrData,
            fsrProperties: fsrInfo?.fsrProperties || d.fsrProperties,
            fsrSource: fsrInfo?.fsrSource || d.fsrSource,
            telemetry: telemetryInfo?.telemetry || d.telemetry,
            deepDive: telemetryInfo?.telemetry || d.deepDive,
            operationalStatus: telemetryInfo?.operationalStatus || d.operationalStatus,
            vitalsSource: telemetryInfo?.vitalsSource || d.vitalsSource,
            vitalCount: telemetryInfo?.telemetry ? telemetryInfo.telemetry.userRecords.length : d.vitalCount,
            isLoadingMeta: false
          };
        }));

        if (i + CHUNK_SIZE < initialSkeleton.length) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
      }
    };

    // Execute both pipelines concurrently!
    fetchOpenObservePipeline();
    fetchMetadataPipeline();
  };

  const getStatusVariant = (status: DeviceStatus) => {
    switch (status) {
      case 'Healthy': return 'success';
      case 'Critical': return 'red';
      case 'Warning': return 'warning';
      case 'Offline': return 'red';
      case 'Low Confidence': return 'purple';
      case 'Low FSR (Not Occupied)': return 'yellow';
      case 'Sheet Disconnected': return 'red';
      case 'WiFi Disconnected': return 'orange';
      case 'No Compute Logs': return 'zinc';
      case 'File Stuck': return 'indigo';
      case 'No Logs Found': return 'orange';
      case 'Fetch Error': return 'red';
      default: return 'zinc';
    }
  };

  const getEventY = (type: string) => {
    switch (type) {
      case 'low_confidence': return 5;
      case 'low_fsr': return 4;
      case 'disconnect': return 3;
      case 'wifi_issue': return 2;
      case 'file_stuck': return 1;
      default: return 0;
    }
  };

  const ISSUE_COLORS = {
    'Sheet Disconnected': '#ef4444', // red-500
    'WiFi Disconnected': '#f97316', // orange-500
    'Weak WiFi': '#fbbf24',         // amber-400
    'File Stuck': '#6366f1',        // indigo-500
    'No Compute Logs': '#71717a',   // zinc-500
    'Low FSR (Not Occupied)': '#eab308',           // yellow-500
    'Low Confidence': '#a855f7',    // purple-500
    'WiFi Issue': '#f97316',        // orange-500
  };

  const getEventColor = (e: any) => {
    if (!e) return '#71717a';
    const type = (typeof e === 'string' ? e : e.type || '').toLowerCase();
    const category = (e.category || '').toUpperCase();
    const text = (e.text || '').toLowerCase();

    if (category === 'ALERT' || type === 'alert_gen') {
      return '#f43f5e'; // Rose-500 (Alert)
    }
    if (category === 'SENSOR' || type === 'sensor') {
      if (text.includes('sheet disconnected') || text.includes('disconnected')) {
        return '#ef4444'; // Red-500 (Disconnect)
      }
      return '#d946ef'; // Fuchsia-500 (Sensor / POD)
    }
    if (type === 'low_confidence') {
      return '#a855f7'; // Purple-500 (Low Confidence)
    }
    if (type === 'low_fsr') {
      return '#eab308'; // Yellow-500 (Low FSR)
    }
    if (type === 'file_stuck' || text.includes('file stuck')) {
      return '#6366f1'; // Indigo-500 (File Stuck)
    }
    if (type === 'wifi_issue' || text.includes('weak wifi') || text.includes('wifi')) {
      if (text.includes('weak')) return '#fbbf24'; // Amber-400 (Weak WiFi)
      return '#f97316'; // Orange-500 (WiFi Issue / Disconnected)
    }
    if (type === 'offline' || text.includes('offline')) {
      return '#dc2626'; // Dark Red (Offline)
    }
    if (type === 'postcompute') {
      return '#059669'; // Emerald-600 (Postcompute)
    }
    if (type === 'computeworker') {
      return '#84cc16'; // Lime-500 (Computeworker)
    }
    if (type === 'precompute') {
      return '#14b8a6'; // Teal-500 (Precompute)
    }
    if (type === 'compute') {
      return '#10b981'; // Emerald-500 (Compute)
    }
    if (category === 'UPLOAD' || type === 'upload') {
      if (text.includes('queue')) return '#06b6d4'; // Cyan-500 (Upload queue)
      return '#3b82f6'; // Blue-500 (Upload activity)
    }
    if (category === 'MONITORING' || type === 'monitoring') {
      if (text.includes('occupancy')) return '#eab308'; // Yellow-500
      return '#ec4899'; // Pink-500 (Monitoring daemon)
    }
    if (category === 'STORAGE' || type === 'storage') {
      return '#6366f1'; // Indigo-500 (Storage card)
    }
    if (category === 'NETWORK' || type === 'network') {
      return '#3b82f6'; // Blue-500 (Network)
    }
    
    return '#71717a'; // Zinc-500 fallback
  };

  const timelineData = useMemo(() => {
    if (!selectedDevice) return [];
    return selectedDevice.events.map(e => ({
      ...e,
      y: getEventY(e.type)
    }));
  }, [selectedDevice]);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-zinc-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 flex items-center justify-center overflow-hidden">
            <svg
              viewBox="0 0 100 100"
              className="w-10 h-10"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Speech bubble/teardrop pointing bottom right */}
              <path
                d="M 50,4 C 24.6,4 4,24.6 4,50 C 4,75.4 24.6,96 50,96 C 60.1,96 70.3,92.5 78.4,86.2 L 92.5,92.5 C 94.3,93.3 96.3,91.3 95.5,89.5 L 89.2,75.4 C 95.5,67.3 96,57.1 96,50 C 96,24.6 75.4,4 50,4 Z"
                fill="#1552b1"
              />
              {/* Magnifying glass handle */}
              <line
                x1="57"
                y1="57"
                x2="76"
                y2="76"
                stroke="white"
                strokeWidth="5"
                strokeLinecap="round"
              />
              {/* Magnifying glass outer head (ring) */}
              <circle
                cx="44"
                cy="44"
                r="18"
                stroke="white"
                strokeWidth="4"
              />
              {/* Inner eyeball ring */}
              <circle
                cx="44"
                cy="44"
                r="11"
                stroke="white"
                strokeWidth="2.5"
              />
              {/* Pupil */}
              <circle
                cx="44"
                cy="44"
                r="6"
                fill="white"
              />
              {/* Reflection dot */}
              <circle
                cx="46.5"
                cy="41.5"
                r="1.8"
                fill="#1552b1"
              />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Dozee Observability</h1>
            <p className="text-xs text-zinc-500 font-medium uppercase tracking-wider">Device Health & Connectivity Monitor</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {auth.currentUser && (
            <div className="hidden md:flex items-center gap-3 pr-4 border-r border-zinc-200">
              <div className="text-right">
                <div className="text-[10px] font-bold text-zinc-900 leading-none">{auth.currentUser.displayName}</div>
                <div className="text-[9px] text-zinc-400 mt-0.5">{auth.currentUser.email}</div>
              </div>
              {auth.currentUser.photoURL ? (
                <img src={auth.currentUser.photoURL} alt="" className="w-8 h-8 rounded-full border border-zinc-200" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400">
                  <User size={16} />
                </div>
              )}
            </div>
          )}
          <button 
            onClick={() => setIsSmartRcaModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg transition-all text-xs font-bold shadow-sm shadow-emerald-600/20 cursor-pointer"
            title="Launch Smart Issue RCA Tool"
          >
            <Sparkles size={15} className="text-emerald-200" />
            <span>Smart Issue RCA</span>
          </button>
          <div className="relative">
            <button 
              onClick={() => setShowExportMenuTop(prev => !prev)}
              disabled={data.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors text-xs font-bold cursor-pointer"
              title="Export options for all analyzed devices"
            >
              <FileSpreadsheet size={16} />
              <span>Export All</span>
              <ChevronDown size={12} className="text-emerald-600 shrink-0" />
            </button>

            {showExportMenuTop && data.length > 0 && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenuTop(false);
                    handleExportAll('excel');
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">Excel Workbook (.xlsx)</div>
                    <div className="text-[10px] text-zinc-400">Complete multi-tab dataset</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenuTop(false);
                    handleExportAll('csv');
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileText size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">CSV Document (.csv)</div>
                    <div className="text-[10px] text-zinc-400">Device inventory & key health metrics</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExportMenuTop(false);
                    handleExportAll('json');
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                >
                  <FileCode size={14} className="text-emerald-600 shrink-0" />
                  <div>
                    <div className="font-bold text-zinc-900">JSON Document (.json)</div>
                    <div className="text-[10px] text-zinc-400">Device inventory & metrics JSON</div>
                  </div>
                </button>
              </div>
            )}
          </div>
          <button 
            onClick={() => setIsConfigOpen(true)}
            className="p-2 hover:bg-zinc-100 rounded-lg transition-colors text-zinc-500"
          >
            <Settings size={20} />
          </button>
          {data.length > 0 && (
            <button 
              onClick={() => setData([])}
              className="flex items-center gap-1 px-2 py-2 hover:bg-zinc-100 rounded-lg transition-colors text-zinc-500 hover:text-zinc-900 group"
              title="Back to Search / Clear Data"
            >
              <X size={20} />
              <span className="text-xs font-medium hidden sm:inline">Back</span>
            </button>
          )}
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        {data.length === 0 ? (
          <div className={cn("mx-auto space-y-8 py-12 transition-all duration-300", sourceTab === 'csv' ? "max-w-5xl" : "max-w-2xl")}>
            <div className="text-center space-y-2">
              <h2 className="text-3xl font-bold tracking-tight">Technical Analysis</h2>
              <p className="text-zinc-500">Source devices by name, user ID mapping, or interactive batch table with custom time windows.</p>
            </div>

            <Card className="overflow-hidden border-zinc-200 shadow-xl">
              <div className="p-6 space-y-6">
                {/* Custom Time Range Section */}
                <div className="p-4 bg-zinc-50/50 rounded-2xl border border-zinc-100 flex gap-4">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-2 block">
                      Default Start Range (UTC)
                    </label>
                    <input 
                      type="datetime-local"
                      value={startDateTime}
                      onChange={(e) => setStartDateTime(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-medium"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 mb-2 block">
                      Default End Range (UTC)
                    </label>
                    <input 
                      type="datetime-local"
                      value={endDateTime}
                      onChange={(e) => setEndDateTime(e.target.value)}
                      className="w-full px-4 py-2 bg-white border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all font-medium"
                    />
                  </div>
                </div>

                {/* Source Selection Tabs */}
                <div className="flex gap-2 p-1 bg-zinc-100 rounded-2xl">
                  {[
                    { id: 'device', label: 'Device Names', icon: <Database size={16} /> },
                    { id: 'user', label: 'User IDs', icon: <User size={16} /> },
                    { id: 'csv', label: 'Batch / CSV Table', icon: <FileSpreadsheet size={16} /> },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setSourceTab(tab.id as any)}
                      className={cn(
                        "flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all",
                        sourceTab === tab.id 
                          ? "bg-white text-zinc-900 shadow-sm" 
                          : "text-zinc-500 hover:text-zinc-700"
                      )}
                    >
                      {tab.icon}
                      {tab.label}
                      {tab.id === 'csv' && csvBatch.length > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] bg-emerald-100 text-emerald-800 font-bold rounded-full">
                          {csvBatch.length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                <div className="min-h-[200px]">
                  {sourceTab === 'device' && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">
                            Specific Device Names
                          </label>
                          {initialDevices && initialDevices.length > 0 && deviceInput === initialDevicesString && (
                            <Badge variant="indigo">From Master Inventory</Badge>
                          )}
                        </div>
                        <InfoIcon text="Enter device names separated by commas, spaces, or new lines." />
                      </div>
                      <div className="relative group">
                        <textarea 
                          value={deviceInput}
                          onChange={(e) => setDeviceInput(e.target.value)}
                          placeholder="DOZ-10078, DOZ-10110..."
                          className="w-full h-36 px-4 py-3 bg-white border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all resize-none font-mono"
                        />
                        <button 
                          onClick={() => window.dispatchEvent(new CustomEvent('NAVIGATE_TO_INVENTORY'))}
                          className="absolute right-4 bottom-4 p-2 bg-zinc-900 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-all flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          <Database size={14} />
                          Browse Master List
                        </button>
                      </div>
                    </div>
                  )}

                  {sourceTab === 'user' && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">
                          User IDs (UUID)
                        </label>
                        <InfoIcon text="Automatically resolve these User IDs to associated devices found in the selected duration." />
                      </div>
                      <textarea 
                        value={userInput}
                        onChange={(e) => setUserInput(e.target.value)}
                        placeholder="eaa2cc7e-0aeb-4933-a838-1e5241ab7cf9..."
                        className="w-full h-36 px-4 py-3 bg-white border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all resize-none font-mono"
                      />
                      <p className="text-[10px] text-zinc-400 italic">Analysis will run on all devices linked to these users during the specified time range.</p>
                    </div>
                  )}

                  {sourceTab === 'csv' && (
                    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                      {/* Top Action Toolbar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-100">
                        <div className="flex items-center gap-2">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 block">
                            Batch Device Table
                          </label>
                          <span className="px-2 py-0.5 bg-zinc-100 text-zinc-700 text-xs font-semibold rounded-md">
                            {csvBatch.length} {csvBatch.length === 1 ? 'row' : 'rows'}
                          </span>
                          <InfoIcon text="Each row queries OpenObserve individually with its own specific UTC start and end time window." />
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            onClick={() => handleAddBatchRow(1)}
                            className="px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            title="Add a single new row"
                          >
                            <Plus size={14} />
                            Add Row
                          </button>
                          <button
                            onClick={() => handleAddBatchRow(5)}
                            className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            title="Add 5 empty rows"
                          >
                            <Plus size={14} />
                            +5 Rows
                          </button>
                          <button
                            onClick={() => setIsPasteModalOpen(true)}
                            className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            title="Paste from Excel or CSV"
                          >
                            <ClipboardList size={14} />
                            Paste Data
                          </button>
                          <input
                            id="csv-file-input"
                            type="file"
                            accept=".csv"
                            className="hidden"
                            onChange={handleFileUpload}
                          />
                          <button
                            onClick={() => document.getElementById('csv-file-input')?.click()}
                            className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                            title="Import CSV File"
                          >
                            <UploadCloud size={14} />
                            Import CSV
                          </button>
                          {csvBatch.length > 0 && (
                            <button
                              onClick={handleApplyGlobalDatesToAllRows}
                              className="px-2.5 py-1.5 bg-zinc-100 text-zinc-700 hover:bg-zinc-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                              title="Set all rows to start and end dates from the top card"
                            >
                              <Clock size={14} />
                              Sync Times
                            </button>
                          )}
                          <button
                            onClick={handleDownloadTemplate}
                            className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg text-xs transition-colors"
                            title="Download CSV Template"
                          >
                            <Download size={15} />
                          </button>
                          {csvBatch.length === 0 && (
                            <button
                              onClick={handleLoadSampleBatch}
                              className="px-2 py-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                              title="Load 3 sample devices for testing"
                            >
                              <Sparkles size={14} />
                              Load Samples
                            </button>
                          )}
                          {csvBatch.length > 0 && (
                            <button
                              onClick={() => setCsvBatch([])}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg text-xs transition-colors"
                              title="Clear all rows"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Empty State / Dropzone */}
                      {csvBatch.length === 0 ? (
                        <div className="space-y-4">
                          <div 
                            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={(e) => { e.preventDefault(); setIsDragging(false); handleFileUpload(e); }}
                            className={cn(
                              "border-2 border-dashed rounded-2xl h-36 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer bg-zinc-50/30",
                              isDragging ? "border-emerald-500 bg-emerald-50" : "border-zinc-200 hover:border-zinc-300"
                            )}
                            onClick={() => document.getElementById('csv-file-input')?.click()}
                          >
                            <FileText className="w-9 h-9 text-zinc-300" />
                            <div className="text-center px-4">
                              <p className="text-sm font-bold text-zinc-800">
                                Drag & drop CSV here or click to browse
                              </p>
                              <p className="text-[11px] text-zinc-400 mt-0.5">
                                Columns supported: <span className="font-mono text-zinc-600">devicename, start_time, end_time, userid</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-center gap-3">
                            <span className="text-xs text-zinc-400 font-medium">— or start with interactive table —</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <button
                              onClick={() => handleAddBatchRow(3)}
                              className="p-3 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 rounded-xl text-left transition-all group"
                            >
                              <div className="flex items-center gap-2 text-zinc-900 font-bold text-xs mb-1">
                                <Plus size={14} className="text-emerald-600 group-hover:scale-110 transition-transform" />
                                Add Manual Rows
                              </div>
                              <p className="text-[11px] text-zinc-500">Add blank editable rows directly in the UI.</p>
                            </button>

                            <button
                              onClick={() => setIsPasteModalOpen(true)}
                              className="p-3 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 rounded-xl text-left transition-all group"
                            >
                              <div className="flex items-center gap-2 text-zinc-900 font-bold text-xs mb-1">
                                <ClipboardList size={14} className="text-blue-600 group-hover:scale-110 transition-transform" />
                                Paste from Sheets
                              </div>
                              <p className="text-[11px] text-zinc-500">Copy table columns from Excel or Google Sheets.</p>
                            </button>

                            <button
                              onClick={handleLoadSampleBatch}
                              className="p-3 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200/80 rounded-xl text-left transition-all group"
                            >
                              <div className="flex items-center gap-2 text-zinc-900 font-bold text-xs mb-1">
                                <Sparkles size={14} className="text-purple-600 group-hover:scale-110 transition-transform" />
                                Load Test Sample
                              </div>
                              <p className="text-[11px] text-zinc-500">Populate 3 devices with distinct time windows.</p>
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Interactive Table View */
                        <div className="space-y-3">
                          <div className="border border-zinc-200 rounded-xl overflow-hidden shadow-xs">
                            <div className="max-h-[380px] overflow-y-auto overflow-x-auto">
                              <table className="w-full text-left border-collapse min-w-[700px]">
                                <thead className="bg-zinc-50/90 sticky top-0 z-10 border-b border-zinc-200 backdrop-blur-xs text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
                                  <tr>
                                    <th className="py-2.5 px-3 w-10 text-center">#</th>
                                    <th className="py-2.5 px-3 min-w-[160px]">Device Name</th>
                                    <th className="py-2.5 px-3 min-w-[150px]">User ID (Optional)</th>
                                    <th className="py-2.5 px-3 min-w-[180px]">Start Time (UTC)</th>
                                    <th className="py-2.5 px-3 min-w-[180px]">End Time (UTC)</th>
                                    <th className="py-2.5 px-3 w-20 text-center">Window</th>
                                    <th className="py-2.5 px-3 w-24 text-right">Actions</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-100 text-xs">
                                  {csvBatch.map((row, idx) => {
                                    const durationStr = calculateDurationStr(row.startTime, row.endTime);
                                    const isDurationInvalid = durationStr === 'Invalid';
                                    const hasIdentifier = Boolean(row.deviceName.trim() || row.userId.trim());

                                    return (
                                      <tr 
                                        key={row.id} 
                                        className={cn(
                                          "hover:bg-zinc-50/60 transition-colors group",
                                          !hasIdentifier && "bg-amber-50/20"
                                        )}
                                      >
                                        <td className="py-2 px-3 text-center text-[11px] font-mono text-zinc-400 select-none">
                                          {idx + 1}
                                        </td>
                                        <td className="py-2 px-3">
                                          <input
                                            type="text"
                                            value={row.deviceName}
                                            onChange={(e) => handleUpdateBatchRow(row.id, 'deviceName', e.target.value)}
                                            placeholder="e.g. DOZ-10078"
                                            className={cn(
                                              "w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono font-medium focus:ring-1 focus:ring-emerald-500 outline-none transition-all",
                                              !hasIdentifier ? "border-amber-300 bg-amber-50/10" : "border-zinc-200"
                                            )}
                                          />
                                        </td>
                                        <td className="py-2 px-3">
                                          <input
                                            type="text"
                                            value={row.userId}
                                            onChange={(e) => handleUpdateBatchRow(row.id, 'userId', e.target.value)}
                                            placeholder="Optional UUID"
                                            className="w-full px-2.5 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs font-mono text-zinc-600 focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                                          />
                                        </td>
                                        <td className="py-2 px-3">
                                          <input
                                            type="text"
                                            value={row.startTimeStr}
                                            onChange={(e) => handleUpdateBatchRow(row.id, 'startTimeStr', e.target.value)}
                                            placeholder="YYYY-MM-DD HH:mm:ss"
                                            className={cn(
                                              "w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono focus:ring-1 focus:ring-emerald-500 outline-none transition-all",
                                              isDurationInvalid ? "border-rose-300 text-rose-700 bg-rose-50/20" : "border-zinc-200"
                                            )}
                                          />
                                        </td>
                                        <td className="py-2 px-3">
                                          <input
                                            type="text"
                                            value={row.endTimeStr}
                                            onChange={(e) => handleUpdateBatchRow(row.id, 'endTimeStr', e.target.value)}
                                            placeholder="YYYY-MM-DD HH:mm:ss"
                                            className={cn(
                                              "w-full px-2.5 py-1.5 bg-white border rounded-lg text-xs font-mono focus:ring-1 focus:ring-emerald-500 outline-none transition-all",
                                              isDurationInvalid ? "border-rose-300 text-rose-700 bg-rose-50/20" : "border-zinc-200"
                                            )}
                                          />
                                        </td>
                                        <td className="py-2 px-3 text-center">
                                          <span className={cn(
                                            "inline-block px-2 py-0.5 rounded-full text-[10px] font-bold font-mono",
                                            isDurationInvalid 
                                              ? "bg-rose-100 text-rose-700" 
                                              : "bg-zinc-100 text-zinc-700"
                                          )}>
                                            {durationStr}
                                          </span>
                                        </td>
                                        <td className="py-2 px-3 text-right">
                                          <div className="flex items-center justify-end gap-1">
                                            <button
                                              onClick={() => handleSetRowToGlobal(row.id)}
                                              className="p-1 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded transition-colors"
                                              title="Reset row to global date range"
                                            >
                                              <Clock size={13} />
                                            </button>
                                            <button
                                              onClick={() => handleDuplicateBatchRow(row)}
                                              className="p-1 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded transition-colors"
                                              title="Duplicate this row"
                                            >
                                              <Copy size={13} />
                                            </button>
                                            <button
                                              onClick={() => handleRemoveBatchRow(row.id)}
                                              className="p-1 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                                              title="Delete this row"
                                            >
                                              <Trash2 size={13} />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Bottom Row Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleAddBatchRow(1)}
                                className="px-3 py-1.5 bg-zinc-900 text-white hover:bg-black rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                              >
                                <Plus size={14} />
                                Add Row
                              </button>
                              <button
                                onClick={() => handleAddBatchRow(5)}
                                className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                              >
                                <Plus size={14} />
                                +5 Rows
                              </button>
                              <button
                                onClick={() => setIsPasteModalOpen(true)}
                                className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
                              >
                                <ClipboardList size={14} />
                                Paste More
                              </button>
                            </div>
                            <div className="text-[11px] text-zinc-500 font-medium">
                              Ready: <span className="font-bold text-zinc-900">{csvBatch.filter(b => b.deviceName.trim() || b.userId.trim()).length}</span> of {csvBatch.length} devices configured
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Batch Progress Bar during Execution */}
                {batchFetchProgress && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl animate-in fade-in duration-200 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                      <div className="flex items-center gap-2">
                        <RefreshCw size={14} className="animate-spin text-emerald-600" />
                        <span>Querying Device {batchFetchProgress.current} of {batchFetchProgress.total}</span>
                      </div>
                      <span className="font-mono">{batchFetchProgress.device}</span>
                    </div>
                    <div className="w-full bg-emerald-200/60 rounded-full h-2 overflow-hidden">
                      <div 
                        className="bg-emerald-600 h-2 rounded-full transition-all duration-300 ease-out"
                        style={{ width: `${Math.round((batchFetchProgress.current / batchFetchProgress.total) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                <button 
                  onClick={() => handleFetchData()}
                  disabled={isLoading || (sourceTab === 'device' && deviceInput.trim() === '') || (sourceTab === 'user' && userInput.trim() === '') || (sourceTab === 'csv' && csvBatch.filter(b => b.deviceName.trim() || b.userId.trim()).length === 0)}
                  className={cn(
                    "w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-xl mt-4",
                    isLoading 
                      ? "bg-zinc-100 text-zinc-400 cursor-not-allowed" 
                      : "bg-zinc-900 text-white hover:bg-black shadow-zinc-900/20"
                  )}
                >
                  {isLoading ? (
                    <RefreshCw className="animate-spin" size={20} />
                  ) : (
                    <>
                      <Activity size={20} />
                      Analyze & Identify Issues
                      {sourceTab === 'csv' && csvBatch.length > 0 && (
                        <span className="text-xs bg-zinc-800 px-2 py-0.5 rounded-full text-zinc-300 font-normal">
                          ({csvBatch.filter(b => b.deviceName.trim() || b.userId.trim()).length} individual runs)
                        </span>
                      )}
                    </>
                  )}
                </button>
              </div>
            </Card>

            {/* Quick Paste Modal Dialog */}
            {isPasteModalOpen && (
              <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-zinc-100 animate-in fade-in zoom-in-95 duration-200">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="text-zinc-800" size={20} />
                      <h3 className="font-bold text-lg text-zinc-900">Paste Table / CSV Data</h3>
                    </div>
                    <button 
                      onClick={() => setIsPasteModalOpen(false)}
                      className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-lg transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <p className="text-xs text-zinc-500">
                    Paste raw lines copied from Excel, Google Sheets, or CSV files. Delimiters can be tabs, commas, or semicolons.
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] text-zinc-400 font-mono">
                      <span>Format: DeviceName, StartTime, EndTime, [UserId]</span>
                      <span>UTC timestamps</span>
                    </div>
                    <textarea
                      value={pasteInputText}
                      onChange={(e) => setPasteInputText(e.target.value)}
                      placeholder={`DOZ-10078\t2026-08-19 00:00:00\t2026-08-20 00:00:00\nDOZ-10110\t2026-08-18 12:00:00\t2026-08-19 12:00:00`}
                      className="w-full h-44 px-3 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono focus:ring-2 focus:ring-emerald-500 outline-none transition-all resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      onClick={() => {
                        setPasteInputText(`DOZ-10078\t2026-08-19 00:00:00\t2026-08-20 00:00:00\nDOZ-10110\t2026-08-18 12:00:00\t2026-08-19 12:00:00\nDOZ-10188\t2026-08-17 00:00:00\t2026-08-20 00:00:00`);
                      }}
                      className="text-xs text-zinc-500 hover:text-zinc-900 font-medium hover:underline"
                    >
                      Fill Example Text
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setIsPasteModalOpen(false)}
                        className="px-3.5 py-2 text-zinc-600 hover:bg-zinc-100 rounded-xl text-xs font-semibold transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handlePasteData(pasteInputText, 'append')}
                        disabled={!pasteInputText.trim()}
                        className="px-4 py-2 bg-zinc-900 hover:bg-black disabled:bg-zinc-200 disabled:text-zinc-400 text-white rounded-xl text-xs font-semibold transition-colors shadow-xs"
                      >
                        Append to Table
                      </button>
                      <button
                        onClick={() => handlePasteData(pasteInputText, 'replace')}
                        disabled={!pasteInputText.trim()}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-200 disabled:text-zinc-400 text-white rounded-xl text-xs font-semibold transition-colors shadow-xs"
                      >
                        Replace Table
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Total Devices" value={stats.totalDevices} icon={<Database size={20} />} />
              <StatCard 
                label="Active" 
                value={stats.activeDevices} 
                icon={<Check size={20} />} 
                variant="success" 
                tooltip="Devices that have recorded at least one vital (HR/BR) in the analysis window."
              />
              <StatCard 
                label="Unpaired" 
                value={stats.unpairedDevices} 
                icon={<Unlink size={20} />} 
                variant="red" 
                tooltip="Devices that are not currently paired to any user."
              />
              <StatCard 
                label="Inactive" 
                value={stats.inactiveDevices} 
                icon={<X size={20} />} 
                variant="zinc" 
                tooltip="Devices that are connected (paired) but have not recorded any vitals in the analysis window."
              />
            </div>

            <div className="grid lg:grid-cols-3 gap-8">
              {/* Table Section */}
              <div className="lg:col-span-2 space-y-4">
                {data.some(d => d.isLoadingLogs || d.isLoadingMeta) && (
                  <div className="p-3 bg-emerald-50/90 border border-emerald-200/80 rounded-xl flex items-center justify-between text-xs text-emerald-950 shadow-sm transition-all">
                    <div className="flex items-center gap-2 font-semibold">
                      <Loader2 size={15} className="animate-spin text-emerald-600 shrink-0" />
                      <span>Parallel Pipeline Running: Streaming logs & production metadata...</span>
                    </div>
                    <span className="text-[11px] text-emerald-800 font-mono font-medium bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
                      {data.filter(d => !d.isLoadingLogs && !d.isLoadingMeta).length} / {data.length} Ready
                    </span>
                  </div>
                )}
                <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
                  <div className="flex flex-col">
                    <h3 className="text-lg font-bold">Device Inventory</h3>
                    <p className="text-[10px] text-zinc-400 flex items-center gap-1">
                      <Clock size={10} />
                      All times are displayed in UTC.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
                    <div className="flex bg-zinc-100 p-0.5 rounded-lg border border-zinc-200">
                      {(['All', 'Active', 'Inactive', 'Unpaired'] as const).map((mode) => (
                        <button
                          key={mode}
                          onClick={() => setActiveFilter(mode)}
                          className={cn(
                            "px-2 py-1 rounded text-[10px] font-bold transition-all",
                            activeFilter === mode 
                              ? "bg-white text-emerald-600 shadow-sm" 
                              : "text-zinc-500 hover:text-zinc-700"
                          )}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                    <select 
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="px-3 py-1 bg-white border border-zinc-200 rounded-lg text-xs font-medium focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                    >
                      <option value="All">All Issues</option>
                      <option value="Low Confidence">Low Confidence</option>
                      <option value="Low FSR (Not Occupied)">Low FSR (Not Occupied)</option>
                      <option value="Sheet Disconnected">Sheet Disconnected</option>
                      <option value="WiFi Disconnected">WiFi Disconnected</option>
                      <option value="File Stuck">File Stuck</option>
                      <option value="No Compute Logs">No Compute Logs</option>
                      <option value="No Logs Found">No Logs Found</option>
                    </select>
                    <div className="relative flex-1 sm:w-48">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={14} />
                      <input 
                         type="text" 
                         placeholder="Search..."
                         value={localSearchTerm}
                         onChange={(e) => setLocalSearchTerm(e.target.value)}
                         className="w-full pl-9 pr-3 py-1 bg-white border border-zinc-200 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 outline-none transition-all"
                       />
                     </div>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowExportMenuBottom(prev => !prev)}
                        className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white rounded-lg text-xs font-bold shadow-xs transition-all whitespace-nowrap cursor-pointer"
                        title="Export options for all analyzed devices"
                      >
                        <FileSpreadsheet size={13} />
                        <span>Export All ({filteredData.length > 0 ? filteredData.length : data.length})</span>
                        <ChevronDown size={11} className="text-emerald-100 shrink-0" />
                      </button>

                      {showExportMenuBottom && (
                        <div className="absolute right-0 mt-1.5 w-56 bg-white border border-zinc-200 rounded-xl shadow-xl z-50 p-1 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setShowExportMenuBottom(false);
                              handleExportAll('excel');
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                          >
                            <FileSpreadsheet size={14} className="text-emerald-600 shrink-0" />
                            <div>
                              <div className="font-bold text-zinc-900">Excel Workbook (.xlsx)</div>
                              <div className="text-[10px] text-zinc-400">Complete multi-tab dataset</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowExportMenuBottom(false);
                              handleExportAll('csv');
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                          >
                            <FileText size={14} className="text-emerald-600 shrink-0" />
                            <div>
                              <div className="font-bold text-zinc-900">CSV Document (.csv)</div>
                              <div className="text-[10px] text-zinc-400">Device inventory & health metrics</div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowExportMenuBottom(false);
                              handleExportAll('json');
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-emerald-50 text-zinc-800 rounded-lg flex items-center gap-2.5 font-medium transition-colors cursor-pointer"
                          >
                            <FileCode size={14} className="text-emerald-600 shrink-0" />
                            <div>
                              <div className="font-bold text-zinc-900">JSON Document (.json)</div>
                              <div className="text-[10px] text-zinc-400">Device inventory & metrics JSON</div>
                            </div>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Highly-crafted, interactive color legend for the timeline view */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 p-3 bg-white border border-zinc-200 rounded-xl text-[9px] text-zinc-500 font-medium shadow-sm">
                  <span className="text-[10px] font-bold text-zinc-700 mr-1.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Timeline Legend:
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Critical alerts (ALERT_GEN or ALERT tag)">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#f43f5e]" /> Alert
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Physical disconnected state (SHEET_DISCONNECTED)">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444]" /> Disconnect
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Weak signal (RSSI) or dropouts">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" /> WiFi Issue
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="RSSI between threshold values">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#fbbf24]" /> Weak WiFi
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Low FSR below custom threshold (Not Occupied)">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#eab308]" /> Low FSR
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Low Heart Rate or Breath Rate confidence coefficients">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#a855f7]" /> Low Conf
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="File stuck in upload buffers or backlog">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#6366f1]" /> File Stuck
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Sensor physical logging states (SD CARD, RTC)">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#d946ef]" /> Sensor/POD
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Processing pipeline states (Precompute, Computeworker, Postcompute)">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" /> Compute
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="File upload queues and task flow">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]" /> Upload
                  </span>
                  <span className="flex items-center gap-1 bg-zinc-50 hover:bg-zinc-100 px-2 py-0.5 rounded border border-zinc-100 transition-colors" title="Storage or memory logging status">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#ec4899]" /> Storage
                  </span>
                </div>

                <Card className="h-[600px] flex flex-col">
                  <TableVirtuoso
                    data={filteredData}
                    fixedHeaderContent={() => (
                      <tr className="bg-zinc-50 text-zinc-500 text-xs uppercase tracking-wider font-semibold text-left border-b border-zinc-200">
                        <th className="px-6 py-4 bg-zinc-50">Device / Organization</th>
                        <th className="px-6 py-4 bg-zinc-50">Analysis Window</th>
                        {/* <th className="px-6 py-4 bg-zinc-50">Status</th> */}
                        <th className="px-6 py-4 bg-zinc-50">Timeline Preview</th>
                        <th className="px-6 py-4 bg-zinc-50">FSR Preview</th>
                        <th className="px-6 py-4 bg-zinc-50">Issues</th>
                        <th className="px-6 py-4 bg-zinc-50"></th>
                      </tr>
                    )}
                    itemContent={(index, device) => (
                      <>
                        <td className="px-6 py-4 border-b border-zinc-100">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="font-medium">{device.devicename}</div>
                            {(() => {
                              const cat = getDeviceCategory(device.devicename, device.model);
                              return (
                                <span className={cn(
                                  "px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider",
                                  cat === 'VS' ? "bg-purple-50 text-purple-700 border border-purple-200" :
                                  cat === 'SE' ? "bg-teal-50 text-teal-700 border border-teal-200" :
                                  "bg-zinc-100 text-zinc-650 border border-zinc-200"
                                )}>
                                  {cat}
                                </span>
                              );
                            })()}
                            <div className="relative flex h-2 w-2">
                              {device.operationalStatus === 'Active' && (
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              )}
                              <span className={cn(
                                "relative inline-flex rounded-full h-2 w-2",
                                device.operationalStatus === 'Active' ? "bg-emerald-500" : 
                                device.operationalStatus === 'Unpaired' ? "bg-rose-500" : "bg-zinc-300"
                              )} title={device.operationalStatus}></span>
                            </div>
                          </div>
                          {device.ward && device.bed && (
                            <div className="text-[10px] font-bold text-emerald-600">
                              {device.ward} | Bed {device.bed}
                            </div>
                          )}
                          <div className="text-[10px] text-zinc-500 truncate max-w-[150px]" title={device.orgName}>
                            {device.orgName}
                          </div>
                          {device.model && (
                            <div className="text-[10px] text-indigo-600 font-medium font-mono">
                              Model: {device.model}
                            </div>
                          )}
                          {device.fwVersion && (
                            <div className="text-[10px] text-purple-600 font-medium font-mono flex items-center gap-1" title="Firmware Version">
                              FW: {device.fwVersion}
                            </div>
                          )}
                          <div className="text-[10px] text-zinc-400">
                            Last Upload: {device.lastUploadTime ? formatInTimeZone(device.lastUploadTime * 1000, 'UTC', 'MMM d, HH:mm') : 'N/A'}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            Last Seen: {device.lastSeenLog ? formatInTimeZone(device.lastSeenLog * 1000, 'UTC', 'MMM d, HH:mm') : 'N/A'}
                          </div>
                          {device.allUserIds && device.allUserIds.split(' | ').length > 1 && (
                            <div className="mt-1">
                              <Badge variant="purple">User ID Change</Badge>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-4 border-b border-zinc-100">
                          <div className="text-[10px] font-bold text-zinc-600">
                            {device.analysisStart ? formatInTimeZone(device.analysisStart * 1000, 'UTC', 'MMM d, HH:mm') : 'N/A'}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            to {device.analysisEnd ? formatInTimeZone(device.analysisEnd * 1000, 'UTC', 'MMM d, HH:mm') : 'N/A'}
                          </div>
                        </td>
                        {/* <td className="px-6 py-4 border-b border-zinc-100">
                          <Badge variant={getStatusVariant(device.status)}>{device.status}</Badge>
                        </td> */}
                        <td className="px-6 py-4 border-b border-zinc-100">
                          <div className="w-40 h-8 bg-zinc-50 rounded border border-zinc-100 relative overflow-hidden">
                            {device.isLoadingLogs || device.isLoadingMeta ? (
                              <div className="w-full h-full bg-zinc-100 animate-pulse relative overflow-hidden">
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-emerald-200/30 to-transparent animate-shimmer" />
                              </div>
                            ) : device.events.length > 0 ? (
                              (() => {
                                const min = device.analysisStart || (device.events.length > 0 ? device.events[0].timestamp : 0);
                                const max = device.analysisEnd || (device.events.length > 0 ? device.events[device.events.length - 1].timestamp : 0);
                                const range = max - min || 1;
                                const filteredEvents = device.events.length > 25 ? eventPreservingDownsample(device.events, 25) : device.events;
                                return filteredEvents.map((e, i) => (
                                  <div 
                                    key={i} 
                                    className="absolute w-1 h-4 top-1/2 -translate-y-1/2 rounded-full opacity-60 hover:opacity-100 transition-opacity" 
                                    style={{ 
                                      left: `${Math.max(0, Math.min(95, ((e.timestamp - min) / range) * 100))}%`,
                                      backgroundColor: getEventColor(e) 
                                    }}
                                    title={`${formatInTimeZone(e.timestamp * 1000, 'UTC', 'MMM d, HH:mm')}: ${e.text}`}
                                  />
                                ));
                              })()
                            ) : (
                              <div className="flex items-center justify-center h-full">
                                <span className="text-[10px] text-zinc-400">No events</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-b border-zinc-100">
                          <div className="w-40 h-8 bg-zinc-50 rounded border border-zinc-100 relative overflow-hidden flex items-center justify-center">
                            {(() => {
                              const cat = getDeviceCategory(device.devicename, device.model);
                              const effectiveProps: FsrProperties = device.fsrProperties || {
                                baseline: deviceThresholds[cat]?.fsrBaseline ?? 1024,
                                threshold: deviceThresholds[cat]?.fsrThreshold ?? 874,
                                occBaseline: 400,
                                occDelta: 200,
                                occMax: 1024,
                                cutoff: (deviceThresholds[cat]?.fsrBaseline ?? 1024) - (deviceThresholds[cat]?.fsrThreshold ?? 874)
                              };
                              return (
                                <Sparkline 
                                  data={device.fsrData} 
                                  properties={effectiveProps} 
                                  isLoading={device.isLoadingLogs || device.isLoadingMeta || device.fsrData === undefined} 
                                />
                              );
                            })()}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-b border-zinc-100">
                          <div className="flex flex-col gap-1">
                            {device.issues.length > 0 ? (
                              device.issues.map((issue, idx) => (
                                <span key={idx} className="text-rose-500 text-[10px] font-medium flex items-center gap-1 whitespace-nowrap">
                                  <AlertTriangle size={10} />
                                  {issue}
                                </span>
                              ))
                            ) : (
                              <span className="text-zinc-400 text-[10px]">No issues</span>
                            )}
                            {(device.weak_wifi_count || 0) > 0 && (
                              <div className="mt-1">
                                <Badge variant="orange">Weak WiFi ({device.weak_wifi_count})</Badge>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 border-b border-zinc-100 text-right">
                          <ChevronRight size={18} className="text-zinc-300 group-hover:text-emerald-500 transition-colors" />
                        </td>
                      </>
                    )}
                    components={{
                      Table: (props) => <table {...props} className="w-full text-left border-collapse" />,
                      TableRow: (props) => {
                        const device = props.item;
                        return (
                          <tr 
                            {...props}
                            onClick={() => handleDeviceSelect(device)}
                            className={cn(
                              "group cursor-pointer hover:bg-zinc-50 transition-colors",
                              selectedDevice === device && "bg-emerald-50"
                            )}
                          />
                        );
                      }
                    }}
                  />
                </Card>
              </div>

              {/* Insights Panel */}
              <div className="space-y-6">
                <h3 className="text-lg font-bold">Issue Insights</h3>
                
                {/* Distribution Pie Chart */}
                <Card className="p-6">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-4">Issue Distribution</h4>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        {(() => {
                          const chartData = [
                            { name: 'Low Confidence', value: data.filter(d => d.status === 'Low Confidence').length, color: ISSUE_COLORS['Low Confidence'] },
                            { name: 'Low FSR (Not Occupied)', value: data.filter(d => d.status === 'Low FSR (Not Occupied)').length, color: ISSUE_COLORS['Low FSR (Not Occupied)'] },
                            { name: 'Sheet Disconnected', value: data.filter(d => d.status === 'Sheet Disconnected').length, color: ISSUE_COLORS['Sheet Disconnected'] },
                            { name: 'WiFi Issues', value: data.filter(d => d.status === 'WiFi Disconnected' || d.status === 'Weak WiFi').length, color: ISSUE_COLORS['WiFi Disconnected'] },
                            { name: 'File Stuck', value: data.filter(d => d.status === 'File Stuck').length, color: ISSUE_COLORS['File Stuck'] },
                            { name: 'No Compute Logs', value: data.filter(d => d.status === 'No Compute Logs').length, color: ISSUE_COLORS['No Compute Logs'] },
                          ].filter(d => d.value > 0);

                          return (
                            <Pie
                              data={chartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={50}
                              outerRadius={70}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                          );
                        })()}
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                {/* Activity Pie Chart */}
                <Card className="p-6">
                  <h4 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-4">Activity Overview</h4>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        {(() => {
                          const chartData = [
                            { name: 'Active', value: stats.activeDevices, color: '#10b981' },
                            { name: 'Inactive', value: stats.inactiveDevices, color: '#d4d4d8' },
                            { name: 'Unpaired', value: stats.unpairedDevices, color: '#ef4444' },
                          ].filter(d => d.value > 0);

                          return (
                            <Pie
                              data={chartData}
                              cx="50%"
                              cy="50%"
                              innerRadius={50}
                              outerRadius={70}
                              paddingAngle={5}
                              dataKey="value"
                            >
                              {chartData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                          );
                        })()}
                        <Tooltip 
                          contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                        />
                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              </div>
            </div>
            {/* Methodology Section */}
            <section className="pt-12 border-t border-zinc-200">
              <div className="max-w-4xl space-y-12">
                <div>
                  <h3 className="text-xl font-bold mb-4 flex items-center gap-2">
                    <HelpCircle className="text-emerald-500" />
                    Technical Methodology Summary
                  </h3>
                  <div className="p-6 bg-emerald-50/50 rounded-2xl border border-emerald-100 text-emerald-900 leading-relaxed">
                    This dashboard provides a unified view of device health by correlating raw system logs from OpenObserve with actual vital records from the Vital API. It identifies root causes of data gaps—ranging from physical disconnects (Sheet Disconnected) to algorithmic low confidence—by analyzing thousands of log entries per device within a custom timeframe. The Device Telemetry pipeline automatically traces a device's recorder ID to the currently paired user to verify if vitals were successfully processed at the server level, even when local compute logs appear problematic.
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-12 text-sm text-zinc-600">
                  <div className="space-y-6">
                    <div>
                      <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-2">
                        <Database size={16} className="text-zinc-400" />
                        Log Ingestion & Analysis
                      </h4>
                      <p>The system queries the <span className="font-mono bg-zinc-100 px-1 rounded">SIGMA_DOZEE_LOGS</span> index in OpenObserve. It filters for specific app names (<span className="font-mono text-xs">computeworker, pod, postcompute</span>) and tags (<span className="font-mono text-xs">alert</span>) to reconstruct a device's operational history.</p>
                      <ul className="mt-3 space-y-2">
                        <li className="flex gap-2">
                          <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5" />
                          <span><span className="font-bold text-zinc-800">Timeline Consolidation:</span> Identical alerts within {config.duplicateMergeWindow}s are merged to reduce noise while preserving the frequency count.</span>
                        </li>
                        <li className="flex gap-2">
                          <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5" />
                          <span><span className="font-bold text-zinc-800">SQL-on-Logs:</span> Uses complex CASE statements to aggregate disconnects, WiFi RSSI drops, and upload errors directly at the query layer for performance.</span>
                        </li>
                      </ul>
                    </div>
                    
                    <div>
                      <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-2">
                        <Activity size={16} className="text-zinc-400" />
                        Vital Availability (Server-Side)
                      </h4>
                      <p>Unlike previous versions that relied solely on local <code>postcompute</code> logs, this system performs a high-fidelity Device Telemetry sync:</p>
                      <ol className="mt-2 space-y-2 list-decimal list-inside ml-1">
                        <li>Resolves <span className="font-bold">Device Name</span> → <span className="font-bold">RecorderId</span> (Internal API).</li>
                        <li>Retrieves most recent <span className="font-bold">Pairing Event</span> for that Recorder during the analysis window.</li>
                        <li>Fetches actual <span className="font-bold">HR/BR/SpO2</span> records for that <span className="font-bold">UserId</span> via the Vital API.</li>
                        <li>The <span className="font-bold uppercase text-[10px]">Active</span> status is only granted if valid vitals exist in the server records.</li>
                      </ol>
                    </div>
                  </div>

                  <div className="space-y-6">
                    <div>
                      <h4 className="font-bold text-zinc-900 mb-2 flex items-center gap-2">
                        <AlertTriangle size={16} className="text-zinc-400" />
                        Hierarchical Status Logic
                      </h4>
                      <p>Primary status is determined by evaluating issues in order of operational impact:</p>
                      <div className="mt-4 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-8 rounded-full bg-red-500" />
                          <div>
                            <div className="text-[10px] font-bold uppercase text-zinc-400">P0: Connection</div>
                            <div className="text-zinc-800 font-medium">Sheet Disconnected / WiFi Disconnected</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-8 rounded-full bg-indigo-500" />
                          <div>
                            <div className="text-[10px] font-bold uppercase text-zinc-400">P1: Pipeline</div>
                            <div className="text-zinc-800 font-medium">File Stuck / No Compute Logs</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-1.5 h-8 rounded-full bg-purple-500" />
                          <div>
                            <div className="text-[10px] font-bold uppercase text-zinc-400">P2: Algorithmic</div>
                            <div className="text-zinc-800 font-medium">Low FSR / Low Confidence</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-zinc-900 rounded-2xl text-zinc-400 text-xs font-mono">
                      <div className="text-emerald-400 mb-2">// Optimized CSV Engine</div>
                      <div>Processing batch of 25 devices...</div>
                      <div>Grouping by analysis window...</div>
                      <div>Parallel workers initialized (Limit: 5)...</div>
                      <div className="mt-1 text-zinc-500">Querying OpenObserve... OK</div>
                      <div className="text-zinc-500">Cross-referencing Vital API... OK</div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Device Detail Overlay */}
      <AnimatePresence>
        {selectedDevice && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setSelectedDevice(null)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-full max-w-[1440px] max-h-[95vh] bg-white rounded-[32px] shadow-2xl overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-6">
                <div className="flex justify-end sticky top-0 bg-white/90 backdrop-blur-md z-10 -mt-5 -ml-5 -mr-5 sm:-mt-6 sm:-ml-6 sm:-mr-6 pt-4 pb-2 px-5 sm:pt-5 sm:pb-3 sm:px-6 border-b border-zinc-100 mb-6">
                  <button 
                    onClick={() => setSelectedDevice(null)}
                    className="p-1.5 hover:bg-zinc-100 rounded-full transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div>
                  <DeviceDetail 
                    device={selectedDevice} 
                    allDevices={data}
                    analysisStart={Math.floor(new Date(startDateTime + 'Z').getTime() / 1000)}
                    analysisEnd={Math.floor(new Date(endDateTime + 'Z').getTime() / 1000)}
                    onUpdateDevice={(updatedDevice) => {
                      setSelectedDevice(updatedDevice);
                      setData(prev => prev.map(d => d.devicename === updatedDevice.devicename ? updatedDevice : d));
                    }}
                  />
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Config Modal */}
      <AnimatePresence>
        {isConfigOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white rounded-3xl p-8 max-w-xl w-full shadow-2xl border border-zinc-200 overflow-y-auto max-h-[90vh]"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Settings size={22} className="text-zinc-600 animate-spin-slow" />
                  System Settings & Sync
                </h2>
                <button onClick={() => setIsConfigOpen(false)} className="p-2 hover:bg-zinc-100 rounded-full cursor-pointer transition-all">
                  <X size={20} />
                </button>
              </div>

              {/* Settings Tab Headers */}
              <div className="flex border-b border-zinc-100 mb-6 gap-6">
                <button
                  onClick={() => {
                    setSettingsTab('thresholds');
                    setSyncStatusMsg(null);
                  }}
                  className={`pb-3 text-xs font-black uppercase tracking-widest transition-all cursor-pointer border-b-2 bg-transparent outline-none ${
                    settingsTab === 'thresholds'
                      ? 'border-zinc-800 text-zinc-950 font-black'
                      : 'border-transparent text-zinc-400 font-bold hover:text-zinc-650'
                  }`}
                >
                  Analysis Parameters
                </button>
                <button
                  onClick={() => {
                    setSettingsTab('deviceThresholds');
                    setSyncStatusMsg(null);
                  }}
                  className={`pb-3 text-xs font-black uppercase tracking-widest transition-all cursor-pointer border-b-2 bg-transparent outline-none ${
                    settingsTab === 'deviceThresholds'
                      ? 'border-zinc-800 text-zinc-950 font-black'
                      : 'border-transparent text-zinc-400 font-bold hover:text-zinc-650'
                  }`}
                >
                  Device Types
                </button>
                <button
                  onClick={() => {
                    setSettingsTab('grounding');
                    setSyncStatusMsg(null);
                  }}
                  className={`pb-3 text-xs font-black uppercase tracking-widest transition-all cursor-pointer border-b-2 bg-transparent outline-none ${
                    settingsTab === 'grounding'
                      ? 'border-zinc-800 text-zinc-950 font-black'
                      : 'border-transparent text-zinc-400 font-bold hover:text-zinc-650'
                  }`}
                >
                  AI Grounding Sources
                </button>
              </div>

              {/* Tab 1: Analysis Parameters */}
              {settingsTab === 'thresholds' && (
                <div className="space-y-6">
                  <ConfigField 
                    label="Deduplication Window" 
                    description="Merge identical events within this timeframe."
                    value={config.duplicateMergeWindow}
                    unit="seconds"
                    onChange={(v) => setConfig({ ...config, duplicateMergeWindow: v })}
                  />
                  <ConfigField 
                    label="Offline Threshold" 
                    description="Mark device as offline if no logs for this long."
                    value={config.offlineThreshold}
                    unit="minutes"
                    onChange={(v) => setConfig({ ...config, offlineThreshold: v })}
                  />
                  <ConfigField 
                    label="Alert Frequency" 
                    description="Flag device if alerts exceed this count."
                    value={config.alertFrequencyThreshold}
                    unit="alerts"
                    onChange={(v) => setConfig({ ...config, alertFrequencyThreshold: v })}
                  />
                </div>
              )}

              {/* Tab 2: Device-Type Parameters */}
              {settingsTab === 'deviceThresholds' && (
                <div className="space-y-6">
                  <div className="bg-zinc-50 border border-zinc-150 p-1 rounded-xl flex">
                    {(['VS', 'SE', 'Others'] as DeviceCategory[]).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setSelectedCat(cat)}
                        type="button"
                        className={`flex-1 py-1.5 text-xs font-black rounded-lg cursor-pointer transition-all ${
                          selectedCat === cat
                            ? 'bg-white shadow text-zinc-950'
                            : 'text-zinc-400 hover:text-zinc-600'
                        }`}
                      >
                        {cat === 'Others' ? 'Others' : `${cat} Series`}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-5 bg-zinc-50/10 p-5 rounded-2xl border border-zinc-150 text-left">
                    <div className="border-b border-zinc-100 pb-3 flex justify-between items-center">
                      <div>
                        <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest block">Active Configuration Group</span>
                        <h3 className="text-xs font-black text-zinc-800 uppercase tracking-wider">
                          {selectedCat === 'VS' ? 'VS Devices (High Sensitivity)' : selectedCat === 'SE' ? 'SE Devices (Standard)' : 'Others & NX (General/Other Models)'}
                        </h3>
                      </div>
                      <span className="bg-emerald-50 text-emerald-700 font-mono text-[9px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                        Active
                      </span>
                    </div>

                    <div className="space-y-4">
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-zinc-700">WiFi Disconnect Limit</span>
                          <span className="font-mono text-zinc-650">{deviceThresholds[selectedCat].wifiDisconnectCount} consecutive drops</span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="20"
                          value={deviceThresholds[selectedCat].wifiDisconnectCount}
                          onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'wifiDisconnectCount', parseInt(e.target.value))}
                          className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                        />
                        <p className="text-[10px] text-zinc-400 leading-normal">Triggers 'WiFi Disconnected' status when consecutive drop logs exceed this limit.</p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-zinc-700">Weak WiFi Signal Events limit</span>
                          <span className="font-mono text-zinc-650">{deviceThresholds[selectedCat].weakWifiCount} logs</span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="150"
                          value={deviceThresholds[selectedCat].weakWifiCount}
                          onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'weakWifiCount', parseInt(e.target.value))}
                          className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                        />
                        <p className="text-[10px] text-zinc-400 leading-normal">Triggers 'Weak WiFi' status when low signal strength events cross this threshold.</p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-zinc-700">File Stuck limit</span>
                          <span className="font-mono text-zinc-650">{deviceThresholds[selectedCat].fileStuckLimit} events</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="15"
                          value={deviceThresholds[selectedCat].fileStuckLimit}
                          onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'fileStuckLimit', parseInt(e.target.value))}
                          className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                        />
                        <p className="text-[10px] text-zinc-400 leading-normal">Triggers 'File Stuck' status when file backlog count is higher than this value. (0 to disable)</p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-zinc-700">Packet Stream Drop Limit</span>
                          <span className="font-mono text-zinc-650">{deviceThresholds[selectedCat].sampleDropLimit} dropouts</span>
                        </div>
                        <input
                          type="range"
                          min="1"
                          max="80"
                          value={deviceThresholds[selectedCat].sampleDropLimit}
                          onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'sampleDropLimit', parseInt(e.target.value))}
                          className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                        />
                        <p className="text-[10px] text-zinc-400 leading-normal">Flags low data stream quality warnings once packet drops exceed this.</p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-zinc-700">Offline / Heartbeat Timeout</span>
                          <span className="font-mono text-zinc-650">{deviceThresholds[selectedCat].offlineThreshold} minutes</span>
                        </div>
                        <input
                          type="range"
                          min="5"
                          max="150"
                          value={deviceThresholds[selectedCat].offlineThreshold}
                          onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'offlineThreshold', parseInt(e.target.value))}
                          className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                        />
                        <p className="text-[10px] text-zinc-400 leading-normal">Marks the device status as 'Offline' if no telemetry log timestamps are seen for this long.</p>
                      </div>

                      <div className="pt-3 border-t border-zinc-200/60">
                        <span className="text-[10px] font-black text-zinc-400 uppercase tracking-widest block mb-3">FSR Baseline & Threshold Calibration</span>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* FSR Baseline */}
                          <div className="space-y-1.5 bg-white p-3 rounded-xl border border-zinc-200">
                            <div className="flex justify-between items-center text-xs font-bold">
                              <span className="text-zinc-700">FSR Baseline</span>
                              <input 
                                type="number"
                                min="100"
                                max="2048"
                                value={deviceThresholds[selectedCat].fsrBaseline ?? 1024}
                                onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'fsrBaseline', Math.max(0, parseInt(e.target.value) || 0))}
                                className="w-20 px-2 py-0.5 text-right font-mono text-xs border border-zinc-200 rounded bg-zinc-50 text-zinc-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                              />
                            </div>
                            <input
                              type="range"
                              min="200"
                              max="1500"
                              value={deviceThresholds[selectedCat].fsrBaseline ?? 1024}
                              onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'fsrBaseline', parseInt(e.target.value))}
                              className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                            />
                            <p className="text-[9px] text-zinc-400 leading-tight">Unloaded piezo sensor raw ADC baseline (default: 1024)</p>
                          </div>

                          {/* FSR Threshold */}
                          <div className="space-y-1.5 bg-white p-3 rounded-xl border border-zinc-200">
                            <div className="flex justify-between items-center text-xs font-bold">
                              <span className="text-zinc-700">FSR Threshold</span>
                              <input 
                                type="number"
                                min="50"
                                max="1500"
                                value={deviceThresholds[selectedCat].fsrThreshold ?? 874}
                                onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'fsrThreshold', Math.max(0, parseInt(e.target.value) || 0))}
                                className="w-20 px-2 py-0.5 text-right font-mono text-xs border border-zinc-200 rounded bg-zinc-50 text-zinc-800 focus:ring-1 focus:ring-emerald-500 outline-none"
                              />
                            </div>
                            <input
                              type="range"
                              min="100"
                              max="1200"
                              value={deviceThresholds[selectedCat].fsrThreshold ?? 874}
                              onChange={(e) => updateDeviceCategoryThresholdField(selectedCat, 'fsrThreshold', parseInt(e.target.value))}
                              className="w-full h-1 bg-zinc-100 rounded-lg appearance-none cursor-pointer accent-zinc-800"
                            />
                            <p className="text-[9px] text-zinc-400 leading-tight">Offset delta from baseline. Cutoff = {((deviceThresholds[selectedCat].fsrBaseline ?? 1024) - (deviceThresholds[selectedCat].fsrThreshold ?? 874))}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 p-3 bg-zinc-50 border border-zinc-100 rounded-xl text-[10px] text-zinc-500 leading-relaxed">
                      💡 <strong>Live Calibration:</strong> Adjustments made above persist dynamically inside local storage cache, meaning subsequent queries on the active dashboard will instantly reflect these model boundaries.
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: AI Grounding Sources/RAG Sync */}
              {settingsTab === 'grounding' && (
                <div className="space-y-6 text-left">
                  <p className="text-xs text-zinc-550 leading-relaxed font-semibold">
                    Manage the document coordinates grounding the diagnostic Copilot. These references are securely synchronized to Firestore and fed directly into the model context.
                  </p>

                  {/* Sync status messages */}
                  {syncStatusMsg && (
                    <div className={`p-3.5 rounded-xl text-xs font-bold leading-normal border flex items-start gap-2 ${
                      syncStatusMsg.type === 'success' 
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-250' 
                        : 'bg-rose-50 text-rose-800 border-rose-250'
                    }`}>
                      <span className="shrink-0">{syncStatusMsg.type === 'success' ? '✅' : '⚠️'}</span>
                      <span>{syncStatusMsg.text}</span>
                    </div>
                  )}

                  {/* Document 1 & 2: Google Workspace */}
                  <div className="border border-zinc-200/80 rounded-2xl p-4.5 space-y-4 bg-zinc-50/20">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="bg-blue-500/10 text-blue-600 p-1 rounded-lg">
                        <BookOpen size={14} />
                      </div>
                      <span className="text-xs font-black uppercase text-zinc-800 tracking-wider">Google Workspace (Drive Sync)</span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-[9px] font-black text-zinc-400 uppercase tracking-widest mb-1">Google OAuth Access Token</label>
                        <input
                          type="password"
                          value={googleAccessToken}
                          onChange={(e) => setGoogleAccessToken(e.target.value)}
                          placeholder="Paste active google oauth token here..."
                          className="w-full text-xs font-medium border border-zinc-200 rounded-lg p-2 bg-white outline-none focus:border-zinc-400 placeholder:text-zinc-400 transition-colors"
                        />
                      </div>

                      {/* Doc 1 */}
                      <div className="border border-zinc-150 p-3 rounded-xl bg-white space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-bold text-zinc-700">
                          <span className="flex items-center gap-1">
                            <FileText size={12} className="text-blue-500" />
                            Support Manual (Device Physics & Mechanics)
                          </span>
                          <span className="bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded text-[9px] font-bold">Category: General</span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={gdocId1}
                            onChange={(e) => setGdocId1(e.target.value)}
                            className="bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-xs font-semibold focus:bg-white focus:outline-none w-full font-mono shrink"
                          />
                          <button
                            onClick={() => handleSyncGDoc(gdocId1, 1)}
                            disabled={isSyncingGDoc1}
                            className="bg-zinc-900 border-none text-white text-[10px] font-black uppercase px-3 py-2 rounded-lg hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          >
                            {isSyncingGDoc1 ? <Loader2 size={12} className="animate-spin" /> : 'Sync Doc'}
                          </button>
                        </div>
                      </div>

                      {/* Doc 2 */}
                      <div className="border border-zinc-150 p-3 rounded-xl bg-white space-y-2">
                        <div className="flex justify-between items-center text-[10px] font-bold text-zinc-700">
                          <span className="flex items-center gap-1">
                            <FileText size={12} className="text-blue-500" />
                            Support Runbook (Network Ops & Log Sync)
                          </span>
                          <span className="bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded text-[9px] font-bold">Category: General</span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={gdocId2}
                            onChange={(e) => setGdocId2(e.target.value)}
                            className="bg-zinc-50 border border-zinc-200 rounded-lg p-2 text-xs font-semibold focus:bg-white focus:outline-none w-full font-mono shrink"
                          />
                          <button
                            onClick={() => handleSyncGDoc(gdocId2, 2)}
                            disabled={isSyncingGDoc2}
                            className="bg-zinc-900 border-[0] text-white text-[10px] font-black uppercase px-3 py-2 rounded-lg hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0"
                          >
                            {isSyncingGDoc2 ? <Loader2 size={12} className="animate-spin" /> : 'Sync Doc'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Document 3: Confluence Space */}
                  <div className="border border-zinc-200/80 rounded-2xl p-4.5 bg-zinc-50/20 space-y-3.5">
                    <div className="flex items-center gap-2 mb-1">
                      <div className="bg-orange-500/10 text-orange-600 p-1 rounded-lg">
                        <Database size={14} />
                      </div>
                      <span className="text-xs font-black uppercase text-zinc-800 tracking-wider">Atlassian Confluence Wiki</span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[8px] font-black text-zinc-400 uppercase tracking-widest mb-1">Confluence Cloud Domain</label>
                        <input
                          type="text"
                          value={confluenceDomain}
                          onChange={(e) => setConfluenceDomain(e.target.value)}
                          className="w-full text-xs font-semibold border border-zinc-200 rounded-lg p-2 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] font-black text-zinc-400 uppercase tracking-widest mb-1">Confluence Page/Folder ID</label>
                        <input
                          type="text"
                          value={confluencePageId}
                          onChange={(e) => setConfluencePageId(e.target.value)}
                          className="w-full text-xs font-mono font-semibold border border-zinc-200 rounded-lg p-2 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[8px] font-black text-zinc-400 uppercase tracking-widest mb-1">Atlassian Email</label>
                        <input
                          type="email"
                          value={confluenceEmail}
                          onChange={(e) => setConfluenceEmail(e.target.value)}
                          placeholder="engineer@company.com"
                          className="w-full text-xs font-semibold border border-zinc-200 rounded-lg p-2 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[8px] font-black text-zinc-400 uppercase tracking-widest mb-1">Atlassian API Token</label>
                        <input
                          type="password"
                          value={confluenceApiToken}
                          onChange={(e) => setConfluenceApiToken(e.target.value)}
                          placeholder="API Token..."
                          className="w-full text-xs font-semibold border border-zinc-200 rounded-lg p-2 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="pt-2 flex gap-2">
                      <button
                        onClick={handleSyncConfluencePage}
                        disabled={isSyncingConfPage}
                        className="bg-zinc-900 border-none text-white text-[10px] font-black uppercase flex-1 py-2.5 rounded-xl hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {isSyncingConfPage ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
                        Sync Single Page
                      </button>
                      <button
                        onClick={handleSyncConfluenceFolder}
                        disabled={isSyncingConfFolder}
                        className="bg-zinc-900 border-none text-white text-[10px] font-black uppercase flex-1 py-2.5 rounded-xl hover:bg-zinc-800 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        {isSyncingConfFolder ? <Loader2 size={12} className="animate-spin" /> : <Folder size={12} />}
                        Sync Wiki Folder
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <button 
                onClick={() => {
                  setIsConfigOpen(false);
                }}
                className="w-full mt-6 bg-zinc-910 hover:bg-zinc-900 text-white py-3.5 rounded-2xl font-bold transition-all cursor-pointer border-none shadow-sm test-[13px]"
              >
                Close Settings
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Global Smart Issue RCA Modal */}
      <SmartIssueRCAModal
        isOpen={isSmartRcaModalOpen}
        onClose={() => setIsSmartRcaModalOpen(false)}
      />
    </div>
  );
}

function StatCard({ label, value, icon, variant = 'default', tooltip }: { label: string, value: number, icon: React.ReactNode, variant?: 'default' | 'success' | 'error' | 'warning' | 'info' | 'purple' | 'yellow' | 'orange' | 'sky' | 'red' | 'zinc' | 'indigo', tooltip?: string }) {
  const colors = {
    default: "text-zinc-500 bg-zinc-100",
    success: "text-emerald-500 bg-emerald-500/10",
    error: "text-rose-500 bg-rose-500/10",
    warning: "text-amber-500 bg-amber-500/10",
    info: "text-blue-500 bg-blue-500/10",
    purple: "text-purple-500 bg-purple-500/10",
    yellow: "text-yellow-500 bg-yellow-500/10",
    orange: "text-orange-500 bg-orange-500/10",
    sky: "text-sky-500 bg-sky-500/10",
    red: "text-red-500 bg-red-500/10",
    zinc: "text-zinc-500 bg-zinc-500/10",
    indigo: "text-indigo-500 bg-indigo-500/10",
  };

  return (
    <Card className="p-4 flex flex-col justify-between h-32 relative group/card hover:z-20 transition-all">
      <div className="flex justify-between items-start">
        <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", colors[variant])}>
          {icon}
        </div>
        {tooltip && <InfoIcon text={tooltip} />}
      </div>
      <div>
        <div className="text-2xl font-bold tracking-tight">{value}</div>
        <div className="text-xs font-medium text-zinc-500 uppercase tracking-wider">{label}</div>
      </div>
    </Card>
  );
}

function ConfigField({ label, description, value, unit, onChange }: { label: string, description: string, value: number, unit: string, onChange: (v: number) => void }) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-end">
        <div>
          <label className="text-sm font-bold">{label}</label>
          <p className="text-xs text-zinc-500">{description}</p>
        </div>
        <div className="text-xs font-mono font-bold text-emerald-500">{value} {unit}</div>
      </div>
      <input 
        type="range" 
        min="1" 
        max={unit === 'seconds' ? 300 : 120} 
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value))}
        className="w-full h-1.5 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-emerald-500"
      />
    </div>
  );
}
