import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  Activity, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  Building2, 
  RefreshCw, 
  Clock, 
  Play,
  TrendingUp,
  Cpu,
  BarChart2,
  Check,
  ExternalLink,
  ShieldAlert,
  Loader2,
  Sliders
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip,
  Legend
} from 'recharts';
import { FACILITY_LIST } from '../constants';

interface DARDashboardProps {
  onBack: () => void;
}

const OFFLINE_FALLBACK_DEVICES = [
  { deviceNumber: "DOZ-10401", facilityName: "Kindred Hospital Jersey City", progress: "ACTIVE", deviceName: "DOZ-10401" },
  { deviceNumber: "DOZ-11668", facilityName: "Kindred Hospital Jersey City", progress: "ACTIVE", deviceName: "DOZ-11668" },
  { deviceNumber: "DOZ-9074", facilityName: "Houston Methodist", progress: "ACTIVE", deviceName: "DOZ-9074" },
  { deviceNumber: "DOZ-2035", facilityName: "Houston Methodist", progress: "ACTIVE", deviceName: "DOZ-2035" },
  { deviceNumber: "DOZ-8841", facilityName: "Tampa General Hospital", progress: "ACTIVE", deviceName: "DOZ-8841" },
  { deviceNumber: "DOZ-4312", facilityName: "Tampa General Hospital", progress: "ACTIVE", deviceName: "DOZ-4312" },
  { deviceNumber: "DOZ-5110", facilityName: "Cleveland Clinic", progress: "ACTIVE", deviceName: "DOZ-5110" },
  { deviceNumber: "DOZ-7712", facilityName: "Cleveland Clinic", progress: "ACTIVE", deviceName: "DOZ-7712" },
];

const BUILTIN_ORGS = [
  { id: "all", name: "All Organizations" },
  ...FACILITY_LIST.map(f => ({ id: f.id, name: f.name }))
];

export default function DARDashboard({ onBack }: DARDashboardProps) {
  const [themeMode, setThemeMode] = useState<"dark" | "excelLight">("excelLight");
  const [devices, setDevices] = useState<any[]>(OFFLINE_FALLBACK_DEVICES);
  const [devicesStatus, setDevicesStatus] = useState<any[]>(
    OFFLINE_FALLBACK_DEVICES.map(d => ({
      devicename: d.deviceNumber,
      facilityName: d.facilityName,
      isPaired: false,
      pairedUser: "",
      status: 'pending',
      latestVital: null,
      isAnalyzed: false,
      recorderId: ""
    }))
  );
  const [isLoadingDevices, setIsLoadingDevices] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number } | null>(null);
  const [windowMinutes, setWindowMinutes] = useState<number>(60);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState<"fleet" | "orgs" | "history">("fleet");
  const [error, setError] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("all");
  
  // Background Scans & Alert History
  const [darHistory, setDarHistory] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isTriggeringScan, setIsTriggeringScan] = useState(false);
  const [triggerMessage, setTriggerMessage] = useState<string | null>(null);

  // Single device test status
  const [testingDevice, setTestingDevice] = useState<string | null>(null);

  // Filter devices based on chosen organization
  const activeDevicesForOrg = useMemo(() => {
    if (selectedOrgId === "all") return devicesStatus;
    const orgObj = BUILTIN_ORGS.find(o => o.id === selectedOrgId);
    if (!orgObj) return devicesStatus;
    return devicesStatus.filter(d => 
      String(d.facilityName || "").toLowerCase().includes(orgObj.name.toLowerCase()) ||
      orgObj.name.toLowerCase().includes(String(d.facilityName || "").toLowerCase())
    );
  }, [devicesStatus, selectedOrgId]);

  // Fetch saved background DAR history runs (manual refresh only)
  const fetchDarHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const response = await fetch('/api/dar-history');
      if (response.ok) {
        const data = await response.json();
        setDarHistory(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error("Failed to load DAR history:", err);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Trigger manual background scan
  const handleTriggerBackgroundScan = async () => {
    setIsTriggeringScan(true);
    setTriggerMessage(null);
    try {
      const response = await fetch('/api/trigger-dar-cron', {
        method: 'POST'
      });
      if (response.ok) {
        setTriggerMessage("Background DAR job initiated successfully. Click 'Refresh Logs' below once execution finishes.");
      } else {
        setTriggerMessage("Failed to initiate background DAR job.");
      }
    } catch (err: any) {
      setTriggerMessage(`Error: ${err.message}`);
    } finally {
      setIsTriggeringScan(false);
    }
  };

  // Run global fleet scan - triggered ONLY when user explicitly clicks "Scan Live Fleet"
  const handleFleetScan = async () => {
    if (isScanning) return;
    setIsScanning(true);
    setError(null);

    let currentDevices = devices;
    let currentDevicesStatus = devicesStatus;

    // Fetch fresh org devices list when user triggers scan
    try {
      setIsLoadingDevices(true);
      const orgsParam = selectedOrgId === "all"
        ? FACILITY_LIST.map(f => f.id).join(",")
        : selectedOrgId;

      const response = await fetch(`/api/org-devices?orgIds=${orgsParam}`);
      if (response.ok) {
        const rows = await response.json();
        const validRows = Array.isArray(rows) && rows.length > 0 ? rows : OFFLINE_FALLBACK_DEVICES;
        currentDevices = validRows;
        currentDevicesStatus = validRows.map(d => ({
          devicename: d.deviceNumber || d.deviceName || d.devicename || "",
          facilityName: d.facilityName || d.group || "Unknown Facility",
          isPaired: false,
          pairedUser: "",
          status: 'pending',
          latestVital: null,
          isAnalyzed: false,
          recorderId: d.recorderId || ""
        }));
        setDevices(currentDevices);
        setDevicesStatus(currentDevicesStatus);
      }
    } catch (err) {
      console.error("Could not refresh live org devices list:", err);
    } finally {
      setIsLoadingDevices(false);
    }

    if (!currentDevicesStatus || currentDevicesStatus.length === 0) {
      setIsScanning(false);
      return;
    }

    setScanProgress({ current: 0, total: currentDevicesStatus.length });

    // Mark everything as pending/reset
    setDevicesStatus(prev => prev.map(d => ({ ...d, isAnalyzed: false, status: 'pending' })));

    const devicesToScan = currentDevicesStatus.map(d => ({
      devicename: String(d.devicename || '').trim(),
      recorderId: String(d.recorderId || '').trim()
    })).filter(d => d.devicename);

    const BATCH_SIZE = 50;
    const batches: any[][] = [];
    for (let i = 0; i < devicesToScan.length; i += BATCH_SIZE) {
      batches.push(devicesToScan.slice(i, i + BATCH_SIZE));
    }

    let nextBatchIndex = 0;
    let completedCount = 0;

    const runWorker = async () => {
      while (nextBatchIndex < batches.length) {
        const batchIdx = nextBatchIndex++;
        const chunk = batches[batchIdx];

        try {
          const response = await fetch('/api/dar-analysis', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ devices: chunk, windowMinutes })
          });

          if (response.ok) {
            const data = await response.json();
            if (data.results) {
              const chunkMap = new Map<string, any>();
              data.results.forEach((itm: any) => {
                chunkMap.set(itm.devicename.toLowerCase(), itm);
              });

              setDevicesStatus(prev => prev.map(dev => {
                const dName = String(dev.devicename || '').toLowerCase();
                const scanRes = chunkMap.get(dName);
                if (scanRes) {
                  return {
                    ...dev,
                    isPaired: scanRes.isPaired,
                    pairedUser: scanRes.pairedUser,
                    status: scanRes.status,
                    latestVital: scanRes.latestVital,
                    isAnalyzed: true
                  };
                }
                return dev;
              }));
            }
          } else {
            // Fallback chunk logic if API fails
            setDevicesStatus(prev => prev.map(dev => {
              const dName = String(dev.devicename || '').toLowerCase();
              const hasIt = chunk.some(c => c.devicename.toLowerCase() === dName);
              if (hasIt) {
                return {
                  ...dev,
                  isPaired: false,
                  status: 'unpaired',
                  latestVital: null,
                  isAnalyzed: true
                };
              }
              return dev;
            }));
          }
        } catch (e) {
          console.error("Batch scanning failed error:", e);
        }

        completedCount += chunk.length;
        setScanProgress({ current: Math.min(completedCount, currentDevicesStatus.length), total: currentDevicesStatus.length });
      }
    };

    // Spin up 5 parallel worker loops to fetch data concurrently
    const CONCURRENCY = 5;
    const workerPromises = [];
    for (let w = 0; w < Math.min(CONCURRENCY, batches.length); w++) {
      workerPromises.push(runWorker());
    }

    await Promise.all(workerPromises);

    setIsScanning(false);
    setScanProgress(null);
  };

  // Run individual test scan
  const handleIndividualScan = async (deviceName: string) => {
    setTestingDevice(deviceName);
    try {
      const response = await fetch('/api/dar-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ devices: [deviceName], windowMinutes })
      });

      if (response.ok) {
        const data = await response.json();
        const resObj = data.results && data.results[0];
        if (resObj) {
          setDevicesStatus(prev => prev.map(d => 
            d.devicename === deviceName 
              ? {
                  ...d,
                  isPaired: resObj.isPaired,
                  pairedUser: resObj.pairedUser,
                  status: resObj.status,
                  latestVital: resObj.latestVital,
                  isAnalyzed: true
                }
              : d
          ));
        }
      }
    } catch (e) {
      console.error("Individual scan failed", e);
    } finally {
      setTestingDevice(null);
    }
  };

  // Aggregate Stats
  const stats = useMemo(() => {
    const total = activeDevicesForOrg.length;
    const paired = activeDevicesForOrg.filter(d => d.isPaired).length;
    const active = activeDevicesForOrg.filter(d => d.status === 'active').length;
    const lowConf = activeDevicesForOrg.filter(d => d.status === 'inactive_low_conf').length;
    const noVitals = activeDevicesForOrg.filter(d => d.status === 'inactive_no_vitals').length;
    const unpaired = activeDevicesForOrg.filter(d => d.status === 'unpaired').length;
    const pending = activeDevicesForOrg.filter(d => d.status === 'pending').length;

    const darRate = paired > 0 ? (active / paired) * 100 : 0;
    const pairingRate = total > 0 ? (paired / total) * 100 : 0;

    return {
      total,
      paired,
      active,
      lowConf,
      noVitals,
      unpaired,
      pending,
      darRate,
      pairingRate
    };
  }, [activeDevicesForOrg]);

  // Aggregate Org Stats
  const orgStats = useMemo(() => {
    const orgsMap: Record<string, { name: string; total: number; paired: number; active: number; lowConf: number; noVitals: number; unpaired: number; pending: number }> = {};
    
    devicesStatus.forEach(d => {
      const fName = d.facilityName || "Unknown Facility";
      if (!orgsMap[fName]) {
        orgsMap[fName] = { name: fName, total: 0, paired: 0, active: 0, lowConf: 0, noVitals: 0, unpaired: 0, pending: 0 };
      }
      const item = orgsMap[fName];
      item.total++;
      if (d.status === 'pending') item.pending++;
      else if (d.status === 'unpaired') item.unpaired++;
      else {
        item.paired++;
        if (d.status === 'active') item.active++;
        else if (d.status === 'inactive_low_conf') item.lowConf++;
        else if (d.status === 'inactive_no_vitals') item.noVitals++;
      }
    });

    return Object.values(orgsMap).map(org => {
      const dar = org.paired > 0 ? (org.active / org.paired) * 100 : 0;
      return {
        ...org,
        dar
      };
    }).sort((a, b) => b.dar - a.dar);
  }, [devicesStatus]);

  // Filtered devices list
  const filteredDevices = useMemo(() => {
    return activeDevicesForOrg.filter(d => {
      const matchesSearch = d.devicename.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            d.facilityName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (d.pairedUser && d.pairedUser.toLowerCase().includes(searchQuery.toLowerCase()));
      
      if (!matchesSearch) return false;

      if (statusFilter === "all") return true;
      if (statusFilter === "active") return d.status === "active";
      if (statusFilter === "low_conf") return d.status === "inactive_low_conf";
      if (statusFilter === "no_vitals") return d.status === "inactive_no_vitals";
      if (statusFilter === "unpaired") return d.status === "unpaired";
      if (statusFilter === "pending") return d.status === "pending";
      
      return true;
    });
  }, [devicesStatus, searchQuery, statusFilter]);

  // Chart Data
  const pieChartData = [
    { name: 'Active (Confident Stream)', value: stats.active, color: '#10b981' },
    { name: 'Low Confidence Stream', value: stats.lowConf, color: '#f59e0b' },
    { name: 'No Vital Stream', value: stats.noVitals, color: '#f97316' },
    { name: 'Unpaired', value: stats.unpaired, color: '#71717a' },
  ].filter(d => d.value > 0);

  return (
    <div className={`min-h-screen ${
      themeMode === "excelLight" ? "bg-zinc-50 text-zinc-950" : "bg-zinc-950 text-zinc-100"
    } p-4 md:p-6 transition-all duration-300 font-sans`}>
      
      {/* Upper Navigation/Header Bar */}
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between border-b pb-5 mb-6 border-zinc-850">
        <div className="flex items-center gap-4">
          <button 
            id="dar_back_btn"
            onClick={onBack}
            className={`p-2.5 rounded-full border transition-all ${
              themeMode === "excelLight" 
                ? "bg-white border-zinc-200 hover:bg-zinc-100 text-zinc-800" 
                : "bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-100"
            }`}
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <span className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded border ${
                themeMode === "excelLight" 
                  ? "bg-blue-50 border-blue-100 text-blue-700" 
                  : "bg-blue-950/35 border-blue-900/40 text-blue-400"
              }`}>
                Live Verification Model
              </span>
              <span className={`text-[10px] uppercase font-extrabold tracking-wider px-2 py-0.5 rounded border ${
                themeMode === "excelLight" 
                  ? "bg-emerald-50 border-emerald-100 text-emerald-700" 
                  : "bg-emerald-950/35 border-emerald-900/40 text-[#35EFC1]"
              }`}>
                DAR Dashboard v1
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight mt-1.5 font-sans">
              Device Activity Rate (DAR) Analytics
            </h1>
          </div>
        </div>

        {/* Configurations, Theme Selectors */}
        <div className="flex flex-wrap items-center gap-3 mt-4 md:mt-0">
          {/* Organization Select */}
          <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-medium ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <Building2 size={14} className="text-zinc-500" />
            <span className="text-zinc-500">Organization:</span>
            <select 
              id="dar_org_select"
              value={selectedOrgId} 
              onChange={(e) => {
                setSelectedOrgId(e.target.value);
              }} 
              className={`bg-transparent outline-none font-bold cursor-pointer ${
                themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"
              }`}
            >
              {BUILTIN_ORGS.map(org => (
                <option key={org.id} value={org.id} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>{org.name}</option>
              ))}
            </select>
          </div>

          {/* Live Checkback Window Select */}
          <div className={`flex items-center gap-2 border px-3 py-1.5 rounded-lg text-xs font-medium ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <Clock size={14} className="text-zinc-500" />
            <span className="text-zinc-500">Live Window:</span>
            <select 
              id="dar_window_select"
              value={windowMinutes} 
              onChange={(e) => {
                setWindowMinutes(Number(e.target.value));
                // Clear check status to trigger reload
                setDevicesStatus(prev => prev.map(d => ({ ...d, isAnalyzed: false, status: 'pending' })));
              }} 
              className={`bg-transparent outline-none font-bold cursor-pointer ${
                themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"
              }`}
            >
              <option value={15} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 15 Mins</option>
              <option value={30} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 30 Mins</option>
              <option value={60} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 1 Hour</option>
              <option value={120} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 2 Hours</option>
              <option value={240} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 4 Hours</option>
              <option value={720} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 12 Hours</option>
              <option value={1440} className={themeMode === "excelLight" ? "text-zinc-800 bg-white" : "text-zinc-200 bg-zinc-900"}>Last 24 Hours</option>
            </select>
          </div>

          {/* Trigger Scan Button */}
          <button
            id="dar_run_scan_btn"
            onClick={handleFleetScan}
            disabled={isScanning || isLoadingDevices}
            className={`px-4 py-1.5 rounded-lg font-bold text-xs flex items-center gap-2 cursor-pointer border ${
              isScanning 
                ? "bg-zinc-800 border-zinc-700 text-zinc-500" 
                : "bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700 hover:scale-[1.02]"
            } transition-all`}
          >
            {isScanning ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <RefreshCw size={13} />
            )}
            {isScanning ? "Scanning..." : "Scan Live Fleet"}
          </button>

          {/* Theme switcher */}
          <button 
            id="dar_theme_btn"
            onClick={() => setThemeMode(prev => prev === "dark" ? "excelLight" : "dark")}
            className={`p-2 rounded-lg border transition-all text-xs font-semibold ${
              themeMode === "excelLight" 
                ? "bg-zinc-100 border-zinc-300 text-zinc-800 hover:bg-zinc-200" 
                : "bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800"
            }`}
          >
            {themeMode === "dark" ? "Excel Mode" : "Dark Mode"}
          </button>
        </div>
      </div>

      {error && (
        <div className="max-w-7xl mx-auto mb-5 p-3.5 rounded-lg text-xs bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center gap-2.5">
          <AlertTriangle size={15} />
          <span>{error}</span>
        </div>
      )}

      {/* Main Body */}
      <div className="max-w-7xl mx-auto">
        {/* Scan Progress Bar */}
        {isScanning && scanProgress && (
          <div className={`mb-6 p-4 rounded-xl border ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="flex items-center gap-2 text-sky-400">
                <Loader2 size={14} className="animate-spin" />
                Querying Live Pairing States & OpenObserve Vital Streams...
              </span>
              <span>{scanProgress.current} / {scanProgress.total} Devices</span>
            </div>
            <div className="w-full bg-zinc-800/80 rounded-full h-2 overflow-hidden">
              <div 
                className="bg-sky-500 h-full transition-all duration-300"
                style={{ width: `${(scanProgress.current / scanProgress.total) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Stats Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          
          {/* DAR CARD */}
          <div className={`p-5 rounded-xl border transition-all ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900/65 border-zinc-800/75"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-500 flex items-center gap-1.5">
                <Activity size={12} /> Device Activity Rate (DAR)
              </span>
              <span className="text-[11px] text-zinc-500 font-mono">Live KPI</span>
            </div>
            <h2 className="text-4xl font-extrabold tracking-tight mt-3 font-mono text-emerald-500">
              {stats.darRate.toFixed(1)}%
            </h2>
            <div className="mt-3 flex items-center gap-2 text-xs">
              <div className="w-full bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                <div className="bg-emerald-500 h-full" style={{ width: `${stats.darRate}%` }} />
              </div>
            </div>
            <p className="text-[10px] text-zinc-500 mt-2">
              Proportion of **paired** devices streaming **confident vitals** (HR/BR &gt; -1, Confidence &gt; 50%).
            </p>
          </div>

          {/* ACTIVE DEVICES */}
          <div className={`p-5 rounded-xl border transition-all ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900/65 border-zinc-800/75"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#35EFC1] flex items-center gap-1.5">
                <CheckCircle2 size={12} /> Live Active Streams
              </span>
              <span className={`px-1.5 py-0.5 text-[9px] rounded font-bold font-mono ${
                themeMode === "excelLight" ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-emerald-950/30 text-emerald-400 border border-emerald-900/35"
              }`}>Streaming</span>
            </div>
            <h2 className={`text-4xl font-extrabold tracking-tight mt-3 font-mono ${
              themeMode === "excelLight" ? "text-zinc-900" : "text-white"
            }`}>
              {stats.active}
            </h2>
            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-zinc-500 font-mono">
              <span>Paired Fleet: {stats.paired}</span>
              <span>{stats.paired > 0 ? ((stats.active / stats.paired) * 100).toFixed(0) : 0}% of paired</span>
            </div>
            <p className="text-[10px] text-zinc-500 mt-2">
              Currently paired and broadcasting valid physiological vital signs to the cloud.
            </p>
          </div>

          {/* NO/LOW CONF VITALS */}
          <div className={`p-5 rounded-xl border transition-all ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900/65 border-zinc-800/75"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-500 flex items-center gap-1.5">
                <AlertTriangle size={12} /> Low Conf / Silent
              </span>
              <span className={`px-1.5 py-0.5 text-[9px] rounded font-bold font-mono ${
                themeMode === "excelLight" ? "bg-amber-50 text-amber-700 border border-amber-100" : "bg-amber-950/30 text-amber-400 border border-amber-900/35"
              }`}>Issues</span>
            </div>
            <h2 className="text-4xl font-extrabold tracking-tight mt-3 font-mono text-amber-500">
              {stats.lowConf + stats.noVitals}
            </h2>
            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-zinc-500 font-mono">
              <span>Low Conf: {stats.lowConf}</span>
              <span>No Vitals: {stats.noVitals}</span>
            </div>
            <p className="text-[10px] text-zinc-500 mt-2">
              Paired devices that are silent or reporting low-confidence values (movement, signal noise, etc.).
            </p>
          </div>

          {/* UNPAIRED */}
          <div className={`p-5 rounded-xl border transition-all ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900/65 border-zinc-800/75"
          }`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <Sliders size={12} /> Unpaired Fleet
              </span>
              <span className={`px-1.5 py-0.5 text-[9px] rounded font-bold font-mono ${
                themeMode === "excelLight" ? "bg-zinc-100 text-zinc-700 border border-zinc-200" : "bg-zinc-800 text-zinc-400 border border-zinc-700"
              }`}>Offline</span>
            </div>
            <h2 className={`text-4xl font-extrabold tracking-tight mt-3 font-mono ${
              themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-300"
            }`}>
              {stats.unpaired}
            </h2>
            <div className="mt-3 flex items-center justify-between text-xs font-semibold text-zinc-500 font-mono">
              <span>Total Fleet: {stats.total}</span>
              <span>Pairing Rate: {stats.pairingRate.toFixed(0)}%</span>
            </div>
            <p className="text-[10px] text-zinc-500 mt-2">
              Devices registered in inventory that are not actively bound/paired to a user ID.
            </p>
          </div>

        </div>

        {/* Charts and Visual Analytics */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-6">
          {/* Pie Chart / Breakdown */}
          <div className={`col-span-1 lg:col-span-5 p-5 rounded-xl border ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <h3 className="text-sm font-bold tracking-tight mb-4 flex items-center gap-2">
              <BarChart2 size={15} /> Device Activity Breakdown
            </h3>
            
            <div className="h-56 relative">
              {stats.total === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-500">
                  No data loaded
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: themeMode === "excelLight" ? '#ffffff' : '#18181b',
                        borderColor: themeMode === "excelLight" ? '#e4e4e7' : '#27272a',
                        color: themeMode === "excelLight" ? '#09090b' : '#fafafa',
                        fontSize: '11px'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="mt-4 space-y-2">
              {pieChartData.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-zinc-400 font-medium">{item.name}</span>
                  </div>
                  <span className="font-bold font-mono">{item.value} ({((item.value / stats.total) * 100).toFixed(0)}%)</span>
                </div>
              ))}
            </div>
          </div>

          {/* Org breakdown chart */}
          <div className={`col-span-1 lg:col-span-7 p-5 rounded-xl border ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <h3 className="text-sm font-bold tracking-tight mb-4 flex items-center gap-2">
              <TrendingUp size={15} /> Facility DAR Benchmarking
            </h3>

            <div className="h-72">
              {orgStats.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                  No organization data available
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={orgStats.slice(0, 6)}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <XAxis type="number" domain={[0, 100]} stroke="#71717a" fontSize={10} unit="%" />
                    <YAxis dataKey="name" type="category" stroke="#71717a" fontSize={10} width={100} />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: themeMode === "excelLight" ? '#ffffff' : '#18181b',
                        borderColor: themeMode === "excelLight" ? '#e4e4e7' : '#27272a',
                        color: themeMode === "excelLight" ? '#09090b' : '#fafafa',
                        fontSize: '11px'
                      }}
                      formatter={(val) => [`${Number(val).toFixed(1)}%`, 'DAR']}
                    />
                    <Bar dataKey="dar" fill="#10b981" radius={[0, 4, 4, 0]} barSize={12}>
                      {orgStats.slice(0, 6).map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={entry.dar > 75 ? '#10b981' : entry.dar > 40 ? '#f59e0b' : '#ef4444'} 
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        {/* Tab Selection Controls */}
        <div className={`flex border-b mb-5 gap-4 ${
          themeMode === "excelLight" ? "border-zinc-200" : "border-zinc-850"
        }`}>
          <button
            id="dar_fleet_tab"
            onClick={() => setActiveTab("fleet")}
            className={`py-2 px-1 text-sm font-bold border-b-2 transition-all ${
              activeTab === "fleet" 
                ? "border-emerald-500 text-emerald-500" 
                : themeMode === "excelLight"
                  ? "border-transparent text-zinc-500 hover:text-zinc-800"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Live Fleet Matrix ({filteredDevices.length})
          </button>
          <button
            id="dar_orgs_tab"
            onClick={() => setActiveTab("orgs")}
            className={`py-2 px-1 text-sm font-bold border-b-2 transition-all ${
              activeTab === "orgs" 
                ? "border-emerald-500 text-emerald-500" 
                : themeMode === "excelLight"
                  ? "border-transparent text-zinc-500 hover:text-zinc-800"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Organization Matrix ({orgStats.length})
          </button>
          <button
            id="dar_history_tab"
            onClick={() => setActiveTab("history")}
            className={`py-2 px-1 text-sm font-bold border-b-2 transition-all ${
              activeTab === "history" 
                ? "border-emerald-500 text-emerald-500" 
                : themeMode === "excelLight"
                  ? "border-transparent text-zinc-500 hover:text-zinc-800"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Background Scans & History
          </button>
        </div>

        {/* Tab 1: Live Fleet Grid */}
        {activeTab === "fleet" && (
          <div className={`rounded-xl border overflow-hidden ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            {/* Table Filters header */}
            <div className={`p-4 flex flex-col sm:flex-row gap-3 items-center justify-between border-b ${
              themeMode === "excelLight" ? "border-zinc-200" : "border-zinc-850"
            }`}>
              {/* Search */}
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border w-full sm:w-80 text-xs ${
                themeMode === "excelLight" ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border-zinc-800"
              }`}>
                <Search size={14} className="text-zinc-500" />
                <input 
                  id="dar_search_input"
                  type="text" 
                  placeholder="Search device name, facility, user..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`bg-transparent outline-none w-full ${
                    themeMode === "excelLight" ? "text-zinc-850 placeholder-zinc-400" : "text-zinc-200 placeholder-zinc-500"
                  }`}
                />
              </div>

              {/* Status Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                {[
                  { id: "all", label: "All Fleet" },
                  { id: "active", label: "Active" },
                  { id: "low_conf", label: "Low Conf" },
                  { id: "no_vitals", label: "No Vitals" },
                  { id: "unpaired", label: "Unpaired" },
                ].map(b => (
                  <button
                    key={b.id}
                    id={`dar_filter_${b.id}`}
                    onClick={() => setStatusFilter(b.id)}
                    className={`px-3 py-1 rounded text-[11px] font-bold border transition-all ${
                      statusFilter === b.id 
                        ? "bg-emerald-600/15 border-emerald-500 text-emerald-500" 
                        : themeMode === "excelLight"
                          ? "bg-white border-zinc-200 hover:bg-zinc-100 text-zinc-600"
                          : "bg-zinc-950 border-zinc-850 hover:bg-zinc-800 text-zinc-400"
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b font-extrabold uppercase tracking-wider ${
                    themeMode === "excelLight" ? "bg-zinc-100/70 border-zinc-200 text-zinc-600" : "bg-zinc-950/70 border-zinc-850 text-zinc-400"
                  }`}>
                    <th className="p-4">Device Name</th>
                    <th className="p-4">Facility / Org</th>
                    <th className="p-4">Pairing Details</th>
                    <th className="p-4">Live Status Feed</th>
                    <th className="p-4">Latest Vitals</th>
                    <th className="p-4">Confidence indicators</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-850">
                  {filteredDevices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        {isLoadingDevices ? (
                          <span className="flex items-center justify-center gap-2">
                            <Loader2 size={14} className="animate-spin" /> Loading devices catalog...
                          </span>
                        ) : (
                          "No devices found matching query filter parameters."
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredDevices.map((d, idx) => {
                      // Status Badge rendering
                      let badge = null;
                      if (d.status === "pending") {
                        badge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-800 text-zinc-400 animate-pulse border border-zinc-700">
                            Pending Scan
                          </span>
                        );
                      } else if (d.status === "active") {
                        badge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            ● Streaming Confident
                          </span>
                        );
                      } else if (d.status === "inactive_low_conf") {
                        badge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            ▲ Low Confidence Feed
                          </span>
                        );
                      } else if (d.status === "inactive_no_vitals") {
                        badge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20">
                            ■ Paired but Silent
                          </span>
                        );
                      } else if (d.status === "unpaired") {
                        badge = (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-800 text-zinc-400 border border-zinc-700">
                            Unpaired Device
                          </span>
                        );
                      }

                      return (
                        <tr key={idx} className={`${
                          themeMode === "excelLight" ? "hover:bg-zinc-100 border-b border-zinc-200" : "hover:bg-zinc-850/40 border-b border-zinc-800/60"
                        } transition-colors ${
                          !d.isAnalyzed ? "opacity-60" : ""
                        }`}>
                          <td className="p-4 font-mono font-bold text-sky-400 flex items-center gap-1.5">
                            <Cpu size={14} className="text-zinc-500" />
                            {d.devicename}
                          </td>
                          <td className={`p-4 font-medium ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-300"
                          }`}>
                            {d.facilityName}
                          </td>
                          <td className="p-4 font-medium">
                            {d.isPaired ? (
                              <div>
                                <span className={themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"}>Paired</span>
                                <div className="text-[10px] text-zinc-500 font-mono">User: {d.pairedUser}</div>
                              </div>
                            ) : (
                              <span className="text-zinc-500 italic">Not Paired</span>
                            )}
                          </td>
                          <td className="p-4">
                            {badge}
                          </td>
                          <td className="p-4 font-mono">
                            {d.latestVital ? (
                              <div className="space-y-0.5 text-[11px]">
                                <span className={themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-200"}>
                                  HR: <span className={`font-bold ${themeMode === "excelLight" ? "text-zinc-900" : "text-white"}`}>{d.latestVital.HR === -1 ? "N/A" : d.latestVital.HR}</span> bpm
                                </span>
                                <div className={themeMode === "excelLight" ? "text-zinc-500" : "text-zinc-400"}>
                                  BR: <span className={`font-bold ${themeMode === "excelLight" ? "text-zinc-900" : "text-white"}`}>{d.latestVital.BR === -1 ? "N/A" : d.latestVital.BR}</span> bpm
                                </div>
                              </div>
                            ) : (
                              <span className="text-zinc-500 font-mono">-</span>
                            )}
                          </td>
                          <td className="p-4 font-mono">
                            {d.latestVital ? (
                              <div className="space-y-0.5 text-[10px]">
                                <span className={d.latestVital.HRConf > 0.5 ? "text-emerald-500" : "text-rose-500"}>
                                  HR Conf: {(d.latestVital.HRConf * 100).toFixed(0)}%
                                </span>
                                <div className={d.latestVital.BRConf > 0.5 ? "text-emerald-500" : "text-rose-500"}>
                                  BR Conf: {(d.latestVital.BRConf * 100).toFixed(0)}%
                                </div>
                              </div>
                            ) : (
                              <span className="text-zinc-500">-</span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <button
                              id={`dar_scan_${d.devicename}`}
                              onClick={() => handleIndividualScan(d.devicename)}
                              disabled={testingDevice === d.devicename || isScanning}
                              className={`px-2.5 py-1 rounded text-[10px] font-bold border transition-all ${
                                testingDevice === d.devicename
                                  ? "bg-zinc-800 border-zinc-700 text-zinc-400"
                                  : "bg-sky-600/10 border-sky-500/20 text-sky-400 hover:bg-sky-600/20 hover:border-sky-500/40"
                              }`}
                            >
                              {testingDevice === d.devicename ? (
                                <span className="flex items-center gap-1"><Loader2 size={10} className="animate-spin" /> Verifying...</span>
                              ) : (
                                "Test Connection"
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Org Breakdown matrix */}
        {activeTab === "orgs" && (
          <div className={`rounded-xl border overflow-hidden ${
            themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
          }`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className={`border-b font-extrabold uppercase tracking-wider ${
                    themeMode === "excelLight" ? "bg-zinc-100 border-zinc-200 text-zinc-600" : "bg-zinc-950/70 border-zinc-850 text-zinc-400"
                  }`}>
                    <th className="p-4">Facility / Organization Name</th>
                    <th className="p-4">Total Inventory</th>
                    <th className="p-4">Paired Status</th>
                    <th className="p-4">Active Streaming Feeds</th>
                    <th className="p-4">Silent / Low Conf</th>
                    <th className="p-4">Unpaired Devices</th>
                    <th className="p-4">Live DAR KPI</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${themeMode === "excelLight" ? "divide-zinc-200" : "divide-zinc-850"}`}>
                  {orgStats.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-zinc-500">
                        No Facility records processed yet.
                      </td>
                    </tr>
                  ) : (
                    orgStats.map((o, idx) => {
                      // Color DAR metric based on score
                      const scoreColor = o.dar > 75 
                        ? "text-emerald-500" 
                        : o.dar > 40 
                        ? "text-amber-500" 
                        : "text-rose-500";

                      const barColor = o.dar > 75 
                        ? "bg-emerald-500" 
                        : o.dar > 40 
                        ? "bg-amber-500" 
                        : "bg-rose-500";

                      return (
                        <tr key={idx} className={`${
                          themeMode === "excelLight" ? "hover:bg-zinc-100/80 border-b border-zinc-200" : "hover:bg-zinc-850/30 border-b border-zinc-800/40"
                        } transition-colors`}>
                          <td className={`p-4 font-bold flex items-center gap-1.5 ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"
                          }`}>
                            <Building2 size={14} className="text-zinc-500" />
                            {o.name}
                          </td>
                          <td className="p-4 font-mono font-semibold">{o.total}</td>
                          <td className={`p-4 font-mono ${
                            themeMode === "excelLight" ? "text-zinc-700" : "text-zinc-300"
                          }`}>
                            {o.paired} / {o.total} <span className="text-[10px] text-zinc-500">({o.total > 0 ? ((o.paired/o.total)*100).toFixed(0) : 0}%)</span>
                          </td>
                          <td className="p-4 font-mono font-semibold text-emerald-500">{o.active}</td>
                          <td className={`p-4 font-mono ${
                            themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"
                          }`}>
                            {o.lowConf + o.noVitals} <span className="text-[10px] text-zinc-500">(Low: {o.lowConf}, Silent: {o.noVitals})</span>
                          </td>
                          <td className={`p-4 font-mono ${
                            themeMode === "excelLight" ? "text-zinc-600" : "text-zinc-400"
                          }`}>{o.unpaired}</td>
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <span className={`font-mono font-extrabold ${scoreColor} w-12 text-right`}>
                                {o.dar.toFixed(1)}%
                              </span>
                              <div className={`w-24 rounded-full h-1.5 overflow-hidden ${
                                themeMode === "excelLight" ? "bg-zinc-200" : "bg-zinc-800"
                              }`}>
                                <div className={`h-full ${barColor}`} style={{ width: `${o.dar}%` }} />
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Background Scans & History */}
        {activeTab === "history" && (
          <div className="space-y-6">
            {/* Control Panel */}
            <div className={`p-5 rounded-xl border ${
              themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
            }`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className={`font-semibold text-base ${
                    themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-100"
                  }`}>
                    Automated Background DAR Evaluation Engine
                  </h3>
                  <p className="text-xs text-zinc-500 mt-1 max-w-2xl">
                    Daily at 06:00 UTC (24-hour analysis window), the backend runs a comprehensive DAR analysis across all organizations. If any organization's DAR experiences a relative shift greater than 20%, an alert email is dispatched instantly to <strong>dhruvpatel@dozee.io</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={fetchDarHistory}
                    disabled={isLoadingHistory}
                    className="px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                  >
                    {isLoadingHistory ? "Refreshing..." : "Refresh Logs"}
                  </button>
                  <button
                    onClick={handleTriggerBackgroundScan}
                    disabled={isTriggeringScan}
                    className="px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-lg text-xs hover:bg-emerald-700 disabled:opacity-50 transition shadow"
                  >
                    {isTriggeringScan ? "Triggering..." : "Manual Test Run"}
                  </button>
                </div>
              </div>

              {triggerMessage && (
                <div className="mt-4 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600 dark:text-emerald-400 text-xs border border-emerald-100 dark:border-emerald-900/30">
                  {triggerMessage}
                </div>
              )}
            </div>

            {/* Logs List */}
            {isLoadingHistory && darHistory.length === 0 ? (
              <div className="text-center py-12">
                <div className="animate-spin h-6 w-6 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto"></div>
                <p className="text-xs text-zinc-500 mt-2">Loading historical runs...</p>
              </div>
            ) : darHistory.length === 0 ? (
              <div className={`p-12 text-center rounded-xl border ${
                themeMode === "excelLight" ? "bg-white border-zinc-200 text-zinc-500" : "bg-zinc-900 border-zinc-800 text-zinc-400"
              }`}>
                <p className="text-sm font-semibold">No background scans recorded yet.</p>
                <p className="text-xs text-zinc-500 mt-1">Click the "Manual Test Run" button above to execute the first scan.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {darHistory.map((run: any) => {
                  const runDate = new Date(run.timestamp).toLocaleString(undefined, { timeZone: 'UTC' }) + ' UTC';
                  const stats = run.overallStats || {};
                  
                  return (
                    <div 
                      key={run.id}
                      className={`rounded-xl border overflow-hidden ${
                        themeMode === "excelLight" ? "bg-white border-zinc-200" : "bg-zinc-900 border-zinc-800"
                      }`}
                    >
                      {/* Header bar */}
                      <div className={`p-4 border-b flex flex-wrap items-center justify-between gap-4 ${
                        themeMode === "excelLight" ? "bg-zinc-50/50 border-zinc-200" : "bg-zinc-950/20 border-zinc-800"
                      }`}>
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                          <span className={`font-mono text-xs font-semibold ${
                            themeMode === "excelLight" ? "text-zinc-800" : "text-zinc-200"
                          }`}>
                            Run ID: {run.id}
                          </span>
                          <span className="text-xs text-zinc-400">•</span>
                          <span className="text-xs text-zinc-500 font-medium">{runDate}</span>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-semibold">
                          <span className="text-zinc-500">
                            Overall DAR: <strong className="text-emerald-500 font-mono">{(stats.darRate || 0).toFixed(1)}%</strong>
                          </span>
                          <span className="text-zinc-400">|</span>
                          <span className="text-zinc-500">
                            Pairing Rate: <strong className="text-zinc-700 dark:text-zinc-300 font-mono">{(stats.pairingRate || 0).toFixed(1)}%</strong>
                          </span>
                        </div>
                      </div>

                      {/* Summary Grid */}
                      <div className="p-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 border-b border-zinc-100 dark:border-zinc-850 bg-zinc-50/20 dark:bg-zinc-950/10">
                        <div className="p-2.5 rounded bg-zinc-100/40 dark:bg-zinc-850/20">
                          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Total Inventory</div>
                          <div className="text-base font-bold font-mono mt-0.5">{stats.total || 0}</div>
                        </div>
                        <div className="p-2.5 rounded bg-zinc-100/40 dark:bg-zinc-850/20">
                          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Paired Status</div>
                          <div className="text-base font-bold font-mono mt-0.5 text-zinc-700 dark:text-zinc-300">{stats.paired || 0}</div>
                        </div>
                        <div className="p-2.5 rounded bg-emerald-50/40 dark:bg-emerald-950/5">
                          <div className="text-[10px] text-emerald-600 dark:text-emerald-500 uppercase tracking-wider font-semibold">Active Streams</div>
                          <div className="text-base font-bold font-mono mt-0.5 text-emerald-500">{stats.active || 0}</div>
                        </div>
                        <div className="p-2.5 rounded bg-zinc-100/40 dark:bg-zinc-850/20">
                          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Low Confidence</div>
                          <div className="text-base font-bold font-mono mt-0.5 text-amber-500">{stats.lowConf || 0}</div>
                        </div>
                        <div className="p-2.5 rounded bg-zinc-100/40 dark:bg-zinc-850/20">
                          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Silent (No Vitals)</div>
                          <div className="text-base font-bold font-mono mt-0.5 text-rose-500">{stats.noVitals || 0}</div>
                        </div>
                        <div className="p-2.5 rounded bg-zinc-100/40 dark:bg-zinc-850/20 col-span-2 md:col-span-1">
                          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-semibold">Unpaired</div>
                          <div className="text-base font-bold font-mono mt-0.5 text-zinc-400">{stats.unpaired || 0}</div>
                        </div>
                      </div>

                      {/* Organization Matrix inside Run */}
                      <div className="p-4">
                        <div className="text-xs font-bold text-zinc-500 mb-2 flex items-center justify-between">
                          <span>ORGANIZATION PERFORMANCE</span>
                          <span className="text-[10px] text-zinc-400">Analysis window: Last {run.windowMinutes ? (run.windowMinutes >= 60 ? `${run.windowMinutes / 60} hours` : `${run.windowMinutes} mins`) : "24 hours"}</span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-zinc-100 dark:border-zinc-850 text-zinc-400 font-semibold">
                                <th className="pb-2">Organization</th>
                                <th className="pb-2 font-mono">Total</th>
                                <th className="pb-2 font-mono">Paired</th>
                                <th className="pb-2 font-mono text-emerald-500">Active</th>
                                <th className="pb-2 font-mono">Low / Silent</th>
                                <th className="pb-2 font-mono">Unpaired</th>
                                <th className="pb-2 text-right">DAR Rate</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100/50 dark:divide-zinc-850/30">
                              {(run.orgStats || []).map((org: any, oIdx: number) => {
                                const scoreColor = org.dar > 75 
                                  ? "text-emerald-500" 
                                  : org.dar > 40 
                                  ? "text-amber-500" 
                                  : "text-rose-500";
                                return (
                                  <tr key={oIdx} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-950/20">
                                    <td className="py-2.5 font-bold flex items-center gap-1">
                                      <Building2 size={12} className="text-zinc-400" />
                                      {org.name}
                                    </td>
                                    <td className="py-2.5 font-mono">{org.total}</td>
                                    <td className="py-2.5 font-mono text-zinc-500">{org.paired}</td>
                                    <td className="py-2.5 font-mono text-emerald-500 font-semibold">{org.active}</td>
                                    <td className="py-2.5 font-mono text-zinc-400">
                                      {org.lowConf} / {org.noVitals}
                                    </td>
                                    <td className="py-2.5 font-mono text-zinc-400">{org.unpaired}</td>
                                    <td className={`py-2.5 font-mono font-bold text-right ${scoreColor}`}>
                                      {org.dar.toFixed(1)}%
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

    </div>
  );
}
