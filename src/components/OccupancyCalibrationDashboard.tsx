import React, { useState, useEffect, useMemo } from "react";
import { 
  Activity, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Database, 
  Search, 
  Filter, 
  X, 
  Calendar,
  Layers,
  Bed,
  UserCheck,
  Zap,
  Clock,
  ChevronRight,
  BarChart3,
  PieChart,
  ShieldAlert,
  Wifi,
  WifiOff,
  Building2,
  TrendingUp,
  FileText
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  BarChart, 
  Bar, 
  PieChart as RechartsPieChart, 
  Pie, 
  Cell, 
  Legend 
} from "recharts";
import { FACILITY_LIST } from "../constants";

interface DeviceItem {
  orgId: string;
  group: string;
  facilityName: string;
  dozeeDevice: string;
  deviceNumber: string;
  clientId: string;
  roomNo: string;
  ward: string;
  demoCommercial: string;
  installationDate: string;
  progress: string;
  recorderId: string;
  isPaired?: boolean;
  pairedUser?: string;
  pairedAt?: string;
}

interface EstimatorLog {
  id: string | number;
  body_device_id: string;
  body_log_label: string;
  body_created_at: string;
  body_log_data_devicename: string;
  body_user_id: string;
  body_organization_id: string;
  body_log_summary: string;
}

export default function OccupancyCalibrationDashboard() {
  // Facility / Org Selection
  const [selectedOrgId, setSelectedOrgId] = useState<string>(
    FACILITY_LIST[0]?.id || "90409a9f-2ca6-48b2-baad-e69705a3e6c0"
  );

  const selectedOrgName = useMemo(() => {
    return FACILITY_LIST.find(f => f.id === selectedOrgId)?.name || "Select Facility";
  }, [selectedOrgId]);

  // Time Range Filter
  const [timeRange, setTimeRange] = useState<"24h" | "7d" | "30d">("24h");

  // App States
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [logs, setLogs] = useState<EstimatorLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(false);

  // Search & Filtering
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [wardFilter, setWardFilter] = useState<string>("ALL");
  const [logSearchQuery, setLogSearchQuery] = useState<string>("");
  const [selectedLogLabel, setSelectedLogLabel] = useState<string>("ALL");

  // Selection Detail Drawer
  const [selectedDeviceNum, setSelectedDeviceNum] = useState<string | null>(null);
  const [selectedLogDetail, setSelectedLogDetail] = useState<EstimatorLog | null>(null);

  // Fetch Dashboard Analytics Data
  const loadDashboardData = async (orgId: string) => {
    setLoading(true);
    try {
      // 1. Fetch raw devices belonging to this organization
      const devicesRes = await fetch(`/api/org-devices?orgIds=${orgId}`);
      const devicesData: DeviceItem[] = devicesRes.ok ? await devicesRes.json() : [];
      setDevices(devicesData);

      // 2. Fetch all logs for this organization
      const logsRes = await fetch(`/api/occupancy/logs?orgId=${orgId}`);
      if (logsRes.ok) {
        const logsData = await logsRes.json();
        setLogs(logsData);
      } else {
        setLogs([]);
      }
    } catch (err: any) {
      console.error("Failed to load occupancy analytics:", err);
    } finally {
      setLoading(false);
    }
  };

  // Run initial fetch when facility changes
  useEffect(() => {
    loadDashboardData(selectedOrgId);
  }, [selectedOrgId]);

  // Auto-refresh interval (every 30s)
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      loadDashboardData(selectedOrgId);
    }, 30000);
    return () => clearInterval(interval);
  }, [autoRefresh, selectedOrgId]);

  // Filter logs based on time range
  const filteredTimeLogs = useMemo(() => {
    const now = Date.now();
    let cutoff = now - 24 * 3600 * 1000; // 24h default
    if (timeRange === "7d") cutoff = now - 7 * 24 * 3600 * 1000;
    if (timeRange === "30d") cutoff = now - 30 * 24 * 3600 * 1000;

    return logs.filter(log => {
      const logTs = new Date(log.body_created_at).getTime();
      return logTs >= cutoff;
    });
  }, [logs, timeRange]);

  // Process Device Occupancy Statuses & Analytics
  const analyzedDevices = useMemo(() => {
    const logsByDevice: Record<string, EstimatorLog[]> = {};
    
    logs.forEach(log => {
      const matchingDev = devices.find(d => 
        (d.deviceNumber && d.deviceNumber.toLowerCase() === log.body_device_id?.toLowerCase()) || 
        (d.deviceNumber && d.deviceNumber.toLowerCase() === log.body_log_data_devicename?.toLowerCase()) ||
        (d.recorderId && d.recorderId.toLowerCase() === log.body_device_id?.toLowerCase()) ||
        (d.recorderId && d.recorderId.toLowerCase() === log.body_log_data_devicename?.toLowerCase())
      );
      const devKey = matchingDev ? matchingDev.deviceNumber : (log.body_log_data_devicename || log.body_device_id);
      if (devKey) {
        if (!logsByDevice[devKey]) {
          logsByDevice[devKey] = [];
        }
        logsByDevice[devKey].push(log);
      }
    });

    return devices.map(dev => {
      const devLogs = logsByDevice[dev.deviceNumber] || [];
      const sortedLogs = [...devLogs].sort((a, b) => {
        return new Date(a.body_created_at).getTime() - new Date(b.body_created_at).getTime();
      });

      const latestLog = sortedLogs[sortedLogs.length - 1];

      // Determine current occupancy status
      let currentStatus: "IN_BED" | "OUT_OF_BED" | "BED_EXIT_WARNING" | "DISCONNECTED" | "MONITORING" = "MONITORING";
      
      if (latestLog) {
        const labelLower = (latestLog.body_log_label || "").toLowerCase();
        const summaryLower = (latestLog.body_log_summary || "").toLowerCase();

        if (labelLower.includes("in bed") || labelLower.includes("in_bed") || summaryLower.includes("in bed")) {
          currentStatus = "IN_BED";
        } else if (labelLower.includes("out of bed") || labelLower.includes("out_of_bed") || summaryLower.includes("out of bed")) {
          currentStatus = "OUT_OF_BED";
        } else if (labelLower.includes("warning") || labelLower.includes("bed exit") || summaryLower.includes("warning")) {
          currentStatus = "BED_EXIT_WARNING";
        } else if (labelLower.includes("disconnect") || summaryLower.includes("disconnect")) {
          currentStatus = "DISCONNECTED";
        } else {
          // If latest log is telemetry or calibration, infer from summary
          if (summaryLower.includes("in-bed") || summaryLower.includes("occupied")) {
            currentStatus = "IN_BED";
          } else if (summaryLower.includes("unoccupied") || summaryLower.includes("vacant")) {
            currentStatus = "OUT_OF_BED";
          }
        }
      }

      // Event counts for this device
      const inBedEvents = devLogs.filter(l => l.body_log_label?.toLowerCase().includes("in bed")).length;
      const outOfBedEvents = devLogs.filter(l => l.body_log_label?.toLowerCase().includes("out of bed")).length;
      const warningEvents = devLogs.filter(l => l.body_log_label?.toLowerCase().includes("warning") || l.body_log_label?.toLowerCase().includes("exit")).length;

      return {
        ...dev,
        currentStatus,
        latestLog,
        totalLogsCount: devLogs.length,
        inBedEvents,
        outOfBedEvents,
        warningEvents,
        allLogs: sortedLogs
      };
    });
  }, [devices, logs]);

  // Overall KPI Metrics
  const stats = useMemo(() => {
    const totalDevices = analyzedDevices.length;
    const inBedCount = analyzedDevices.filter(d => d.currentStatus === "IN_BED").length;
    const outOfBedCount = analyzedDevices.filter(d => d.currentStatus === "OUT_OF_BED").length;
    const bedExitWarnings = filteredTimeLogs.filter(l => 
      l.body_log_label?.toLowerCase().includes("warning") || 
      l.body_log_label?.toLowerCase().includes("exit")
    ).length;
    const disconnectedCount = analyzedDevices.filter(d => d.currentStatus === "DISCONNECTED").length;

    const monitoredCount = inBedCount + outOfBedCount + analyzedDevices.filter(d => d.currentStatus === "MONITORING").length;
    const occupancyRate = monitoredCount > 0 ? (inBedCount / monitoredCount) * 100 : 0;

    return {
      totalDevices,
      inBedCount,
      outOfBedCount,
      bedExitWarnings,
      disconnectedCount,
      occupancyRate,
      totalEvents: filteredTimeLogs.length
    };
  }, [analyzedDevices, filteredTimeLogs]);

  // Available Wards for Filtering
  const availableWards = useMemo(() => {
    const wards = new Set<string>();
    devices.forEach(d => {
      if (d.ward) wards.add(d.ward);
    });
    return Array.from(wards);
  }, [devices]);

  // Filtered Monitored Devices List
  const filteredDevices = useMemo(() => {
    return analyzedDevices.filter(dev => {
      // Search
      const matchesSearch = !searchQuery || 
        dev.deviceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dev.clientId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dev.roomNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dev.ward.toLowerCase().includes(searchQuery.toLowerCase());

      // Status Filter
      const matchesStatus = statusFilter === "ALL" || dev.currentStatus === statusFilter;

      // Ward Filter
      const matchesWard = wardFilter === "ALL" || dev.ward === wardFilter;

      return matchesSearch && matchesStatus && matchesWard;
    });
  }, [analyzedDevices, searchQuery, statusFilter, wardFilter]);

  // Hourly Activity Trend Data for Recharts Area Chart (24-hour distribution)
  const hourlyTrendData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => {
      const hStr = i.toString().padStart(2, "0") + ":00";
      return {
        hour: hStr,
        inBed: 0,
        outOfBed: 0,
        warnings: 0
      };
    });

    filteredTimeLogs.forEach(log => {
      const date = new Date(log.body_created_at);
      const h = date.getHours();
      const labelLower = (log.body_log_label || "").toLowerCase();

      if (labelLower.includes("in bed") || labelLower.includes("in_bed")) {
        hours[h].inBed += 1;
      } else if (labelLower.includes("out of bed") || labelLower.includes("out_of_bed")) {
        hours[h].outOfBed += 1;
      } else if (labelLower.includes("warning") || labelLower.includes("exit")) {
        hours[h].warnings += 1;
      }
    });

    return hours;
  }, [filteredTimeLogs]);

  // Event Label Distribution for Pie Chart
  const eventDistributionData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredTimeLogs.forEach(log => {
      const label = log.body_log_label || "Telemetry Event";
      counts[label] = (counts[label] || 0) + 1;
    });

    const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#64748b"];

    return Object.keys(counts).map((key, index) => ({
      name: key,
      value: counts[key],
      color: COLORS[index % COLORS.length]
    }));
  }, [filteredTimeLogs]);

  // Ward Breakdown Data for Bar Chart
  const wardBreakdownData = useMemo(() => {
    const wardMap: Record<string, { ward: string; inBed: number; outOfBed: number; total: number }> = {};

    analyzedDevices.forEach(d => {
      const w = d.ward || "General Ward";
      if (!wardMap[w]) {
        wardMap[w] = { ward: w, inBed: 0, outOfBed: 0, total: 0 };
      }
      wardMap[w].total += 1;
      if (d.currentStatus === "IN_BED") wardMap[w].inBed += 1;
      if (d.currentStatus === "OUT_OF_BED") wardMap[w].outOfBed += 1;
    });

    return Object.values(wardMap);
  }, [analyzedDevices]);

  // Filtered Event Telemetry Stream Logs Table
  const filteredLogsStream = useMemo(() => {
    return filteredTimeLogs.filter(log => {
      const matchesSearch = !logSearchQuery || 
        log.body_device_id?.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        log.body_log_data_devicename?.toLowerCase().includes(logSearchQuery.toLowerCase()) ||
        log.body_log_summary?.toLowerCase().includes(logSearchQuery.toLowerCase());

      const matchesLabel = selectedLogLabel === "ALL" || log.body_log_label === selectedLogLabel;

      return matchesSearch && matchesLabel;
    }).slice(0, 100); // Display top 100 recent logs
  }, [filteredTimeLogs, logSearchQuery, selectedLogLabel]);

  // Distinct Log Labels
  const distinctLogLabels = useMemo(() => {
    const set = new Set<string>();
    logs.forEach(l => {
      if (l.body_log_label) set.add(l.body_log_label);
    });
    return Array.from(set);
  }, [logs]);

  // Active Device for Side Drawer
  const activeDeviceDetail = useMemo(() => {
    if (!selectedDeviceNum) return null;
    return analyzedDevices.find(d => d.deviceNumber === selectedDeviceNum);
  }, [selectedDeviceNum, analyzedDevices]);

  return (
    <div className="min-h-screen bg-[#fafafa] text-slate-800 p-6 md:p-8 font-sans transition-colors duration-200">
      
      {/* HEADER SECTION */}
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-emerald-100 text-emerald-800 rounded-lg shadow-xs">
              <Activity size={22} className="stroke-[2.5]" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Occupancy Analytics & Performance
            </h1>
            <span className="text-xs bg-emerald-100 text-emerald-800 font-mono px-2.5 py-0.5 rounded-full font-bold border border-emerald-200">
              Live Monitor
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1 font-normal">
            Real-time occupancy analytics, event telemetry streams, and algorithm performance metrics derived from system logs.
          </p>
        </div>

        {/* Dropdown & Actions Toolbar */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Facility Selector */}
          <div className="relative">
            <select
              id="facility-selector"
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="bg-white border border-slate-250 text-slate-700 py-2 pl-3 pr-8 rounded-lg text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-shadow shadow-xs cursor-pointer"
            >
              {FACILITY_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          {/* Time Window Selector */}
          <div className="flex items-center bg-white border border-slate-250 rounded-lg p-0.5 shadow-xs">
            <button
              onClick={() => setTimeRange("24h")}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                timeRange === "24h" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              24 Hours
            </button>
            <button
              onClick={() => setTimeRange("7d")}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                timeRange === "7d" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => setTimeRange("30d")}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${
                timeRange === "30d" ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              30 Days
            </button>
          </div>

          {/* Refresh Button */}
          <button
            id="refresh-button"
            onClick={() => loadDashboardData(selectedOrgId)}
            disabled={loading}
            className="p-2 bg-white hover:bg-slate-50 border border-slate-250 text-slate-600 rounded-lg shadow-xs hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer flex items-center justify-center gap-2"
            title="Refresh logs & status"
          >
            <RefreshCw size={16} className={`${loading ? "animate-spin text-emerald-600" : ""}`} />
            <span className="text-xs font-semibold hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI METRICS SUMMARY CARDS */}
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        
        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Monitored Beds</span>
            <Bed size={16} className="text-slate-400" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 tracking-tight">
            {loading ? "..." : stats.totalDevices}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 font-medium">{selectedOrgName}</div>
        </div>

        <div className="bg-white border border-emerald-200/80 bg-emerald-50/20 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-emerald-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Occupancy Rate</span>
            <TrendingUp size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-700 tracking-tight">
            {loading ? "..." : `${stats.occupancyRate.toFixed(1)}%`}
          </div>
          <div className="text-[10px] text-emerald-600/80 mt-1 font-medium">{stats.inBedCount} Currently In-Bed</div>
        </div>

        <div className="bg-white border border-blue-200/80 bg-blue-50/20 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-blue-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Out of Bed</span>
            <UserCheck size={16} className="text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-blue-700 tracking-tight">
            {loading ? "..." : stats.outOfBedCount}
          </div>
          <div className="text-[10px] text-blue-600/80 mt-1 font-medium">Beds Unoccupied</div>
        </div>

        <div className="bg-white border border-amber-200/80 bg-amber-50/20 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-amber-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Bed Exit Warnings</span>
            <ShieldAlert size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-amber-700 tracking-tight">
            {loading ? "..." : stats.bedExitWarnings}
          </div>
          <div className="text-[10px] text-amber-600/80 mt-1 font-medium">In selected timeframe</div>
        </div>

        <div className="bg-white border border-purple-200/80 bg-purple-50/20 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-purple-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Events</span>
            <Zap size={16} className="text-purple-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-purple-700 tracking-tight">
            {loading ? "..." : stats.totalEvents}
          </div>
          <div className="text-[10px] text-purple-600/80 mt-1 font-medium">System Telemetry Logs</div>
        </div>

        <div className="bg-white border border-rose-200/80 bg-rose-50/20 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-rose-600 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Disconnected</span>
            <WifiOff size={16} className="text-rose-600" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-rose-700 tracking-tight">
            {loading ? "..." : stats.disconnectedCount}
          </div>
          <div className="text-[10px] text-rose-600/80 mt-1 font-medium">Sensors Needing Check</div>
        </div>

      </div>

      {/* CHARTS & VISUALIZATIONS SECTION */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        
        {/* HOURLY OCCUPANCY TREND (Area Chart) */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 size={16} className="text-emerald-600" />
                  Hourly Occupancy Event Distribution
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  24-hour histogram of state transitions (In-Bed, Out-of-Bed, Bed Exit Alarms).
                </p>
              </div>
              <span className="text-[10px] font-bold font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                24H Distribution
              </span>
            </div>

            <div className="h-64 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourlyTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="inBedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.05}/>
                    </linearGradient>
                    <linearGradient id="outOfBedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="hour" tick={{ fontSize: 10, fill: "#64748b" }} interval={3} />
                  <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: "#0f172a", borderRadius: "8px", border: "none", color: "#fff", fontSize: "12px" }}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                  <Area type="monotone" dataKey="inBed" name="In-Bed Events" stroke="#10b981" fillOpacity={1} fill="url(#inBedGrad)" strokeWidth={2} />
                  <Area type="monotone" dataKey="outOfBed" name="Out-of-Bed Events" stroke="#3b82f6" fillOpacity={1} fill="url(#outOfBedGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* EVENT TYPE BREAKDOWN (Pie Chart) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
              <PieChart size={16} className="text-purple-600" />
              Event Label Distribution
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Breakdown of system events captured across devices.
            </p>

            <div className="h-52 w-full flex items-center justify-center">
              {eventDistributionData.length === 0 ? (
                <div className="text-xs text-slate-400 text-center">No log events in selected timeframe.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={eventDistributionData}
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {eventDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ backgroundColor: "#0f172a", borderRadius: "8px", border: "none", color: "#fff", fontSize: "12px" }}
                    />
                  </RechartsPieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 text-xs border-t pt-3 border-slate-100 max-h-24 overflow-y-auto">
            {eventDistributionData.map((item) => (
              <div key={item.name} className="flex items-center gap-1.5 truncate">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="text-slate-600 font-medium truncate">{item.name}:</span>
                <span className="font-bold text-slate-900 font-mono ml-auto">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* MONITORED DEVICES LIVE STATUS GRID */}
      <div className="max-w-7xl mx-auto bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden mb-8">
        
        {/* Table Toolbar */}
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row gap-4 items-center justify-between bg-slate-50/50">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers size={16} className="text-emerald-600" />
              Monitored Devices & Live Occupancy Telemetry
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live device status, latest recorded log, and event history per device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Search */}
            <div className="relative w-full md:w-56">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search Device, Room, Ward..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-250 rounded-lg py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5">
              <Filter size={12} className="text-slate-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white border border-slate-250 text-slate-700 py-1.5 px-2 rounded-lg text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="IN_BED">In-Bed Only</option>
                <option value="OUT_OF_BED">Out-of-Bed Only</option>
                <option value="BED_EXIT_WARNING">Bed Exit Warnings</option>
                <option value="DISCONNECTED">Disconnected</option>
              </select>
            </div>

            {/* Ward Filter */}
            {availableWards.length > 0 && (
              <div className="flex items-center gap-1.5">
                <select
                  value={wardFilter}
                  onChange={(e) => setWardFilter(e.target.value)}
                  className="bg-white border border-slate-250 text-slate-700 py-1.5 px-2 rounded-lg text-xs font-semibold focus:outline-none cursor-pointer"
                >
                  <option value="ALL">All Wards</option>
                  {availableWards.map(w => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Devices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/20">
                <th className="p-3.5 pl-4">Device ID</th>
                <th className="p-3.5">Location</th>
                <th className="p-3.5">Live Occupancy Status</th>
                <th className="p-3.5">Latest Recorded Event</th>
                <th className="p-3.5 text-center">In-Bed Events</th>
                <th className="p-3.5 text-center">Out-of-Bed Events</th>
                <th className="p-3.5 text-center">Total Logs</th>
                <th className="p-3.5 text-right pr-4">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center p-12 text-slate-400">
                    <RefreshCw size={24} className="animate-spin text-emerald-600 mx-auto mb-2" />
                    <span className="text-sm">Loading occupancy telemetry devices...</span>
                  </td>
                </tr>
              ) : filteredDevices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center p-12 text-slate-400">
                    <AlertCircle size={24} className="text-slate-300 mx-auto mb-2" />
                    <span className="text-sm">No devices found matching active filters.</span>
                  </td>
                </tr>
              ) : (
                filteredDevices.map((dev) => {
                  return (
                    <tr 
                      key={dev.deviceNumber} 
                      onClick={() => setSelectedDeviceNum(dev.deviceNumber)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      <td className="p-3.5 pl-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                          <span>{dev.deviceNumber}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-sans font-normal mt-0.5">
                          Client: {dev.clientId || "N/A"}
                        </div>
                      </td>

                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">
                          {dev.ward ? `Ward: ${dev.ward}` : "General Ward"}
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Room {dev.roomNo || "Unassigned"}
                        </div>
                      </td>

                      <td className="p-3.5">
                        {dev.currentStatus === "IN_BED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                            In-Bed
                          </span>
                        )}
                        {dev.currentStatus === "OUT_OF_BED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                            Out-of-Bed
                          </span>
                        )}
                        {dev.currentStatus === "BED_EXIT_WARNING" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 animate-pulse">
                            <ShieldAlert size={12} />
                            Bed Exit Warning
                          </span>
                        )}
                        {dev.currentStatus === "DISCONNECTED" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            <WifiOff size={12} />
                            Disconnected
                          </span>
                        )}
                        {dev.currentStatus === "MONITORING" && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                            <Activity size={12} />
                            Active Stream
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 max-w-xs truncate">
                        {dev.latestLog ? (
                          <div>
                            <span className="font-semibold text-slate-800 block truncate">
                              {dev.latestLog.body_log_label}
                            </span>
                            <span className="text-[10px] text-slate-400 block font-mono mt-0.5">
                              {new Date(dev.latestLog.body_created_at).toLocaleString()}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">No recent log telemetry</span>
                        )}
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-emerald-600">
                        {dev.inBedEvents}
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-blue-600">
                        {dev.outOfBedEvents}
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-slate-700">
                        {dev.totalLogsCount}
                      </td>

                      <td className="p-3.5 text-right pr-4">
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDeviceNum(dev.deviceNumber);
                          }}
                          className="px-2.5 py-1 rounded text-xs font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 transition-colors cursor-pointer"
                        >
                          View Logs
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

      {/* REAL-TIME PERFORMANCE LOG STREAM */}
      <div className="max-w-7xl mx-auto bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-50/50">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <FileText size={16} className="text-purple-600" />
              Occupancy Event & Telemetry Audit Log Stream
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live audit stream of system event logs generated by occupancy algorithms and telemetry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
            {/* Search inside logs */}
            <div className="relative w-full md:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search log text or Device ID..."
                value={logSearchQuery}
                onChange={(e) => setLogSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-250 rounded-lg py-1.5 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            {/* Event Label Filter */}
            <div className="flex items-center gap-1.5">
              <select
                value={selectedLogLabel}
                onChange={(e) => setSelectedLogLabel(e.target.value)}
                className="bg-white border border-slate-250 text-slate-700 py-1.5 px-2 rounded-lg text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="ALL">All Event Types</option>
                {distinctLogLabels.map(l => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Logs Table Stream */}
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider z-10">
              <tr>
                <th className="p-3 pl-4">Timestamp (UTC / Local)</th>
                <th className="p-3">Device ID</th>
                <th className="p-3">Event Label</th>
                <th className="p-3">Summary / Payload</th>
                <th className="p-3 text-right pr-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-mono">
              {filteredLogsStream.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center p-8 text-slate-400 font-sans">
                    No log events found for selected search filter.
                  </td>
                </tr>
              ) : (
                filteredLogsStream.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 pl-4 text-slate-500 text-[11px]">
                      {new Date(log.body_created_at).toLocaleString()}
                    </td>
                    <td className="p-3 font-bold text-slate-800">
                      {log.body_device_id || log.body_log_data_devicename}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {log.body_log_label}
                      </span>
                    </td>
                    <td className="p-3 text-slate-600 max-w-md truncate font-sans text-xs">
                      {log.body_log_summary || "No summary provided"}
                    </td>
                    <td className="p-3 text-right pr-4">
                      <button 
                        onClick={() => setSelectedLogDetail(log)}
                        className="px-2 py-0.5 rounded text-[10px] font-semibold text-purple-700 hover:bg-purple-50 border border-purple-200 transition-colors cursor-pointer font-sans"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DEVICE LOGS DRAWER MODAL */}
      <AnimatePresence>
        {activeDeviceDetail && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex justify-end">
            <motion.div 
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white w-full max-w-xl h-full shadow-2xl flex flex-col justify-between"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                    Occupancy Device Profile
                  </span>
                  <h2 className="text-xl font-bold text-slate-900 font-mono">
                    {activeDeviceDetail.deviceNumber}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ward {activeDeviceDetail.ward || "General"} • Room {activeDeviceDetail.roomNo || "N/A"}
                  </p>
                </div>
                <button 
                  onClick={() => setSelectedDeviceNum(null)}
                  className="p-2 hover:bg-slate-200 rounded-lg text-slate-500 transition-colors cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-6 flex-1 overflow-y-auto space-y-6">
                {/* Stats Summary */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-center">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Live Status</div>
                    <div className="text-sm font-bold text-slate-800 mt-1">
                      {activeDeviceDetail.currentStatus}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-center">
                    <div className="text-[10px] font-bold text-emerald-600 uppercase">In-Bed Events</div>
                    <div className="text-lg font-bold font-mono text-emerald-700 mt-0.5">
                      {activeDeviceDetail.inBedEvents}
                    </div>
                  </div>
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-center">
                    <div className="text-[10px] font-bold text-blue-600 uppercase">Out-of-Bed Events</div>
                    <div className="text-lg font-bold font-mono text-blue-700 mt-0.5">
                      {activeDeviceDetail.outOfBedEvents}
                    </div>
                  </div>
                </div>

                {/* Device History Logs */}
                <div>
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                    Historical Log Timeline ({activeDeviceDetail.allLogs.length})
                  </h3>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {activeDeviceDetail.allLogs.length === 0 ? (
                      <div className="text-xs text-slate-400 italic">No logs recorded for this device.</div>
                    ) : (
                      activeDeviceDetail.allLogs.map((l) => (
                        <div key={l.id} className="p-3 border border-slate-150 rounded-lg bg-slate-50 text-xs">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-slate-900">{l.body_log_label}</span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(l.body_created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-600 leading-relaxed font-sans text-xs">
                            {l.body_log_summary}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                <button 
                  onClick={() => setSelectedDeviceNum(null)}
                  className="px-4 py-2 bg-slate-200 text-slate-700 font-bold rounded-lg text-xs hover:bg-slate-300 transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* INSPECT LOG DETAIL MODAL */}
      <AnimatePresence>
        {selectedLogDetail && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-xl border border-slate-200 p-6 max-w-lg w-full shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                <h3 className="font-bold text-slate-900 text-sm">
                  Log Record Payload Details
                </h3>
                <button 
                  onClick={() => setSelectedLogDetail(null)}
                  className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3 text-xs font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px]">EVENT ID</span>
                  <span className="text-slate-800 font-bold">{selectedLogDetail.id}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">DEVICE ID</span>
                  <span className="text-slate-800 font-bold">{selectedLogDetail.body_device_id || selectedLogDetail.body_log_data_devicename}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">EVENT LABEL</span>
                  <span className="text-purple-700 font-bold">{selectedLogDetail.body_log_label}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">CREATED AT</span>
                  <span className="text-slate-800">{new Date(selectedLogDetail.body_created_at).toISOString()}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">SUMMARY</span>
                  <div className="p-3 bg-slate-100 rounded text-slate-800 font-sans leading-relaxed mt-1">
                    {selectedLogDetail.body_log_summary}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex justify-end">
                <button 
                  onClick={() => setSelectedLogDetail(null)}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
