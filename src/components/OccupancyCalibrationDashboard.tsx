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
  FileText,
  AlertTriangle,
  HelpCircle,
  Code,
  Download,
  ArrowRight,
  Check,
  RotateCcw,
  Sliders,
  History,
  TrendingDown,
  ChevronDown
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { NewOccupancyLogicDashboard } from "./NewOccupancyLogicDashboard";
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
  Legend,
  LineChart,
  Line
} from "recharts";
import { FACILITY_LIST, ENABLED_OCCUPANCY_FACILITIES, FacilityDetails } from "../constants";
import { auth, googleProvider } from "../lib/firebase";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";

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

interface CalibrationAttempt {
  attemptNumber: number;
  startTime: string;
  endTime?: string;
  durationMinutes?: number;
  status: "STARTED" | "SUCCESS" | "FAILED";
  failureReason?: string | null;
  lowerThreshold?: number | null;
  upperThreshold?: number | null;
  startLog?: EstimatorLog;
  resultLog?: EstimatorLog;
  retryCount?: number;
  isNormalizedPickle?: boolean;
}

export interface ThresholdVersion {
  version: number;
  date: string;
  timestamp: number;
  lower: number;
  upper: number;
  center: number;
  width: number;
}

export interface ThresholdDriftPair {
  versionFrom: number;
  versionTo: number;
  dateFrom: string;
  dateTo: string;
  band1: { lower: number; upper: number; center: number; width: number };
  band2: { lower: number; upper: number; center: number; width: number };
  overlap: number;
  union: number;
  driftScorePct: number; // Metric 1 (0-100%)
  centerShift: number;
  avgWidth: number;
  normalizedShiftPct: number; // Metric 2 (%)
}

export function calculateThresholdDriftPairs(history: ThresholdVersion[]): ThresholdDriftPair[] {
  const pairs: ThresholdDriftPair[] = [];

  for (let i = 0; i < history.length - 1; i++) {
    const v1 = history[i];
    const v2 = history[i + 1];

    if (
      v1.lower === null || v1.upper === null || v1.lower >= v1.upper ||
      v2.lower === null || v2.upper === null || v2.lower >= v2.upper
    ) {
      continue;
    }

    const L1 = v1.lower;
    const U1 = v1.upper;
    const L2 = v2.lower;
    const U2 = v2.upper;

    // Metric 1 — Threshold Drift Score (0–100%)
    const overlap = Math.max(0, Math.min(U1, U2) - Math.max(L1, L2));
    const union = Math.max(U1, U2) - Math.min(L1, L2);
    const driftScorePct = union > 0 ? 100 * (1 - overlap / union) : 0;

    // Metric 2 — Normalized Threshold Shift (%)
    const center1 = (L1 + U1) / 2;
    const center2 = (L2 + U2) / 2;
    const width1 = U1 - L1;
    const width2 = U2 - L2;
    const avgWidth = (width1 + width2) / 2;
    const centerShift = Math.abs(center2 - center1);
    const normalizedShiftPct = avgWidth > 0 ? (100 * centerShift) / avgWidth : 0;

    pairs.push({
      versionFrom: v1.version,
      versionTo: v2.version,
      dateFrom: v1.date,
      dateTo: v2.date,
      band1: { lower: L1, upper: U1, center: center1, width: width1 },
      band2: { lower: L2, upper: U2, center: center2, width: width2 },
      overlap,
      union,
      driftScorePct: parseFloat(driftScorePct.toFixed(1)),
      centerShift: parseFloat(centerShift.toFixed(1)),
      avgWidth: parseFloat(avgWidth.toFixed(1)),
      normalizedShiftPct: parseFloat(normalizedShiftPct.toFixed(1))
    });
  }

  return pairs;
}

export function computePercentiles(arr: number[]): {
  median: string;
  p75: string;
  p90: string;
  p95: string;
  max: string;
  count: number;
} {
  if (arr.length === 0) {
    return { median: "N/A", p75: "N/A", p90: "N/A", p95: "N/A", max: "N/A", count: 0 };
  }
  const sorted = [...arr].sort((a, b) => a - b);
  const getPercentile = (p: number) => {
    if (sorted.length === 1) return sorted[0];
    const index = p * (sorted.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    const weight = index - lower;
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  };

  return {
    median: getPercentile(0.5).toFixed(1) + "%",
    p75: getPercentile(0.75).toFixed(1) + "%",
    p90: getPercentile(0.90).toFixed(1) + "%",
    p95: getPercentile(0.95).toFixed(1) + "%",
    max: sorted[sorted.length - 1].toFixed(1) + "%",
    count: sorted.length
  };
}

// Canonical Failure Reason Helper
function getFailureReason(summary: string = ""): string {
  const s = summary.toUpperCase();
  if (s.includes("SINGLE_STATE") || s.includes("SINGLE STATE") || s.includes("TAG=SINGLE_STATE")) return "SINGLE_STATE";
  if (s.includes("NO SLEEP PICKLE") || s.includes("NO_SLEEP_PICKLE")) return "NO_SLEEP_PICKLE";
  if (
    s.includes("NO FEATURE BLOCKS") ||
    s.includes("NO_FEATURE_BLOCKS") ||
    s.includes("INSUFFICIENT") ||
    s.includes("NOT_ENOUGH_DATA") ||
    s.includes("NOT ENOUGH DATA")
  ) return "NOT_ENOUGH_DATA";

  // Try extracting message after "Calibration failed: "
  const match = summary.match(/Calibration failed:\s*(.+)/i);
  if (match && match[1]) {
    const msg = match[1].trim().toUpperCase();
    if (msg.includes("SINGLE_STATE") || msg.includes("SINGLE STATE")) return "SINGLE_STATE";
    if (msg.includes("NO SLEEP PICKLE") || msg.includes("NO_SLEEP_PICKLE")) return "NO_SLEEP_PICKLE";
    if (msg.includes("NO FEATURE BLOCKS") || msg.includes("NO_FEATURE_BLOCKS") || msg.includes("INSUFFICIENT") || msg.includes("NOT_ENOUGH_DATA")) return "NOT_ENOUGH_DATA";
  }
  return "OTHERS";
}

// Threshold Parser
function parseThresholds(summary: string = ""): { lower: number | null; upper: number | null } {
  let lower: number | null = null;
  let upper: number | null = null;

  const lowerMatch = summary.match(/lower[_\s:=]+(\d+)/i) || summary.match(/LT[_\s:=]+(\d+)/i);
  if (lowerMatch) lower = parseInt(lowerMatch[1], 10);

  const upperMatch = summary.match(/upper[_\s:=]+(\d+)/i) || summary.match(/UT[_\s:=]+(\d+)/i);
  if (upperMatch) upper = parseInt(upperMatch[1], 10);

  // Fallback to FsrBaseline / Delta
  if (lower === null) {
    const baseMatch = summary.match(/FsrBaseline[_\s:=]+([\d.]+)/i) || summary.match(/OccupancyFsrBaseline[_\s:=]+([\d.]+)/i);
    if (baseMatch) lower = Math.round(parseFloat(baseMatch[1]));
  }
  if (upper === null) {
    const deltaMatch = summary.match(/OccupancyFsrDelta[_\s:=]+([\d.]+)/i) || summary.match(/FsrThreshold[_\s:=]+([\d.]+)/i);
    if (deltaMatch) upper = Math.round(parseFloat(deltaMatch[1]));
  }

  return { lower, upper };
}

// Helper: Explicit Success check (Requires TWO_STATES; SINGLE_STATE is strictly excluded and marked as failure)
function isSuccessLog(log: EstimatorLog): boolean {
  const lbl = (log.body_log_label || "").toUpperCase();
  const sum = (log.body_log_summary || "").toUpperCase();

  // Explicit rule: SINGLE_STATE is NEVER a success! Mark as failure instead.
  if (sum.includes("SINGLE_STATE") || sum.includes("SINGLE STATE") || lbl.includes("SINGLE_STATE") || sum.includes("TAG=SINGLE_STATE")) {
    return false;
  }

  return (
    sum.includes("TAG=TWO_STATES") ||
    sum.includes("TWO_STATES") ||
    sum.includes("THRESHOLDS ESTIMATED SUCCESSFULLY") ||
    sum.includes("THRESHOLDS APPLIED MANUALLY") ||
    (lbl === "CALIBRATION SUCCESS" && !sum.includes("SINGLE"))
  );
}

// Helper: Explicit Failure check
function isFailureLog(log: EstimatorLog): boolean {
  const lbl = (log.body_log_label || "").toUpperCase();
  const sum = (log.body_log_summary || "").toUpperCase();

  return (
    lbl === "CALIBRATION FAILED" ||
    lbl.includes("FAILED") ||
    sum.includes("CALIBRATION FAILED") ||
    sum.includes("SINGLE_STATE") ||
    sum.includes("SINGLE STATE") ||
    sum.includes("TAG=SINGLE_STATE") ||
    sum.includes("INSUFFICIENT") ||
    sum.includes("NOT_ENOUGH_DATA") ||
    sum.includes("NOT ENOUGH DATA") ||
    sum.includes("NO FEATURE BLOCKS") ||
    sum.includes("NO_FEATURE_BLOCKS") ||
    sum.includes("NO SLEEP PICKLE") ||
    sum.includes("NO_SLEEP_PICKLE")
  );
}

// Helper: Calibration Started check
function isStartedLog(log: EstimatorLog): boolean {
  const lbl = (log.body_log_label || "").toUpperCase();
  const sum = (log.body_log_summary || "").toUpperCase();
  return (
    lbl === "CALIBRATION STARTED" ||
    lbl.includes("STARTED") ||
    sum.includes("CALIBRATION STARTED") ||
    sum.includes("STARTING FSR CALIBRATION")
  );
}

// Helper: Check if log is a Pairing event
export function isPairingLog(log: EstimatorLog): boolean {
  const lbl = (log.body_log_label || "").toUpperCase();
  const sum = (log.body_log_summary || "").toUpperCase();
  return (
    lbl === "DEVICE LEARNING" ||
    lbl === "DEVICE PAIRED" ||
    lbl === "RESIDENT PAIRED" ||
    (lbl.includes("PAIR") && !lbl.includes("UNPAIR")) ||
    sum.includes("RESIDENT PAIRED") ||
    sum.includes("NEW RESIDENT PAIRED") ||
    sum.includes("DEVICE PAIRED") ||
    sum.includes("PAIRED:") ||
    (sum.includes("PAIRED") && !sum.includes("UNPAIRED"))
  );
}

// Helper: Check if log is an Unpairing event
export function isUnpairingLog(log: EstimatorLog): boolean {
  const lbl = (log.body_log_label || "").toUpperCase();
  const sum = (log.body_log_summary || "").toUpperCase();
  return (
    lbl === "DEVICE UNPAIRED" ||
    lbl === "RESIDENT UNPAIRED" ||
    lbl.includes("UNPAIR") ||
    sum.includes("DEVICE UNPAIRED") ||
    sum.includes("RESIDENT REMOVED") ||
    sum.includes("CALIBRATION RESET, DEVICE UNPAIRED") ||
    sum.includes("UNPAIRED")
  );
}

// Helper: Learning / Reset check
function isLearningLog(log: EstimatorLog): boolean {
  return isPairingLog(log) || (() => {
    const lbl = (log.body_log_label || "").toUpperCase();
    const sum = (log.body_log_summary || "").toUpperCase();
    return (
      lbl.includes("LEARNING") ||
      sum.includes("DEVICE LEARNING") ||
      sum.includes("RETURNED TO LEARNING") ||
      sum.includes("CALIBRATION RESET")
    );
  })();
}

// Helper: Device Unpaired check
function isUnpairedLog(log: EstimatorLog): boolean {
  return isUnpairingLog(log);
}

function DeviceThresholdTrendDrawer({
  deviceNumber,
  ward,
  roomNo,
  thresholdHistory,
  thresholdPairs
}: {
  deviceNumber: string;
  ward?: string;
  roomNo?: string;
  thresholdHistory: ThresholdVersion[];
  thresholdPairs: ThresholdDriftPair[];
}) {
  return (
    <div className="p-4 bg-slate-50 border-t border-slate-200 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="text-blue-600" size={16} />
          <span className="font-mono font-bold text-slate-900 text-xs">
            {deviceNumber} — Threshold Band History &amp; Drift Over Time
          </span>
          <span className="text-[11px] text-slate-500 font-medium">
            ({thresholdHistory.length} Calibrated Version{thresholdHistory.length === 1 ? "" : "s"})
          </span>
        </div>
        <div className="text-[11px] text-slate-500 font-semibold">
          Ward: {ward || "-"} | Room: {roomNo || "-"}
        </div>
      </div>

      {thresholdHistory.length === 0 ? (
        <div className="p-4 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
          No successful threshold calibrations recorded for this device.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Trend Line Chart */}
          <div className="md:col-span-2 bg-white p-3 border border-slate-200 rounded-lg space-y-2">
            <div className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
              <span>Upper (UT) &amp; Lower (LT) Threshold Calibration History</span>
              <span className="text-[10px] text-slate-400 font-mono">Sequential Versioning</span>
            </div>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={thresholdHistory}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ fontSize: "11px", borderRadius: "8px" }}
                    formatter={(value: any, name: any) => [
                      value,
                      name === "upper" ? "Upper Threshold (UT)" : name === "lower" ? "Lower Threshold (LT)" : "Center Band"
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line
                    type="monotone"
                    dataKey="upper"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    name="Upper Threshold (UT)"
                  />
                  <Line
                    type="monotone"
                    dataKey="lower"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    name="Lower Threshold (LT)"
                  />
                  <Line
                    type="monotone"
                    dataKey="center"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    dot={false}
                    name="Band Center"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Consecutive Pair Metrics Table */}
          <div className="bg-white p-3 border border-slate-200 rounded-lg space-y-2 overflow-x-auto">
            <div className="text-[11px] font-bold text-slate-700">
              Consecutive Version Drift Metrics
            </div>

            {thresholdPairs.length === 0 ? (
              <div className="p-3 text-[11px] text-slate-400 text-center font-medium">
                Baseline calibration version set. Drift calculation requires &ge;2 successful versions.
              </div>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {thresholdPairs.map((pair, pIdx) => (
                  <div
                    key={`pair-${pair.versionFrom}-${pair.versionTo}-${pIdx}`}
                    className="p-2.5 bg-slate-50 border border-slate-200 rounded text-[10px] font-mono space-y-1.5"
                  >
                    <div className="flex justify-between font-bold text-slate-800">
                      <span>v{pair.versionFrom} &rarr; v{pair.versionTo}</span>
                      <span className="text-slate-500 font-sans">{pair.dateTo}</span>
                    </div>

                    <div className="text-slate-600 text-[9.5px]">
                      Band 1: [{pair.band1.lower}, {pair.band1.upper}] &rarr; Band 2: [{pair.band2.lower}, {pair.band2.upper}]
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
                      <div className="bg-amber-50 p-1 rounded border border-amber-200 text-center">
                        <div className="text-[9px] text-amber-800 uppercase font-sans">Drift Score</div>
                        <div className="text-xs font-bold text-amber-900">{pair.driftScorePct}%</div>
                      </div>

                      <div className="bg-indigo-50 p-1 rounded border border-indigo-200 text-center">
                        <div className="text-[9px] text-indigo-800 uppercase font-sans">Norm. Shift</div>
                        <div className="text-xs font-bold text-indigo-900">{pair.normalizedShiftPct}%</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function OccupancyCalibrationDashboard() {
  // Dynamic Facilities list for Auto Bed Calibration
  const [enabledFacilities, setEnabledFacilities] = useState<FacilityDetails[]>(ENABLED_OCCUPANCY_FACILITIES);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState<boolean>(false);
  const [isSyncingSheet, setIsSyncingSheet] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [sheetIdInput, setSheetIdInput] = useState<string>("1iEHR6m8aib20Eb5-ENWUNcSagwwRFKF0wzNcKuDAPsc");
  const [sheetTabInput, setSheetTabInput] = useState<string>("Master List");
  const [manualSearchOrg, setManualSearchOrg] = useState<string>("");
  const [selectedOrgIdsInModal, setSelectedOrgIdsInModal] = useState<string[]>(ENABLED_OCCUPANCY_FACILITIES.map(f => f.id));
  const [syncModalTab, setSyncModalTab] = useState<"sheets" | "interactive" | "paste">("sheets");
  const [pasteText, setPasteText] = useState<string>("");

  // Configuration / Landing State
  const [isConfigured, setIsConfigured] = useState<boolean>(false);

  // Facility / Org Selection - default to All Enabled Facilities
  const [selectedOrgId, setSelectedOrgId] = useState<string>("ALL_ENABLED");

  // Fetch current enabled facilities on mount
  const fetchEnabledFacilities = async () => {
    try {
      const res = await fetch("/api/occupancy/enabled-facilities");
      if (res.ok) {
        const data = await res.json();
        if (data.facilities && Array.isArray(data.facilities) && data.facilities.length > 0) {
          setEnabledFacilities(data.facilities);
          setSelectedOrgIdsInModal(data.facilities.map((f: any) => f.id));
        }
      }
    } catch (e) {
      console.warn("Failed to fetch enabled occupancy facilities:", e);
    }
  };

  useEffect(() => {
    fetchEnabledFacilities();
  }, []);

  const selectedOrgName = useMemo(() => {
    if (selectedOrgId === "ALL_ENABLED") return "All Enabled Facilities";
    const match = enabledFacilities.find(f => f.id === selectedOrgId) || FACILITY_LIST.find(f => f.id === selectedOrgId);
    return match ? `${match.name} (${match.id.slice(0, 8)})` : selectedOrgId;
  }, [selectedOrgId, enabledFacilities]);

  // Google Sheets Live Synchronization
  const handleSyncGoogleSheets = async () => {
    setIsSyncingSheet(true);
    setSyncStatus(null);
    try {
      let accessToken = localStorage.getItem('google_access_token');
      if (!accessToken) {
        const result = await signInWithPopup(auth, googleProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          localStorage.setItem('google_access_token', credential.accessToken);
          accessToken = credential.accessToken;
        } else {
          throw new Error("Unable to obtain Google access token. Please grant permission.");
        }
      }

      const res = await fetch("/api/occupancy/sync-sheet-facilities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          accessToken,
          sheetId: sheetIdInput.trim() || "1iEHR6m8aib20Eb5-ENWUNcSagwwRFKF0wzNcKuDAPsc",
          sheetName: sheetTabInput.trim() || "Master List"
        })
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          localStorage.removeItem('google_access_token');
          throw new Error("Google session expired. Please click Sync again to re-authenticate with Google.");
        }
        throw new Error(data.error || "Failed to synchronize from sheet");
      }

      if (data.facilities && Array.isArray(data.facilities)) {
        setEnabledFacilities(data.facilities);
        setSelectedOrgIdsInModal(data.facilities.map((f: any) => f.id));
        setSyncStatus({
          type: 'success',
          message: `Successfully synchronized ${data.facilities.length} active facilities directly from Google Sheet!`
        });
        if (isConfigured) {
          loadDashboardData(selectedOrgId);
        }
      }
    } catch (err: any) {
      console.error(err);
      setSyncStatus({
        type: 'error',
        message: err.message || "Failed to synchronize from Google Sheet"
      });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  // Save manual selection of facilities
  const handleSaveInteractiveSelection = async () => {
    setIsSyncingSheet(true);
    setSyncStatus(null);
    try {
      const res = await fetch("/api/occupancy/set-enabled-facilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgIds: selectedOrgIdsInModal })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update enabled facilities");
      }
      if (data.facilities) {
        setEnabledFacilities(data.facilities);
        setSyncStatus({
          type: 'success',
          message: `Successfully saved ${data.facilities.length} enabled facilities!`
        });
        if (isConfigured) {
          loadDashboardData(selectedOrgId);
        }
      }
    } catch (err: any) {
      setSyncStatus({ type: 'error', message: err.message || "Failed to save facilities" });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  // Parse pasted facilities list
  const handleParseAndApplyPastedList = async () => {
    if (!pasteText.trim()) return;
    setIsSyncingSheet(true);
    setSyncStatus(null);
    try {
      const rawTokens = pasteText
        .split(/[\n,;]+/)
        .map(t => t.trim())
        .filter(Boolean);

      const matchedIds: string[] = [];
      rawTokens.forEach(token => {
        const found = FACILITY_LIST.find(f => 
          f.id.toLowerCase() === token.toLowerCase() ||
          f.name.toLowerCase() === token.toLowerCase() ||
          f.name.toLowerCase().includes(token.toLowerCase())
        );
        if (found) {
          if (!matchedIds.includes(found.id)) matchedIds.push(found.id);
        } else if (token.length > 20) {
          // Likely an explicit UUID org id
          if (!matchedIds.includes(token)) matchedIds.push(token);
        }
      });

      if (matchedIds.length === 0) {
        throw new Error("No matching facilities or valid UUIDs recognized from the pasted text.");
      }

      const res = await fetch("/api/occupancy/set-enabled-facilities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgIds: matchedIds })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update facilities");

      if (data.facilities) {
        setEnabledFacilities(data.facilities);
        setSelectedOrgIdsInModal(data.facilities.map((f: any) => f.id));
        setSyncStatus({
          type: 'success',
          message: `Successfully parsed and applied ${data.facilities.length} active facilities!`
        });
        setPasteText("");
        if (isConfigured) {
          loadDashboardData(selectedOrgId);
        }
      }
    } catch (err: any) {
      setSyncStatus({ type: 'error', message: err.message });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  // Main Tabs
  const [activeTab, setActiveTab] = useState<
    "kpis" | "attempts" | "funnel" | "devices" | "thresholds" | "failures" | "recovery" | "stuck" | "trends" | "raw_logs" | "new_logic"
  >("kpis");

  // Time Range Filter
  const [timeRange, setTimeRange] = useState<"24h" | "7d" | "30d" | "ALL">("30d");

  // App Data States
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [logs, setLogs] = useState<EstimatorLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [wardFilter, setWardFilter] = useState<string>("ALL");
  const [failureFilter, setFailureFilter] = useState<string>("ALL");
  const [logSearchQuery, setLogSearchQuery] = useState<string>("");
  const [showPairedOnly, setShowPairedOnly] = useState<boolean>(true);

  // Modals & Drawers
  const [selectedDeviceNum, setSelectedDeviceNum] = useState<string | null>(null);
  const [expandedDeviceNum, setExpandedDeviceNum] = useState<string | null>(null);
  const [showSqlModal, setShowSqlModal] = useState<boolean>(false);

  // Fetch Data
  const loadDashboardData = async (orgId: string) => {
    setLoading(true);
    try {
      // 1. Fetch devices
      const devicesRes = await fetch(`/api/org-devices?orgIds=${orgId}`);
      const devicesData: DeviceItem[] = devicesRes.ok ? await devicesRes.json() : [];
      setDevices(devicesData);

      // 2. Fetch logs
      const logsRes = await fetch(`/api/occupancy/logs?orgId=${orgId}`);
      if (logsRes.ok) {
        const logsData = await logsRes.json();
        setLogs(Array.isArray(logsData) ? logsData : []);
      } else {
        setLogs([]);
      }
    } catch (err: any) {
      console.error("Failed to load occupancy analytics:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isConfigured) {
      loadDashboardData(selectedOrgId);
    }
  }, [selectedOrgId, isConfigured]);

  // Filter logs by selected time range
  const filteredTimeLogs = useMemo(() => {
    if (timeRange === "ALL") return logs;
    const now = Date.now();
    let durationMs = 30 * 24 * 3600 * 1000;
    if (timeRange === "24h") durationMs = 24 * 3600 * 1000;
    if (timeRange === "7d") durationMs = 7 * 24 * 3600 * 1000;
    if (timeRange === "30d") durationMs = 30 * 24 * 3600 * 1000;

    const cutoff = now - durationMs;

    return logs.filter(log => {
      const logTs = new Date(log.body_created_at).getTime();
      return logTs >= cutoff;
    });
  }, [logs, timeRange]);

  // ATTEMPT-DRIVEN DEVICE ANALYSIS ENGINE (Grouped by User ID & Device Name)
  const analyzedDevices = useMemo(() => {
    const logsByDevice: Record<string, EstimatorLog[]> = {};

    filteredTimeLogs.forEach(log => {
      const keys = [
        log.body_log_data_devicename,
        log.body_device_id
      ].filter(Boolean) as string[];

      keys.forEach(k => {
        if (!logsByDevice[k]) logsByDevice[k] = [];
        logsByDevice[k].push(log);
      });
    });

    const analyzedList: (DeviceItem & {
      idKey: string;
      userId: string;
      isCurrentlyPaired: boolean;
      lastPairingTime: number | null;
      lastPairingDateStr: string | null;
      attempts: CalibrationAttempt[];
      attemptsCount: number;
      latestAttempt: CalibrationAttempt | null;
      calibrationStatus: "SUCCESS" | "FAILED" | "STARTED" | "LEARNING" | "NEVER_CONSIDERED" | "UNKNOWN";
      latestLT: number | null;
      latestUT: number | null;
      lastSuccessfulDate: string | null;
      thresholdAgeDays: number | null;
      failureReason: string | null;
      logs: EstimatorLog[];
      allLogs: EstimatorLog[];
      thresholdHistory: ThresholdVersion[];
      thresholdPairs: ThresholdDriftPair[];
      latestDriftScorePct: number | null;
      latestNormalizedShiftPct: number | null;
      isRecovered: boolean;
      isRegressed: boolean;
      isStuckFailing: boolean;
      isWaitingInLearning: boolean;
      isRetried: boolean;
      isSuccessfulDevice: boolean;
      hasFailedAttempts: boolean;
    })[] = [];

    devices.forEach(dev => {
      const matchedLogsMap = new Map<string, EstimatorLog>();
      const candidateKeys = [dev.deviceNumber, dev.dozeeDevice, dev.recorderId].filter(Boolean) as string[];
      candidateKeys.forEach(k => {
        if (logsByDevice[k]) {
          logsByDevice[k].forEach(l => matchedLogsMap.set(String(l.id || `${l.body_device_id}-${l.body_created_at}`), l));
        }
      });

      const devLogs = Array.from(matchedLogsMap.values());
      const sortedLogs = [...devLogs].sort(
        (a, b) => new Date(a.body_created_at).getTime() - new Date(b.body_created_at).getTime()
      );

      // Extract distinct User IDs associated with this device across logs and dev.pairedUser
      const userSet = new Set<string>();
      sortedLogs.forEach(l => {
        if (l.body_user_id && l.body_user_id.trim()) {
          userSet.add(l.body_user_id.trim());
        }
        const sum = (l.body_log_summary || "").toUpperCase();
        const lbl = (l.body_log_label || "").toUpperCase();
        if (sum.includes("PAIRED:") || sum.includes("RESIDENT:") || lbl.includes("PAIRED")) {
          const match = l.body_log_summary.match(/(?:PAIRED|RESIDENT|USER)[\s:=]+([A-Za-z0-9_-]+)/i);
          if (match && match[1]) userSet.add(match[1]);
        }
      });

      if (dev.pairedUser && dev.pairedUser.trim()) {
        userSet.add(dev.pairedUser.trim());
      }

      const userIdsList = Array.from(userSet);
      if (userIdsList.length === 0) {
        userIdsList.push("Unassigned");
      }

      // Group by each User ID for this physical device
      userIdsList.forEach(userId => {
        const idKey = `${dev.deviceNumber}__${userId}`;

        // Filter logs belonging to this specific user ID or user session
        const userLogs = userIdsList.length === 1
          ? sortedLogs
          : sortedLogs.filter(l => {
              if (l.body_user_id) return l.body_user_id === userId;
              const match = (l.body_log_summary || "").match(/(?:PAIRED|RESIDENT|USER)[\s:=]+([A-Za-z0-9_-]+)/i);
              if (match && match[1]) return match[1] === userId;
              return userId === (dev.pairedUser || "Unassigned");
            });

        // Pairing & Unpairing Analysis for this user session
        const pairUnpairEvents = userLogs.filter(l => isPairingLog(l) || isUnpairingLog(l));

        let isCurrentlyPaired = (dev.pairedUser === userId || (userIdsList.length === 1 && dev.pairedUser !== "")) && dev.isPaired !== false;
        let lastPairingTime: number | null = null;
        let lastPairingDateStr: string | null = null;

        if (pairUnpairEvents.length > 0) {
          const latestEvent = pairUnpairEvents[pairUnpairEvents.length - 1];
          if (isUnpairingLog(latestEvent)) {
            isCurrentlyPaired = false;
          } else if (isPairingLog(latestEvent)) {
            isCurrentlyPaired = true;
            lastPairingTime = new Date(latestEvent.body_created_at).getTime();
            lastPairingDateStr = latestEvent.body_created_at;
          }
        } else if (dev.isPaired === false) {
          isCurrentlyPaired = false;
        }

        // Filter logs to ONLY keep logs created AT or AFTER the last pairing timestamp
        const validDevLogs = lastPairingTime !== null
          ? userLogs.filter(l => new Date(l.body_created_at).getTime() >= lastPairingTime)
          : userLogs;

        // Reconstruct Calibration Attempts / Sessions chronologically
        const attempts: CalibrationAttempt[] = [];
        let currentAttempt: CalibrationAttempt | null = null;

        validDevLogs.forEach(log => {
          const logTime = new Date(log.body_created_at).getTime();
          const parsed = parseThresholds(log.body_log_summary);

          const isSuccess = isSuccessLog(log);
          const isFailure = isFailureLog(log);
          const isStart = isStartedLog(log);
          const isReset = isLearningLog(log);

          const failureReason = isFailure ? getFailureReason(log.body_log_summary) : null;
          const lastAttempt = attempts[attempts.length - 1];

          // NO_SLEEP_PICKLE normalization: merge same-device same-week repeat retries
          if (
            isFailure &&
            failureReason === "NO_SLEEP_PICKLE" &&
            lastAttempt &&
            lastAttempt.status === "FAILED" &&
            lastAttempt.failureReason === "NO_SLEEP_PICKLE" &&
            logTime - new Date(lastAttempt.startTime).getTime() < 7 * 24 * 3600 * 1000
          ) {
            lastAttempt.endTime = log.body_created_at;
            lastAttempt.resultLog = log;
            lastAttempt.retryCount = (lastAttempt.retryCount || 1) + 1;
            lastAttempt.isNormalizedPickle = true;
            currentAttempt = lastAttempt;
          } else {
            // Standard 5-minute session grouping
            const isWithinCurrentAttempt =
              currentAttempt &&
              logTime - new Date(currentAttempt.startTime).getTime() < 300000;

            if (isWithinCurrentAttempt && currentAttempt) {
              currentAttempt.endTime = log.body_created_at;
              const startMs = new Date(currentAttempt.startTime).getTime();
              currentAttempt.durationMinutes = Math.max(0, Math.round((logTime - startMs) / 60000));

              if (parsed.lower !== null) currentAttempt.lowerThreshold = parsed.lower;
              if (parsed.upper !== null) currentAttempt.upperThreshold = parsed.upper;

              if (isStart && !currentAttempt.startLog) {
                currentAttempt.startLog = log;
              }

              if (isSuccess) {
                currentAttempt.status = "SUCCESS";
                currentAttempt.failureReason = null;
                currentAttempt.resultLog = log;
              } else if (isFailure) {
                if (currentAttempt.status !== "SUCCESS") {
                  currentAttempt.status = "FAILED";
                  currentAttempt.failureReason = failureReason;
                  currentAttempt.resultLog = log;
                }
              } else if (isReset && currentAttempt.status === "STARTED") {
                currentAttempt.status = "FAILED";
                currentAttempt.failureReason = "RESET_TO_LEARNING";
              }
            } else {
              const isWithinLastAttempt =
                lastAttempt &&
                logTime - new Date(lastAttempt.startTime).getTime() < 300000;

              if (isWithinLastAttempt && lastAttempt) {
                currentAttempt = lastAttempt;
                currentAttempt.endTime = log.body_created_at;
                const startMs = new Date(currentAttempt.startTime).getTime();
                currentAttempt.durationMinutes = Math.max(0, Math.round((logTime - startMs) / 60000));

                if (parsed.lower !== null) currentAttempt.lowerThreshold = parsed.lower;
                if (parsed.upper !== null) currentAttempt.upperThreshold = parsed.upper;

                if (isSuccess) {
                  currentAttempt.status = "SUCCESS";
                  currentAttempt.failureReason = null;
                  currentAttempt.resultLog = log;
                } else if (isFailure) {
                  if (currentAttempt.status !== "SUCCESS") {
                    currentAttempt.status = "FAILED";
                    currentAttempt.failureReason = failureReason;
                    currentAttempt.resultLog = log;
                  }
                }
              } else {
                let initialStatus: "STARTED" | "SUCCESS" | "FAILED" = "STARTED";
                let reason: string | null = null;

                if (isSuccess) {
                  initialStatus = "SUCCESS";
                } else if (isFailure) {
                  initialStatus = "FAILED";
                  reason = failureReason;
                }

                currentAttempt = {
                  attemptNumber: attempts.length + 1,
                  startTime: log.body_created_at,
                  endTime: log.body_created_at,
                  durationMinutes: 0,
                  status: initialStatus,
                  failureReason: reason,
                  lowerThreshold: parsed.lower,
                  upperThreshold: parsed.upper,
                  startLog: isStart ? log : undefined,
                  resultLog: !isStart ? log : undefined,
                  retryCount: 1,
                  isNormalizedPickle: failureReason === "NO_SLEEP_PICKLE"
                };
                attempts.push(currentAttempt);
              }
            }
          }
        });

        // Attempts count
        const attemptsCount = attempts.length;
        const latestAttempt = attempts[attempts.length - 1];

        // Determine Device Status
        let calibrationStatus: "SUCCESS" | "FAILED" | "STARTED" | "LEARNING" | "NEVER_CONSIDERED" | "UNKNOWN" = "UNKNOWN";

        if (attempts.length === 0) {
          if (validDevLogs.length > 0) {
            calibrationStatus = "LEARNING";
          } else if (dev.isPaired || dev.pairedUser || isCurrentlyPaired) {
            calibrationStatus = "NEVER_CONSIDERED";
          } else {
            calibrationStatus = "UNKNOWN";
          }
        } else if (latestAttempt) {
          if (latestAttempt.status === "SUCCESS") calibrationStatus = "SUCCESS";
          else if (latestAttempt.status === "FAILED") calibrationStatus = "FAILED";
          else if (latestAttempt.status === "STARTED") calibrationStatus = "STARTED";
        }

        // Successful Calibration Timestamp & Thresholds
        const lastSuccessAttempt = [...attempts].reverse().find(a => a.status === "SUCCESS");
        const lastSuccessfulDate = lastSuccessAttempt ? lastSuccessAttempt.endTime || lastSuccessAttempt.startTime : null;
        const thresholdAgeDays = lastSuccessfulDate
          ? Math.floor((Date.now() - new Date(lastSuccessfulDate).getTime()) / (1000 * 3600 * 24))
          : null;

        let latestLT = lastSuccessAttempt?.lowerThreshold ?? null;
        let latestUT = lastSuccessAttempt?.upperThreshold ?? null;

        // Fallback LT/UT search if not in attempt
        if (latestLT === null || latestUT === null) {
          for (let i = validDevLogs.length - 1; i >= 0; i--) {
            const parsed = parseThresholds(validDevLogs[i].body_log_summary);
            if (parsed.lower !== null && latestLT === null) latestLT = parsed.lower;
            if (parsed.upper !== null && latestUT === null) latestUT = parsed.upper;
            if (latestLT !== null && latestUT !== null) break;
          }
        }

        // Latest Failure Reason
        const lastFailedAttempt = [...attempts].reverse().find(a => a.status === "FAILED");
        const failureReason = lastFailedAttempt?.failureReason || null;

        // Chronological Recovery & Regression Analysis
        const firstFailedIdx = attempts.findIndex(a => a.status === "FAILED");
        let lastSuccessIdx = -1;
        for (let i = attempts.length - 1; i >= 0; i--) {
          if (attempts[i].status === "SUCCESS") {
            lastSuccessIdx = i;
            break;
          }
        }
        const isRecovered = firstFailedIdx !== -1 && lastSuccessIdx !== -1 && lastSuccessIdx > firstFailedIdx;

        const firstSuccessIdx = attempts.findIndex(a => a.status === "SUCCESS");
        let lastFailedIdx = -1;
        for (let i = attempts.length - 1; i >= 0; i--) {
          if (attempts[i].status === "FAILED") {
            lastFailedIdx = i;
            break;
          }
        }
        const isRegressed = firstSuccessIdx !== -1 && lastFailedIdx !== -1 && lastFailedIdx > firstSuccessIdx;

        // Stuck & Waiting Statuses
        const isStuckFailing = calibrationStatus === "FAILED" && !isRecovered && attemptsCount >= 3;
        
        let isWaitingInLearning = false;
        if (calibrationStatus === "LEARNING") {
          const firstLogTime = validDevLogs[0] ? new Date(validDevLogs[0].body_created_at).getTime() : Date.now();
          const hrsInLearning = (Date.now() - firstLogTime) / (1000 * 3600);
          if (hrsInLearning > 24) isWaitingInLearning = true;
        }

        const isRetried = attempts.some((a, idx) => a.status === "FAILED" && idx < attempts.length - 1);
        const isSuccessfulDevice = attempts.some(a => a.status === "SUCCESS");

        // Construct threshold history over all successful calibrations (post-pairing only)
        const rawVersions: { timestamp: number; date: string; lower: number; upper: number }[] = [];

        attempts.forEach(a => {
          if (a.status === "SUCCESS" && a.lowerThreshold !== null && a.upperThreshold !== null && a.lowerThreshold !== undefined && a.upperThreshold !== undefined && a.lowerThreshold < a.upperThreshold) {
            const ts = new Date(a.endTime || a.startTime).getTime();
            rawVersions.push({
              timestamp: ts,
              date: new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
              lower: a.lowerThreshold,
              upper: a.upperThreshold
            });
          }
        });

        validDevLogs.forEach(l => {
          if (isSuccessLog(l)) {
            const parsed = parseThresholds(l.body_log_summary);
            if (parsed.lower !== null && parsed.upper !== null && parsed.lower < parsed.upper) {
              const ts = new Date(l.body_created_at).getTime();
              if (!rawVersions.some(v => Math.abs(v.timestamp - ts) < 300000)) {
                rawVersions.push({
                  timestamp: ts,
                  date: new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }),
                  lower: parsed.lower,
                  upper: parsed.upper
                });
              }
            }
          }
        });

        rawVersions.sort((a, b) => a.timestamp - b.timestamp);

        const thresholdHistory: ThresholdVersion[] = rawVersions.map((v, idx) => ({
          version: idx + 1,
          date: v.date,
          timestamp: v.timestamp,
          lower: v.lower,
          upper: v.upper,
          center: (v.lower + v.upper) / 2,
          width: v.upper - v.lower
        }));

        const thresholdPairs = calculateThresholdDriftPairs(thresholdHistory);
        const latestPair = thresholdPairs.length > 0 ? thresholdPairs[thresholdPairs.length - 1] : null;
        const latestDriftScorePct = latestPair ? latestPair.driftScorePct : null;
        const latestNormalizedShiftPct = latestPair ? latestPair.normalizedShiftPct : null;

        analyzedList.push({
          ...dev,
          idKey,
          userId,
          pairedUser: userId,
          isCurrentlyPaired,
          lastPairingTime,
          lastPairingDateStr,
          attempts,
          attemptsCount,
          latestAttempt,
          calibrationStatus,
          latestLT,
          latestUT,
          lastSuccessfulDate,
          thresholdAgeDays,
          failureReason,
          logs: validDevLogs,
          allLogs: sortedLogs,
          thresholdHistory,
          thresholdPairs,
          latestDriftScorePct,
          latestNormalizedShiftPct,
          isRecovered,
          isRegressed,
          isStuckFailing,
          isWaitingInLearning,
          isRetried,
          isSuccessfulDevice,
          hasFailedAttempts: attempts.some(a => a.status === "FAILED")
        });
      });
    });

    return analyzedList.filter(d => (showPairedOnly ? d.isCurrentlyPaired : true));
  }, [devices, filteredTimeLogs, showPairedOnly]);

  // Overall KPIs Calculation
  const kpis = useMemo(() => {
    // Total devices in fleet / organization irrespective of paired only or all devices filter selection
    const totalDevices = devices.length;
    const pairedDevices = analyzedDevices.filter(d => d.isCurrentlyPaired || d.isPaired || d.pairedUser).length;
    const attemptedDevices = analyzedDevices.filter(d => d.attemptsCount > 0).length;
    
    // Successful devices count (devices with >= 1 successful attempt or currently SUCCESS)
    const successfulDevices = analyzedDevices.filter(d => d.isSuccessfulDevice).length;
    const failedDevices = analyzedDevices.filter(d => d.calibrationStatus === "FAILED").length;
    const inLearning = analyzedDevices.filter(d => d.calibrationStatus === "LEARNING").length;
    const neverConsidered = analyzedDevices.filter(d => d.calibrationStatus === "NEVER_CONSIDERED").length;
    const waitingInLearning = analyzedDevices.filter(d => d.isWaitingInLearning).length;

    // Device-Based Success Rate = Successful Devices / Attempted Devices
    const deviceSuccessRate = attemptedDevices > 0 ? ((successfulDevices / attemptedDevices) * 100).toFixed(1) : "0.0";
    const deviceFailureRate = attemptedDevices > 0 ? ((failedDevices / attemptedDevices) * 100).toFixed(1) : "0.0";

    const totalAttempts = analyzedDevices.reduce((sum, d) => sum + d.attemptsCount, 0);
    const recalibrationsCount = filteredTimeLogs.filter(l => (l.body_log_summary || "").toLowerCase().includes("returned to learning")).length;

    // Recovery KPI: Recovered Devices / Previously Failed Devices
    const previouslyFailedDevices = analyzedDevices.filter(d => d.hasFailedAttempts).length;
    const recoveredDevices = analyzedDevices.filter(d => d.isRecovered).length;
    const recoveryRate = previouslyFailedDevices > 0 ? ((recoveredDevices / previouslyFailedDevices) * 100).toFixed(1) : "0.0";

    const regressedDevices = analyzedDevices.filter(d => d.isRegressed).length;
    const stuckFailing = analyzedDevices.filter(d => d.isStuckFailing).length;

    // Calibration Duration Average
    let totalDurMin = 0;
    let durCount = 0;
    analyzedDevices.forEach(d => {
      d.attempts.forEach(a => {
        if (a.durationMinutes !== undefined && a.durationMinutes > 0) {
          totalDurMin += a.durationMinutes;
          durCount++;
        }
      });
    });
    const avgDurationMinutes = durCount > 0 ? (totalDurMin / durCount).toFixed(1) : "N/A";

    return {
      totalDevices,
      pairedDevices,
      attemptedDevices,
      successfulDevices,
      failedDevices,
      inLearning,
      neverConsidered,
      waitingInLearning,
      deviceSuccessRate,
      deviceFailureRate,
      totalAttempts,
      recalibrationsCount,
      previouslyFailedDevices,
      recoveredDevices,
      recoveryRate,
      regressedDevices,
      stuckFailing,
      avgDurationMinutes
    };
  }, [analyzedDevices, filteredTimeLogs]);

  // Calibration Funnel Data
  const funnelData = useMemo(() => {
    const total = analyzedDevices.length;
    const paired = analyzedDevices.filter(d => d.isPaired || d.pairedUser).length;
    const learning = analyzedDevices.filter(d => d.calibrationStatus === "LEARNING" || d.logs.length > 0).length;
    const started = analyzedDevices.filter(d => d.attemptsCount > 0).length;
    const completedAttempts = analyzedDevices.filter(d => d.attempts.some(a => a.status === "SUCCESS" || a.status === "FAILED")).length;
    const success = analyzedDevices.filter(d => d.isSuccessfulDevice).length;

    return [
      { step: "Paired", count: paired, pct: total > 0 ? Math.round((paired / total) * 100) : 0, color: "bg-indigo-500" },
      { step: "Learning", count: learning, pct: paired > 0 ? Math.round((learning / paired) * 100) : 0, color: "bg-blue-500" },
      { step: "Calibration Started", count: started, pct: learning > 0 ? Math.round((started / learning) * 100) : 0, color: "bg-amber-500" },
      { step: "Calibration Attempt Result", count: completedAttempts, pct: started > 0 ? Math.round((completedAttempts / started) * 100) : 0, color: "bg-purple-500" },
      { step: "Calibration Success", count: success, pct: completedAttempts > 0 ? Math.round((success / completedAttempts) * 100) : 0, color: "bg-emerald-500" }
    ];
  }, [analyzedDevices]);

  // Failure Breakdown Data
  const failureBreakdown = useMemo(() => {
    const counts: Record<string, number> = {
      SINGLE_STATE: 0,
      NOT_ENOUGH_DATA: 0,
      NO_SLEEP_PICKLE: 0,
      OTHERS: 0
    };

    analyzedDevices.forEach(d => {
      d.attempts.forEach(a => {
        if (a.status === "FAILED" && a.failureReason) {
          const reason = counts[a.failureReason] !== undefined ? a.failureReason : "OTHERS";
          counts[reason] = (counts[reason] || 0) + 1;
        }
      });
    });

    const displayLabels: Record<string, string> = {
      SINGLE_STATE: "Single State",
      NOT_ENOUGH_DATA: "Insufficient Data",
      NO_SLEEP_PICKLE: "No Sleep Pickle",
      OTHERS: "Others"
    };

    const colors: Record<string, string> = {
      SINGLE_STATE: "#ef4444",
      NOT_ENOUGH_DATA: "#f59e0b",
      NO_SLEEP_PICKLE: "#8b5cf6",
      OTHERS: "#64748b"
    };

    return Object.keys(counts).map(reason => ({
      name: displayLabels[reason] || reason,
      rawReason: reason,
      count: counts[reason],
      color: colors[reason] || "#64748b"
    }));
  }, [analyzedDevices]);

  // Lower Threshold (LT) Distribution Histogram Bins
  const ltDistribution = useMemo(() => {
    const bins = [
      { range: "< 300", count: 0 },
      { range: "300 - 400", count: 0 },
      { range: "400 - 500", count: 0 },
      { range: "500 - 600", count: 0 },
      { range: "> 600", count: 0 }
    ];

    analyzedDevices.forEach(d => {
      if (d.latestLT !== null) {
        const val = d.latestLT;
        if (val < 300) bins[0].count++;
        else if (val < 400) bins[1].count++;
        else if (val < 500) bins[2].count++;
        else if (val < 600) bins[3].count++;
        else bins[4].count++;
      }
    });

    return bins;
  }, [analyzedDevices]);

  // Threshold Drift Score & Normalized Shift Percentile Distribution across devices
  const thresholdDistributionStats = useMemo(() => {
    const driftScores: number[] = [];
    const shiftPcts: number[] = [];

    analyzedDevices.forEach(d => {
      if (d.latestDriftScorePct !== null && d.latestDriftScorePct !== undefined) {
        driftScores.push(d.latestDriftScorePct);
      }
      if (d.latestNormalizedShiftPct !== null && d.latestNormalizedShiftPct !== undefined) {
        shiftPcts.push(d.latestNormalizedShiftPct);
      }
    });

    const driftStats = computePercentiles(driftScores);
    const shiftStats = computePercentiles(shiftPcts);

    return {
      driftStats,
      shiftStats
    };
  }, [analyzedDevices]);

  // Daily Trends Data
  const dailyTrends = useMemo(() => {
    const daysMap: Record<string, { day: string; started: number; success: number; failed: number }> = {};

    analyzedDevices.forEach(d => {
      d.attempts.forEach(a => {
        const dateStr = a.startTime ? a.startTime.split("T")[0] : "Unknown";
        if (!daysMap[dateStr]) {
          daysMap[dateStr] = { day: dateStr, started: 0, success: 0, failed: 0 };
        }
        daysMap[dateStr].started++;
        if (a.status === "SUCCESS") daysMap[dateStr].success++;
        if (a.status === "FAILED") daysMap[dateStr].failed++;
      });
    });

    return Object.values(daysMap).sort((a, b) => a.day.localeCompare(b.day));
  }, [analyzedDevices]);

  // Filtered Devices for Table
  const filteredDevicesList = useMemo(() => {
    return analyzedDevices.filter(d => {
      const matchesSearch =
        !searchQuery ||
        d.deviceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (d.userId && d.userId.toLowerCase().includes(searchQuery.toLowerCase())) ||
        d.clientId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.roomNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.ward.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === "ALL" || d.calibrationStatus === statusFilter;
      const matchesWard = wardFilter === "ALL" || d.ward === wardFilter;
      const matchesFailure = failureFilter === "ALL" || d.failureReason === failureFilter;

      return matchesSearch && matchesStatus && matchesWard && matchesFailure;
    });
  }, [analyzedDevices, searchQuery, statusFilter, wardFilter, failureFilter]);

  // Available Wards
  const availableWards = useMemo(() => {
    const set = new Set<string>();
    devices.forEach(d => {
      if (d.ward) set.add(d.ward);
    });
    return Array.from(set);
  }, [devices]);

  // Selected Device Detail Object
  const selectedDeviceDetail = useMemo(() => {
    if (!selectedDeviceNum) return null;
    return analyzedDevices.find(d => d.idKey === selectedDeviceNum || d.deviceNumber === selectedDeviceNum || d.recorderId === selectedDeviceNum) || null;
  }, [selectedDeviceNum, analyzedDevices]);

  // Export Table CSV
  const handleExportCSV = () => {
    const headers = ["Device Name", "User ID", "Ward", "Room", "Status", "Total Attempts", "Lower Threshold (LT)", "Upper Threshold (UT)", "Last Successful Calibration", "Threshold Age (Days)", "Failure Reason"];
    const rows = filteredDevicesList.map(d => [
      `"${d.deviceNumber}"`,
      `"${d.userId || ""}"`,
      `"${d.ward}"`,
      `"${d.roomNo}"`,
      `"${d.calibrationStatus}"`,
      d.attemptsCount,
      d.latestLT !== null ? d.latestLT : "",
      d.latestUT !== null ? d.latestUT : "",
      `"${d.lastSuccessfulDate || ""}"`,
      d.thresholdAgeDays !== null ? d.thresholdAgeDays : "",
      `"${d.failureReason || ""}"`
    ]);

    const csvStr = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csvStr);
    link.download = `Occupancy_Calibration_${selectedOrgName.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
  };

  // Export All Raw Telemetry Logs CSV
  const handleExportAllRawLogs = (exportFilteredOnly = false) => {
    const logsToExport = exportFilteredOnly
      ? filteredTimeLogs.filter(
          l =>
            !logSearchQuery ||
            (l.body_log_summary || "").toLowerCase().includes(logSearchQuery.toLowerCase()) ||
            (l.body_device_id || "").toLowerCase().includes(logSearchQuery.toLowerCase()) ||
            (l.body_log_data_devicename || "").toLowerCase().includes(logSearchQuery.toLowerCase()) ||
            (l.body_user_id || "").toLowerCase().includes(logSearchQuery.toLowerCase()) ||
            (l.body_log_label || "").toLowerCase().includes(logSearchQuery.toLowerCase())
        )
      : filteredTimeLogs;

    if (logsToExport.length === 0) {
      alert("No telemetry logs available for export in the selected time range.");
      return;
    }

    const headers = [
      "Log ID",
      "Timestamp (UTC)",
      "Device Name",
      "Device ID",
      "User ID",
      "Organization ID",
      "Log Label",
      "Log Summary"
    ];

    const rows = logsToExport.map(log => [
      `"${log.id || ""}"`,
      `"${log.body_created_at || ""}"`,
      `"${log.body_log_data_devicename || log.body_device_id || ""}"`,
      `"${log.body_device_id || ""}"`,
      `"${log.body_user_id || ""}"`,
      `"${log.body_organization_id || ""}"`,
      `"${log.body_log_label || ""}"`,
      `"${(log.body_log_summary || "").replace(/"/g, '""')}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `occupancy_all_raw_logs_${selectedOrgName.replace(/\s+/g, "_")}_${timeRange}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export All Calibration Attempt Sessions CSV
  const handleExportAllAttempts = () => {
    const attemptsRows: string[][] = [];

    analyzedDevices.forEach(d => {
      d.attempts.forEach(att => {
        attemptsRows.push([
          `"${d.deviceNumber}"`,
          `"${d.userId || ""}"`,
          `"${d.ward || ""}"`,
          `"${d.roomNo || ""}"`,
          `${att.attemptNumber}`,
          `"${att.startTime || ""}"`,
          `"${att.endTime || ""}"`,
          `${att.durationMinutes ?? ""}`,
          `"${att.status}"`,
          `"${att.failureReason || ""}"`,
          `${att.lowerThreshold ?? ""}`,
          `${att.upperThreshold ?? ""}`,
          `${att.retryCount ?? 0}`,
          `${att.isNormalizedPickle ? "YES" : "NO"}`
        ]);
      });
    });

    if (attemptsRows.length === 0) {
      alert("No calibration attempt sessions available for export.");
      return;
    }

    const headers = [
      "Device Name",
      "User ID",
      "Ward",
      "Room",
      "Attempt Number",
      "Start Time",
      "End Time",
      "Duration (Mins)",
      "Status",
      "Failure Reason",
      "Lower Threshold",
      "Upper Threshold",
      "Retry Count",
      "Normalized Pickle"
    ];

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...attemptsRows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `occupancy_calibration_attempts_${selectedOrgName.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // INITIAL FORM / LANDING SCREEN (When user first arrives at page)
  if (!isConfigured) {
    return (
      <div className="relative min-h-[80vh] flex flex-col items-center justify-center py-10 px-4 text-slate-800">
        {/* ANIMATED LOADING OVERLAY WITH #F6F6F6 CIRCLE */}
        <AnimatePresence>
          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/60 backdrop-blur-md text-white p-4"
            >
              <div className="relative flex items-center justify-center mb-6">
                <div className="absolute w-24 h-24 rounded-full bg-[#F6F6F6]/10 animate-ping" />
                <div
                  className="w-16 h-16 rounded-full border-4 border-t-transparent animate-spin shadow-2xl"
                  style={{ borderColor: "#F6F6F6", borderTopColor: "transparent" }}
                />
                <div className="absolute w-10 h-10 rounded-full bg-[#F6F6F6]/20 flex items-center justify-center">
                  <Activity className="w-5 h-5 text-[#F6F6F6] animate-pulse" />
                </div>
              </div>
              <h3 className="text-xl font-bold tracking-wide text-[#F6F6F6]">Fetching Occupancy Calibration Logs...</h3>
              <p className="text-xs text-slate-300 mt-2 max-w-sm text-center font-medium">
                Pulling telemetry & calibration datasets for <span className="font-semibold text-white">{selectedOrgName}</span> ({timeRange})
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-2xl space-y-6"
        >
          <div className="text-center space-y-2">
            <div className="inline-flex p-3.5 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100 mb-1 shadow-xs">
              <Bed size={32} className="stroke-[2.2]" />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Occupancy Calibration Analytics</h1>
            <p className="text-xs md:text-sm text-slate-600 max-w-lg mx-auto">
              Configure parameters to run attempt-driven calibration analysis, track threshold drift, and review failure diagnostic logs.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sliders size={18} className="text-blue-600" />
                <span>Select Facility & Time Window</span>
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsSyncModalOpen(true)}
                  className="text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1 rounded-full border border-blue-200 transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={12} className={isSyncingSheet ? "animate-spin" : ""} />
                  <span>Sync from Google Sheet ({enabledFacilities.length})</span>
                </button>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Active (Enable = ✅)
                </span>
              </div>
            </div>

            <div className="space-y-5">
              {/* Facility Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Building2 size={14} className="text-slate-500" />
                    <span>Facility / Organization</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsSyncModalOpen(true)}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Manage Active List ({enabledFacilities.length})</span>
                    <ChevronRight size={12} />
                  </button>
                </div>
                <select
                  value={selectedOrgId}
                  onChange={e => setSelectedOrgId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs md:text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
                >
                  <option value="ALL_ENABLED">✨ All Enabled Facilities ({enabledFacilities.length} active)</option>
                  <optgroup label="Active Calibration Facilities (from Sheet/Registry)">
                    {enabledFacilities.map(fac => (
                      <option key={fac.id} value={fac.id}>
                        {fac.name} ({fac.id.slice(0, 8)})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              {/* Time Window Selection */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Calendar size={14} className="text-slate-500" />
                  <span>Time Window of Analysis</span>
                </label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  {[
                    { id: "24h", label: "Last 24 Hours", sub: "1 Day" },
                    { id: "7d", label: "Last 7 Days", sub: "1 Week" },
                    { id: "30d", label: "Last 30 Days", sub: "Recommended" },
                    { id: "ALL", label: "All Available", sub: "Complete History" }
                  ].map(tw => (
                    <button
                      type="button"
                      key={tw.id}
                      onClick={() => setTimeRange(tw.id as any)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        timeRange === tw.id
                          ? "bg-blue-50 border-blue-500 text-blue-900 ring-2 ring-blue-500/20 font-bold"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 font-medium"
                      }`}
                    >
                      <div className="text-xs font-bold">{tw.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{tw.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setIsConfigured(true);
                loadDashboardData(selectedOrgId);
              }}
              className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white rounded-xl text-xs md:text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              <Zap size={16} />
              <span>Submit & Launch Calibration Dashboard</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-800 relative">
      {/* ANIMATED LOADING OVERLAY WITH #F6F6F6 CIRCLE */}
      <AnimatePresence>
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/60 backdrop-blur-md text-white p-4"
          >
            <div className="relative flex items-center justify-center mb-6">
              <div className="absolute w-24 h-24 rounded-full bg-[#F6F6F6]/10 animate-ping" />
              <div
                className="w-16 h-16 rounded-full border-4 border-t-transparent animate-spin shadow-2xl"
                style={{ borderColor: "#F6F6F6", borderTopColor: "transparent" }}
              />
              <div className="absolute w-10 h-10 rounded-full bg-[#F6F6F6]/20 flex items-center justify-center">
                <Activity className="w-5 h-5 text-[#F6F6F6] animate-pulse" />
              </div>
            </div>
            <h3 className="text-xl font-bold tracking-wide text-[#F6F6F6]">Fetching Occupancy Calibration Data...</h3>
            <p className="text-xs text-slate-300 mt-2 max-w-sm text-center font-medium">
              Loading telemetry & failure analytics for <span className="font-semibold text-white">{selectedOrgName}</span> ({timeRange})
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HEADER BAR */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-100">
              <Bed size={22} className="stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Occupancy Calibration Analytics</h1>
                <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full font-bold border border-slate-200">
                  Attempt-Driven Engine ({kpis.totalDevices} Devices)
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${showPairedOnly ? 'bg-emerald-50 text-emerald-800 border-emerald-300' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                  {showPairedOnly ? "Paired Only (Post-Pairing Logs)" : "All Historical Devices"}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Session-based attempt tracking, calibration duration, recovery KPI, and threshold parameters
              </p>
            </div>
          </div>
        </div>

        {/* CONTROLS */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          {/* Facility Selector */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold">
            <Building2 size={14} className="text-slate-500" />
            <select
              value={selectedOrgId}
              onChange={e => setSelectedOrgId(e.target.value)}
              className="bg-transparent border-none text-slate-900 font-bold focus:outline-none cursor-pointer"
            >
              <option value="ALL_ENABLED">✨ All Enabled Facilities ({enabledFacilities.length})</option>
              <optgroup label="Active Calibration Facilities">
                {enabledFacilities.map(fac => (
                  <option key={fac.id} value={fac.id}>
                    {fac.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Sync from Google Sheet button */}
          <button
            onClick={() => setIsSyncModalOpen(true)}
            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Sync facilities with Google Sheet"
          >
            <RefreshCw size={13} className={isSyncingSheet ? "animate-spin" : ""} />
            <span className="hidden sm:inline">Sync Sheet</span>
          </button>

          {/* Time Range */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-bold">
            {(["24h", "7d", "30d", "ALL"] as const).map(tr => (
              <button
                key={tr}
                onClick={() => setTimeRange(tr)}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  timeRange === tr ? "bg-white text-blue-600 shadow-2xs" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tr}
              </button>
            ))}
          </div>

          {/* Filter Paired Only Toggle */}
          <button
            onClick={() => setShowPairedOnly(!showPairedOnly)}
            className={`px-3 py-1.5 border rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              showPairedOnly
                ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                : "bg-slate-100 border-slate-200 text-slate-700"
            }`}
            title={showPairedOnly ? "Currently filtering: Paired devices & post-pairing logs only" : "Click to filter paired devices & post-pairing logs only"}
          >
            <UserCheck size={14} className={showPairedOnly ? "text-emerald-600" : "text-slate-500"} />
            <span>{showPairedOnly ? "Paired Only" : "All Devices"}</span>
          </button>

          {/* Change Params Button */}
          <button
            onClick={() => setIsConfigured(false)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="Change Configuration"
          >
            <Sliders size={14} />
            <span>Config</span>
          </button>

          {/* Export All Raw Logs */}
          <button
            onClick={() => handleExportAllRawLogs(false)}
            disabled={filteredTimeLogs.length === 0}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title={`Export all ${filteredTimeLogs.length} raw telemetry logs as CSV`}
          >
            <Download size={14} />
            <span>Export All Logs ({filteredTimeLogs.length})</span>
          </button>

          {/* SQL Query Modal Trigger */}
          <button
            onClick={() => setShowSqlModal(true)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            title="View OpenObserve SQL Queries"
          >
            <Code size={14} />
            <span>SQL</span>
          </button>

          {/* Refresh */}
          <button
            onClick={() => loadDashboardData(selectedOrgId)}
            disabled={loading}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* NAVIGATION TABS */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto pb-0.5">
        {[
          { id: "kpis", label: "Overall KPIs", icon: <BarChart3 size={15} /> },
          { id: "attempts", label: "Attempt & Retry History", icon: <History size={15} /> },
          { id: "funnel", label: "Calibration Funnel", icon: <Sliders size={15} /> },
          { id: "devices", label: "Device Status", icon: <Bed size={15} /> },
          { id: "thresholds", label: "Threshold Drift & Distribution", icon: <Zap size={15} /> },
          { id: "failures", label: "Failure Breakdown", icon: <AlertCircle size={15} /> },
          { id: "recovery", label: "Recovery & Regressions", icon: <RotateCcw size={15} /> },
          { id: "stuck", label: "Stuck & Unconsidered", icon: <AlertTriangle size={15} /> },
          { id: "trends", label: "Daily Trends", icon: <TrendingUp size={15} /> },
          { id: "raw_logs", label: "Raw Logs Stream", icon: <FileText size={15} /> },
          { id: "new_logic", label: "New Logic View", icon: <Layers size={15} /> }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2.5 text-xs font-bold rounded-t-lg transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? "bg-white text-blue-600 border border-slate-200 border-b-white shadow-2xs"
                : "text-slate-500 hover:text-slate-800 hover:bg-slate-50"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: OVERALL KPIS */}
      {activeTab === "kpis" && (
        <div className="space-y-6">
          {/* PRIMARY KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-400 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Total Devices</span>
                <Bed size={16} className="text-blue-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900">{kpis.totalDevices}</div>
              <div className="text-[10px] text-slate-500 mt-1 font-medium">{kpis.pairedDevices} paired</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-400 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Attempted</span>
                <Zap size={16} className="text-purple-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900">{kpis.attemptedDevices}</div>
              <div className="text-[10px] text-slate-500 mt-1 font-medium">{kpis.totalAttempts} attempt sessions</div>
            </div>

            <div className="bg-white border border-emerald-200 bg-emerald-50/20 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-emerald-600 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Device Success Rate</span>
                <CheckCircle2 size={16} />
              </div>
              <div className="text-2xl font-extrabold font-mono text-emerald-700">{kpis.deviceSuccessRate}%</div>
              <div className="text-[10px] text-emerald-600 mt-1 font-bold">{kpis.successfulDevices} / {kpis.attemptedDevices} devices</div>
            </div>

            <div className="bg-white border border-rose-200 bg-rose-50/20 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-rose-600 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Current Failures</span>
                <AlertCircle size={16} />
              </div>
              <div className="text-2xl font-extrabold font-mono text-rose-700">{kpis.failedDevices}</div>
              <div className="text-[10px] text-rose-600 mt-1 font-bold">{kpis.deviceFailureRate}% failed</div>
            </div>

            <div className="bg-white border border-teal-200 bg-teal-50/20 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-teal-600 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">Recovery KPI</span>
                <RotateCcw size={16} />
              </div>
              <div className="text-2xl font-extrabold font-mono text-teal-700">{kpis.recoveryRate}%</div>
              <div className="text-[10px] text-teal-600 mt-1 font-bold">{kpis.recoveredDevices} / {kpis.previouslyFailedDevices} recovered</div>
            </div>

            <div className="bg-white border border-amber-200 bg-amber-50/20 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-amber-600 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider">In Learning</span>
                <Clock size={16} />
              </div>
              <div className="text-2xl font-extrabold font-mono text-amber-700">{kpis.inLearning}</div>
              <div className="text-[10px] text-amber-600 mt-1 font-medium">{kpis.waitingInLearning} waiting &gt;24h</div>
            </div>
          </div>

          {/* SECONDARY KPIS ROW */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Avg Calibration Duration</span>
                <Clock size={18} className="text-blue-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900">{kpis.avgDurationMinutes} {kpis.avgDurationMinutes !== "N/A" ? "min" : ""}</div>
              <p className="text-[11px] text-slate-500 mt-1">Average time from Calibration Started to Result</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Recalibration Events</span>
                <RotateCcw size={18} className="text-indigo-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-900">{kpis.recalibrationsCount}</div>
              <p className="text-[11px] text-slate-500 mt-1">Returned to learning events recorded</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Stuck Failing Devices</span>
                <AlertTriangle size={18} className="text-rose-500" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-rose-600">{kpis.stuckFailing}</div>
              <p className="text-[11px] text-slate-500 mt-1">Latest = Failed &amp; &ge;3 attempts with no success</p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider">Unconsidered Devices</span>
                <HelpCircle size={18} className="text-slate-400" />
              </div>
              <div className="text-2xl font-extrabold font-mono text-slate-700">{kpis.neverConsidered}</div>
              <p className="text-[11px] text-slate-500 mt-1">Paired devices with 0 logs &amp; 0 attempts</p>
            </div>
          </div>

          {/* PIPELINE OVERVIEW FUNNEL PREVIEW */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs">
            <h3 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
              <Sliders size={18} className="text-blue-600" />
              <span>Pipeline Stage Conversion Overview</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {funnelData.map((item, idx) => (
                <div key={item.step} className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Stage {idx + 1}</span>
                  <div className="text-xl font-extrabold font-mono text-slate-900 my-1">{item.count}</div>
                  <div className="text-xs font-semibold text-slate-700">{item.step}</div>
                  <div className="text-[11px] font-mono font-bold text-blue-600 mt-1">{item.pct}% retention</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ATTEMPT & RETRY HISTORY */}
      {activeTab === "attempts" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <History className="text-blue-600" size={18} />
                <span>Session-Based Calibration Attempt &amp; Retry History</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Reconstructed session timeline for each device. Calibration attempt #1, #2, #3 with duration, status, and thresholds.
              </p>
            </div>

            <button
              onClick={handleExportAllAttempts}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-2xs"
            >
              <Download size={14} />
              <span>Export Attempts CSV</span>
            </button>
          </div>

          <div className="space-y-4">
            {analyzedDevices.filter(d => d.attemptsCount > 0).length === 0 ? (
              <div className="p-8 text-center text-slate-400 font-semibold border border-dashed border-slate-200 rounded-lg">
                No calibration attempts recorded for the selected time range.
              </div>
            ) : (
              analyzedDevices
                .filter(d => d.attemptsCount > 0)
                .map(dev => (
                  <div key={dev.idKey} className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <div className="flex items-center gap-3 flex-wrap">
                        <span className="font-mono font-extrabold text-sm text-slate-900">{dev.deviceNumber}</span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 font-mono">
                          User ID: {dev.userId || "Unassigned"}
                        </span>
                        <span className="text-xs text-slate-500 font-semibold">
                          Ward {dev.ward || "Unassigned"} | Room {dev.roomNo || "-"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-800">
                          {dev.attemptsCount} Attempt{dev.attemptsCount > 1 ? "s" : ""}
                        </span>
                        {dev.isRetried && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800">
                            RETRIED
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setExpandedDeviceNum(expandedDeviceNum === dev.idKey ? null : dev.idKey)}
                          className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer transition-all"
                        >
                          <TrendingUp size={12} className="text-blue-600" />
                          <span>{expandedDeviceNum === dev.idKey ? "Hide Trend" : "Threshold Trend"}</span>
                        </button>

                        {dev.calibrationStatus === "SUCCESS" && (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-xs inline-flex items-center gap-1">
                            <CheckCircle2 size={12} /> SUCCESS
                          </span>
                        )}
                        {dev.calibrationStatus === "FAILED" && (
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-xs inline-flex items-center gap-1">
                            <AlertCircle size={12} /> FAILED
                          </span>
                        )}
                        {dev.calibrationStatus === "STARTED" && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-xs inline-flex items-center gap-1">
                            <Zap size={12} /> IN PROGRESS
                          </span>
                        )}
                      </div>
                    </div>

                    {/* ATTEMPTS LIST */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {dev.attempts.map((att, idx) => (
                        <div
                          key={`att-${dev.deviceNumber}-${att.attemptNumber}-${idx}`}
                          className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                            att.status === "SUCCESS"
                              ? "bg-emerald-50/50 border-emerald-200"
                              : att.status === "FAILED"
                              ? "bg-rose-50/50 border-rose-200"
                              : "bg-amber-50/50 border-amber-200"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold flex-wrap gap-1">
                            <span className="text-slate-800">Attempt #{att.attemptNumber}</span>
                            <div className="flex items-center gap-1">
                              {att.isNormalizedPickle && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 text-[9px] font-extrabold uppercase">
                                  Normalized ({att.retryCount}x)
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  att.status === "SUCCESS"
                                    ? "bg-emerald-200 text-emerald-900"
                                    : att.status === "FAILED"
                                    ? "bg-rose-200 text-rose-900"
                                    : "bg-amber-200 text-amber-900"
                                }`}
                              >
                                {att.status}
                              </span>
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-500 font-mono">
                            Started: {new Date(att.startTime).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                          </div>

                          {att.endTime && (
                            <div className="text-[11px] text-slate-500 font-mono">
                              Ended: {new Date(att.endTime).toLocaleString(undefined, { timeZone: 'UTC' })} UTC ({att.durationMinutes || 0} min)
                            </div>
                          )}

                          {att.status === "SUCCESS" && (att.lowerThreshold !== null || att.upperThreshold !== null) && (
                            <div className="font-mono text-emerald-800 font-bold text-[11px]">
                              LT: {att.lowerThreshold ?? "-"} | UT: {att.upperThreshold ?? "-"}
                            </div>
                          )}

                          {att.status === "FAILED" && att.failureReason && (
                            <div className="font-mono text-rose-700 font-bold text-[11px]">
                              Reason: {att.failureReason}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* EXPANDED THRESHOLD TREND DRAWER */}
                    {expandedDeviceNum === dev.deviceNumber && (
                      <DeviceThresholdTrendDrawer
                        deviceNumber={dev.deviceNumber}
                        ward={dev.ward}
                        roomNo={dev.roomNo}
                        thresholdHistory={dev.thresholdHistory}
                        thresholdPairs={dev.thresholdPairs}
                      />
                    )}
                  </div>
                ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CALIBRATION FUNNEL */}
      {activeTab === "funnel" && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-2xs space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight flex items-center gap-2">
              <Sliders className="text-blue-600" size={20} />
              <span>End-to-End Occupancy Calibration Funnel</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifies exactly where devices drop off during the bed occupancy calibration lifecycle
            </p>
          </div>

          <div className="space-y-4 max-w-3xl mx-auto">
            {funnelData.map((step, idx) => (
              <div key={step.step} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[10px]">
                      {idx + 1}
                    </span>
                    {step.step}
                  </span>
                  <span className="font-mono">
                    {step.count} devices ({step.pct}%)
                  </span>
                </div>
                <div className="w-full h-8 bg-slate-100 rounded-lg overflow-hidden border border-slate-200 p-0.5">
                  <div
                    className={`h-full rounded-md transition-all ${step.color}`}
                    style={{ width: `${Math.max(step.pct, 4)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: DEVICE STATUS TABLE */}
      {activeTab === "devices" && (
        <div className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden space-y-4 p-5">
          {/* SEARCH & FILTERS BAR */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={15} />
              <input
                type="text"
                placeholder="Search device, room, ward..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-bold rounded-lg px-3 py-1.5 focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILED">FAILED</option>
                <option value="STARTED">STARTED / IN PROGRESS</option>
                <option value="LEARNING">LEARNING</option>
                <option value="NEVER_CONSIDERED">NEVER CONSIDERED</option>
                <option value="UNKNOWN">UNKNOWN</option>
              </select>

              <select
                value={wardFilter}
                onChange={e => setWardFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-bold rounded-lg px-3 py-1.5 focus:outline-none"
              >
                <option value="ALL">All Wards</option>
                {availableWards.map(w => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>

              <select
                value={failureFilter}
                onChange={e => setFailureFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 text-xs font-bold rounded-lg px-3 py-1.5 focus:outline-none"
              >
                <option value="ALL">All Failure Reasons</option>
                <option value="SINGLE_STATE">Single State</option>
                <option value="NOT_ENOUGH_DATA">Insufficient Data</option>
                <option value="NO_SLEEP_PICKLE">No Sleep Pickle</option>
                <option value="OTHERS">Others</option>
              </select>

              <button
                onClick={handleExportCSV}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          {/* TABLE */}
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="p-3">Device Name</th>
                  <th className="p-3">User ID / Resident</th>
                  <th className="p-3">Ward / Room</th>
                  <th className="p-3">Calibration Status</th>
                  <th className="p-3 text-center">Attempts</th>
                  <th className="p-3">LT / UT Thresholds</th>
                  <th className="p-3">Threshold Age</th>
                  <th className="p-3">Failure Reason</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium text-slate-700">
                {filteredDevicesList.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-6 text-center text-slate-400 font-semibold">
                      No devices match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredDevicesList.map(dev => (
                    <tr key={dev.idKey} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-mono font-bold text-slate-900">{dev.deviceNumber}</td>
                      <td className="p-3 font-mono text-xs font-bold text-indigo-700">
                        <span className="bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">{dev.userId || "Unassigned"}</span>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-800">{dev.ward || "Unassigned"}</div>
                        <div className="text-[10px] text-slate-400">Room {dev.roomNo || "-"}</div>
                      </td>
                      <td className="p-3">
                        {dev.calibrationStatus === "SUCCESS" && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] inline-flex items-center gap-1">
                            <CheckCircle2 size={12} /> SUCCESS
                          </span>
                        )}
                        {dev.calibrationStatus === "FAILED" && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px] inline-flex items-center gap-1">
                            <AlertCircle size={12} /> FAILED
                          </span>
                        )}
                        {dev.calibrationStatus === "STARTED" && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] inline-flex items-center gap-1">
                            <Zap size={12} /> IN PROGRESS
                          </span>
                        )}
                        {dev.calibrationStatus === "LEARNING" && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px] inline-flex items-center gap-1">
                            <Clock size={12} /> LEARNING
                          </span>
                        )}
                        {dev.calibrationStatus === "NEVER_CONSIDERED" && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold text-[10px]">
                            UNCONSIDERED
                          </span>
                        )}
                        {dev.calibrationStatus === "UNKNOWN" && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold text-[10px]">
                            UNKNOWN
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center font-mono font-bold">{dev.attemptsCount}</td>
                      <td className="p-3 font-mono">
                        {dev.latestLT !== null && dev.latestUT !== null ? (
                          <span className="text-slate-900 font-bold">
                            LT: {dev.latestLT} | UT: {dev.latestUT}
                          </span>
                        ) : (
                          <span className="text-slate-400">Insufficient data</span>
                        )}
                      </td>
                      <td className="p-3 text-[11px] text-slate-500 font-mono">
                        {dev.thresholdAgeDays !== null ? `${dev.thresholdAgeDays} days ago` : "No Successful Calibration"}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-rose-600 font-semibold">
                        {dev.failureReason || "-"}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          onClick={() => setSelectedDeviceNum(dev.idKey)}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md font-bold text-[11px] transition-all cursor-pointer"
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: THRESHOLD DRIFT & DISTRIBUTION */}
      {activeTab === "thresholds" && (
        <div className="space-y-6">
          {/* DISTRIBUTIONS OF THRESHOLD DRIFT METRICS (P50, P75, P90, P95, MAX) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* DRIFT SCORE CARD */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="text-amber-500" size={16} />
                  <span>Metric 1: Threshold Drift Score Distribution (0–100%)</span>
                </h3>
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                  {thresholdDistributionStats.driftStats.count} Devices Evaluated
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Measures band dissimilarity: <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px]">100 * (1 - overlap / union)</code> between consecutive threshold versions.
              </p>

              <div className="grid grid-cols-5 gap-2 pt-2">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Median (P50)</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">{thresholdDistributionStats.driftStats.median}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P75</div>
                  <div className="text-sm font-extrabold text-amber-700 mt-1">{thresholdDistributionStats.driftStats.p75}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P90</div>
                  <div className="text-sm font-extrabold text-amber-800 mt-1">{thresholdDistributionStats.driftStats.p90}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P95</div>
                  <div className="text-sm font-extrabold text-rose-700 mt-1">{thresholdDistributionStats.driftStats.p95}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Max</div>
                  <div className="text-sm font-extrabold text-rose-900 mt-1">{thresholdDistributionStats.driftStats.max}</div>
                </div>
              </div>
            </div>

            {/* NORMALIZED SHIFT CARD */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Zap className="text-indigo-500" size={16} />
                  <span>Metric 2: Normalized Threshold Shift Distribution (%)</span>
                </h3>
                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">
                  {thresholdDistributionStats.shiftStats.count} Devices Evaluated
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Measures center movement relative to width: <code className="bg-slate-100 px-1 py-0.5 rounded text-[10px]">100 * |center2 - center1| / avg_width</code>.
              </p>

              <div className="grid grid-cols-5 gap-2 pt-2">
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Median (P50)</div>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">{thresholdDistributionStats.shiftStats.median}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P75</div>
                  <div className="text-sm font-extrabold text-indigo-700 mt-1">{thresholdDistributionStats.shiftStats.p75}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P90</div>
                  <div className="text-sm font-extrabold text-indigo-800 mt-1">{thresholdDistributionStats.shiftStats.p90}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">P95</div>
                  <div className="text-sm font-extrabold text-indigo-900 mt-1">{thresholdDistributionStats.shiftStats.p95}</div>
                </div>
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-center">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Max</div>
                  <div className="text-sm font-extrabold text-purple-900 mt-1">{thresholdDistributionStats.shiftStats.max}</div>
                </div>
              </div>
            </div>
          </div>

          {/* LT DISTRIBUTION HISTOGRAM */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Zap className="text-amber-500" size={18} />
              <span>Lower Threshold (LT) Parameter Distribution Histogram</span>
            </h2>
            <p className="text-xs text-slate-500">
              Histogram of estimated Lower Threshold (LT) parameters across successful calibrations. Detects abnormal outliers.
            </p>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ltDistribution}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Devices" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* PARAMETERS TABLE */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Calibrated Threshold Parameters &amp; Age</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Device threshold bands, latest drift metrics, and interactive version trend dropdowns.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-3">Device Name</th>
                    <th className="p-3">User ID</th>
                    <th className="p-3">Lower Threshold (LT)</th>
                    <th className="p-3">Upper Threshold (UT)</th>
                    <th className="p-3">Drift Score (%)</th>
                    <th className="p-3">Norm. Shift (%)</th>
                    <th className="p-3 text-center">Versions</th>
                    <th className="p-3">Last Calibration</th>
                    <th className="p-3">Threshold Age</th>
                    <th className="p-3 text-right">Trend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium">
                  {analyzedDevices.filter(d => d.latestLT !== null || d.latestUT !== null).length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-6 text-center text-slate-400">
                        Insufficient threshold data recorded for the selected period.
                      </td>
                    </tr>
                  ) : (
                    analyzedDevices
                      .filter(d => d.latestLT !== null || d.latestUT !== null)
                      .map(d => (
                        <React.Fragment key={d.idKey}>
                          <tr className="hover:bg-slate-50 transition-colors">
                            <td className="p-3 font-mono font-bold text-slate-900">{d.deviceNumber}</td>
                            <td className="p-3 font-mono text-xs font-bold text-indigo-700">{d.userId || "Unassigned"}</td>
                            <td className="p-3 font-mono font-bold text-amber-600">{d.latestLT ?? "Insufficient data"}</td>
                            <td className="p-3 font-mono font-bold text-indigo-600">{d.latestUT ?? "Insufficient data"}</td>
                            <td className="p-3 font-mono font-bold">
                              {d.latestDriftScorePct !== null ? (
                                <span className="text-amber-800">{d.latestDriftScorePct}%</span>
                              ) : (
                                <span className="text-slate-400">Baseline</span>
                              )}
                            </td>
                            <td className="p-3 font-mono font-bold">
                              {d.latestNormalizedShiftPct !== null ? (
                                <span className="text-indigo-800">{d.latestNormalizedShiftPct}%</span>
                              ) : (
                                <span className="text-slate-400">Baseline</span>
                              )}
                            </td>
                            <td className="p-3 text-center">
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">
                                {d.thresholdHistory.length}
                              </span>
                            </td>
                            <td className="p-3 text-[11px] text-slate-500">
                              {d.lastSuccessfulDate ? new Date(d.lastSuccessfulDate).toLocaleDateString(undefined, { timeZone: 'UTC' }) + ' UTC' : "-"}
                            </td>
                            <td className="p-3">
                              {d.thresholdAgeDays !== null && d.thresholdAgeDays > 14 ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                  {d.thresholdAgeDays} days old (STALE)
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                                  {d.thresholdAgeDays ?? "-"} days old
                                </span>
                              )}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => setExpandedDeviceNum(expandedDeviceNum === d.idKey ? null : d.idKey)}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer transition-all"
                              >
                                <span>{expandedDeviceNum === d.idKey ? "Hide" : "Trend Line"}</span>
                                <ChevronDown size={12} className={`transition-transform ${expandedDeviceNum === d.idKey ? "rotate-180" : ""}`} />
                              </button>
                            </td>
                          </tr>

                          {/* DROPDOWN TREND LINE SECTION */}
                          {expandedDeviceNum === d.idKey && (
                            <tr>
                              <td colSpan={10} className="p-0">
                                <DeviceThresholdTrendDrawer
                                  deviceNumber={d.deviceNumber}
                                  ward={d.ward}
                                  roomNo={d.roomNo}
                                  thresholdHistory={d.thresholdHistory}
                                  thresholdPairs={d.thresholdPairs}
                                />
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: FAILURE BREAKDOWN */}
      {activeTab === "failures" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <PieChart className="text-rose-500" size={18} />
              <span>Failure Reason Distribution</span>
            </h3>

            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie data={failureBreakdown} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                    {failureBreakdown.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </RechartsPieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-slate-900">Failure Categories Summary</h3>
            <div className="space-y-3">
              {failureBreakdown.map(item => (
                <div key={item.name} className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="flex items-center gap-2.5">
                    <div className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs font-bold font-mono text-slate-800">{item.name}</span>
                  </div>
                  <span className="text-sm font-extrabold font-mono text-slate-900">{item.count} failures</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 7: RECOVERY & REGRESSIONS */}
      {activeTab === "recovery" && (
        <div className="space-y-6">
          {/* RECOVERY KPI BANNER */}
          <div className="bg-white border border-emerald-200 rounded-xl p-5 shadow-2xs flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">Recovery KPI Ratio</span>
              <div className="text-3xl font-extrabold font-mono text-emerald-700 mt-1">{kpis.recoveryRate}%</div>
              <p className="text-xs text-slate-500 mt-0.5">
                {kpis.recoveredDevices} recovered out of {kpis.previouslyFailedDevices} devices that experienced an initial failure.
              </p>
            </div>
            <div className="p-3 bg-emerald-100 text-emerald-700 rounded-xl">
              <RotateCcw size={28} />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-emerald-200 bg-emerald-50/20 rounded-xl p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2 mb-2">
                <CheckCircle2 size={16} />
                <span>Recovered Devices ({analyzedDevices.filter(d => d.isRecovered).length})</span>
              </h3>
              <p className="text-xs text-slate-600 mb-3">Chronological order: Failed attempt followed by a Successful attempt.</p>
              <div className="space-y-2">
                {analyzedDevices.filter(d => d.isRecovered).length === 0 ? (
                  <div className="text-xs text-slate-400">No recovered devices found in selected range.</div>
                ) : (
                  analyzedDevices
                    .filter(d => d.isRecovered)
                    .map(d => (
                      <div key={d.deviceNumber} className="p-2.5 bg-white border border-emerald-200 rounded-lg text-xs flex justify-between items-center">
                        <span className="font-mono font-bold text-slate-900">{d.deviceNumber}</span>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">RECOVERED</span>
                      </div>
                    ))
                )}
              </div>
            </div>

            <div className="bg-white border border-rose-200 bg-rose-50/20 rounded-xl p-5 shadow-2xs">
              <h3 className="text-sm font-bold text-rose-800 flex items-center gap-2 mb-2">
                <AlertCircle size={16} />
                <span>Regressed Devices ({analyzedDevices.filter(d => d.isRegressed).length})</span>
              </h3>
              <p className="text-xs text-slate-600 mb-3">Chronological order: Successful attempt followed by a Failed attempt.</p>
              <div className="space-y-2">
                {analyzedDevices.filter(d => d.isRegressed).length === 0 ? (
                  <div className="text-xs text-slate-400">No regressed devices found in selected range.</div>
                ) : (
                  analyzedDevices
                    .filter(d => d.isRegressed)
                    .map(d => (
                      <div key={d.deviceNumber} className="p-2.5 bg-white border border-rose-200 rounded-lg text-xs flex justify-between items-center">
                        <span className="font-mono font-bold text-slate-900">{d.deviceNumber}</span>
                        <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full">REGRESSED</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: STUCK, WAITING & UNCONSIDERED */}
      {activeTab === "stuck" && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="text-amber-500" size={18} />
              <span>Devices Stuck Failing (&ge;3 attempts, Latest = Failed)</span>
            </h2>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="p-3">Device</th>
                    <th className="p-3">Ward / Room</th>
                    <th className="p-3">Attempts Count</th>
                    <th className="p-3">Failure Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-medium">
                  {analyzedDevices.filter(d => d.isStuckFailing).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-slate-400">
                        No devices currently stuck failing.
                      </td>
                    </tr>
                  ) : (
                    analyzedDevices
                      .filter(d => d.isStuckFailing)
                      .map(d => (
                        <tr key={d.deviceNumber} className="hover:bg-slate-50">
                          <td className="p-3 font-mono font-bold text-slate-900">{d.deviceNumber}</td>
                          <td className="p-3">{d.ward || "-"} (Room {d.roomNo || "-"})</td>
                          <td className="p-3 font-mono font-bold text-rose-600">{d.attemptsCount} attempts</td>
                          <td className="p-3 font-mono font-bold text-rose-700">{d.failureReason || "FAILED"}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Devices Waiting in Learning (&gt;24h)</h3>
              <div className="space-y-2">
                {analyzedDevices.filter(d => d.isWaitingInLearning).length === 0 ? (
                  <div className="text-xs text-slate-400">No devices waiting in learning &gt;24h.</div>
                ) : (
                  analyzedDevices
                    .filter(d => d.isWaitingInLearning)
                    .map(d => (
                      <div key={d.deviceNumber} className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs flex justify-between items-center">
                        <span className="font-mono font-bold text-slate-900">{d.deviceNumber}</span>
                        <span className="text-[10px] font-bold text-amber-800 bg-amber-200 px-2 py-0.5 rounded-full">WAITING &gt;24H</span>
                      </div>
                    ))
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Paired Devices Never Considered (0 logs)</h3>
              <div className="space-y-2">
                {analyzedDevices.filter(d => d.calibrationStatus === "NEVER_CONSIDERED").length === 0 ? (
                  <div className="text-xs text-slate-400">No unconsidered devices found.</div>
                ) : (
                  analyzedDevices
                    .filter(d => d.calibrationStatus === "NEVER_CONSIDERED")
                    .map(d => (
                      <div key={d.deviceNumber} className="p-2.5 bg-slate-100 border border-slate-200 rounded-lg text-xs flex justify-between items-center">
                        <span className="font-mono font-bold text-slate-900">{d.deviceNumber}</span>
                        <span className="text-[10px] font-bold text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">UNCONSIDERED</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: DAILY TRENDS */}
      {activeTab === "trends" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <TrendingUp className="text-blue-600" size={18} />
            <span>Daily Calibration Attempt Volume &amp; Results</span>
          </h2>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyTrends}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="started" stroke="#a855f7" fill="#f3e8ff" name="Started Attempts" />
                <Area type="monotone" dataKey="success" stroke="#10b981" fill="#d1fae5" name="Successful Attempts" />
                <Area type="monotone" dataKey="failed" stroke="#ef4444" fill="#fee2e2" name="Failed Attempts" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* TAB 10: RAW LOGS */}
      {activeTab === "raw_logs" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-2xs space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileText className="text-slate-600" size={18} />
              <span>Raw OpenObserve Telemetry Stream ({filteredTimeLogs.length} logs)</span>
            </h2>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              <input
                type="text"
                placeholder="Search in log summary/label/user..."
                value={logSearchQuery}
                onChange={e => setLogSearchQuery(e.target.value)}
                className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs w-full md:w-64 focus:outline-none"
              />

              <button
                onClick={() => handleExportAllRawLogs(!!logSearchQuery)}
                disabled={filteredTimeLogs.length === 0}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
              >
                <Download size={14} />
                <span>{logSearchQuery ? "Export Filtered Logs" : "Export All Raw Logs"}</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Device Name</th>
                  <th className="p-3">Label</th>
                  <th className="p-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                {filteredTimeLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-400 font-sans">
                      No logs available for selected criteria.
                    </td>
                  </tr>
                ) : (
                  filteredTimeLogs
                    .filter(
                      l =>
                        !logSearchQuery ||
                        (l.body_log_summary || "").toLowerCase().includes(logSearchQuery.toLowerCase()) ||
                        (l.body_device_id || "").toLowerCase().includes(logSearchQuery.toLowerCase())
                    )
                    .map((log, idx) => (
                      <tr key={`${log.id || 'log'}-${idx}`} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-500 whitespace-nowrap">
                          {new Date(log.body_created_at).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                        </td>
                        <td className="p-3 font-bold text-slate-900">{log.body_log_data_devicename || log.body_device_id}</td>
                        <td className="p-3 font-bold text-blue-600">{log.body_log_label}</td>
                        <td className="p-3 text-slate-700">{log.body_log_summary}</td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 11: NEW LOGIC VIEW */}
      {activeTab === "new_logic" && <NewOccupancyLogicDashboard initialOrgId={selectedOrgId} />}

      {/* DEVICE DETAIL MODAL */}
      <AnimatePresence>
        {selectedDeviceDetail && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 font-mono flex items-center gap-2">
                    <span>{selectedDeviceDetail.deviceNumber}</span>
                    <span className="text-xs px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold rounded font-mono">
                      User ID: {selectedDeviceDetail.userId || "Unassigned"}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Ward: {selectedDeviceDetail.ward || "Unassigned"} | Room: {selectedDeviceDetail.roomNo || "-"}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedDeviceNum(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* TIMELINE */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Event History Timeline</h4>
                <div className="space-y-2 border-l-2 border-slate-200 pl-4">
                  {selectedDeviceDetail.logs.length === 0 ? (
                    <div className="text-xs text-slate-400">No logs found for this device.</div>
                  ) : (
                    selectedDeviceDetail.logs.map((l, idx) => {
                      const isSucc = isSuccessLog(l);
                      const isFail = isFailureLog(l);
                      const isStart = isStartedLog(l);

                      return (
                        <div key={`${l.id || 'log'}-${idx}`} className="relative space-y-0.5">
                          <div
                            className={`absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white ${
                              isSucc
                                ? "bg-emerald-500"
                                : isFail
                                ? "bg-rose-500"
                                : isStart
                                ? "bg-amber-500"
                                : "bg-blue-500"
                            }`}
                          />
                          <div className="text-[11px] font-mono text-slate-400">
                            {new Date(l.body_created_at).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                          </div>
                          <div className="text-xs font-bold text-slate-800">{l.body_log_label}</div>
                          <div className="text-xs text-slate-600">{l.body_log_summary}</div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SQL QUERY MODAL */}
      <AnimatePresence>
        {showSqlModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Code className="text-blue-600" size={18} />
                  <span>Canonical SQL Queries (OpenObserve)</span>
                </h3>
                <button
                  onClick={() => setShowSqlModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">1. Base Occupancy Calibration Query</h4>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto">
                    SELECT body_timestamp, body_created_at, body_log_label, body_log_data_devicename, body_device_id, body_user_id, body_organization_id, body_log_summary
                    FROM "default"
                    WHERE body_organization_id = '4bf5a209-becc-4beb-be69-1c6cf34e2894'
                    LIMIT 500;
                  </pre>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">2. Single Device Timeline Query</h4>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto">
                    SELECT body_timestamp, body_created_at, body_log_label, body_log_data_devicename, body_device_id, body_log_summary
                    FROM "default"
                    WHERE body_log_data_devicename = 'DOZ-17989' OR body_device_id = '778076be-7302-4c5e-84fa-bb127302dcc9'
                    LIMIT 500;
                  </pre>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* ACTIVE FACILITIES & GOOGLE SHEETS SYNC MODAL */}
        {isSyncModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          >
            <motion.div
              initial={{ scale: 0.95 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.95 }}
              className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                    <Building2 size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Manage Auto Bed Calibration Facilities
                    </h3>
                    <p className="text-xs text-slate-500">
                      Currently {enabledFacilities.length} facilities active for auto calibration
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setIsSyncModalOpen(false);
                    setSyncStatus(null);
                  }}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Status Alert */}
              {syncStatus && (
                <div
                  className={`mx-6 mt-4 p-3.5 rounded-xl border flex items-center gap-3 text-xs font-semibold ${
                    syncStatus.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : syncStatus.type === 'error'
                      ? 'bg-red-50 border-red-200 text-red-800'
                      : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}
                >
                  {syncStatus.type === 'success' ? (
                    <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle size={16} className="shrink-0 text-red-600" />
                  )}
                  <span className="flex-1">{syncStatus.message}</span>
                  <button
                    onClick={() => setSyncStatus(null)}
                    className="p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Modal Tabs */}
              <div className="flex border-b border-slate-100 px-6 pt-3 gap-4 bg-slate-50/30">
                <button
                  onClick={() => setSyncModalTab("sheets")}
                  className={`pb-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                    syncModalTab === "sheets"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <RefreshCw size={14} />
                  <span>Google Sheets Sync</span>
                </button>
                <button
                  onClick={() => setSyncModalTab("interactive")}
                  className={`pb-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                    syncModalTab === "interactive"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <Check size={14} />
                  <span>Facilities Checklist</span>
                </button>
                <button
                  onClick={() => setSyncModalTab("paste")}
                  className={`pb-2.5 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                    syncModalTab === "paste"
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <FileText size={14} />
                  <span>Paste Org IDs / Names</span>
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-4">
                {/* TAB 1: GOOGLE SHEETS SYNC */}
                {syncModalTab === "sheets" && (
                  <div className="space-y-4">
                    <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3.5 text-xs text-blue-900 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <Zap size={14} className="text-blue-600" />
                        <span>Live Google Sheet Sync</span>
                      </div>
                      <p className="text-blue-700 leading-relaxed">
                        Fetch the active facilities directly from your Google Sheet. Rows with Auto Bed Calibration / Occupancy marked with ✅, TRUE, or Active will automatically update the dropdown and server filters.
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-slate-700 mb-1 block">
                          Google Spreadsheet ID
                        </label>
                        <input
                          type="text"
                          value={sheetIdInput}
                          onChange={e => setSheetIdInput(e.target.value)}
                          placeholder="e.g. 1iEHR6m8aib20Eb5-ENWUNcSagwwRFKF0wzNcKuDAPsc"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 mb-1 block">
                          Sheet Tab Name (Optional)
                        </label>
                        <input
                          type="text"
                          value={sheetTabInput}
                          onChange={e => setSheetTabInput(e.target.value)}
                          placeholder="e.g. Master List, Auto Bed Calibration, Sheet1"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleSyncGoogleSheets}
                      disabled={isSyncingSheet}
                      className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw size={15} className={isSyncingSheet ? "animate-spin" : ""} />
                      <span>{isSyncingSheet ? "Connecting & Syncing Sheet..." : "Connect Google Account & Sync Active Facilities"}</span>
                    </button>
                  </div>
                )}

                {/* TAB 2: INTERACTIVE CHECKLIST */}
                {syncModalTab === "interactive" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={manualSearchOrg}
                          onChange={e => setManualSearchOrg(e.target.value)}
                          placeholder="Search facilities by name or state..."
                          className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-xs">
                        <button
                          type="button"
                          onClick={() => setSelectedOrgIdsInModal(FACILITY_LIST.map(f => f.id))}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedOrgIdsInModal([])}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="max-h-60 overflow-y-auto space-y-1.5 border border-slate-100 rounded-xl p-2 bg-slate-50/50">
                      {FACILITY_LIST
                        .filter(f => 
                          f.name.toLowerCase().includes(manualSearchOrg.toLowerCase()) ||
                          f.state.toLowerCase().includes(manualSearchOrg.toLowerCase()) ||
                          f.id.toLowerCase().includes(manualSearchOrg.toLowerCase())
                        )
                        .map(fac => {
                          const isChecked = selectedOrgIdsInModal.includes(fac.id);
                          return (
                            <label
                              key={fac.id}
                              className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-all border ${
                                isChecked
                                  ? 'bg-blue-50/70 border-blue-200 text-blue-950 font-bold'
                                  : 'bg-white border-slate-100 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    if (isChecked) {
                                      setSelectedOrgIdsInModal(prev => prev.filter(id => id !== fac.id));
                                    } else {
                                      setSelectedOrgIdsInModal(prev => [...prev, fac.id]);
                                    }
                                  }}
                                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                                />
                                <div className="truncate text-xs">
                                  <span>{fac.name}</span>
                                  <span className="text-[10px] text-slate-400 ml-1.5">({fac.city}, {fac.state})</span>
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-slate-400 shrink-0 ml-2">
                                {fac.id.slice(0, 8)}
                              </span>
                            </label>
                          );
                        })}
                    </div>

                    <button
                      onClick={handleSaveInteractiveSelection}
                      disabled={isSyncingSheet}
                      className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <Check size={15} />
                      <span>Apply Selected Facilities ({selectedOrgIdsInModal.length})</span>
                    </button>
                  </div>
                )}

                {/* TAB 3: PASTE TEXT */}
                {syncModalTab === "paste" && (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      Paste facility names or organization UUIDs (separated by commas or new lines) to instantly register them as active:
                    </p>
                    <textarea
                      rows={5}
                      value={pasteText}
                      onChange={e => setPasteText(e.target.value)}
                      placeholder="e.g.&#10;Monroe manor&#10;Vancrest of Holgate&#10;Carillon SNF&#10;03c7615b-057e-4708-be2d-793f226b4c8c"
                      className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button
                      onClick={handleParseAndApplyPastedList}
                      disabled={isSyncingSheet || !pasteText.trim()}
                      className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <FileText size={15} />
                      <span>Parse & Update Facilities List</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="border-t border-slate-100 px-6 py-3 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
                <span>Active count in dropdown: <strong className="text-slate-800">{enabledFacilities.length}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    setIsSyncModalOpen(false);
                    setSyncStatus(null);
                  }}
                  className="px-4 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold rounded-lg cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
