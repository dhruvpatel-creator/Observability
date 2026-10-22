import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Download, Database, Terminal, Clock, Play, Pause, Square, 
  RefreshCw, CheckCircle2, AlertTriangle, FileText, FileSpreadsheet, 
  Code, Settings, History, Search, ArrowUpDown, ChevronDown, ChevronRight,
  ExternalLink, Copy, Check, Filter, Layers, Info, Trash2, ArrowLeft,
  HardDrive, Zap, SlidersHorizontal, Table, Eye, FileCode
} from 'lucide-react';

interface LogRecord {
  _timestamp?: number | string;
  body_timestamp?: number | string;
  body_created_at?: string;
  body_log_label?: string;
  body_log_data_description?: string;
  body_log_data_devicename?: string;
  body_device_id?: string;
  body_user_id?: string;
  body_organization_id?: string;
  body_log_summary?: string;
  [key: string]: any;
}

interface QueryPreset {
  id: string;
  name: string;
  description: string;
  sql: string;
  defaultTimeRangeHours?: number;
}

const PRESET_QUERIES: QueryPreset[] = [
  {
    id: 'occupancy_calibration',
    name: 'Occupancy & Calibration Logs',
    description: 'FSR calibration, device learning, device paired and unpaired events',
    sql: `SELECT \n  body_timestamp, body_created_at, body_log_label, \n  body_log_data_description, body_log_data_devicename, \n  body_device_id, body_user_id, body_organization_id, body_log_summary\nFROM "default"\nWHERE (body_log_data_description IN ('Occupancy Calibration', 'Device Learning', 'Device Unpaired') \n   OR body_log_label IN ('Device Learning', 'Device Unpaired', 'Device Paired', 'Occupancy Calibration', 'Calibration Started', 'Calibration Success', 'Calibration Failed'))\nORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 168
  },
  {
    id: 'all_stream_logs',
    name: 'All Stream Logs (Raw Stream)',
    description: 'Fetch all incoming telemetry and event logs ordered by timestamp',
    sql: `SELECT * FROM "default" ORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 24
  },
  {
    id: 'dar_activity',
    name: 'DAR & Hourly Heartbeat Activity',
    description: 'Device Active Rate telemetry logs and hourly device heartbeats',
    sql: `SELECT \n  _timestamp, body_device_id, body_log_label, body_log_data_devicename, \n  body_organization_id, body_log_summary\nFROM "default"\nWHERE (body_log_label LIKE '%DAR%' OR body_log_label LIKE '%Heartbeat%' OR body_log_data_description LIKE '%DAR%')\nORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 72
  },
  {
    id: 'device_errors_warnings',
    name: 'Errors, Failures & Warning Events',
    description: 'Logs tagged with error, failure, offline or critical alerts',
    sql: `SELECT \n  _timestamp, body_device_id, body_log_label, body_log_data_devicename, \n  body_organization_id, body_log_summary\nFROM "default"\nWHERE (body_log_label LIKE '%Error%' OR body_log_label LIKE '%Fail%' OR body_log_label LIKE '%Offline%' OR body_log_summary LIKE '%error%')\nORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 168
  },
  {
    id: 'org_filtered',
    name: 'Logs by Organization Filter',
    description: 'Filter logs for a specific organization identifier',
    sql: `SELECT \n  _timestamp, body_device_id, body_log_label, body_log_data_devicename, \n  body_user_id, body_organization_id, body_log_summary\nFROM "default"\nWHERE body_organization_id = 'YOUR_ORG_ID'\nORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 72
  },
  {
    id: 'device_filtered',
    name: 'Logs by Specific Device ID',
    description: 'Telemetry logs for a single device ID or sensor hardware',
    sql: `SELECT * FROM "default" WHERE body_device_id = 'YOUR_DEVICE_ID' ORDER BY _timestamp DESC`,
    defaultTimeRangeHours: 168
  }
];

interface OpenObserveDownloaderProps {
  onBack?: () => void;
}

export default function OpenObserveDownloader({ onBack }: OpenObserveDownloaderProps) {
  // Query state
  const [activeTab, setActiveTab] = useState<'sql' | 'builder'>('sql');
  const [sqlQuery, setSqlQuery] = useState<string>(PRESET_QUERIES[0].sql);
  const [streamName, setStreamName] = useState<string>('default');
  const [availableStreams, setAvailableStreams] = useState<string[]>(['default', 'decision_analytics', 'distinct_values_logs_default', 'organization_mapping']);
  
  // Visual Builder filters
  const [builderFilterType, setBuilderFilterType] = useState<string>('all');
  const [builderDeviceId, setBuilderDeviceId] = useState<string>('');
  const [builderOrgId, setBuilderOrgId] = useState<string>('');
  const [builderSearchText, setBuilderSearchText] = useState<string>('');
  const [builderLabelFilter, setBuilderLabelFilter] = useState<string>('');

  // Time range state
  const [timePreset, setTimePreset] = useState<string>('7d');
  const [startTime, setStartTime] = useState<string>(() => {
    const d = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [endTime, setEndTime] = useState<string>(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  });

  // Download limit & pagination configuration
  const [maxRecords, setMaxRecords] = useState<number>(50000);
  const [pageSize, setPageSize] = useState<number>(2500);
  const [exportFormat, setExportFormat] = useState<'json' | 'csv' | 'ndjson' | 'tsv'>('json');
  const [customFilename, setCustomFilename] = useState<string>('openobserve_logs');
  const [autoDownloadWhenDone, setAutoDownloadWhenDone] = useState<boolean>(true);

  // Cluster connection & custom credentials
  const [showConfigModal, setShowConfigModal] = useState<boolean>(false);
  const [customBaseUrl, setCustomBaseUrl] = useState<string>('');
  const [customOrg, setCustomOrg] = useState<string>('');
  const [customUsername, setCustomUsername] = useState<string>('');
  const [customPassword, setCustomPassword] = useState<string>('');
  const [connStatus, setConnStatus] = useState<{ testing: boolean; connected?: boolean; latency?: number; msg?: string } | null>(null);

  // Execution state
  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [fetchedRecords, setFetchedRecords] = useState<LogRecord[]>([]);
  const [progressOffset, setProgressOffset] = useState<number>(0);
  const [totalReported, setTotalReported] = useState<number | null>(null);
  const [fetchSpeed, setFetchSpeed] = useState<number>(0); // logs / sec
  const [elapsedSecs, setElapsedSecs] = useState<number>(0);
  const [estimatedSizeMb, setEstimatedSizeMb] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('Ready to download logs');
  const [executionError, setExecutionError] = useState<string | null>(null);

  // Load available streams from cluster
  useEffect(() => {
    fetch('/api/openobserve/streams')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.streams) && data.streams.length > 0) {
          setAvailableStreams(data.streams);
        }
      })
      .catch(() => {});
  }, []);

  // Live Inspector & Search state
  const [filterQuery, setFilterQuery] = useState<string>('');
  const [selectedRecord, setSelectedRecord] = useState<LogRecord | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [queryHistory, setQueryHistory] = useState<{ sql: string; time: string; count: number }[]>(() => {
    try {
      const saved = localStorage.getItem('oo_query_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Direct server stream downloading
  const [isDirectStreaming, setIsDirectStreaming] = useState<boolean>(false);

  // Refs for pause / cancel orchestration
  const abortControllerRef = useRef<AbortController | null>(null);
  const isPausedRef = useRef<boolean>(false);
  const isFetchingRef = useRef<boolean>(false);
  const startTimeRef = useRef<number>(0);

  // Keep refs in sync
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    isFetchingRef.current = isFetching;
  }, [isFetching]);

  // Quick preset timestamp handler
  const handleTimePresetChange = (preset: string) => {
    setTimePreset(preset);
    const now = Date.now();
    let startMs = now - 7 * 24 * 3600 * 1000;

    switch (preset) {
      case '1h':
        startMs = now - 1 * 3600 * 1000;
        break;
      case '6h':
        startMs = now - 6 * 3600 * 1000;
        break;
      case '24h':
        startMs = now - 24 * 3600 * 1000;
        break;
      case '3d':
        startMs = now - 3 * 24 * 3600 * 1000;
        break;
      case '7d':
        startMs = now - 7 * 24 * 3600 * 1000;
        break;
      case '14d':
        startMs = now - 14 * 24 * 3600 * 1000;
        break;
      case '30d':
        startMs = now - 30 * 24 * 3600 * 1000;
        break;
      case '90d':
        startMs = now - 90 * 24 * 3600 * 1000;
        break;
      case 'custom':
        return;
    }

    setStartTime(new Date(startMs).toISOString().slice(0, 16));
    setEndTime(new Date(now + 24 * 3600 * 1000).toISOString().slice(0, 16));
  };

  // Visual builder SQL sync
  useEffect(() => {
    if (activeTab === 'builder') {
      const stream = streamName.trim() || 'default';
      let conditions: string[] = [];

      if (builderDeviceId.trim()) {
        conditions.push(`(body_device_id = '${builderDeviceId.trim()}' OR body_log_data_devicename = '${builderDeviceId.trim()}')`);
      }
      if (builderOrgId.trim()) {
        conditions.push(`body_organization_id = '${builderOrgId.trim()}'`);
      }
      if (builderLabelFilter.trim()) {
        conditions.push(`(body_log_label = '${builderLabelFilter.trim()}' OR body_log_data_description = '${builderLabelFilter.trim()}')`);
      }
      if (builderSearchText.trim()) {
        conditions.push(`(body_log_summary LIKE '%${builderSearchText.trim()}%' OR body_log_label LIKE '%${builderSearchText.trim()}%')`);
      }

      if (builderFilterType === 'occupancy') {
        conditions.push(`(body_log_data_description IN ('Occupancy Calibration', 'Device Learning', 'Device Unpaired') OR body_log_label IN ('Device Learning', 'Device Unpaired', 'Occupancy Calibration'))`);
      } else if (builderFilterType === 'errors') {
        conditions.push(`(body_log_label LIKE '%Error%' OR body_log_label LIKE '%Fail%' OR body_log_summary LIKE '%error%')`);
      } else if (builderFilterType === 'dar') {
        conditions.push(`(body_log_label LIKE '%DAR%' OR body_log_label LIKE '%Heartbeat%')`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join('\n  AND ')}` : '';
      const generated = `SELECT * FROM "${stream}"\n${whereClause}\nORDER BY _timestamp DESC`.replace(/\n\s*\n/g, '\n').trim();
      setSqlQuery(generated);
    }
  }, [activeTab, streamName, builderFilterType, builderDeviceId, builderOrgId, builderSearchText, builderLabelFilter]);

  // Test cluster connection
  const handleTestConnection = async () => {
    setConnStatus({ testing: true });
    try {
      const res = await fetch('/api/openobserve/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customConfig: customBaseUrl ? {
            baseUrl: customBaseUrl,
            org: customOrg,
            username: customUsername,
            password: customPassword
          } : undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setConnStatus({
          testing: false,
          connected: true,
          latency: data.latencyMs,
          msg: `Connected to ${data.org} cluster in ${data.latencyMs}ms`
        });
      } else {
        setConnStatus({
          testing: false,
          connected: false,
          latency: data.latencyMs,
          msg: data.error || 'Connection failed'
        });
      }
    } catch (err: any) {
      setConnStatus({
        testing: false,
        connected: false,
        msg: err.message || 'Network error connecting to OpenObserve API'
      });
    }
  };

  // Time conversion helper
  const getMicrosecondTimestamps = () => {
    const startMs = new Date(startTime).getTime();
    const endMs = new Date(endTime).getTime();
    const startUs = isNaN(startMs) ? (Date.now() - 7 * 86400000) * 1000 : startMs * 1000;
    const endUs = isNaN(endMs) ? (Date.now() + 86400000) * 1000 : endMs * 1000;
    return { startUs, endUs };
  };

  // Trigger Client-Side Paginated Streaming Fetch
  const handleStartFetch = async () => {
    if (!sqlQuery.trim()) {
      setExecutionError('Please enter a valid SQL query.');
      return;
    }

    setExecutionError(null);
    setIsFetching(true);
    setIsPaused(false);
    setFetchedRecords([]);
    setProgressOffset(0);
    setElapsedSecs(0);
    setFetchSpeed(0);
    setEstimatedSizeMb(0);
    setStatusMessage('Connecting to OpenObserve and initiating multi-page fetch...');

    abortControllerRef.current = new AbortController();
    const { startUs, endUs } = getMicrosecondTimestamps();
    const customConfig = customBaseUrl ? {
      baseUrl: customBaseUrl,
      org: customOrg,
      username: customUsername,
      password: customPassword
    } : undefined;

    startTimeRef.current = Date.now();
    let accumulated: LogRecord[] = [];
    let currentOffset = 0;
    let hasMore = true;
    let totalEstimated = 0;

    // Timer interval for elapsed time and speed calculation
    const timer = setInterval(() => {
      if (isFetchingRef.current && !isPausedRef.current) {
        const elapsed = Math.max(1, Math.floor((Date.now() - startTimeRef.current) / 1000));
        setElapsedSecs(elapsed);
        const speed = Math.round(accumulated.length / elapsed);
        setFetchSpeed(speed);
      }
    }, 1000);

    try {
      let consecutiveRetries = 0;
      let activeBatchSize = pageSize;

      while (hasMore && accumulated.length < maxRecords) {
        // Handle pause condition
        while (isPausedRef.current && isFetchingRef.current) {
          setStatusMessage('Fetch paused by user. Click Resume to continue.');
          await new Promise((r) => setTimeout(r, 400));
        }

        if (!isFetchingRef.current) {
          setStatusMessage('Fetch cancelled by user.');
          break;
        }

        const fetchSize = Math.min(activeBatchSize, maxRecords - accumulated.length);
        setStatusMessage(`Fetching page chunk: offset ${currentOffset.toLocaleString()} (batch size ${fetchSize.toLocaleString()})...`);

        let response: Response;
        try {
          response = await fetch('/api/openobserve/query-chunk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sql: sqlQuery,
              startTime: startUs,
              endTime: endUs,
              offset: currentOffset,
              size: fetchSize,
              customConfig
            }),
            signal: abortControllerRef.current?.signal
          });
        } catch (fetchErr: any) {
          if (fetchErr.name === 'AbortError') {
            throw fetchErr;
          }
          if (consecutiveRetries < 3) {
            consecutiveRetries++;
            activeBatchSize = Math.max(500, Math.floor(activeBatchSize / 2));
            setStatusMessage(`Network error. Retrying offset ${currentOffset.toLocaleString()} in 2s with batch size ${activeBatchSize.toLocaleString()}...`);
            await new Promise((r) => setTimeout(r, 2000));
            continue;
          }
          throw fetchErr;
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({ error: response.statusText }));
          if ((response.status === 502 || response.status === 503 || response.status === 504 || response.status === 429) && consecutiveRetries < 3) {
            consecutiveRetries++;
            activeBatchSize = Math.max(500, Math.floor(activeBatchSize / 2));
            setStatusMessage(`Cluster busy (HTTP ${response.status}). Retrying offset ${currentOffset.toLocaleString()} in 2s with batch size ${activeBatchSize.toLocaleString()}...`);
            await new Promise((r) => setTimeout(r, 2000));
            continue;
          }
          throw new Error(errData.error || `HTTP ${response.status}: Failed to fetch page at offset ${currentOffset}`);
        }

        // Reset retry counter on successful page
        consecutiveRetries = 0;
        const data = await response.json();
        const hits: LogRecord[] = data.hits || [];

        if (data.totalReported && totalEstimated === 0) {
          totalEstimated = data.totalReported;
          setTotalReported(totalEstimated);
        }

        if (hits.length === 0) {
          hasMore = false;
          setStatusMessage(`Completed. All available logs fetched (${accumulated.length.toLocaleString()} records).`);
          break;
        }

        accumulated = accumulated.concat(hits);
        setFetchedRecords([...accumulated]);
        currentOffset += hits.length;
        setProgressOffset(currentOffset);

        // Approximate size in MB
        const approxBytes = JSON.stringify(hits).length;
        setEstimatedSizeMb((prev) => +(prev + approxBytes / (1024 * 1024)).toFixed(2));

        if (hits.length < fetchSize) {
          hasMore = false;
          setStatusMessage(`Finished. Fetched all ${accumulated.length.toLocaleString()} matching records from OpenObserve.`);
          break;
        }
      }

      // Save to query history
      if (accumulated.length > 0) {
        const historyItem = {
          sql: sqlQuery.trim().slice(0, 120),
          time: new Date().toLocaleTimeString(undefined, { timeZone: 'UTC' }) + ' UTC',
          count: accumulated.length
        };
        setQueryHistory((prev) => {
          const updated = [historyItem, ...prev.slice(0, 9)];
          try { localStorage.setItem('oo_query_history', JSON.stringify(updated)); } catch {}
          return updated;
        });

        // Trigger automatic file download if enabled
        if (autoDownloadWhenDone) {
          setTimeout(() => {
            handleExportFile(accumulated);
          }, 300);
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setStatusMessage('Fetch was stopped.');
      } else {
        console.error('Fetch error:', err);
        setExecutionError(err.message || 'An error occurred during OpenObserve log fetch.');
        setStatusMessage('Fetch encountered an error.');
      }
    } finally {
      clearInterval(timer);
      setIsFetching(false);
      setIsPaused(false);
    }
  };

  // Pause / Resume fetch
  const handleTogglePause = () => {
    setIsPaused((prev) => !prev);
  };

  // Cancel fetch
  const handleCancelFetch = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setIsFetching(false);
    setIsPaused(false);
    setStatusMessage('Download halted by user.');
  };

  // Direct Server-to-Client Streaming Download
  const handleDirectServerStream = async () => {
    if (!sqlQuery.trim()) {
      setExecutionError('Please enter a valid SQL query.');
      return;
    }

    setExecutionError(null);
    setIsDirectStreaming(true);
    setStatusMessage('Starting direct server-side stream to browser file download...');

    try {
      const { startUs, endUs } = getMicrosecondTimestamps();
      const customConfig = customBaseUrl ? {
        baseUrl: customBaseUrl,
        org: customOrg,
        username: customUsername,
        password: customPassword
      } : undefined;

      const response = await fetch('/api/openobserve/stream-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sql: sqlQuery,
          startTime: startUs,
          endTime: endUs,
          maxRecords,
          pageSize,
          format: exportFormat,
          filename: customFilename,
          customConfig
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({ error: response.statusText }));
        throw new Error(errJson.error || `HTTP ${response.status}: Failed to initiate stream download.`);
      }

      // Read response as blob and trigger download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      
      const contentDisposition = response.headers.get('Content-Disposition');
      let downloadFilename = `${customFilename || 'openobserve_logs'}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${exportFormat}`;
      if (contentDisposition && contentDisposition.includes('filename=')) {
        const match = contentDisposition.match(/filename="?([^";]+)"?/);
        if (match && match[1]) downloadFilename = match[1];
      }

      a.download = downloadFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      setStatusMessage(`Direct stream file download finished: ${downloadFilename} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`);
    } catch (err: any) {
      console.error('Direct stream error:', err);
      setExecutionError(err.message || 'Direct stream download failed.');
      setStatusMessage('Stream download failed.');
    } finally {
      setIsDirectStreaming(false);
    }
  };

  // Convert and export logs to file (client side memory safe)
  const handleExportFile = (recordsToExport: LogRecord[] = fetchedRecords) => {
    if (recordsToExport.length === 0) {
      setExecutionError('No records to export.');
      return;
    }

    const timestampStr = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const baseName = customFilename.trim() || 'openobserve_logs';
    let fileContent = '';
    let mimeType = 'application/json';
    let extension = 'json';

    if (exportFormat === 'json') {
      fileContent = JSON.stringify(recordsToExport, null, 2);
      mimeType = 'application/json;charset=utf-8;';
      extension = 'json';
    } else if (exportFormat === 'ndjson') {
      fileContent = recordsToExport.map((r) => JSON.stringify(r)).join('\n');
      mimeType = 'application/x-ndjson;charset=utf-8;';
      extension = 'ndjson';
    } else if (exportFormat === 'csv' || exportFormat === 'tsv') {
      const delimiter = exportFormat === 'tsv' ? '\t' : ',';
      mimeType = exportFormat === 'tsv' ? 'text/tab-separated-values;charset=utf-8;' : 'text/csv;charset=utf-8;';
      extension = exportFormat === 'tsv' ? 'tsv' : 'csv';

      // Discover all distinct keys
      const allKeysSet = new Set<string>();
      for (const rec of recordsToExport.slice(0, 200)) {
        for (const k of Object.keys(rec)) allKeysSet.add(k);
      }
      const headers = Array.from(allKeysSet);

      const headerRow = headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(delimiter);
      const dataRows = recordsToExport.map((rec) => {
        return headers
          .map((h) => {
            const val = rec[h];
            if (val === undefined || val === null) return '""';
            if (typeof val === 'object') {
              return `"${JSON.stringify(val).replace(/"/g, '""')}"`;
            }
            return `"${String(val).replace(/"/g, '""')}"`;
          })
          .join(delimiter);
      });

      fileContent = [headerRow, ...dataRows].join('\n');
    }

    const blob = new Blob([fileContent], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}_${timestampStr}.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setStatusMessage(`Saved ${recordsToExport.length.toLocaleString()} logs to ${baseName}_${timestampStr}.${extension} (${(blob.size / (1024 * 1024)).toFixed(2)} MB)`);
  };

  // Filtered preview logs
  const filteredLogs = useMemo(() => {
    if (!filterQuery.trim()) return fetchedRecords;
    const q = filterQuery.toLowerCase();
    return fetchedRecords.filter((log) => {
      return (
        String(log.body_device_id || '').toLowerCase().includes(q) ||
        String(log.body_log_data_devicename || '').toLowerCase().includes(q) ||
        String(log.body_log_label || '').toLowerCase().includes(q) ||
        String(log.body_organization_id || '').toLowerCase().includes(q) ||
        String(log.body_log_summary || '').toLowerCase().includes(q) ||
        String(log.body_user_id || '').toLowerCase().includes(q)
      );
    });
  }, [fetchedRecords, filterQuery]);

  // Copy raw JSON to clipboard
  const handleCopyJson = (record: LogRecord, index: number) => {
    navigator.clipboard.writeText(JSON.stringify(record, null, 2));
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-white">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur sticky top-0 z-40 px-6 py-3.5 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700/60 flex items-center gap-1.5 text-xs font-semibold"
              title="Return to Main Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">OpenObserve Log Downloader</h1>
                <span className="px-2 py-0.5 text-[10px] uppercase font-mono font-bold tracking-wider rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Bulk Telemetry Exporter
                </span>
              </div>
              <p className="text-xs text-slate-400">Fetch, paginate, stream, and export high-volume telemetry & system logs</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/80 border border-slate-700/60 text-xs font-mono text-slate-300">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Target: <strong className="text-white">openobserve-us.dozee.ai</strong></span>
            <span className="text-slate-500">|</span>
            <span className="text-slate-400">Org: <strong className="text-white">default</strong></span>
          </div>

          <button
            onClick={() => setShowConfigModal(true)}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors border border-slate-700/60 flex items-center gap-1.5 text-xs font-medium"
            title="Cluster Connection Settings"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Cluster Settings</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {/* Top Control Grid: Query Editor & Timestamp / Options */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: SQL & Query Builder (8 cols) */}
          <div className="lg:col-span-8 flex flex-col bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            {/* Tab Headers */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('sql')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    activeTab === 'sql'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>Raw SQL Mode</span>
                </button>
                <button
                  onClick={() => setActiveTab('builder')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                    activeTab === 'builder'
                      ? 'bg-cyan-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Visual Filter Builder</span>
                </button>
              </div>

              {/* Presets dropdown */}
              <div className="relative group">
                <button className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/60 flex items-center gap-1.5 transition-colors">
                  <Layers className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Load Preset</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                <div className="absolute right-0 mt-1 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-2 hidden group-hover:block group-focus-within:block z-50">
                  <div className="text-[11px] font-bold text-slate-400 px-2 py-1 uppercase tracking-wider">
                    Standard Query Presets
                  </div>
                  {PRESET_QUERIES.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setSqlQuery(preset.sql);
                        if (preset.defaultTimeRangeHours) {
                          const now = Date.now();
                          setStartTime(new Date(now - preset.defaultTimeRangeHours * 3600 * 1000).toISOString().slice(0, 16));
                          setEndTime(new Date(now + 24 * 3600 * 1000).toISOString().slice(0, 16));
                          setTimePreset('custom');
                        }
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800 transition-colors flex flex-col group/item"
                    >
                      <span className="text-xs font-semibold text-slate-200 group-hover/item:text-cyan-400">
                        {preset.name}
                      </span>
                      <span className="text-[11px] text-slate-400 line-clamp-1">{preset.description}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tab 1: Raw SQL Editor */}
            {activeTab === 'sql' && (
              <div className="p-4 flex-1 flex flex-col space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Enter OpenObserve SQL query:</span>
                  <span className="text-[11px] text-slate-500 font-mono">Auto-paginated via OFFSET & LIMIT</span>
                </div>
                <textarea
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  rows={9}
                  placeholder={`SELECT * FROM "default" WHERE ... ORDER BY _timestamp DESC`}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs font-mono text-cyan-200 focus:outline-none focus:ring-1 focus:ring-cyan-500 focus:border-cyan-500 resize-y leading-relaxed"
                  spellCheck={false}
                />
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">Tip:</span>
                    <span className="text-[11px] text-slate-500">Query stream is typically <code className="text-cyan-400 bg-slate-800/80 px-1 py-0.5 rounded font-mono">"default"</code></span>
                  </div>
                  <button
                    onClick={() => setSqlQuery(`SELECT * FROM "default" ORDER BY _timestamp DESC`)}
                    className="text-[11px] text-slate-400 hover:text-cyan-400 transition-colors"
                  >
                    Reset to Default SQL
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Visual Builder */}
            {activeTab === 'builder' && (
              <div className="p-4 flex-1 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-300">Target Stream / Table</label>
                      <span className="text-[10px] text-cyan-400 font-mono">Stream: {streamName}</span>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        list="available-streams-list"
                        value={streamName}
                        onChange={(e) => setStreamName(e.target.value)}
                        placeholder="default"
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                      />
                      <datalist id="available-streams-list">
                        {availableStreams.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {availableStreams.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setStreamName(s)}
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded transition-colors ${
                            streamName === s
                              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                              : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Log Category / Type</label>
                    <select
                      value={builderFilterType}
                      onChange={(e) => setBuilderFilterType(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="all">All Telemetry & Logs</option>
                      <option value="occupancy">Occupancy & FSR Calibration</option>
                      <option value="dar">DAR & Heartbeat Activity</option>
                      <option value="errors">Errors & Failures</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Device ID or Device Name</label>
                    <input
                      type="text"
                      value={builderDeviceId}
                      onChange={(e) => setBuilderDeviceId(e.target.value)}
                      placeholder="e.g. 1000000000000000 or Dozee-Device-1"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Organization ID</label>
                    <input
                      type="text"
                      value={builderOrgId}
                      onChange={(e) => setBuilderOrgId(e.target.value)}
                      placeholder="e.g. org-1234 or dozee_hospital"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Specific Log Label</label>
                    <input
                      type="text"
                      value={builderLabelFilter}
                      onChange={(e) => setBuilderLabelFilter(e.target.value)}
                      placeholder="e.g. Occupancy Calibration, Device Learning"
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Summary Text Search</label>
                    <input
                      type="text"
                      value={builderSearchText}
                      onChange={(e) => setBuilderSearchText(e.target.value)}
                      placeholder="Contains keyword in log summary..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-3">
                  <div className="text-[11px] font-mono text-slate-400 mb-1">Generated SQL Query:</div>
                  <div className="text-xs font-mono text-cyan-300 whitespace-pre-wrap line-clamp-3">{sqlQuery}</div>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Time Range, Batch Size & Formats (4 cols) */}
          <div className="lg:col-span-4 flex flex-col space-y-4">
            {/* Time Range Card */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Clock className="w-4 h-4 text-cyan-400" />
                  <span>Timestamp Window</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">Microseconds UTC</span>
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: '1h', label: '1 Hr' },
                  { id: '24h', label: '24 Hr' },
                  { id: '7d', label: '7 Days' },
                  { id: '30d', label: '30 Days' },
                  { id: '6h', label: '6 Hr' },
                  { id: '3d', label: '3 Days' },
                  { id: '14d', label: '14 Days' },
                  { id: '90d', label: '90 Days' }
                ].map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleTimePresetChange(p.id)}
                    className={`py-1 rounded text-[11px] font-medium transition-all ${
                      timePreset === p.id
                        ? 'bg-cyan-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Precise Date Pickers */}
              <div className="space-y-2 pt-1">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-0.5">Start Time (From)</label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      setTimePreset('custom');
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-0.5">End Time (To)</label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setTimePreset('custom');
                    }}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
            </div>

            {/* Pagination & Export Format Card */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
                  <span>Download Limits & Output</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Max Record Limit</label>
                  <select
                    value={maxRecords}
                    onChange={(e) => setMaxRecords(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                  >
                    <option value={1000}>1,000 logs</option>
                    <option value={10000}>10,000 logs</option>
                    <option value={50000}>50,000 logs</option>
                    <option value={100000}>100,000 logs</option>
                    <option value={250000}>250,000 logs</option>
                    <option value={500000}>500,000 logs</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Chunk Batch Size</label>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500 font-mono"
                  >
                    <option value={2500}>2,500 / page</option>
                    <option value={5000}>5,000 / page</option>
                    <option value={10000}>10,000 / page</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Target File Format</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'json', label: 'JSON' },
                    { id: 'csv', label: 'CSV' },
                    { id: 'ndjson', label: 'NDJSON' },
                    { id: 'tsv', label: 'TSV' }
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      onClick={() => setExportFormat(fmt.id as any)}
                      className={`py-1.5 rounded text-xs font-semibold transition-all ${
                        exportFormat === fmt.id
                          ? 'bg-cyan-500 text-slate-950 font-bold shadow'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                      }`}
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Base Filename Prefix</label>
                <input
                  type="text"
                  value={customFilename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  placeholder="openobserve_logs"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="autoDownload"
                  checked={autoDownloadWhenDone}
                  onChange={(e) => setAutoDownloadWhenDone(e.target.checked)}
                  className="rounded border-slate-700 text-cyan-500 focus:ring-cyan-500 bg-slate-950"
                />
                <label htmlFor="autoDownload" className="text-xs text-slate-300 cursor-pointer">
                  Auto-trigger download when fetch completes
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Primary Action Buttons Bar */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {!isFetching ? (
              <button
                onClick={handleStartFetch}
                disabled={isDirectStreaming}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm flex items-center gap-2.5 shadow-lg shadow-cyan-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Stream & Download</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleTogglePause}
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow cursor-pointer"
                >
                  {isPaused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
                  <span>{isPaused ? 'Resume Fetch' : 'Pause Fetch'}</span>
                </button>
                <button
                  onClick={handleCancelFetch}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Stop / Cancel</span>
                </button>
              </div>
            )}

            <button
              onClick={handleDirectServerStream}
              disabled={isFetching || isDirectStreaming}
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs flex items-center gap-2 border border-slate-700/80 transition-all cursor-pointer disabled:opacity-50"
              title="Direct streaming bypasses browser RAM directly to file download"
            >
              {isDirectStreaming ? <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" /> : <HardDrive className="w-4 h-4 text-cyan-400" />}
              <span>Direct Server Stream ({exportFormat.toUpperCase()})</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {fetchedRecords.length > 0 && (
              <button
                onClick={() => handleExportFile()}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow transition-all cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Save {fetchedRecords.length.toLocaleString()} Logs to File</span>
              </button>
            )}

            {fetchedRecords.length > 0 && (
              <button
                onClick={() => {
                  setFetchedRecords([]);
                  setProgressOffset(0);
                  setStatusMessage('Buffer cleared.');
                }}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 border border-slate-700/60 transition-colors"
                title="Clear fetched logs buffer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Progress & Telemetry Status Card */}
        {(isFetching || fetchedRecords.length > 0 || executionError) && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isFetching ? (
                  <div className="w-3 h-3 rounded-full bg-cyan-400 animate-ping" />
                ) : executionError ? (
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                <span className="text-xs font-mono text-slate-300 font-semibold">{statusMessage}</span>
              </div>

              <div className="flex items-center gap-4 text-xs font-mono text-slate-400">
                <div>Elapsed: <span className="text-white font-bold">{elapsedSecs}s</span></div>
                <div>Speed: <span className="text-cyan-400 font-bold">{fetchSpeed.toLocaleString()} logs/s</span></div>
                <div>Memory: <span className="text-purple-400 font-bold">{estimatedSizeMb} MB</span></div>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-slate-400">
                  Fetched: <strong className="text-white">{progressOffset.toLocaleString()}</strong> / {maxRecords.toLocaleString()} target limit
                </span>
                <span className="text-cyan-400 font-bold">
                  {maxRecords > 0 ? `${Math.min(100, Math.round((progressOffset / maxRecords) * 100))}%` : '0%'}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800 p-0.5">
                <div
                  className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(1, Math.round((progressOffset / maxRecords) * 100)))}%`
                  }}
                />
              </div>
            </div>

            {/* Execution Error Notice */}
            {executionError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <div className="space-y-1">
                  <div className="font-bold">Execution Warning</div>
                  <div className="font-mono text-[11px]">{executionError}</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Logs Stream Inspector Table */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl overflow-hidden shadow-xl flex flex-col">
          {/* Table Toolbar */}
          <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-900">
            <div className="flex items-center gap-2">
              <Table className="w-4 h-4 text-cyan-400" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                Live Log Stream Preview ({filteredLogs.length.toLocaleString()} rows)
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {/* In-Memory Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter within loaded logs..."
                  className="bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 w-56 sm:w-72"
                />
                {filterQuery && (
                  <button
                    onClick={() => setFilterQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto divide-y divide-slate-800/60 font-mono text-xs">
            {filteredLogs.length === 0 ? (
              <div className="p-12 text-center text-slate-500 space-y-2">
                <Database className="w-8 h-8 mx-auto text-slate-600 opacity-50" />
                <p className="text-xs">No logs loaded yet. Configure your SQL query and click "Start Stream & Download".</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-950/80 sticky top-0 z-10 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 w-44">Timestamp</th>
                    <th className="py-2.5 px-3 w-36">Device ID / Name</th>
                    <th className="py-2.5 px-3 w-36">Label / Event</th>
                    <th className="py-2.5 px-3 w-32">Organization</th>
                    <th className="py-2.5 px-3">Summary / Details</th>
                    <th className="py-2.5 px-3 w-20 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  {filteredLogs.slice(0, 300).map((log, index) => {
                    const ts = log.body_timestamp || log.body_created_at || log._timestamp || '';
                    const devName = log.body_log_data_devicename || log.body_device_id || '—';
                    const label = log.body_log_label || log.body_log_data_description || 'Log Event';
                    const org = log.body_organization_id || '—';
                    const summary = log.body_log_summary || JSON.stringify(log);

                    return (
                      <tr
                        key={index}
                        className="hover:bg-slate-800/50 transition-colors group cursor-pointer"
                        onClick={() => setSelectedRecord(log)}
                      >
                        <td className="py-2 px-3 text-center text-slate-500 text-[10px]">{index + 1}</td>
                        <td className="py-2 px-3 text-slate-300 whitespace-nowrap text-[11px]">
                          {typeof ts === 'number' && ts > 1000000000000
                            ? new Date(ts > 10000000000000 ? ts / 1000 : ts).toISOString().replace('T', ' ').slice(0, 19)
                            : String(ts).slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2 px-3 text-cyan-300 font-semibold truncate max-w-[140px]">{devName}</td>
                        <td className="py-2 px-3">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-200 border border-slate-700">
                            {label}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-400 truncate max-w-[130px]">{org}</td>
                        <td className="py-2 px-3 text-slate-300 truncate max-w-[320px]">{summary}</td>
                        <td className="py-2 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => handleCopyJson(log, index)}
                            className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                            title="Copy raw JSON record"
                          >
                            {copiedIndex === index ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {filteredLogs.length > 300 && (
            <div className="p-2.5 bg-slate-950 border-t border-slate-800 text-center text-[11px] text-slate-500 font-mono">
              Showing first 300 of {filteredLogs.length.toLocaleString()} rows in table preview. Full dataset will be exported to your chosen file format.
            </div>
          )}
        </div>
      </main>

      {/* Record Inspector Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
              <div className="flex items-center gap-2">
                <FileCode className="w-4 h-4 text-cyan-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">Log Record Inspector</h3>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-white text-lg font-bold px-2 py-0.5 rounded-lg hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 font-mono text-xs space-y-4">
              <div className="grid grid-cols-2 gap-2 text-[11px] bg-slate-950 p-3 rounded-lg border border-slate-800">
                <div><span className="text-slate-500">Timestamp:</span> <span className="text-slate-200">{String(selectedRecord.body_timestamp || selectedRecord._timestamp || selectedRecord.body_created_at)}</span></div>
                <div><span className="text-slate-500">Device ID:</span> <span className="text-cyan-300">{selectedRecord.body_device_id || '—'}</span></div>
                <div><span className="text-slate-500">Device Name:</span> <span className="text-cyan-300">{selectedRecord.body_log_data_devicename || '—'}</span></div>
                <div><span className="text-slate-500">Label:</span> <span className="text-amber-300">{selectedRecord.body_log_label || '—'}</span></div>
                <div><span className="text-slate-500">Organization:</span> <span className="text-slate-200">{selectedRecord.body_organization_id || '—'}</span></div>
                <div><span className="text-slate-500">User ID:</span> <span className="text-slate-200">{selectedRecord.body_user_id || '—'}</span></div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>Raw JSON Payload:</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(selectedRecord, null, 2));
                    }}
                    className="text-cyan-400 hover:underline flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy JSON</span>
                  </button>
                </div>
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-cyan-200 overflow-x-auto">
                  {JSON.stringify(selectedRecord, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-3 border-t border-slate-800 bg-slate-950 flex justify-end">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cluster Settings Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">OpenObserve Cluster Connection</h3>
              </div>
              <button onClick={() => setShowConfigModal(false)} className="text-slate-400 hover:text-white font-bold">✕</button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-slate-400 space-y-1">
                <div className="text-white font-semibold flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Default System Connection</span>
                </div>
                <p>The system is connected to <strong>https://openobserve-us.dozee.ai</strong> (org: default) via server environment secrets.</p>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Custom Base URL (Optional)</label>
                <input
                  type="text"
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://openobserve-us.dozee.ai"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Custom Organization (Optional)</label>
                <input
                  type="text"
                  value={customOrg}
                  onChange={(e) => setCustomOrg(e.target.value)}
                  placeholder="default"
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Custom Username</label>
                  <input
                    type="text"
                    value={customUsername}
                    onChange={(e) => setCustomUsername(e.target.value)}
                    placeholder="dhruvpatel@dozee.io"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Custom Password</label>
                  <input
                    type="password"
                    value={customPassword}
                    onChange={(e) => setCustomPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              {connStatus && (
                <div className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  connStatus.connected
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : connStatus.testing
                    ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}>
                  {connStatus.testing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : connStatus.connected ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                  )}
                  <span>{connStatus.msg}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 pt-3">
              <button
                onClick={handleTestConnection}
                disabled={connStatus?.testing}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-cyan-400 border border-slate-700 flex items-center gap-1.5"
              >
                {connStatus?.testing && <RefreshCw className="w-3 h-3 animate-spin" />}
                <span>Test Connection</span>
              </button>

              <button
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold hover:bg-cyan-400"
              >
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
