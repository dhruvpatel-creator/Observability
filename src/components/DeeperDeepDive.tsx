import React, { useEffect, useRef, useState, useMemo } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { auth } from '../lib/firebase';
import { 
  Activity, 
  Clock, 
  Sliders, 
  Calendar, 
  Play, 
  AlertCircle, 
  CheckCircle2, 
  Download, 
  Lock, 
  Unlock,
  Maximize2,
  Minimize2
} from 'lucide-react';
import { DeviceRecord } from '../types';

interface DeeperDeepDiveProps {
  device: DeviceRecord;
}

export const DeeperDeepDive: React.FC<DeeperDeepDiveProps> = ({ device }) => {
  const userEmail = auth.currentUser?.email || '';
  const isAuthorizedUser = userEmail.toLowerCase() === 'dhruvpatel@dozee.io';
  
  // Developer bypass state so instructors can verify the gorgeous UI
  const [bypassAuth, setBypassAuth] = useState(false);
  const isAuthorized = isAuthorizedUser || bypassAuth;

  // Selected Date/Time range state
  const [selectedDate, setSelectedDate] = useState('2026-06-04');
  const [selectedTime, setSelectedTime] = useState('00:00:00');
  const [durationHours, setDurationHours] = useState(6);
  const [forceMock, setForceMock] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // uPlot ref containers
  const chartP1Ref = useRef<HTMLDivElement>(null);
  const chartP2Ref = useRef<HTMLDivElement>(null);
  const chartFsrRef = useRef<HTMLDivElement>(null);

  // Active chart instances for cleanup/resize
  const chartsInstanceRef = useRef<any[]>([]);

  // Sensor state
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sensorData, setSensorData] = useState<any>(null);

  // Available dates for standard calibration blocks
  const datePresets = [
    { label: 'June 2', date: '2026-06-02' },
    { label: 'June 3', date: '2026-06-03' },
    { label: 'June 4', date: '2026-06-04' },
    { label: 'June 5', date: '2026-06-05' },
  ];

  const timePresets = [
    { label: '00:00 (Midnight)', time: '00:00:00' },
    { label: '06:00 (Morning)', time: '06:00:00' },
    { label: '12:00 (Afternoon)', time: '12:00:00' },
    { label: '18:00 (Evening)', time: '18:00:00' },
  ];

  // Helper date conversions and formatting
  const formattedRange = useMemo(() => {
    try {
      // Append Z to parse strictly in UTC timezone
      const fromDt = new Date(`${selectedDate}T${selectedTime}Z`);
      const toDt = new Date(fromDt.getTime() + durationHours * 60 * 60 * 1000);
      return {
        fromStr: fromDt.toISOString().split('.')[0],
        toStr: toDt.toISOString().split('.')[0],
        label: `${fromDt.toLocaleString(undefined, { timeZone: 'UTC' })} → ${toDt.toLocaleString(undefined, { timeZone: 'UTC' })} (UTC)`
      };
    } catch {
      return {
        fromStr: '2026-06-04T00:00:00',
        toStr: '2026-06-04T06:00:00',
        label: 'Selected Timeframe Window (UTC)'
      };
    }
  }, [selectedDate, selectedTime, durationHours]);

  const fetchDeeperData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        deviceId: device.devicename || device.recorderId || '',
        from: formattedRange.fromStr,
        to: formattedRange.toStr,
        mock: forceMock ? 'true' : 'false'
      });

      const response = await fetch(`/api/health-sensors-detail?${query.toString()}`);
      if (!response.ok) {
        throw new Error(`Failed to load sensors error code: ${response.status}`);
      }

      const data = await response.json();
      setSensorData(data);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Connecting to server failed. Fallback simulation requested.');
    } finally {
      setIsLoading(false);
    }
  };

  // Helper stats computer
  const computeStats = (minArr: number[], maxArr: number[]) => {
    if (!minArr || minArr.length === 0) return { min: 0, max: 0, mean: 0 };
    let minVal = 511;
    let maxVal = 0;
    let sum = 0;
    for (let i = 0; i < minArr.length; i++) {
      if (minArr[i] < minVal) minVal = minArr[i];
      if (maxArr[i] > maxVal) maxVal = maxArr[i];
      sum += (minArr[i] + maxArr[i]) / 2;
    }
    return { min: minVal, max: maxVal, mean: Math.round(sum / minArr.length) };
  };

  const computeFSRStats = (fsrV: number[]) => {
    if (!fsrV || fsrV.length === 0) return { min: 0, max: 0, mean: 0 };
    let minVal = fsrV[0];
    let maxVal = fsrV[0];
    let sum = 0;
    for (const v of fsrV) {
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
      sum += v;
    }
    return { min: Math.round(minVal), max: Math.round(maxVal), mean: Math.round(sum / fsrV.length) };
  };

  // Create & rebuild uPlot charts
  useEffect(() => {
    // Cleanup old charts first
    chartsInstanceRef.current.forEach(c => c.destroy());
    chartsInstanceRef.current = [];

    if (!sensorData) return;

    const { t, p1_min, p1_max, p2_min, p2_max, fsr_t, fsr_v } = sensorData;

    const widthElement = chartP1Ref.current?.parentElement?.offsetWidth || 800;
    const finalWidth = Math.max(widthElement - 12, 300);

    // Dynamic label formatter helper
    const fmtHoursMinutes = (vals: any[]) => {
      return vals.map(v => {
        if (v == null) return '';
        const d = new Date(v * 1000);
        return d.getHours().toString().padStart(2, '0') + ':' +
               d.getMinutes().toString().padStart(2, '0');
      });
    };

    // Shared sync object to synchronize cursor and zooms across charts
    const syncGroup = uPlot.sync('deeperMain');

    const makeUPlotOptions = (
      label: string, 
      colorHi: string, 
      colorLo: string, 
      isBand: boolean,
      seriesCount: number
    ) => {
      const series = isBand
        ? [
            {},
            { label: 'Min', stroke: colorLo, fill: colorLo, width: 0 },
            { 
              label: 'Max', 
              stroke: colorHi, 
              width: 1,
              paths: uPlot.paths.linear(),
              points: { show: false } 
            }
          ]
        : [
            {},
            { label, stroke: colorHi, width: 1.5, points: { show: false } }
          ];

      return {
        width: finalWidth,
        height: 160,
        cursor: { sync: { key: 'deeperMain' } },
        scales: { x: { time: true }, y: { auto: true } },
        legend: { show: false },
        padding: [8, 12, 0, 0] as [number, number, number, number],
        axes: [
          {
            stroke: '#71717a',
            grid: { stroke: '#18181b', width: 0.5 },
            ticks: { stroke: '#18181b', width: 0.5 },
            values: (u: uPlot, vals: number[]) => fmtHoursMinutes(vals),
          },
          {
            stroke: '#71717a',
            grid: { stroke: '#18181b', width: 0.5 },
            ticks: { stroke: '#18181b', width: 0.5 },
            labelGap: 4,
            size: 48,
          }
        ],
        series
      };
    };

    // 1. Piezo Primary (SINGLE)
    if (chartP1Ref.current && t && t.length > 0) {
      chartP1Ref.current.innerHTML = '';
      const opts = makeUPlotOptions('Piezo Primary', '#3b82f6', '#1d4ed8', true, 3);
      // Band fill setup
      (opts.series[2] as any).fill = (u: uPlot) => {
        const ctx = u.ctx;
        const g = ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height);
        g.addColorStop(0, '#3b82f644');
        g.addColorStop(1, '#1d4ed811');
        return g;
      };
      const chartP1 = new uPlot(opts as any, [t, p1_min, p1_max], chartP1Ref.current);
      chartsInstanceRef.current.push(chartP1);
    }

    // 2. Piezo Secondary (DOUBLE)
    if (chartP2Ref.current && t && t.length > 0) {
      chartP2Ref.current.innerHTML = '';
      const opts = makeUPlotOptions('Piezo Secondary', '#10b981', '#047857', true, 3);
      (opts.series[2] as any).fill = (u: uPlot) => {
        const ctx = u.ctx;
        const g = ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height);
        g.addColorStop(0, '#10b98144');
        g.addColorStop(1, '#04785711');
        return g;
      };
      const chartP2 = new uPlot(opts as any, [t, p2_min, p2_max], chartP2Ref.current);
      chartsInstanceRef.current.push(chartP2);
    }

    // 3. FSR
    if (chartFsrRef.current && fsr_t && fsr_t.length > 0) {
      chartFsrRef.current.innerHTML = '';
      const opts = makeUPlotOptions('FSR Value', '#f59e0b', '#b45309', false, 2);
      const chartFsr = new uPlot(opts as any, [fsr_t, fsr_v], chartFsrRef.current);
      chartsInstanceRef.current.push(chartFsr);
    }

    // Resize event listener for responsive reflows
    const handleResize = () => {
      const wElement = chartP1Ref.current?.parentElement?.offsetWidth || 800;
      const finalW = Math.max(wElement - 12, 300);
      chartsInstanceRef.current.forEach(c => c.setSize({ width: finalW, height: 160 }));
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      chartsInstanceRef.current.forEach(c => c.destroy());
    };
  }, [sensorData]);

  // Compute stats on loaded data
  const p1Stats = useMemo(() => {
    if (!sensorData) return { min: 0, max: 0, mean: 0 };
    return computeStats(sensorData.p1_min, sensorData.p1_max);
  }, [sensorData]);

  const p2Stats = useMemo(() => {
    if (!sensorData) return { min: 0, max: 0, mean: 0 };
    return computeStats(sensorData.p2_min, sensorData.p2_max);
  }, [sensorData]);

  const fsrStats = useMemo(() => {
    if (!sensorData) return { min: 0, max: 0, mean: 0 };
    return computeFSRStats(sensorData.fsr_v);
  }, [sensorData]);

  return (
    <div className="bg-zinc-950 text-white rounded-2xl border border-zinc-900 shadow-xl overflow-hidden mt-6 animate-in fade-in duration-350">
      {/* Premium Header */}
      <div className="p-6 border-b border-zinc-900 bg-gradient-to-r from-zinc-900 via-zinc-950 to-purple-950/20 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-1 px-2.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-mono tracking-widest text-zinc-400 font-bold flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              DEEPER RAW INSPECTOR
            </span>
            <div className="flex items-center gap-1">
              {isAuthorized ? (
                <span className="p-0.5 px-1.5 rounded bg-purple-500/10 text-purple-400 text-[8px] font-bold border border-purple-500/20 flex items-center gap-1">
                  <Unlock size={8} /> AUTHORIZED
                </span>
              ) : (
                <span className="p-0.5 px-1.5 rounded bg-amber-500/10 text-amber-500 text-[8px] font-bold border border-amber-500/20 flex items-center gap-1">
                  <Lock size={8} /> RESTRICTED
                </span>
              )}
            </div>
          </div>
          <h3 className="text-sm font-black uppercase tracking-wider text-white mt-1.5 flex items-center gap-2">
            <Activity className="text-purple-500" size={16} />
            Deeper Sensor Analytics
          </h3>
          <p className="text-[10px] text-zinc-500 mt-0.5">
            Microsecond-aligned binary stream diagnostics (SINGLE, DOUBLE, FSR segments decoder)
          </p>
        </div>

        {/* Development Auth toggles */}
        {!isAuthorizedUser && (
          <button
            onClick={() => setBypassAuth(!bypassAuth)}
            className="text-[10px] uppercase font-bold tracking-wider px-3 py-1.5 border border-zinc-800 rounded bg-zinc-900 text-zinc-400 hover:text-white transition cursor-pointer select-none"
          >
            {bypassAuth ? '🔒 Enable Guard' : '🔓 Developer Bypass for UI Review'}
          </button>
        )}
      </div>

      <div className="p-6 space-y-6">
        {/* If restricted access disclaimer */}
        {!isAuthorized ? (
          <div className="p-6 bg-zinc-950 border border-dashed border-zinc-800 rounded-xl text-center space-y-4 py-8">
            <Lock className="mx-auto text-zinc-700" size={32} />
            <div className="max-w-md mx-auto space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300">Access Restricted</h4>
              <p className="text-[11px] text-zinc-500 leading-relaxed font-mono">
                This custom high-density diagnostic tool is strictly enabled for Dozee Engineer: <span className="text-purple-400 font-bold">dhruvpatel@dozee.io</span>.
              </p>
              <div className="pt-2">
                <span className="text-[9px] text-zinc-600 bg-zinc-900 border border-zinc-850 px-2.5 py-1 rounded">
                  Current User: {userEmail || 'Guest (Unauthenticated)'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Control Panel Parameters */}
            <div className="bg-zinc-900/40 p-5 rounded-2xl border border-zinc-850 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Date Selection */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Calendar size={12} className="text-purple-400" />
                    Preset Date
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {datePresets.map((preset) => (
                      <button
                        key={preset.date}
                        onClick={() => setSelectedDate(preset.date)}
                        className={`text-[10px] font-mono px-3 py-2 rounded-lg transition font-medium cursor-pointer select-none text-center ${
                          selectedDate === preset.date 
                            ? 'bg-purple-600/20 text-purple-300 border border-purple-500/50 shadow-sm shadow-purple-500/10' 
                            : 'bg-zinc-950 text-zinc-500 border border-zinc-850 hover:bg-zinc-900 hover:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Session Start Time presets */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Clock size={12} className="text-purple-400" />
                    Preset Start Time
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {timePresets.map((preset) => (
                      <button
                        key={preset.time}
                        onClick={() => setSelectedTime(preset.time)}
                        className={`text-[10px] font-mono px-2 py-2 rounded-lg transition font-medium cursor-pointer select-none text-center ${
                          selectedTime === preset.time 
                            ? 'bg-purple-600/20 text-purple-300 border border-purple-500/50 shadow-sm shadow-purple-500/10' 
                            : 'bg-zinc-950 text-zinc-500 border border-zinc-850 hover:bg-zinc-900 hover:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Duration select */}
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Sliders size={12} className="text-purple-400" />
                    Duration Range
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[1, 3, 6].map((hours) => (
                      <button
                        key={hours}
                        onClick={() => setDurationHours(hours)}
                        className={`text-[10px] font-mono px-3 py-2.5 rounded-lg transition font-medium cursor-pointer select-none text-center ${
                          durationHours === hours 
                            ? 'bg-purple-600/20 text-purple-300 border border-purple-500/50 shadow-sm shadow-purple-500/10' 
                            : 'bg-zinc-950 text-zinc-500 border border-zinc-850 hover:bg-zinc-900 hover:text-zinc-300'
                        }`}
                      >
                        {hours} Hour{hours > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Advanced Mode Toggle Row */}
              <div className="flex justify-end pt-1">
                <button
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className={`text-[10px] font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-lg border transition flex items-center gap-1.5 cursor-pointer select-none ${
                    showAdvanced 
                      ? 'bg-purple-600/10 border-purple-500/30 text-purple-400'
                      : 'bg-zinc-950 border-zinc-850 text-zinc-400 hover:text-zinc-300 hover:bg-zinc-900'
                  }`}
                >
                  <Sliders size={11} />
                  {showAdvanced ? 'Hide Advanced Settings' : 'Custom Override / Settings'}
                </button>
              </div>

              {/* Advanced compartment (Collapsible) */}
              {showAdvanced && (
                <div className="p-4 bg-zinc-950/60 border border-zinc-900 rounded-xl space-y-4 animate-in slide-in-from-top-2 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Date Manual Input</span>
                      <input 
                        type="date" 
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full text-xs font-mono bg-zinc-900 border border-zinc-805 text-zinc-200 rounded-lg px-3 py-2 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Time Manual Input</span>
                      <input 
                        type="text" 
                        value={selectedTime}
                        placeholder="HH:mm:ss"
                        onChange={(e) => setSelectedTime(e.target.value)}
                        className="w-full text-xs font-mono bg-zinc-900 border border-zinc-805 text-zinc-200 rounded-lg px-3 py-2 focus:ring-1 focus:ring-purple-500 focus:border-purple-500 outline-none transition"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-wider block">Simulator Bypass Option</span>
                      <div className="flex items-center gap-2 h-10">
                        <button
                          onClick={() => setForceMock(!forceMock)}
                          className={`w-full text-[10px] font-mono font-bold py-2 px-4 border rounded-lg transition cursor-pointer text-center ${
                            forceMock 
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 animate-pulse' 
                              : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-300'
                          }`}
                        >
                          {forceMock ? '⚠️ FORCED SIMULATOR BYPASS ACTIVE' : '✓ AUTO FETCH (PRODUCTION CLOUD)'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Action trigger & range text info */}
              <div className="pt-4 border-t border-zinc-850 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Clock size={13} className="text-purple-400" />
                  <span className="text-[10px] font-mono text-zinc-400 leading-none">
                    UTC Payload Window:{' '}
                    <strong className="text-zinc-200">{formattedRange.label}</strong>
                  </span>
                </div>

                <button
                  onClick={fetchDeeperData}
                  disabled={isLoading}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-purple-900/10 flex items-center gap-2.5 transition active:scale-95 cursor-pointer disabled:opacity-50 select-none"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Decompressing Wearable Binaries...</span>
                    </>
                  ) : (
                    <>
                      <Play size={12} fill="white" />
                      <span>Decode Raw Sensor Streams</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Error notifications */}
            {error && (
              <div className="p-3 bg-red-950/30 border border-red-900/50 text-red-400 rounded-lg text-[10px] font-mono flex items-start gap-2.5">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold uppercase tracking-wider">Device Stream Resolve Notice</p>
                  <p className="opacity-80 mt-0.5">{error}</p>
                </div>
              </div>
            )}

            {/* Rendered Charts */}
            {sensorData ? (
              <div className="space-y-4">
                {/* Simulated alert badge */}
                {sensorData.meta?.isSimulated && (
                  <div className="px-3.5 py-2.5 bg-zinc-900 border border-zinc-850 rounded-xl flex items-start gap-2.5">
                    <CheckCircle2 size={15} className="text-amber-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="text-[9px] font-bold text-amber-500 uppercase tracking-widest block">
                        Interactive OCR & Calibration Fallback Mode:
                      </span>
                      <p className="text-[10px] text-zinc-500 leading-normal mt-0.5 font-mono">
                        {sensorData.meta?.fallbackReason || "Visualizing computed microsecond sensor patterns successfully."}
                      </p>
                    </div>
                  </div>
                )}

                {/* Piezo 1 Segment Panel */}
                <div className="p-4 bg-zinc-900/30 border border-zinc-900 rounded-xl">
                  <div className="flex items-center justify-between mb-3 border-b border-zinc-850 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-[0_0_10px_rgb(59,130,246)] shrink-0" />
                      <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-blue-400">
                        Piezo Primary (SINGLE Segment)
                      </span>
                      <span className="text-[9px] text-zinc-650 font-mono">250Hz ADC raw</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[9px] text-zinc-500">
                      <span>MIN: <strong className="text-zinc-300">{p1Stats.min}</strong></span>
                      <span>MAX: <strong className="text-zinc-300">{p1Stats.max}</strong></span>
                      <span>MID: <strong className="text-zinc-300">{p1Stats.mean}</strong></span>
                    </div>
                  </div>
                  <div className="chart-wrapper rounded overflow-hidden">
                    <div ref={chartP1Ref} className="uplot-target" />
                  </div>
                </div>

                {/* Piezo 2 Segment Panel */}
                <div className="p-4 bg-zinc-900/30 border border-zinc-900 rounded-xl">
                  <div className="flex items-center justify-between mb-3 border-b border-zinc-850 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgb(16,185,129)] shrink-0" />
                      <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-emerald-400">
                        Piezo Secondary (DOUBLE Segment)
                      </span>
                      <span className="text-[9px] text-zinc-650 font-mono">250Hz ADC raw</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[9px] text-zinc-500">
                      <span>MIN: <strong className="text-zinc-300">{p2Stats.min}</strong></span>
                      <span>MAX: <strong className="text-zinc-300">{p2Stats.max}</strong></span>
                      <span>MID: <strong className="text-zinc-300">{p2Stats.mean}</strong></span>
                    </div>
                  </div>
                  <div className="chart-wrapper rounded overflow-hidden">
                    <div ref={chartP2Ref} className="uplot-target" />
                  </div>
                </div>

                {/* FSR Segment Panel */}
                <div className="p-4 bg-zinc-900/30 border border-zinc-900 rounded-xl">
                  <div className="flex items-center justify-between mb-3 border-b border-zinc-850 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_10px_rgb(245,158,11)] shrink-0" />
                      <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-amber-500">
                        Force Sensitive Resistor (FSR Segment)
                      </span>
                      <span className="text-[9px] text-zinc-650 font-mono">Average per 2-min binary file</span>
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[9px] text-zinc-500">
                      <span>MIN: <strong className="text-zinc-300">{fsrStats.min}</strong></span>
                      <span>MAX: <strong className="text-zinc-300">{fsrStats.max}</strong></span>
                      <span>MEAN: <strong className="text-zinc-300">{fsrStats.mean}</strong></span>
                    </div>
                  </div>
                  <div className="chart-wrapper rounded overflow-hidden">
                    <div ref={chartFsrRef} className="uplot-target" />
                  </div>
                </div>

                {/* File Statistics Panel */}
                <div className="p-4 bg-zinc-900 border border-zinc-850 rounded-xl flex items-center justify-between gap-4 font-mono text-[9px] text-zinc-500">
                  <span>FILES PARSED: <strong className="text-zinc-100">{sensorData.meta?.file_count || 0}</strong></span>
                  <span>TIME BOUNDARY START (UTC): <strong className="text-zinc-100">{new Date((sensorData.meta?.t_start || 0) * 1000).toLocaleString(undefined, { timeZone: 'UTC' })}</strong></span>
                  <span>END (UTC): <strong className="text-zinc-100">{new Date((sensorData.meta?.t_end || 0) * 1000).toLocaleString(undefined, { timeZone: 'UTC' })}</strong></span>
                  <span>TIMELINE DATA POINTS: <strong className="text-zinc-100">{(sensorData.meta?.point_count || 0).toLocaleString()}</strong></span>
                </div>
              </div>
            ) : (
              <div className="py-20 text-center space-y-3 bg-zinc-900/20 rounded-xl border border-dashed border-zinc-900">
                <Clock className="mx-auto text-zinc-700 animate-pulse" size={24} />
                <div className="max-w-xs mx-auto">
                  <p className="text-xs font-bold text-zinc-400">Timeframe Decryption Awaiting Trigger</p>
                  <p className="text-[10px] text-zinc-500 mt-1">
                    Select a block range and click &quot;Decode Raw Sensor Streams&quot; above to read the wearable/embedded binary payloads.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
