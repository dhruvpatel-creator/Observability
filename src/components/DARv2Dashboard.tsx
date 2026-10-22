import React, { useState, useEffect, useMemo } from 'react';
import BulkSyncModal from './BulkSyncModal';
import { 
  ArrowLeft, 
  Activity, 
  RefreshCw, 
  Search, 
  Calendar, 
  Clock, 
  Database, 
  CheckCircle2, 
  XCircle, 
  Building2, 
  Cpu, 
  ChevronDown, 
  ChevronUp, 
  ArrowRight,
  Zap,
  Filter,
  Check,
  Download
} from 'lucide-react';

interface DARv2DashboardProps {
  onBack: () => void;
}

export interface DARHourlyRecord {
  device_id: string;
  date: string;
  hour: number;
  vital_count: number;
  occupied_minutes: number;
  upload_minutes: number;
  online: boolean;
  paired: boolean;
  occupancy_baseline?: number;
  rca?: string;
  facility_id?: string;
  facility_name?: string;
  model?: string;
  updated_at?: string;
}

export interface DARSummaryItem {
  device_id: string;
  date: string;
  hour_count: number;
  total_vitals: number;
  total_occupied_mins: number;
  total_upload_mins: number;
  online_hours: number;
  paired_hours: number;
  last_updated: string;
}

const PRESET_DEVICES = [
  "DOZ-10078",
  "DOZ-10401",
  "DOZ-11668",
  "DOZ-9074",
  "DOZ-2035",
  "DOZ-8841",
  "DOZ-4312",
  "DOZ-5110"
];

interface DeviceSummary {
  device_id: string;
  model: string;
  totalVitals: number;
  totalOccupiedMins: number;
  totalUploadMins: number;
  isPaired: boolean;
  isActive: boolean;
  pairedBlocksCount: number;
  activeBlocksCount: number;
  rcaList: string[];
}

interface FacilitySummary {
  facility_id: string;
  facility_name: string;
  devices: DeviceSummary[];
  totalDevices: number;
  pairedDevicesCount: number;
  activeDevicesCount: number;
  darRate: number;
  avgVitals: number;
  avgOccupiedHours: number;
  avgUploadHours: number;
}

export default function DARv2Dashboard({ onBack }: DARv2DashboardProps) {
  // Determine initial tab based on route pathname
  const initialTab = useMemo(() => {
    const path = window.location.pathname;
    if (path === '/darhourly' || path === '/dar-hourly') {
      return 'blocks';
    }
    return 'facilities';
  }, []);

  const [activeTab, setActiveTab] = useState<'facilities' | 'blocks'>(initialTab);
  
  // Date Selection (Defaults to yesterday)
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return yesterday.toISOString().split('T')[0];
  });

  const [selectedDevice, setSelectedDevice] = useState<string>("DOZ-10078");
  const [searchQuery, setSearchQuery] = useState<string>("");
  
  // Data States
  const [allDayRecords, setAllDayRecords] = useState<DARHourlyRecord[]>([]);
  const [singleDeviceRecords, setSingleDeviceRecords] = useState<DARHourlyRecord[]>([]);
  const [dbSummary, setDbSummary] = useState<DARSummaryItem[]>([]);
  
  // Loading & Execution States
  const [loadingAll, setLoadingAll] = useState<boolean>(false);
  const [loadingSingle, setLoadingSingle] = useState<boolean>(false);
  const [recomputingSingle, setRecomputingSingle] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  
  // Expanded Facility Accordion IDs
  const [expandedFacilities, setExpandedFacilities] = useState<Set<string>>(new Set());
  const [showBulkSyncModal, setShowBulkSyncModal] = useState<boolean>(false);

  // Sync pathname with tab selection for clean browser compatibility
  useEffect(() => {
    const currentPath = window.location.pathname;
    if (activeTab === 'blocks' && currentPath === '/dar') {
      window.history.pushState(null, '', '/darhourly');
    } else if (activeTab === 'facilities' && (currentPath === '/darhourly' || currentPath === '/dar-hourly')) {
      window.history.pushState(null, '', '/dar');
    }
  }, [activeTab]);

  // Load summary of SQLite database to populate device dropdown options and verify synced ranges
  const fetchSummary = async () => {
    try {
      const res = await fetch('/api/dar-v2/summary');
      if (res.ok) {
        const data = await res.json();
        if (data.summary) {
          setDbSummary(data.summary);
        }
      }
    } catch (e) {
      console.error("Failed to fetch DAR v2 summary:", e);
    }
  };

  // Fetch all database records for the selected date to construct the Facility Summary
  const fetchAllDateRecords = async (dateStr: string) => {
    setLoadingAll(true);
    setError(null);
    try {
      const res = await fetch(`/api/dar-v2/hourly?date=${encodeURIComponent(dateStr)}&autoCompute=false`);
      const data = await res.json();
      if (res.ok && data.records) {
        setAllDayRecords(data.records);
      } else {
        setAllDayRecords([]);
      }
    } catch (err: any) {
      console.error("Error fetching day records:", err);
      setAllDayRecords([]);
    } finally {
      setLoadingAll(false);
    }
  };

  // Fetch hourly/block records for the selected device and date
  const fetchSingleDeviceRecords = async (dev: string, dateStr: string) => {
    if (!dev) return;
    setLoadingSingle(true);
    setError(null);
    try {
      const res = await fetch(`/api/dar-v2/hourly?deviceName=${encodeURIComponent(dev)}&date=${encodeURIComponent(dateStr)}&autoCompute=false`);
      const data = await res.json();
      if (res.ok && data.records) {
        setSingleDeviceRecords(data.records);
      } else {
        setSingleDeviceRecords([]);
      }
    } catch (err: any) {
      console.error("Error fetching single device records:", err);
      setSingleDeviceRecords([]);
    } finally {
      setLoadingSingle(false);
    }
  };

  // Re-run computation for a single device
  const handleRecomputeSingle = async () => {
    if (!selectedDevice) return;
    setRecomputingSingle(true);
    setError(null);
    try {
      const res = await fetch('/api/dar-v2/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceName: selectedDevice,
          date: selectedDate
        })
      });
      const data = await res.json();
      if (res.ok && data.records) {
        setSingleDeviceRecords(data.records);
        fetchAllDateRecords(selectedDate);
        fetchSummary();
      } else {
        setError(data.error || "Failed to compute device DAR blocks");
      }
    } catch (err: any) {
      setError(err.message || "Computation process execution failed");
    } finally {
      setRecomputingSingle(false);
    }
  };

  // Load basic summaries and record sets
  useEffect(() => {
    fetchSummary();
  }, []);

  useEffect(() => {
    fetchAllDateRecords(selectedDate);
    if (activeTab === 'blocks') {
      fetchSingleDeviceRecords(selectedDevice, selectedDate);
    }
  }, [selectedDate]);

  useEffect(() => {
    if (activeTab === 'blocks') {
      fetchSingleDeviceRecords(selectedDevice, selectedDate);
    }
  }, [selectedDevice, activeTab]);

  // Aggregate and group SQLite records by Facility
  const facilitySummaries = useMemo<FacilitySummary[]>(() => {
    const facilityMap: Record<string, {
      facility_id: string;
      facility_name: string;
      deviceMap: Record<string, DeviceSummary>;
    }> = {};

    allDayRecords.forEach((r) => {
      const fId = r.facility_id || "UNKNOWN_FACILITY";
      const fName = r.facility_name || "Unassigned Facility";

      if (!facilityMap[fName]) {
        facilityMap[fName] = {
          facility_id: fId,
          facility_name: fName,
          deviceMap: {}
        };
      }

      const devMap = facilityMap[fName].deviceMap;
      const dId = r.device_id;

      if (!devMap[dId]) {
        devMap[dId] = {
          device_id: dId,
          model: r.model || (dId.includes('100') ? 'Dozee Pod v2' : 'Dozee Pod Pro'),
          totalVitals: 0,
          totalOccupiedMins: 0,
          totalUploadMins: 0,
          isPaired: false,
          isActive: false,
          pairedBlocksCount: 0,
          activeBlocksCount: 0,
          rcaList: []
        };
      }

      const dev = devMap[dId];
      dev.totalVitals += r.vital_count || 0;
      dev.totalOccupiedMins += r.occupied_minutes || 0;
      dev.totalUploadMins += r.upload_minutes || 0;
      if (r.paired) {
        dev.isPaired = true;
        dev.pairedBlocksCount++;
      }
      if (r.online) {
        dev.isActive = true;
        dev.activeBlocksCount++;
      }
      if (r.rca && r.rca !== 'NO_ISSUE' && !dev.rcaList.includes(r.rca)) {
        dev.rcaList.push(r.rca);
      }
    });

    return Object.values(facilityMap).map((fac) => {
      const devices = Object.values(fac.deviceMap);
      const totalDevices = devices.length;
      const pairedDevicesCount = devices.filter(d => d.isPaired).length;
      const activeDevicesCount = devices.filter(d => d.isActive).length;

      const darRate = pairedDevicesCount > 0 ? (activeDevicesCount / pairedDevicesCount) * 100 : 0;

      const avgVitals = totalDevices > 0 ? devices.reduce((sum, d) => sum + d.totalVitals, 0) / totalDevices : 0;
      const avgOccupiedHours = totalDevices > 0 ? (devices.reduce((sum, d) => sum + d.totalOccupiedMins, 0) / totalDevices) / 60 : 0;
      const avgUploadHours = totalDevices > 0 ? (devices.reduce((sum, d) => sum + d.totalUploadMins, 0) / totalDevices) / 60 : 0;

      return {
        facility_id: fac.facility_id,
        facility_name: fac.facility_name,
        devices,
        totalDevices,
        pairedDevicesCount,
        activeDevicesCount,
        darRate,
        avgVitals,
        avgOccupiedHours,
        avgUploadHours
      };
    }).sort((a, b) => b.darRate - a.darRate);
  }, [allDayRecords]);

  // Extract list of all unique devices recorded in database to provide friendly selector search
  const availableDevices = useMemo(() => {
    const devs = new Set<string>();
    dbSummary.forEach(s => {
      if (s.device_id) devs.add(s.device_id);
    });
    PRESET_DEVICES.forEach(d => devs.add(d));
    return Array.from(devs).sort();
  }, [dbSummary]);

  // Toggle Facility Expansion Accordion
  const toggleFacilityExpand = (name: string) => {
    const next = new Set(expandedFacilities);
    if (next.has(name)) {
      next.delete(name);
    } else {
      next.add(name);
    }
    setExpandedFacilities(next);
  };

  // Expand All / Collapse All facilities
  const handleToggleAllFacilities = () => {
    if (expandedFacilities.size === facilitySummaries.length) {
      setExpandedFacilities(new Set());
    } else {
      setExpandedFacilities(new Set(facilitySummaries.map(f => f.facility_name)));
    }
  };

  // Switch to block inspector for a selected device directly from the facility sub-list
  const inspectDeviceBlocks = (devId: string) => {
    setSelectedDevice(devId);
    setActiveTab('blocks');
  };

  // Filter facilities by search query
  const filteredFacilities = useMemo(() => {
    if (!searchQuery.trim()) return facilitySummaries;
    const query = searchQuery.toLowerCase();
    return facilitySummaries.filter(fac => 
      fac.facility_name.toLowerCase().includes(query) || 
      fac.devices.some(d => d.device_id.toLowerCase().includes(query))
    );
  }, [facilitySummaries, searchQuery]);

  // Download simple aggregate report for the day
  const handleExportCSV = () => {
    if (facilitySummaries.length === 0) return;
    const headers = ["Facility Name", "Total Devices", "Paired Devices", "Active Devices", "DAR Rate %", "Avg Vitals Computed", "Avg Occupancy Hours", "Avg Upload Hours"];
    const csvRows = [
      headers.join(","),
      ...facilitySummaries.map(f => [
        `"${f.facility_name}"`,
        f.totalDevices,
        f.pairedDevicesCount,
        f.activeDevicesCount,
        f.darRate.toFixed(1),
        Math.round(f.avgVitals),
        f.avgOccupiedHours.toFixed(2),
        f.avgUploadHours.toFixed(2)
      ].join(","))
    ];

    const blob = new Blob([csvRows.join("\n")], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Facility_DAR_Summary_${selectedDate}.csv`;
    a.click();
  };

  // Helper to render simple, beautiful diagnostic badge for root causes
  const renderSimpleRcaBadge = (rcaCode?: string) => {
    const code = rcaCode || 'NO_ISSUE';
    switch (code) {
      case 'NO_ISSUE':
        return (
          <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            No Issue
          </span>
        );
      case 'UNPAIRED':
        return (
          <span className="inline-flex items-center gap-1 bg-rose-500/15 text-rose-300 border border-rose-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            Unpaired
          </span>
        );
      case 'DEVICE_OFFLINE':
        return (
          <span className="inline-flex items-center gap-1 bg-red-500/15 text-red-300 border border-red-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            Device Offline
          </span>
        );
      case 'INTERMITTENT_CONNECTIVITY':
        return (
          <span className="inline-flex items-center gap-1 bg-amber-500/15 text-amber-300 border border-amber-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            Intermittent Conn
          </span>
        );
      case 'BED_UNOCCUPIED':
        return (
          <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-400 border border-slate-700 text-[10px] px-2 py-0.5 rounded-md">
            Bed Unoccupied
          </span>
        );
      case 'LOW_CONFIDENCE_VITALS':
        return (
          <span className="inline-flex items-center gap-1 bg-purple-500/15 text-purple-300 border border-purple-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            Low Conf Vitals
          </span>
        );
      case 'NO_VITALS_COMPUTED':
        return (
          <span className="inline-flex items-center gap-1 bg-orange-500/15 text-orange-300 border border-orange-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            No Vitals
          </span>
        );
      case 'SPARSE_VITALS':
        return (
          <span className="inline-flex items-center gap-1 bg-yellow-500/15 text-yellow-300 border border-yellow-500/20 text-[10px] font-bold px-2 py-0.5 rounded-md">
            Sparse Vitals
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-300 border border-slate-700 text-[10px] px-2 py-0.5 rounded-md font-mono">
            {code}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans">
      
      {/* Super Simple Navigation Header */}
      <header className="bg-slate-800/90 border-b border-slate-700 sticky top-0 z-50 backdrop-blur px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="bg-slate-700 hover:bg-slate-650 text-slate-300 p-2 rounded-xl border border-slate-600 transition"
            title="Back to Hub"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-white tracking-tight flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyan-400" />
              Device Activity Rate (DAR) Dashboard
            </h1>
            <p className="text-xs text-slate-400">
              Clean, automated 6-Hour window activity audits by Facility and Device
            </p>
          </div>
        </div>

        {/* Global Nav Toggles & Sync Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-slate-950 border border-slate-750 rounded-xl p-1 text-xs">
            <button
              onClick={() => setActiveTab('facilities')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'facilities' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Facility DAR Summary
            </button>
            <button
              onClick={() => setActiveTab('blocks')}
              className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'blocks' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Device 6-Hour Blocks
            </button>
          </div>

          <button
            onClick={() => setShowBulkSyncModal(true)}
            className="bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold px-3 py-2 rounded-lg transition border border-slate-600 flex items-center gap-1.5"
            title="Manually ingest telemetry ranges"
          >
            <Database className="w-3.5 h-3.5 text-cyan-400" />
            Bulk Ingest Sync
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">

        {/* Filter Toolbar */}
        <div className="bg-slate-800/80 border border-slate-700/60 rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 shadow-lg backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Target Date Picker */}
            <div className="flex items-center gap-2 bg-slate-950 border border-slate-750 rounded-xl px-3 py-2 text-sm w-full sm:w-auto">
              <Calendar className="w-4 h-4 text-cyan-400" />
              <span className="text-slate-400 text-xs">Date:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-white focus:outline-none font-mono text-xs w-full sm:w-auto cursor-pointer"
              />
            </div>

            {/* Quick Presets for dates */}
            <div className="hidden sm:flex items-center gap-1 text-xs">
              <button
                onClick={() => {
                  const yesterday = new Date();
                  yesterday.setDate(yesterday.getDate() - 1);
                  setSelectedDate(yesterday.toISOString().split('T')[0]);
                }}
                className="px-2.5 py-1 bg-slate-900 border border-slate-750 hover:bg-slate-800 rounded text-[11px] font-medium"
              >
                Yesterday
              </button>
              <button
                onClick={() => {
                  const today = new Date();
                  setSelectedDate(today.toISOString().split('T')[0]);
                }}
                className="px-2.5 py-1 bg-slate-900 border border-slate-750 hover:bg-slate-800 rounded text-[11px] font-medium"
              >
                Today
              </button>
            </div>
          </div>

          {/* Tab Specific Extra Filter / Button */}
          <div className="w-full md:w-auto flex items-center gap-3 justify-end">
            {activeTab === 'facilities' ? (
              <>
                {/* Search Bar */}
                <div className="relative w-full sm:w-60">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Facility or Device ID..."
                    className="w-full bg-slate-950 border border-slate-750 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <button
                  onClick={handleExportCSV}
                  disabled={facilitySummaries.length === 0}
                  className="bg-slate-700 hover:bg-slate-650 disabled:opacity-50 text-slate-200 text-xs font-bold px-3.5 py-2.5 rounded-xl border border-slate-600 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  Export CSV
                </button>
              </>
            ) : (
              /* Device Block selector */
              <div className="flex items-center gap-2 bg-slate-950 border border-slate-750 rounded-xl px-3 py-1.5 text-sm w-full sm:w-auto">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span className="text-slate-400 text-xs">Device:</span>
                <select
                  value={selectedDevice}
                  onChange={(e) => setSelectedDevice(e.target.value)}
                  className="bg-transparent text-white font-mono text-xs focus:outline-none cursor-pointer max-w-[160px]"
                >
                  {availableDevices.map(d => (
                    <option key={d} value={d} className="bg-slate-900 text-white font-mono">{d}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* ----------------- TAB 1: FACILITY DAR SUMMARY ----------------- */}
        {activeTab === 'facilities' && (
          <div className="space-y-4">
            
            {/* Accordion toggle stats banner */}
            <div className="flex items-center justify-between text-xs px-2 text-slate-400">
              <p>
                Showing <strong className="text-slate-200">{filteredFacilities.length}</strong> facilities with device logs in database.
              </p>
              <button
                onClick={handleToggleAllFacilities}
                className="text-cyan-400 hover:underline font-bold"
              >
                {expandedFacilities.size === filteredFacilities.length ? 'Collapse All' : 'Expand All'}
              </button>
            </div>

            {loadingAll ? (
              <div className="py-24 bg-slate-800/40 rounded-2xl border border-slate-800/80 text-center flex flex-col items-center justify-center gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-cyan-400" />
                <p className="text-sm font-medium text-slate-300">Loading daily facility telemetry records...</p>
              </div>
            ) : filteredFacilities.length === 0 ? (
              <div className="py-20 bg-slate-800/40 rounded-2xl border border-slate-800/80 text-center p-8 max-w-xl mx-auto space-y-4">
                <Building2 className="w-12 h-12 text-slate-600 mx-auto" />
                <h3 className="text-base font-bold text-slate-200">No Facility Records For This Date</h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  No calculated device activity exists in the SQLite database for <strong className="text-white">{selectedDate}</strong>.
                  You can ingest telemetry for this date range using the "Bulk Ingest Sync" or trigger computation on individual devices in the blocks tab.
                </p>
                <div className="flex justify-center gap-3">
                  <button
                    onClick={() => {
                      const today = new Date();
                      setSelectedDate(today.toISOString().split('T')[0]);
                    }}
                    className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-xl text-xs font-bold border border-slate-600 transition"
                  >
                    Check Today
                  </button>
                  <button
                    onClick={() => setShowBulkSyncModal(true)}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow"
                  >
                    Trigger Ingest Process
                  </button>
                </div>
              </div>
            ) : (
              /* Facility Accordion List */
              <div className="space-y-3.5">
                {filteredFacilities.map((fac) => {
                  const isExpanded = expandedFacilities.has(fac.facility_name);
                  const dar = fac.darRate;

                  // Define DAR status badge color
                  let darColor = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";
                  let darProgressColor = "bg-emerald-500";
                  if (dar < 50) {
                    darColor = "text-red-400 border-red-500/30 bg-red-500/10";
                    darProgressColor = "bg-red-500";
                  } else if (dar < 85) {
                    darColor = "text-amber-400 border-amber-500/30 bg-amber-500/10";
                    darProgressColor = "bg-amber-500";
                  }

                  return (
                    <div 
                      key={fac.facility_name}
                      className="bg-slate-800/70 border border-slate-700/80 rounded-2xl overflow-hidden shadow-md hover:border-slate-600 transition-all"
                    >
                      {/* Accordion Header Row */}
                      <div 
                        onClick={() => toggleFacilityExpand(fac.facility_name)}
                        className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer select-none bg-gradient-to-r hover:from-slate-750 hover:to-slate-800 transition-all"
                      >
                        {/* Facility Title and core info */}
                        <div className="flex items-start gap-3">
                          <div className="p-2.5 bg-slate-900 border border-slate-700 rounded-xl text-cyan-400">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="font-bold text-white text-base leading-tight hover:text-cyan-300 transition-colors">
                              {fac.facility_name}
                            </h3>
                            <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                              <span className="flex items-center gap-1 font-mono">
                                <Cpu className="w-3 h-3 text-slate-500" />
                                {fac.totalDevices} Devices
                              </span>
                              <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                              <span>
                                Paired: <strong className="text-slate-300 font-mono">{fac.pairedDevicesCount}</strong>
                              </span>
                              <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                              <span>
                                Active: <strong className="text-emerald-400 font-mono">{fac.activeDevicesCount}</strong>
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* DAR Performance Badge & Averages */}
                        <div className="flex flex-wrap items-center gap-4 sm:gap-6 lg:justify-end text-xs">
                          {/* Averages Summary */}
                          <div className="grid grid-cols-3 gap-3 sm:gap-4 bg-slate-900/60 border border-slate-750 px-3.5 py-1.5 rounded-xl text-[11px] font-mono text-slate-300">
                            <div>
                              <span className="text-slate-500 block text-[9px] uppercase font-bold">Avg Vitals</span>
                              <span className="font-bold text-emerald-400">{Math.round(fac.avgVitals).toLocaleString()}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[9px] uppercase font-bold">Occupied</span>
                              <span className="font-bold text-cyan-400">{fac.avgOccupiedHours.toFixed(1)}h</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block text-[9px] uppercase font-bold">Uploaded</span>
                              <span className="font-bold text-indigo-400">{fac.avgUploadHours.toFixed(1)}h</span>
                            </div>
                          </div>

                          {/* DAR Progress Bar and Percent */}
                          <div className="flex items-center gap-3">
                            <div className="w-24 bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-750 hidden sm:block">
                              <div className={`h-full ${darProgressColor}`} style={{ width: `${dar}%` }}></div>
                            </div>
                            <div className={`border font-bold text-xs px-3 py-1 rounded-lg flex items-center gap-1 shadow-sm font-mono ${darColor}`}>
                              DAR: {dar.toFixed(1)}%
                            </div>
                          </div>

                          {/* Expand chevron */}
                          <div className="text-slate-400 p-1">
                            {isExpanded ? <ChevronUp className="w-4 h-4 text-cyan-400" /> : <ChevronDown className="w-4 h-4" />}
                          </div>
                        </div>
                      </div>

                      {/* Expanded Device List Accordion */}
                      {isExpanded && (
                        <div className="border-t border-slate-700/60 bg-slate-900/30 p-4 sm:p-5">
                          <div className="overflow-x-auto rounded-xl border border-slate-700/50 bg-slate-900/40">
                            <table className="w-full text-left text-xs text-slate-300">
                              <thead className="bg-slate-950 text-slate-400 text-[10px] uppercase tracking-wider font-bold border-b border-slate-700/60">
                                <tr>
                                  <th className="py-3 px-4">Device ID</th>
                                  <th className="py-3 px-4">Model</th>
                                  <th className="py-3 px-4 text-center">Status</th>
                                  <th className="py-3 px-4 text-right">Vitals Records</th>
                                  <th className="py-3 px-4 text-right">Occupancy Hours</th>
                                  <th className="py-3 px-4 text-right">Upload Hours</th>
                                  <th className="py-3 px-4 text-center">Operational Issue (RCA)</th>
                                  <th className="py-3 px-4 text-center">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800 font-mono">
                                {fac.devices.map((dev) => (
                                  <tr key={dev.device_id} className="hover:bg-slate-800/40 transition-all">
                                    <td className="py-2.5 px-4 font-bold text-white text-xs">{dev.device_id}</td>
                                    <td className="py-2.5 px-4 text-[11px] text-slate-400">{dev.model}</td>
                                    
                                    {/* Connectivity/Pairing States */}
                                    <td className="py-2.5 px-4 text-center text-[10px] font-sans">
                                      <div className="flex items-center justify-center gap-1.5">
                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          dev.isPaired ? 'bg-purple-500/10 text-purple-300 border border-purple-500/20' : 'bg-slate-800 text-slate-500'
                                        }`}>
                                          {dev.isPaired ? 'Paired' : 'Unpaired'}
                                        </span>
                                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                          dev.isActive ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-800 text-slate-500'
                                        }`}>
                                          {dev.isActive ? 'Active' : 'Idle'}
                                        </span>
                                      </div>
                                    </td>

                                    {/* Aggregates */}
                                    <td className={`py-2.5 px-4 text-right text-xs font-bold ${dev.totalVitals > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                                      {dev.totalVitals.toLocaleString()}
                                    </td>
                                    <td className={`py-2.5 px-4 text-right text-xs ${dev.totalOccupiedMins > 0 ? 'text-cyan-400' : 'text-slate-500'}`}>
                                      {(dev.totalOccupiedMins / 60).toFixed(1)}h
                                    </td>
                                    <td className={`py-2.5 px-4 text-right text-xs ${dev.totalUploadMins > 0 ? 'text-indigo-400' : 'text-slate-500'}`}>
                                      {(dev.totalUploadMins / 60).toFixed(1)}h
                                    </td>

                                    {/* RCA Diagnostic Status */}
                                    <td className="py-2.5 px-4 text-center font-sans">
                                      <div className="flex flex-wrap justify-center gap-1 max-w-[180px] mx-auto">
                                        {dev.rcaList.length === 0 ? (
                                          <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                            Healthy
                                          </span>
                                        ) : (
                                          dev.rcaList.slice(0, 2).map(rc => (
                                            <span key={rc} className="bg-amber-500/10 text-amber-300 border border-amber-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded">
                                              {rc.replace('_', ' ')}
                                            </span>
                                          ))
                                        )}
                                      </div>
                                    </td>

                                    {/* Switch to detailed 6-hour blocks */}
                                    <td className="py-2.5 px-4 text-center font-sans">
                                      <button
                                        onClick={() => inspectDeviceBlocks(dev.device_id)}
                                        className="bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold px-2 py-1 rounded transition flex items-center gap-1 mx-auto cursor-pointer"
                                      >
                                        Inspect Blocks
                                        <ArrowRight className="w-3 h-3" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ----------------- TAB 2: DETAILED DEVICE 6-HOUR BLOCKS ----------------- */}
        {activeTab === 'blocks' && (
          <div className="space-y-6">

            {/* Core Diagnostics Table Card */}
            <div className="bg-slate-800/80 border border-slate-700/60 rounded-2xl p-5 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-700/50 pb-4">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Clock className="w-5 h-5 text-cyan-400" />
                    6-Hour Compliance Blocks Analysis
                    <span className="text-xs font-mono font-normal text-slate-400 ml-1.5">
                      (Device: <strong className="text-white">{selectedDevice}</strong> on <strong className="text-white">{selectedDate}</strong>)
                    </span>
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  {recomputingSingle ? (
                    <button
                      disabled
                      className="bg-slate-750 text-slate-400 px-3.5 py-2 rounded-xl text-xs font-bold border border-slate-700 flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Computing live logs...
                    </button>
                  ) : (
                    <button
                      onClick={handleRecomputeSingle}
                      disabled={loadingSingle}
                      className="bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-xl text-xs font-bold border border-cyan-500 transition shadow-md flex items-center gap-1.5 cursor-pointer"
                      title="Fetch live postcompute and pairing files to recalculate blocks"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Recompute Blocks
                    </button>
                  )}
                </div>
              </div>

              {error && (
                <div className="bg-red-950/60 border border-red-500/40 text-red-200 p-4 rounded-xl text-xs flex items-center gap-2">
                  <XCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {loadingSingle ? (
                <div className="py-20 text-center text-slate-400 flex flex-col items-center gap-3">
                  <RefreshCw className="w-7 h-7 animate-spin text-cyan-400" />
                  <p className="text-xs font-medium">Reading compliance records from database...</p>
                </div>
              ) : singleDeviceRecords.length === 0 ? (
                <div className="py-16 text-center bg-slate-900/50 rounded-xl border border-slate-750 p-8 space-y-4 max-w-lg mx-auto">
                  <Activity className="w-10 h-10 text-slate-600 mx-auto" />
                  <h4 className="text-sm font-bold text-slate-200">No Block Data Points Extracted</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    No 6-hour block records exist in local storage for device <strong className="text-white">{selectedDevice}</strong> on <strong className="text-white">{selectedDate}</strong>.
                    You can trigger an automated analytical run across live API telemetry for this period right now.
                  </p>
                  <button
                    onClick={handleRecomputeSingle}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white px-4 py-2 rounded-xl font-bold text-xs transition shadow-md inline-flex items-center gap-1.5"
                  >
                    <Zap className="w-4 h-4" /> Run Live Calculations
                  </button>
                </div>
              ) : (
                /* Sleek 6-Hour Block Table */
                <div className="overflow-x-auto rounded-xl border border-slate-700/60">
                  <table className="w-full text-left text-sm text-slate-200">
                    <thead className="text-[10px] uppercase bg-slate-900 text-slate-400 border-b border-slate-700 font-bold tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Device ID</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-center">6-Hour Compliance Interval</th>
                        <th className="py-3 px-4 text-right">Vitals Computed</th>
                        <th className="py-3 px-4 text-right">Bed Occupancy (Minutes)</th>
                        <th className="py-3 px-4 text-right">Data Upload (Minutes)</th>
                        <th className="py-3 px-4 text-center">Online Status</th>
                        <th className="py-3 px-4 text-center">Paired Status</th>
                        <th className="py-3 px-4 text-center">Operational Health Diagnostic (RCA)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-750 font-mono text-xs bg-slate-800/40">
                      {singleDeviceRecords.map((r, idx) => (
                        <tr key={idx} className="hover:bg-slate-750/30 transition-colors">
                          <td className="py-3 px-4 font-bold text-white">{r.device_id}</td>
                          <td className="py-3 px-4 text-slate-300">{r.date}</td>
                          <td className="py-3 px-4 text-center">
                            <span className="bg-slate-950 px-2.5 py-1 rounded text-cyan-300 font-bold border border-slate-750">
                              {r.hour === 0 ? "00:00 - 06:00" :
                               r.hour === 6 ? "06:00 - 12:00" :
                               r.hour === 12 ? "12:00 - 18:00" :
                               r.hour === 18 ? "18:00 - 24:00" :
                               `${r.hour.toString().padStart(2, '0')}:00`}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className={`font-bold ${r.vital_count > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                              {r.vital_count}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className={`font-bold ${r.occupied_minutes > 0 ? 'text-cyan-400' : 'text-slate-500'}`}>
                              {r.occupied_minutes.toFixed(1)} / 360
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span className={`font-bold ${r.upload_minutes > 0 ? 'text-indigo-300' : 'text-slate-500'}`}>
                              {r.upload_minutes.toFixed(1)} / 360
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center font-sans">
                            {r.online ? (
                              <span className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                <Check className="w-3 h-3" /> Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-500 border border-slate-700 text-[10px] px-2 py-0.5 rounded-full">
                                Offline
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center font-sans">
                            {r.paired ? (
                              <span className="inline-flex items-center gap-1 bg-purple-500/15 text-purple-300 border border-purple-500/20 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                <Check className="w-3 h-3" /> Paired
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-slate-800 text-slate-500 border border-slate-700 text-[10px] px-2 py-0.5 rounded-full">
                                Unpaired
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center font-sans">
                            {renderSimpleRcaBadge(r.rca)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Selector Presets helper bar */}
            <div className="bg-slate-800/50 border border-slate-750 rounded-xl p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400 font-medium mr-1 flex items-center gap-1">
                <Cpu className="w-3 h-3 text-cyan-400" />
                Quick Presets:
              </span>
              {PRESET_DEVICES.map(dev => (
                <button
                  key={dev}
                  onClick={() => setSelectedDevice(dev)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-mono font-medium border transition ${
                    selectedDevice === dev
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/60 font-bold'
                      : 'bg-slate-900/60 text-slate-400 border-slate-700 hover:text-slate-200 hover:border-slate-600'
                  }`}
                >
                  {dev}
                </button>
              ))}
            </div>
          </div>
        )}

      </main>

      {/* Bulk Sync Modal */}
      <BulkSyncModal
        isOpen={showBulkSyncModal}
        onClose={() => setShowBulkSyncModal(false)}
        onSyncComplete={() => {
          fetchSummary();
          fetchAllDateRecords(selectedDate);
          if (selectedDevice) {
            fetchSingleDeviceRecords(selectedDevice, selectedDate);
          }
        }}
      />
    </div>
  );
}
