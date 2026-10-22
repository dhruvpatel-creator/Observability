import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Terminal, 
  RefreshCw, 
  Trash2, 
  Download, 
  Search, 
  Filter, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  Database, 
  Server, 
  Activity, 
  Clock, 
  ArrowLeft,
  Copy,
  Check,
  Pause,
  Play,
  Flame,
  Globe
} from 'lucide-react';

interface ServerLogItem {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'request';
  source: 'SERVER' | 'HTTP' | 'FIREBASE' | 'CRON';
  message: string;
  details?: string;
}

interface FirebaseActivityLog {
  id: string;
  userId: string;
  email: string;
  activityType: string;
  details: string;
  timestamp: number;
}

interface LogsConsoleProps {
  onBack?: () => void;
}

export default function LogsConsole({ onBack }: LogsConsoleProps) {
  const [activeTab, setActiveTab] = useState<'combined' | 'server' | 'http' | 'firebase' | 'thresholds'>('combined');
  const [serverLogs, setServerLogs] = useState<ServerLogItem[]>([]);
  const [firebaseLogs, setFirebaseLogs] = useState<FirebaseActivityLog[]>([]);
  const [thresholdLogs, setThresholdLogs] = useState<any[]>([]);
  
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<string>('all');
  
  const [serverStats, setServerStats] = useState<{
    total: number;
    uptimeSeconds: number;
    memoryUsageMB: number;
    isQuotaExceeded: boolean;
  }>({
    total: 0,
    uptimeSeconds: 0,
    memoryUsageMB: 0,
    isQuotaExceeded: false
  });

  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const logsEndRef = useRef<HTMLDivElement>(null);

  // Fetch Server & Firebase Logs
  const fetchLogs = async () => {
    try {
      setIsLoading(true);

      // 1. Fetch Server Console & HTTP Logs
      const serverRes = await fetch(`/api/server-logs?limit=1000`);
      if (serverRes.ok) {
        const data = await serverRes.json();
        setServerLogs(data.logs || []);
        setServerStats({
          total: data.total || 0,
          uptimeSeconds: data.uptimeSeconds || 0,
          memoryUsageMB: data.memoryUsage?.heapUsed ? Math.round(data.memoryUsage.heapUsed / 1024 / 1024) : 0,
          isQuotaExceeded: !!data.isFirestoreQuotaExceeded
        });
      }

      // 2. Fetch Firebase Activity Analytics Logs
      const fbRes = await fetch(`/api/usage-analytics`);
      if (fbRes.ok) {
        const fbData = await fbRes.json();
        setFirebaseLogs(fbData.logs || []);
      }

      // 3. Fetch Firestore Threshold Logs
      const threshRes = await fetch(`/api/fsr-threshold-logs`);
      if (threshRes.ok) {
        const threshData = await threshRes.json();
        setThresholdLogs(Array.isArray(threshData) ? threshData : []);
      }
    } catch (err) {
      console.error('Failed to fetch system logs:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  // Auto Refresh Polling
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchLogs();
    }, 3500);
    return () => clearInterval(interval);
  }, [autoRefresh]);

  // Handle Clear Server Log Buffer
  const handleClearServerLogs = async () => {
    if (!window.confirm('Are you sure you want to clear the server log buffer?')) return;
    try {
      const res = await fetch('/api/clear-server-logs', { method: 'POST' });
      if (res.ok) {
        await fetchLogs();
      }
    } catch (err) {
      console.error('Failed to clear logs:', err);
    }
  };

  // Filtered logs calculation
  const filteredCombinedLogs = useMemo(() => {
    let result: Array<{
      id: string;
      timestamp: string | number;
      level: 'info' | 'warn' | 'error' | 'request';
      source: 'SERVER' | 'HTTP' | 'FIREBASE' | 'CRON';
      title: string;
      details?: string;
      rawObj?: any;
    }> = [];

    if (activeTab === 'combined' || activeTab === 'server' || activeTab === 'http') {
      serverLogs.forEach(s => {
        if (activeTab === 'server' && s.source !== 'SERVER' && s.source !== 'CRON') return;
        if (activeTab === 'http' && s.source !== 'HTTP') return;

        result.push({
          id: s.id,
          timestamp: s.timestamp,
          level: s.level,
          source: s.source,
          title: s.message,
          details: s.details,
          rawObj: s
        });
      });
    }

    if (activeTab === 'combined' || activeTab === 'firebase') {
      firebaseLogs.forEach(f => {
        result.push({
          id: f.id,
          timestamp: f.timestamp,
          level: 'info',
          source: 'FIREBASE',
          title: `[Firebase Activity] ${f.activityType} - ${f.email || f.userId}`,
          details: f.details,
          rawObj: f
        });
      });
    }

    if (activeTab === 'combined' || activeTab === 'thresholds') {
      thresholdLogs.forEach(t => {
        result.push({
          id: t.id || `thresh_${t.timestamp}`,
          timestamp: t.timestamp,
          level: 'warn',
          source: 'FIREBASE',
          title: `[Firestore FSR Threshold] Device ${t.deviceId || t.deviceName || 'Unknown'} baseline updated to ${t.baseline || t.FsrBaseline}`,
          details: `Updated by ${t.updatedBy || 'user'} | Threshold: ${t.threshold || t.FsrThreshold}`,
          rawObj: t
        });
      });
    }

    // Apply Level Filter
    if (selectedLevel !== 'all') {
      result = result.filter(item => item.level === selectedLevel);
    }

    // Apply Source Filter
    if (selectedSource !== 'all') {
      result = result.filter(item => item.source === selectedSource);
    }

    // Apply Search Query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(item => 
        item.title.toLowerCase().includes(query) || 
        (item.details && item.details.toLowerCase().includes(query)) ||
        (item.source && item.source.toLowerCase().includes(query)) ||
        (item.id && item.id.toLowerCase().includes(query))
      );
    }

    // Sort by timestamp desc
    return result.sort((a, b) => {
      const tsA = typeof a.timestamp === 'number' ? a.timestamp : new Date(a.timestamp).getTime();
      const tsB = typeof b.timestamp === 'number' ? b.timestamp : new Date(b.timestamp).getTime();
      return tsB - tsA;
    });
  }, [serverLogs, firebaseLogs, thresholdLogs, activeTab, selectedLevel, selectedSource, searchQuery]);

  // Statistics
  const errorCount = useMemo(() => {
    return serverLogs.filter(l => l.level === 'error').length;
  }, [serverLogs]);

  const warnCount = useMemo(() => {
    return serverLogs.filter(l => l.level === 'warn').length;
  }, [serverLogs]);

  // Format Uptime
  const formatUptime = (secs: number) => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (hrs > 0) return `${hrs}h ${mins}m ${s}s`;
    if (mins > 0) return `${mins}m ${s}s`;
    return `${s}s`;
  };

  // Copy to clipboard
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Export logs
  const handleExportJson = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(filteredCombinedLogs, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `system_logs_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportTxt = () => {
    const textContent = filteredCombinedLogs.map(l => {
      const ts = typeof l.timestamp === 'number' ? new Date(l.timestamp).toISOString() : l.timestamp;
      return `[${ts}] [${l.source}] [${l.level.toUpperCase()}] ${l.title} ${l.details ? ' | ' + l.details : ''}`;
    }).join('\n');

    const dataStr = "data:text/plain;charset=utf-8," + encodeURIComponent(textContent);
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `system_logs_${new Date().toISOString().split('T')[0]}.txt`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-zinc-950">
      {/* Top Bar Header */}
      <header className="bg-zinc-900 border-b border-zinc-800/80 px-6 py-4 sticky top-0 z-50 backdrop-blur-md bg-zinc-900/90">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          
          <div className="flex items-center gap-3">
            <button
              onClick={onBack || (() => { window.location.pathname = '/'; })}
              className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white transition-all cursor-pointer border border-zinc-700/60 flex items-center gap-1.5 text-xs font-bold"
              title="Return to Main Hub"
            >
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>

            <div className="h-6 w-px bg-zinc-800 hidden sm:block" />

            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Terminal size={20} />
              </div>
              <div>
                <h1 className="text-base font-bold text-white flex items-center gap-2 tracking-tight">
                  Server & Firebase Logs Console
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                    LIVE TELEMETRY
                  </span>
                </h1>
                <p className="text-xs text-zinc-400">
                  Real-time Node server output, Express HTTP routes, and Firebase Audit streams
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {/* Uptime */}
            <div className="px-3 py-1.5 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center gap-2 font-mono">
              <Clock size={14} className="text-cyan-400" />
              <span className="text-zinc-400">Uptime:</span>
              <span className="font-bold text-zinc-200">{formatUptime(serverStats.uptimeSeconds)}</span>
            </div>

            {/* RAM Usage */}
            <div className="px-3 py-1.5 rounded-xl bg-zinc-800/80 border border-zinc-700/60 flex items-center gap-2 font-mono">
              <Server size={14} className="text-emerald-400" />
              <span className="text-zinc-400">Heap RAM:</span>
              <span className="font-bold text-zinc-200">{serverStats.memoryUsageMB} MB</span>
            </div>

            {/* Firebase Quota */}
            <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-1.5 font-mono text-[11px] font-bold ${
              serverStats.isQuotaExceeded 
                ? 'bg-amber-950/40 text-amber-300 border-amber-800/80'
                : 'bg-emerald-950/40 text-emerald-300 border-emerald-800/80'
            }`}>
              <Flame size={14} className={serverStats.isQuotaExceeded ? 'text-amber-400 animate-pulse' : 'text-emerald-400'} />
              <span>{serverStats.isQuotaExceeded ? 'Firestore Quota Exceeded (Fallback Active)' : 'Firestore Sync Normal'}</span>
            </div>
          </div>

        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-5">
        
        {/* Controls Header & Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-zinc-900/60 p-4 rounded-2xl border border-zinc-800/80 backdrop-blur-sm">
          
          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
            {[
              { id: 'combined', label: 'All Streams', count: filteredCombinedLogs.length, icon: Activity },
              { id: 'server', label: 'Server Console', count: serverLogs.filter(l => l.source === 'SERVER' || l.source === 'CRON').length, icon: Server },
              { id: 'http', label: 'HTTP Requests', count: serverLogs.filter(l => l.source === 'HTTP').length, icon: Globe },
              { id: 'firebase', label: 'Firebase Activity', count: firebaseLogs.length, icon: Flame },
              { id: 'thresholds', label: 'FSR Thresholds', count: thresholdLogs.length, icon: Database },
            ].map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                    isActive 
                      ? 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/20' 
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                    isActive ? 'bg-zinc-950/20 text-zinc-950' : 'bg-zinc-800 text-zinc-400'
                  }`}>
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            
            {/* Auto Refresh Toggle */}
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer ${
                autoRefresh 
                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-800/80 shadow-2xs' 
                  : 'bg-zinc-800 text-zinc-400 border-zinc-700/60 hover:text-white'
              }`}
            >
              {autoRefresh ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  <Pause size={14} />
                  <span>Streaming Live (3s)</span>
                </>
              ) : (
                <>
                  <Play size={14} />
                  <span>Stream Paused</span>
                </>
              )}
            </button>

            {/* Manual Refresh */}
            <button
              onClick={fetchLogs}
              disabled={isLoading}
              className="p-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-zinc-700/60 transition-all cursor-pointer disabled:opacity-50"
              title="Force Refresh Now"
            >
              <RefreshCw size={15} className={isLoading ? 'animate-spin text-emerald-400' : ''} />
            </button>

            {/* Clear Buffer */}
            <button
              onClick={handleClearServerLogs}
              className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 border border-rose-800/60 transition-all cursor-pointer"
              title="Clear Server Log Buffer"
            >
              <Trash2 size={15} />
            </button>

            {/* Export Menu */}
            <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
              <button
                onClick={handleExportJson}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer flex items-center gap-1"
                title="Export Filtered Logs to JSON"
              >
                <Download size={13} />
                <span>JSON</span>
              </button>
              <button
                onClick={handleExportTxt}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-zinc-400 hover:text-white hover:bg-zinc-800 transition-all cursor-pointer flex items-center gap-1"
                title="Export Filtered Logs to Plain Text"
              >
                <Download size={13} />
                <span>TXT</span>
              </button>
            </div>

          </div>

        </div>

        {/* Filter and Search Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          
          {/* Search Box */}
          <div className="md:col-span-6 relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter logs by route, device ID, user email, keywords or errors..."
              className="w-full pl-10 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 text-xs cursor-pointer font-bold"
              >
                ✕
              </button>
            )}
          </div>

          {/* Level Filter Dropdown */}
          <div className="md:col-span-3 flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl">
            <Filter size={14} className="text-zinc-500 shrink-0" />
            <span className="text-[11px] text-zinc-400 font-medium shrink-0">Level:</span>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="bg-transparent text-xs text-white font-bold focus:outline-none w-full cursor-pointer"
            >
              <option value="all" className="bg-zinc-900">All Levels</option>
              <option value="info" className="bg-zinc-900">INFO</option>
              <option value="warn" className="bg-zinc-900">WARNING</option>
              <option value="error" className="bg-zinc-900">ERROR</option>
              <option value="request" className="bg-zinc-900">HTTP REQUEST</option>
            </select>
          </div>

          {/* Source Filter Dropdown */}
          <div className="md:col-span-3 flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-3 py-2 rounded-xl">
            <Database size={14} className="text-zinc-500 shrink-0" />
            <span className="text-[11px] text-zinc-400 font-medium shrink-0">Source:</span>
            <select
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              className="bg-transparent text-xs text-white font-bold focus:outline-none w-full cursor-pointer"
            >
              <option value="all" className="bg-zinc-900">All Sources</option>
              <option value="SERVER" className="bg-zinc-900">SERVER CONSOLE</option>
              <option value="HTTP" className="bg-zinc-900">HTTP TRAFFIC</option>
              <option value="FIREBASE" className="bg-zinc-900">FIREBASE</option>
              <option value="CRON" className="bg-zinc-900">CRON SCHEDULER</option>
            </select>
          </div>

        </div>

        {/* Console Log Stream Window */}
        <div className="bg-zinc-900/90 rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden font-mono text-xs flex flex-col">
          
          {/* Terminal Titlebar */}
          <div className="bg-zinc-950 px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
              </div>
              <span className="text-[11px] font-bold text-zinc-400 ml-2">server_stdout_stream.log</span>
            </div>

            <div className="text-[10px] text-zinc-500 flex items-center gap-3">
              <span>Errors: <strong className="text-rose-400">{errorCount}</strong></span>
              <span>Warnings: <strong className="text-amber-400">{warnCount}</strong></span>
              <span>Showing <strong className="text-zinc-300">{filteredCombinedLogs.length}</strong> lines</span>
            </div>
          </div>

          {/* Log Stream List */}
          <div className="p-2 sm:p-4 max-h-[650px] overflow-y-auto space-y-1 text-[11px] leading-relaxed">
            {filteredCombinedLogs.length === 0 ? (
              <div className="py-16 text-center text-zinc-500 font-sans space-y-2">
                <Terminal size={32} className="mx-auto text-zinc-600 opacity-60" />
                <p className="font-bold text-zinc-400">No matching logs found in current stream buffer</p>
                <p className="text-xs text-zinc-600">Try adjusting your search query, source filters, or switching tabs</p>
              </div>
            ) : (
              filteredCombinedLogs.map((log) => {
                const formattedTs = typeof log.timestamp === 'number' 
                  ? new Date(log.timestamp).toLocaleTimeString(undefined, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' }) + ' UTC'
                  : new Date(log.timestamp).toLocaleTimeString(undefined, { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'UTC' }) + ' UTC';

                const isExpanded = expandedLogId === log.id;

                let levelBadgeClass = "bg-zinc-800 text-zinc-300 border-zinc-700";
                if (log.level === 'error') levelBadgeClass = "bg-rose-950/80 text-rose-300 border-rose-800/80 font-bold";
                else if (log.level === 'warn') levelBadgeClass = "bg-amber-950/80 text-amber-300 border-amber-800/80 font-bold";
                else if (log.level === 'request') levelBadgeClass = "bg-blue-950/80 text-blue-300 border-blue-800/80 font-bold";
                else if (log.source === 'FIREBASE') levelBadgeClass = "bg-emerald-950/80 text-emerald-300 border-emerald-800/80 font-bold";

                return (
                  <div 
                    key={log.id} 
                    className={`group rounded-lg p-2 transition-all hover:bg-zinc-800/50 border border-transparent ${
                      log.level === 'error' ? 'bg-rose-950/10 border-rose-900/30' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                        {/* Timestamp */}
                        <span className="text-zinc-500 shrink-0 font-mono text-[10px]">{formattedTs}</span>

                        {/* Source Tag */}
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-zinc-800 text-zinc-400 border border-zinc-700/60 shrink-0">
                          {log.source}
                        </span>

                        {/* Level Tag */}
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold border shrink-0 ${levelBadgeClass}`}>
                          {log.level.toUpperCase()}
                        </span>

                        {/* Log Title */}
                        <span className={`break-all ${
                          log.level === 'error' ? 'text-rose-300 font-bold' : 
                          log.level === 'warn' ? 'text-amber-300' : 
                          log.source === 'HTTP' ? 'text-cyan-300' : 'text-zinc-200'
                        }`}>
                          {log.title}
                        </span>
                      </div>

                      {/* Line Actions */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleCopy(`${formattedTs} [${log.source}] ${log.title} ${log.details || ''}`, log.id)}
                          className="p-1 rounded hover:bg-zinc-700 text-zinc-400 hover:text-white transition-all cursor-pointer"
                          title="Copy Log Line"
                        >
                          {copiedId === log.id ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                        </button>
                        {log.details && (
                          <button
                            onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-all cursor-pointer font-bold"
                          >
                            {isExpanded ? 'Collapse' : 'Inspect'}
                          </button>
                        )}
                      </div>

                    </div>

                    {/* Details / Expanded JSON */}
                    {log.details && (
                      <div className={`mt-1.5 text-[10px] text-zinc-400 pl-4 border-l-2 border-zinc-700 font-mono ${
                        isExpanded ? 'block' : 'line-clamp-1 opacity-75'
                      }`}>
                        {log.details}
                      </div>
                    )}

                    {isExpanded && log.rawObj && (
                      <div className="mt-2 p-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-[10px] text-emerald-400 overflow-x-auto">
                        <pre>{JSON.stringify(log.rawObj, null, 2)}</pre>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={logsEndRef} />
          </div>

        </div>

      </main>
    </div>
  );
}
