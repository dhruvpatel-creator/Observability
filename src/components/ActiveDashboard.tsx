import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Building2, 
  Activity, 
  AlertTriangle, 
  WifiOff, 
  BatteryWarning, 
  Clock, 
  CheckCircle2, 
  Server,
  PieChart as PieChartIcon,
  Search,
  ChevronRight,
  TrendingUp,
  XCircle,
  Database,
  Upload,
  FileText,
  Sliders
} from 'lucide-react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis
} from 'recharts';
import Papa from 'papaparse';
import { auth } from '../lib/firebase';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { processDeviceData } from '../utils';

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
googleProvider.addScope('https://www.googleapis.com/auth/spreadsheets.readonly');
googleProvider.addScope('https://www.googleapis.com/auth/drive.file');

const COLORS = ['#10b981', '#3f3f46', '#e4e4e7']; // Active, Inactive, Unpaired

export default function ActiveDashboard() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedFacility, setSelectedFacility] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('google_access_token'));
  
  // Issue analysis state for selected facility
  const [analyzingIssues, setAnalyzingIssues] = useState(false);
  const [issueData, setIssueData] = useState<any[]>([]);
  const [scanProgress, setScanProgress] = useState<{current: number, total: number} | null>(null);
  
  const [analysisHours, setAnalysisHours] = useState<number>(24);
  const [customHours, setCustomHours] = useState<string>('');

  // Source Mode Selectors & Backing Lists
  const [sourceMode, setSourceMode] = useState<'spreadsheet' | 'custom'>(
    localStorage.getItem('google_access_token') ? 'spreadsheet' : 'custom'
  );
  const [spreadsheetDevices, setSpreadsheetDevices] = useState<any[]>([]);
  const [customDevices, setCustomDevices] = useState<any[]>([]);

  // Custom Fleet Inputs
  const [customDeviceInput, setCustomDeviceInput] = useState('');
  const [customUserInput, setCustomUserInput] = useState('');
  const [customCsvBatch, setCustomCsvBatch] = useState<any[]>([]);
  const [customTab, setCustomTab] = useState<'device' | 'user' | 'csv'>('device');
  const [isImporting, setIsImporting] = useState(false);
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error' | 'info', message: string } | null>(null);

  // Auto-Refresh Realtime Tracker (1 Minute intervals)
  const [isAutoRefresh, setIsAutoRefresh] = useState(false);
  const [countdown, setCountdown] = useState(60);

  // Sync back scanned status updates to appropriate lists based on source mode
  useEffect(() => {
    if (data.length > 0) {
      if (sourceMode === 'spreadsheet') {
        setSpreadsheetDevices(data);
      } else {
        setCustomDevices(data);
      }
    }
  }, [data, sourceMode]);

  const handleHoursChange = (hours: number) => {
    setAnalysisHours(hours);
    setCustomHours('');
    setData(prev => prev.map(d => ({
      ...d,
      internalStatus: 'pending_analysis',
      isAnalyzed: false
    })));
  };

  const handleCustomHoursChange = (val: string) => {
    setCustomHours(val);
    const parsed = parseFloat(val);
    if (!isNaN(parsed) && parsed > 0) {
      setAnalysisHours(parsed);
      setData(prev => prev.map(d => ({
        ...d,
        internalStatus: 'pending_analysis',
        isAnalyzed: false
      })));
    }
  };
  
  useEffect(() => {
    let intervalId: any;
    if (token) {
      fetchMasterData(token);
      intervalId = setInterval(() => {
        fetchMasterData(token);
      }, 5 * 60 * 1000); // 5 minutes
    } else {
      setLoading(false);
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    }
  }, [token]);

  const fetchMasterData = async (accessToken: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/master-devices?refresh=false`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      });
      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('google_access_token');
          setToken(null);
          throw new Error("Token expired");
        }
        throw new Error("Failed to fetch master data");
      }
      const result = await response.json();
      
      // Initialize with pending status so pairing & vitals can be dynamically computed
      const initData = (Array.isArray(result) ? result : []).map(row => {
        return { ...row, internalStatus: 'pending_analysis', isAnalyzed: false };
      });
      setSpreadsheetDevices(initData);
      if (sourceMode === 'spreadsheet') {
        setData(initData);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAuth = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
        setToken(credential.accessToken);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSourceModeChange = (mode: 'spreadsheet' | 'custom') => {
    setSourceMode(mode);
    setImportStatus(null);
    if (mode === 'spreadsheet') {
      setData(spreadsheetDevices);
      setSelectedFacility(null);
    } else {
      setData(customDevices);
      if (customDevices.length > 0) {
        setSelectedFacility('Custom Query Fleet');
      } else {
        setSelectedFacility(null);
      }
    }
  };

  const handleCustomFileUpload = (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent) => {
    let file: File | null = null;
    if ('files' in e.target && e.target.files) {
      file = e.target.files[0];
    } else if ('dataTransfer' in e && e.dataTransfer.files) {
      file = e.dataTransfer.files[0];
    }

    if (!file) return;

    setImportStatus({ type: 'info', message: "Parsing CSV file..." });

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data.map((row: any) => {
          const userId = row.userid || row.UserId || row.user_id || row.user;
          const deviceName = row.devicename || row.DeviceName || row.device_name || row.deviceNumber || row.device_number || row.device;

          if (!deviceName && !userId) return null;

          return { userId, deviceName };
        }).filter(Boolean);

        if (parsed.length > 0) {
          setCustomCsvBatch(parsed);
          setImportStatus({ type: 'success', message: `${parsed.length} devices/users parsed from CSV successfully.` });
        } else {
          setImportStatus({ type: 'error', message: "Required columns (devicename or userid) not found in CSV." });
        }
      },
      error: (err) => {
        setImportStatus({ type: 'error', message: `CSV parsing error: ${err.message}` });
      }
    });
  };

  const handleLoadCustomFleet = async () => {
    setIsImporting(true);
    setImportStatus(null);
    let resolvedDevices: string[] = [];

    try {
      if (customTab === 'device') {
        resolvedDevices = customDeviceInput
          .split(/[,\s\n]+/)
          .map(s => s.trim())
          .filter(Boolean);

        if (resolvedDevices.length === 0) {
          throw new Error("Please enter at least one device name.");
        }
      } else if (customTab === 'user') {
        const userIds = customUserInput
          .split(/[,\s\n]+/)
          .map(s => s.trim())
          .filter(Boolean);

        if (userIds.length === 0) {
          throw new Error("Please enter at least one User ID.");
        }

        setImportStatus({ type: 'info', message: `Querying server to map ${userIds.length} User IDs to device names...` });

        const endTimestamp = Math.floor(Date.now() / 1000);
        const startTimestamp = endTimestamp - (analysisHours * 3600);

        const response = await fetch('/api/fetch-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'user-id',
            userIds,
            startTime: startTimestamp * 1000000,
            endTime: endTimestamp * 1000000
          })
        });

        if (!response.ok) {
          throw new Error("Failed to map User IDs to device names.");
        }

        const resData = await response.json();
        const hits = resData.hits || [];
        const uniqueDevices = Array.from(new Set(
          hits.map((h: any) => h.body_log_data_devicename || h.devicename).filter(Boolean)
        )) as string[];

        if (uniqueDevices.length === 0) {
          throw new Error(`No devices were found in the logging database for these User IDs in the last ${analysisHours} hours.`);
        }
        resolvedDevices = uniqueDevices;

      } else if (customTab === 'csv') {
        if (customCsvBatch.length === 0) {
          throw new Error("Please select or drop a valid CSV first.");
        }

        const devicesFromCsv = customCsvBatch.map(d => d.deviceName).filter(Boolean);
        const usersFromCsv = customCsvBatch.map(d => d.userId).filter(Boolean);

        if (devicesFromCsv.length === 0 && usersFromCsv.length === 0) {
          throw new Error("No device names or User IDs found in CSV.");
        }

        resolvedDevices = [...devicesFromCsv];

        if (usersFromCsv.length > 0) {
          setImportStatus({ type: 'info', message: `Mapping ${usersFromCsv.length} User IDs from CSV to devices...` });
          
          const endTimestamp = Math.floor(Date.now() / 1000);
          const startTimestamp = endTimestamp - (analysisHours * 3600);

          const response = await fetch('/api/fetch-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'user-id',
              userIds: usersFromCsv,
              startTime: startTimestamp * 1000000,
              endTime: endTimestamp * 1000000
            })
          });

          if (response.ok) {
            const resData = await response.json();
            const hits = resData.hits || [];
            const uniqueDevices = hits.map((h: any) => h.body_log_data_devicename || h.devicename).filter(Boolean);
            resolvedDevices = [...new Set([...resolvedDevices, ...uniqueDevices])];
          }
        }

        if (resolvedDevices.length === 0) {
          throw new Error("Could not resolve any device names from this CSV.");
        }
      }

      const formattedDevices = resolvedDevices.map(name => ({
        deviceNumber: name,
        facilityName: 'Custom Query Fleet',
        group: 'Custom Group',
        internalStatus: 'pending_analysis',
        isAnalyzed: false
      }));

      setCustomDevices(formattedDevices);
      setData(formattedDevices);
      setSelectedFacility('Custom Query Fleet');
      setImportStatus({ type: 'success', message: `Successfully mapped and loaded ${resolvedDevices.length} devices to Custom Query Fleet!` });
      
      // Auto-trigger issue analysis
      runIssueAnalysis('Custom Query Fleet', formattedDevices);

    } catch (err: any) {
      setImportStatus({ type: 'error', message: err.message || "Failed to load custom fleet." });
    } finally {
      setIsImporting(false);
    }
  };

  // 1-Minute Live Polling Loop
  useEffect(() => {
    if (!isAutoRefresh) {
      setCountdown(60);
      return;
    }

    const timer = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          // Re-Scan fleet!
          setData(prevData => {
            if (prevData.length === 0) return prevData;
            return prevData.map(d => ({
              ...d,
              internalStatus: 'pending_analysis',
              isAnalyzed: false
            }));
          });
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isAutoRefresh]);

  // Helper for fetching with retries
  const fetchWithRetry = async (url: string, options: any = {}, retries = 2) => {
    for (let i = 0; i <= retries; i++) {
      try {
        const response = await fetch(url, options);
        if (response.ok) return response;
      } catch (e) {
        if (i === retries) throw e;
        await new Promise(resolve => setTimeout(resolve, 500 * (i + 1)));
      }
    }
    return null;
  };

  const isScanningRef = useRef(false);

  // Background Live Scanner for True Active/Inactive Determination
  useEffect(() => {
    if (data.length === 0 || isScanningRef.current) return;

    const allPendingDevices = data.filter(d => d.internalStatus === 'pending_analysis' && !d.isAnalyzed);
    if (allPendingDevices.length === 0) return; // All done

    const scanAllPending = async () => {
      isScanningRef.current = true;
      const endTimestamp = Math.floor(Date.now() / 1000);
      const startTimestamp = endTimestamp - (analysisHours * 3600);

      const totalToScan = allPendingDevices.length;
      let scannedCount = 0;
      setScanProgress({ current: 0, total: totalToScan });

      // Chunk size of 15 for optimal balance
      const BATCH_SIZE = 15;
      
      for (let i = 0; i < allPendingDevices.length; i += BATCH_SIZE) {
        const chunk = allPendingDevices.slice(i, i + BATCH_SIZE);
        const deviceList = chunk.map(d => String(d.deviceNumber).trim()).filter(Boolean);

        try {
          const response = await fetch('/api/analyze-active-devices', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              devices: deviceList,
              startTime: startTimestamp,
              endTime: endTimestamp
            })
          });

          if (response.ok) {
            const { results } = await response.json();
            
            setData(prevData => {
              const updatedData = [...prevData];
              results.forEach((itm: any) => {
                const devname = String(itm.devicename).trim().toLowerCase();
                const idx = updatedData.findIndex(d => String(d.deviceNumber).trim().toLowerCase() === devname);
                if (idx !== -1) {
                  updatedData[idx] = { 
                    ...updatedData[idx], 
                    internalStatus: itm.status, 
                    isAnalyzed: true,
                    recorderId: itm.recorderId 
                  };
                }
              });
              return updatedData;
            });
          } else {
            // Fallback
            setData(prevData => {
              const updatedData = [...prevData];
              chunk.forEach((d: any) => {
                const devname = String(d.deviceNumber).trim().toLowerCase();
                const idx = updatedData.findIndex(x => String(x.deviceNumber).trim().toLowerCase() === devname);
                if (idx !== -1) {
                  updatedData[idx] = { 
                    ...updatedData[idx], 
                    internalStatus: 'unpaired', 
                    isAnalyzed: true 
                  };
                }
              });
              return updatedData;
            });
          }
        } catch (e) {
          console.error("Batch scanning failed error:", e);
        }

        scannedCount += chunk.length;
        setScanProgress({ current: Math.min(scannedCount, totalToScan), total: totalToScan });
        
        await new Promise(resolve => setTimeout(resolve, 80));
      }

      setScanProgress(null);
      isScanningRef.current = false;
    };

    scanAllPending();

  }, [data, analysisHours]);

  // Processing the masterdata
  const combinedStats = useMemo(() => {
    const stats: Record<string, { name: string, active: number, inactive: number, unpaired: number, pending: number, devices: any[] }> = {};
    
    data.forEach(row => {
      if (!row.deviceNumber) return;
      const facility = row.facilityName || 'Unknown';
      if (!stats[facility]) {
        stats[facility] = { name: facility, active: 0, inactive: 0, unpaired: 0, pending: 0, devices: [] };
      }
      
      const status = row.internalStatus;
      if (status === 'active') stats[facility].active++;
      else if (status === 'inactive') stats[facility].inactive++;
      else if (status === 'pending_analysis') stats[facility].pending++;
      else stats[facility].unpaired++;
      
      stats[facility].devices.push({...row});
    });
    
    return Object.values(stats).sort((a,b) => (b.active + b.inactive + b.pending) - (a.active + a.inactive + a.pending));
  }, [data]);


  const runIssueAnalysis = async (facilityName: string, devices: any[]) => {
    setAnalyzingIssues(true);
    setSelectedFacility(facilityName);
    setIssueData([]);
    
    // Find inactive or pending devices
    const inactiveDevices = devices.filter(d => d.internalStatus === 'inactive' || d.internalStatus === 'pending_analysis');
    if (inactiveDevices.length === 0) {
      setAnalyzingIssues(false);
      return;
    }

    try {
      // Analyze last 4 hours
      const endTimestamp = Math.floor(Date.now() / 1000);
      const startTimestamp = endTimestamp - (4 * 3600);
      
      const BATCH_SIZE = 100;
      let allHits: any[] = [];
      const deviceNums = inactiveDevices.map(d => String(d.deviceNumber).trim()).filter(Boolean);
      
      const fetchPromises = [];
      for (let i = 0; i < deviceNums.length; i += BATCH_SIZE) {
        const chunk = deviceNums.slice(i, i + BATCH_SIZE);
        const fetchBatch = chunk.map(d => ({
          deviceName: d,
          startTime: startTimestamp * 1000000,
          endTime: endTimestamp * 1000000
        }));

        fetchPromises.push(
          fetch('/api/fetch-data', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'batch', batch: fetchBatch })
          }).then(r => r.ok ? r.json() : { hits: [] }).catch(() => ({ hits: [] }))
        );
      }
      
      const results = await Promise.all(fetchPromises);
      results.forEach(result => {
        if (result.hits) allHits = [...allHits, ...result.hits];
      });

      const config = {
        duplicateMergeWindow: 300,
        offlineThreshold: 30,
        disconnectDurationThreshold: 10,
        alertFrequencyThreshold: 5
      };
      
      const processed = processDeviceData(allHits, config, Date.now()/1000, { start: startTimestamp * 1000, end: endTimestamp * 1000 });
      setIssueData(processed);
    } catch(err) {
      console.error(err);
    } finally {
      setAnalyzingIssues(false);
    }
  };

  const globalActive = combinedStats.reduce((acc, f) => acc + f.active, 0);
  const globalInactive = combinedStats.reduce((acc, f) => acc + f.inactive, 0);
  const globalUnpaired = combinedStats.reduce((acc, f) => acc + f.unpaired, 0);
  const globalPending = combinedStats.reduce((acc, f) => acc + f.pending, 0);
  const total = globalActive + globalInactive + globalUnpaired + globalPending;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-white mb-1 flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_12px_rgba(16,185,129,0.8)]" />
              Active Executive View
            </h1>
            <p className="text-zinc-500 text-sm tracking-wide">REAL-TIME PORTFOLIO HEALTH & VECTOR INSTANCE TRACKING</p>
          </div>
          <div className="flex items-center gap-4">
            {scanProgress && (
              <div className="flex flex-col items-end gap-1 text-zinc-500 text-sm w-48">
                <div className="flex items-center gap-2">
                  <Loader2 className="animate-spin" size={16} />
                  <span>Fast Scanning {scanProgress.current} / {scanProgress.total}</span>
                </div>
                <div className="w-full bg-zinc-800 rounded-full h-1 overflow-hidden mt-1">
                  <div className="bg-indigo-500 h-full transition-all duration-300" style={{ width: `${(scanProgress.current / Math.max(1, scanProgress.total)) * 100}%` }} />
                </div>
              </div>
            )}
            {!scanProgress && (loading || globalPending > 0) && (
              <div className="flex items-center gap-2 text-zinc-500 text-sm">
                <Loader2 className="animate-spin" size={16} />
                <span>{globalPending > 0 ? `Analyzing ${globalPending} remaining...` : 'Loading masterlist...'}</span>
              </div>
            )}
            <div className="text-right">
              <div className="text-xs text-zinc-500 uppercase tracking-widest font-bold">Total Portfolio</div>
              <div className="text-2xl font-mono font-medium">{total.toLocaleString()}</div>
            </div>
          </div>
        </div>

        {/* Fleet Source Selection Tabs */}
        <div className="flex border-b border-zinc-800 gap-1">
          <button
            onClick={() => handleSourceModeChange('spreadsheet')}
            className={`px-5 py-3 text-sm font-semibold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              sourceMode === 'spreadsheet'
                ? 'border-indigo-500 text-white bg-indigo-500/5'
                : 'border-transparent text-zinc-500 hover:text-zinc-350'
            }`}
          >
            <Server size={16} />
            Masterlist Spreadsheet Fleet
          </button>
          <button
            onClick={() => handleSourceModeChange('custom')}
            className={`px-5 py-3 text-sm font-semibold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
              sourceMode === 'custom'
                ? 'border-indigo-500 text-white bg-indigo-500/5'
                : 'border-transparent text-zinc-500 hover:text-zinc-350'
            }`}
          >
            <Sliders size={16} />
            Custom Query Fleet
          </button>
        </div>

        {/* Custom Query Input Section (Only show if sourceMode === 'custom') */}
        {sourceMode === 'custom' && (
          <div className="bg-[#121212] border border-zinc-800 p-6 rounded-2xl space-y-6 animate-in fade-in duration-200">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-white">Custom Query Fleet Controls</h2>
                <p className="text-xs text-zinc-500">Query and analyze health status for a custom list of devices, user IDs, or CSV batches.</p>
              </div>
              <div className="flex items-center gap-2">
                {['device', 'user', 'csv'].map((type) => (
                  <button
                    key={type}
                    onClick={() => {
                      setCustomTab(type as any);
                      setImportStatus(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      customTab === type
                        ? 'bg-indigo-600/10 border border-indigo-500/50 text-indigo-400'
                        : 'bg-[#18181b] hover:bg-[#202024] text-zinc-400 border border-zinc-900'
                    }`}
                  >
                    {type === 'device' ? 'Device Names' : type === 'user' ? 'User IDs' : 'CSV Upload'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="md:col-span-2">
                {customTab === 'device' && (
                  <textarea
                    value={customDeviceInput}
                    onChange={(e) => setCustomDeviceInput(e.target.value)}
                    placeholder="Enter device names separated by commas, spaces, or newlines (e.g. 19020340, 19020455)..."
                    className="w-full h-32 px-4 py-3 bg-[#0a0a0a] border border-zinc-800 rounded-xl text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all resize-none font-mono text-zinc-250 placeholder-zinc-650"
                  />
                )}
                {customTab === 'user' && (
                  <textarea
                    value={customUserInput}
                    onChange={(e) => setCustomUserInput(e.target.value)}
                    placeholder="Enter User IDs separated by commas, spaces, or newlines (e.g. e8fc20fb-65b0-466d-96f7-b2bd3a496f8a)..."
                    className="w-full h-32 px-4 py-3 bg-[#0a0a0a] border border-zinc-800 rounded-xl text-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all resize-none font-mono text-zinc-250 placeholder-zinc-650"
                  />
                )}
                {customTab === 'csv' && (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); handleCustomFileUpload(e); }}
                    onClick={() => document.getElementById('custom-csv-upload')?.click()}
                    className={`border-2 border-dashed rounded-xl h-32 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer bg-[#0a0a0a] ${
                      customCsvBatch.length > 0 ? 'border-emerald-500/50 hover:border-emerald-400' : 'border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <input id="custom-csv-upload" type="file" accept=".csv" className="hidden" onChange={handleCustomFileUpload} />
                    <FileText className={`w-8 h-8 ${customCsvBatch.length > 0 ? 'text-emerald-500' : 'text-zinc-500'}`} />
                    <div className="text-center px-4">
                      <p className="text-xs font-bold text-zinc-300">
                        {customCsvBatch.length > 0 ? `${customCsvBatch.length} lines parsed successfully` : 'Click or drag CSV file here'}
                      </p>
                      <p className="text-[10px] text-zinc-500 mt-1">Expected columns: devicename, userid</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between space-y-4">
                <div className="p-4 bg-[#0a0a0a] border border-zinc-850 rounded-xl text-[11px] text-zinc-400 space-y-1 bg-zinc-950/20">
                  <div className="font-semibold text-zinc-300 mb-1">TIPS / DATA FORMATS:</div>
                  {customTab === 'device' && <div>• Paste raw device serial numbers or names directly.</div>}
                  {customTab === 'user' && <div>• We will query OpenObserve to find device names associated with these User IDs in specified window.</div>}
                  {customTab === 'csv' && (
                    <>
                      <div>• Upload comma-separated tables.</div>
                      <div>• Header columns starting with or containing <code className="bg-zinc-900 px-1 py-0.5 rounded text-zinc-300 font-mono text-[9px]">devicename</code> or <code className="bg-zinc-900 px-1 py-0.5 rounded text-zinc-300 font-mono text-[9px]">userid</code> will be extracted automatically.</div>
                    </>
                  )}
                  <div>• Active polling will query health status for all devices automatically on a 1-minute ticker.</div>
                </div>

                <button
                  type="button"
                  onClick={handleLoadCustomFleet}
                  disabled={isImporting || (customTab === 'device' && !customDeviceInput.trim()) || (customTab === 'user' && !customUserInput.trim()) || (customTab === 'csv' && customCsvBatch.length === 0)}
                  className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:from-zinc-800 disabled:to-zinc-850 disabled:text-zinc-500 disabled:cursor-not-allowed text-white font-semibold text-xs rounded-xl shadow-lg transition-all active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2"
                >
                  {isImporting ? (
                    <>
                      <Loader2 className="animate-spin" size={14} />
                      <span>Resolving and Loading...</span>
                    </>
                  ) : (
                    <span>LOAD & DEPLOY CUSTOM FLEET</span>
                  )}
                </button>
              </div>
            </div>

            {importStatus && (
              <div className={`p-3.5 rounded-xl text-xs border ${
                importStatus.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                importStatus.type === 'error' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' :
                'bg-blue-500/10 border-blue-500/20 text-blue-400'
              }`}>
                {importStatus.message}
              </div>
            )}
          </div>
        )}

        {/* Google Authentication Lock for Spreadsheet tab (if no token) */}
        {sourceMode === 'spreadsheet' && !token && (
          <div className="bg-[#121212] border border-zinc-800 p-12 rounded-2xl flex flex-col items-center justify-center text-center space-y-6">
            <Database size={48} className="text-zinc-500 animate-pulse" />
            <div className="space-y-2">
              <h2 className="text-xl font-medium text-white tracking-tight">Connect Google Vault for Spreadsheet Fleet</h2>
              <p className="text-sm text-zinc-500 max-w-md mx-auto">This tab displays the inventory masterlist pulled directly from secure spreadsheets. Connect your Google account to authorize retrieval.</p>
            </div>
            <button
              onClick={handleAuth}
              className="bg-white text-black px-6 py-2.5 rounded-full font-semibold hover:bg-zinc-200 transition-colors uppercase tracking-wide text-xs cursor-pointer"
            >
              Connect Secure Vault
            </button>
          </div>
        )}

        {/* View Contents - only render panels if we are not locked out */}
        {!(sourceMode === 'spreadsheet' && !token) && (
          <>
            {/* Vital Upload Check Window Selector */}
            <div className="bg-[#121212] border border-zinc-800 p-4 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Clock className="text-zinc-400" size={18} />
                <div>
                  <div className="text-xs font-bold text-zinc-300 uppercase tracking-wider">Vital Upload Analysis Window</div>
                  <div className="text-[11px] text-zinc-500">Flag hardware inactive if no vitals are uploaded in this timeframe</div>
                </div>
              </div>
              
              <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                {[4, 12, 24, 48, 72].map((hr) => (
                  <button
                    key={hr}
                    type="button"
                    onClick={() => handleHoursChange(hr)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      analysisHours === hr && !customHours
                        ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-650/30'
                        : 'bg-[#18181b] text-zinc-400 hover:text-white border border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    {hr} Hours
                  </button>
                ))}
                
                <div className="flex items-center gap-2 bg-[#18181b] border border-zinc-800 rounded-lg px-2 py-1 w-24 border-zinc-800 focus-within:border-zinc-700">
                  <span className="text-[9px] text-zinc-500 uppercase tracking-widest font-mono font-bold">Custom</span>
                  <input
                    type="number"
                    min="0.1"
                    step="0.5"
                    placeholder="Hrs"
                    value={customHours}
                    onChange={(e) => handleCustomHoursChange(e.target.value)}
                    className="bg-transparent text-white text-xs w-full focus:outline-none font-mono text-right"
                  />
                </div>

                {/* Auto Refresh Ticker Switches */}
                <div className="flex items-center gap-2.5 border-l border-zinc-800 pl-3.5">
                  <button
                    type="button"
                    onClick={() => setIsAutoRefresh(!isAutoRefresh)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      isAutoRefresh
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                        : 'bg-[#18181b] border-zinc-800 text-zinc-500 hover:text-zinc-400'
                    }`}
                  >
                    <div className={`h-1.5 w-1.5 rounded-full ${isAutoRefresh ? 'bg-emerald-450 animate-pulse' : 'bg-zinc-600'}`} />
                    {isAutoRefresh ? `Auto-poll (Scans in ${countdown}s)` : 'Enable Live Ticker'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setData(prev => prev.map(d => ({
                      ...d,
                      internalStatus: 'pending_analysis',
                      isAnalyzed: false
                    })));
                    setCountdown(60);
                  }}
                  disabled={isScanningRef.current || loading}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-750 transition-all flex items-center gap-1 ml-auto md:ml-1 disabled:opacity-50 cursor-pointer"
                >
                  Re-Scan Fleet
                </button>
              </div>
            </div>

        {/* Global KPIs */}
        <div className="grid grid-cols-4 gap-6">
          <div className="bg-[#121212] border border-emerald-900/40 p-6 rounded-2xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="text-emerald-500 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
              <Activity size={14} /> Active Deployments
            </div>
            <div className="text-5xl font-mono text-white tracking-tight">{globalActive}</div>
            <div className="mt-4 text-xs text-zinc-500">{((globalActive/total)*100 || 0).toFixed(1)}% of total inventory</div>
          </div>

          <div className="bg-[#121212] border border-amber-900/40 p-6 rounded-2xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-amber-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="text-amber-500 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
              <AlertTriangle size={14} /> Inactive / Offline
            </div>
            <div className="text-5xl font-mono text-white tracking-tight">{globalInactive}</div>
            <div className="mt-4 text-xs text-zinc-500">{((globalInactive/total)*100 || 0).toFixed(1)}% of total inventory</div>
          </div>

          <div className="bg-[#121212] border border-zinc-800 p-6 rounded-2xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-zinc-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="text-zinc-400 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
              <Server size={14} /> Unpaired
            </div>
            <div className="text-5xl font-mono text-white tracking-tight">{globalUnpaired}</div>
            <div className="mt-4 text-xs text-zinc-500">Awaiting assignment</div>
          </div>

          <div className="bg-[#121212] border border-indigo-900/30 p-6 rounded-2xl relative overflow-hidden group">
            <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="text-indigo-400 text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2">
              <TrendingUp size={14} /> Pending Analysis
            </div>
            <div className="text-5xl font-mono text-white tracking-tight">{globalPending}</div>
            <div className="mt-4 text-xs text-zinc-500">Live validation running</div>
          </div>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-12 gap-8">
          
          {/* Facility List */}
          <div className="col-span-5 space-y-6">
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-zinc-400 border-b border-zinc-800 pb-4">
              <Building2 size={16} />
              Facility Breakdown
            </div>
            <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
              {combinedStats.map(fac => (
                <div 
                  key={fac.name}
                  onClick={() => runIssueAnalysis(fac.name, fac.devices)}
                  className={`p-4 rounded-xl cursor-pointer transition-all border ${selectedFacility === fac.name ? 'bg-zinc-900 border-zinc-700 shadow-xl' : 'bg-[#121212] border-zinc-900/50 hover:border-zinc-800'}`}
                >
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="font-medium text-zinc-200">{fac.name}</h3>
                    <ChevronRight size={16} className={`text-zinc-600 transition-transform ${selectedFacility === fac.name ? 'translate-x-1 text-zinc-400' : ''}`} />
                  </div>
                  
                  {/* Mini-meter */}
                  <div className="flex h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden mb-3">
                    <div style={{ width: `${(fac.active / fac.devices.length) * 100}%` }} className="bg-emerald-500 transition-all duration-500" />
                    <div style={{ width: `${(fac.inactive / fac.devices.length) * 100}%` }} className="bg-amber-500 transition-all duration-500" />
                    <div style={{ width: `${(fac.unpaired / fac.devices.length) * 100}%` }} className="bg-zinc-700 transition-all duration-500" />
                    <div style={{ width: `${(fac.pending / fac.devices.length) * 100}%` }} className="bg-indigo-500/50 transition-all duration-500 relative overflow-hidden">
                       <div className="absolute inset-0 w-full bg-gradient-to-r from-transparent via-white/20 to-transparent animate-pulse" />
                    </div>
                  </div>
                  
                  <div className="flex gap-4 text-xs text-zinc-500 font-mono">
                    <span className="text-emerald-500/80">{fac.active} Act</span>
                    <span className="text-amber-500/80">{fac.inactive} InA</span>
                    <span>{fac.unpaired} UnP</span>
                    {fac.pending > 0 && <span className="text-indigo-400">{fac.pending} Calc</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Deep Dive & Issue Analysis */}
          <div className="col-span-7">
            {selectedFacility ? (
              <div className="bg-[#121212] border border-zinc-800 rounded-2xl p-8 min-h-[600px]">
                <div className="flex justify-between items-end border-b border-zinc-800 pb-6 mb-6">
                  <div>
                    <h2 className="text-2xl font-medium tracking-tight mb-2">{selectedFacility}</h2>
                    <p className="text-zinc-500 text-sm">Issue analysis of inactive hardware</p>
                  </div>
                  {analyzingIssues && (
                    <div className="flex items-center gap-2 text-sm text-zinc-400">
                      <div className="h-4 w-4 rounded-full border-2 border-zinc-500 border-t-transparent animate-spin" />
                      Analyzing Telemetry...
                    </div>
                  )}
                </div>

                {!analyzingIssues && issueData.length > 0 ? (
                  <div className="space-y-6">
                    {/* Insights Summary generator based on issueData */}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-[#0a0a0a] border border-amber-900/30 p-5 rounded-xl">
                        <div className="text-xs text-amber-500 font-bold uppercase tracking-widest mb-1">Network Anomalies</div>
                        <div className="text-3xl font-mono">
                          {issueData.filter(d => d.wifi_disconnect_count > 5 || d.weak_wifi_count > 50).length}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1">Devices with &gt;5 disconnects or weak signals</div>
                      </div>
                      <div className="bg-[#0a0a0a] border border-rose-900/30 p-5 rounded-xl">
                        <div className="text-xs text-rose-500 font-bold uppercase tracking-widest mb-1">Compute / File Stucks</div>
                        <div className="text-3xl font-mono">
                           {issueData.filter(d => d.file_stuck_count > 0 || d.sample_drop_count > 10).length}
                        </div>
                        <div className="text-xs text-zinc-500 mt-1">Devices queueing data</div>
                      </div>
                    </div>

                    <div className="text-sm font-semibold uppercase tracking-widest text-zinc-400 mt-8 mb-4">
                      Inactive Vectors List
                    </div>
                    <div className="space-y-3">
                      {issueData.map((d, i) => (
                        <div key={i} className="flex items-center justify-between p-4 bg-[#0a0a0a] border border-zinc-800 rounded-xl">
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-zinc-200">{d.devicename}</span>
                            <span className="text-xs text-zinc-500">Last Seen: {d.latest_online_status === 'OFFLINE' ? new Date(d.last_online_status_time * 1000).toLocaleTimeString(undefined, { timeZone: 'UTC' }) + ' UTC' : 'Unknown'}</span>
                          </div>
                          
                          <div className="flex items-center gap-3">
                            {d.wifi_disconnect_count > 0 && (
                              <div className="px-2 py-1 bg-rose-500/10 text-rose-500 text-xs rounded font-medium flex items-center gap-1">
                                <WifiOff size={12} /> {d.wifi_disconnect_count} Drops
                              </div>
                            )}
                            {d.file_stuck_count > 0 && (
                              <div className="px-2 py-1 bg-amber-500/10 text-amber-500 text-xs rounded font-medium flex items-center gap-1">
                                <Database size={12} /> Stuck
                              </div>
                            )}
                            {d.wifi_disconnect_count === 0 && d.file_stuck_count === 0 && (
                              <div className="px-2 py-1 bg-zinc-800 text-zinc-400 text-xs rounded font-medium">
                                Power / Generic
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  !analyzingIssues && (
                    <div className="flex flex-col items-center justify-center h-full text-zinc-500 pt-20">
                      <PieChartIcon size={48} className="mb-4 opacity-20" />
                      <p>Select a facility to run intensive multi-vector analysis</p>
                      <p className="text-xs mt-2 opacity-50">Requires inactive devices to be present</p>
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="bg-[#121212] border border-zinc-800 rounded-2xl p-8 min-h-[600px] flex flex-col items-center justify-center text-zinc-500">
                <LayoutDashboard size={48} className="mb-4 opacity-20" />
                <p>Select a facility to view deployment matrix</p>
              </div>
            )}
          </div>
        </div>
          </>
        )}

      </div>
    </div>
  );
}

// Icon hack to fix build if one was missing
const Loader2 = ({ className, size }: { className?: string; size?: number }) => (
  <svg className={className} width={size||24} height={size||24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
);
const LayoutDashboard = ({ className, size }: { className?: string; size?: number }) => (
  <svg className={className} width={size||24} height={size||24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/></svg>
);
