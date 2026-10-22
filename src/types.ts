/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DeviceStatus = 
  | 'Healthy' 
  | 'Critical' 
  | 'Warning' 
  | 'Offline' 
  | 'Low Confidence' 
  | 'Low FSR (Not Occupied)' 
  | 'Sheet Disconnected' 
  | 'WiFi Disconnected'
  | 'Weak WiFi'
  | 'No Compute Logs' 
  | 'File Stuck' 
  | 'No Logs Found' 
  | 'Fetch Error';

export type IssueType = 
  | 'Sheet Disconnected' 
  | 'Zero Pipeline Activity' 
  | 'Upload Queue Stuck' 
  | 'Critical Not Defined'
  | 'Persistent Low FSR'
  | 'Correlated HR+BR Low Confidence'
  | 'Poor WiFi Signal'
  | 'WiFi Auth Failures'
  | 'Low Vitals Quality Fleet'
  | 'Apnea Detected'
  | 'Elevated Sob Frequency'
  | 'Pipeline Drop'
  | 'FSR Baseline Drift'
  | 'Precompute Throughput Low'
  | 'XDB Insert Rate Drop'
  | 'DEWS Score Gaps'
  | 'Not Defined Growth Rate'
  | 'Upload Queue Depth High';

export type TimelineEvent = {
  timestamp: number; // epoch
  text: string;
  type: string;
  category?: 'SENSOR' | 'MONITORING' | 'NETWORK' | 'UPLOAD' | 'STORAGE' | 'COMPUTE' | 'ALERT' | 'FW_DIAGNOSTICS';
  label?: string;
  body_log_summary?: string;
  eventId?: string;
  priority?: number;
  level?: string;
  eventName?: string;
  eventType?: string;
};

export interface FsrDataPoint {
  Timestamp: string;
  FsrValue: number;
  unixTimestamp?: number;
  values?: number[]; // [S1, S2, S3, S4]
  baseline?: number;
  threshold?: number;
  isOccupied?: boolean;
}

export interface FsrProperties {
  FsrBaseline: number;
  FsrThreshold: number;
  OccupancyFsrBaseline: number;
  OccupancyFsrDelta: number;
}

export interface WiFiDataPoint {
  timestamp: number;
  rssi: number;
  bandwidth: number; // speed in Kbps
  speedFormatted?: string;
  raw?: string;
}

export interface WiFiStatEvent {
  timestamp: number;
  value: 'CONNECTED' | 'DISCONNECTED';
  reason?: string;
}

export interface PairLog {
  Action: 'PAIRED' | 'UNPAIRED';
  CreatedAt: string;
  RecorderId: string;
  UserId: string;
}

export interface UserRecord {
  BpDia: number | null;
  BpSys: number | null;
  BreathRate: number | null;
  BreathRateConfidence: number | null;
  HeartRate: number | null;
  HeartRateConfidence: number | null;
  SelectedHeartRate: number | null;
  Spo2: number | null;
  Timestamp: string;
  UserId: string;
}

export interface TelemetryData {
  lastPairLog: PairLog | null;
  pairLogs?: PairLog[];
  userRecords: UserRecord[];
  isLoading: boolean;
  error: string | null;
  vitalsSource?: 'OpenObserve' | 'Production API' | 'none';
}

export type DeepDiveData = TelemetryData;

export interface DeviceRecord {
  devicename: string;
  organizationId: string | null;
  orgName: string;
  lastSeenLog: number | null;
  lastComputeworkerLog: number | null; // epoch or null
  rawEvents: string;
  events: TimelineEvent[];
  fsrData?: FsrDataPoint[];
  fsrProperties?: FsrProperties;
  fsrSource?: 'OpenObserve' | 'Production API' | 'none';
  vitalsSource?: 'OpenObserve' | 'Production API' | 'none';
  recorderId?: string;
  ward?: string;
  bed?: string;
  model?: string;
  fwVersion?: string;
  status: DeviceStatus;
  issues: string[];
  alertCount: number;
  disconnectCount: number;
  wifiDisconnectCount: number;
  lastEventTime: number | null;
  lastUploadTime: number | null;
  allUserIds?: string;
  analysisStart?: number;
  analysisEnd?: number;
  operationalStatus?: 'Active' | 'Inactive' | 'Unpaired';
  vitalCount?: number;
  
  // New fields from SQL query
  upload_error_count?: number;
  weak_wifi_count?: number;
  sheet_disconnect_count?: number;
  sample_drop_count?: number;
  occupancy_events?: number;
  retry_events?: number;
  latest_upload_queue?: string;
  upload_task_events?: number;
  file_backlog_events?: number;
  storage_events?: number;
  device_health_events?: number;
  last_postcompute_log?: number;
  last_precompute_log?: number;
  compute_user_ids?: string;
  alert_count?: number;
  latest_wifi_rssi?: string;
  latest_wifi_speed?: string;
  latest_wifi_speed_kbps?: number;
  latest_wifi_raw?: string;
  latest_online_status?: string;
  last_online_status_time?: number;
  online_status_events?: number;
  low_confidence_count?: number;
  low_fsr_count?: number;
  wifi_disconnect_count?: number;
  file_stuck_count?: number;
  
  // New fields from documentation
  deviceType?: 'VS' | 'SE';
  facility?: string;
  wifiData?: WiFiDataPoint[];
  wifiStats?: WiFiStatEvent[];
  vitalsQuality?: 'High' | 'Moderate' | 'Low';
  hrConfidence?: number;
  brConfidence?: number;
  dewsScore?: number;
  bedOccupancy?: boolean;
  uploadStuckCount?: number;
  fsrAvg?: number;
  wifiAvgRssi?: number;
  telemetry?: TelemetryData;
  deepDive?: TelemetryData;
  isLoadingLogs?: boolean;
  isLoadingMeta?: boolean;
  analysisResult?: any;
  report?: string;
  earliestFailure?: any;
  primaryStatus?: string;
}

export interface FacilityStats {
  name: string;
  deviceCount: number;
  criticalCount: number;
  warningCount: number;
  avgVitalsQuality: number;
  avgWiFiRssi: number;
  uploadStuckTotal: number;
}

export interface DashboardStats {
  totalDevices: number;
  lowConfidenceDevices: number;
  lowFsrDevices: number;
  noLogsDevices: number;
  sheetDisconnectedDevices: number;
  wifiDisconnectedDevices: number;
  fileStuckDevices: number;
  noLogsFoundDevices: number;
  activeDevices: number;
  inactiveDevices: number;
  unpairedDevices: number;
}

export interface FacilityDevice {
  deviceName: string;
  orgName: string;
  deviceId: string;
  deviceUuid: string;
  userId: string;
  date: string;
  activeStatus: 'Active' | 'Inactive' | 'Not Paired';
  issueStatus?: DeviceStatus;
  issues?: string[];
}

export interface ConsentPendingPatient {
  patientName: string;
  mrnId: string;
  pccPatientId: string;
  pccRoomNumber: string;
  stage: string;
  facilityName: string;
  insuranceStatus: string;
  consentStatus: string;
}

export interface NonDozeeBed {
  patientId: string;
  lastName: string;
  firstName: string;
  orgNamePcc: string;
  pccRoomNumber: string;
}

export interface FacilityReport {
  orgName: string;
  totalInstalled: number;
  pairedCount: number;
  activeCount: number;
  devices: FacilityDevice[];
  consentPending?: ConsentPendingPatient[];
  nonDozeeBeds?: NonDozeeBed[];
}

export interface Config {
  duplicateMergeWindow: number; // seconds
  offlineThreshold: number; // minutes
  disconnectDurationThreshold: number; // minutes
  alertFrequencyThreshold: number; // count
}

export interface SmartRcaHourlyMetric {
  hourIndex: number;
  startTimeSec: number;
  endTimeSec: number;
  startTimeISO: string;
  endTimeISO: string;
  vitalsCount: number;
  fsrCount: number;
  lowFsrCount: number;
  hasMoreThan5Vitals: boolean;
}

export interface SmartRcaOutcome {
  success: boolean;
  deviceName: string;
  recorderId: string;
  timeWindow: {
    startTimeSec: number;
    endTimeSec: number;
    startTimeISO: string;
    endTimeISO: string;
    durationHours: number;
  };
  isIssue: boolean;
  status: 'NO_ISSUE' | 'PATIENT_NOT_ON_BED' | 'ISSUE_DETECTED';
  primaryIssueCode: string;
  primaryIssueLabel: string;
  ruleMatched: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NORMAL';
  category: 'HARDWARE' | 'NETWORK' | 'PIPELINE' | 'CLINICAL_SIGNAL' | 'OPERATIONAL' | 'NONE';
  confidenceScore: number;
  rootCauseExplanation: string;
  recommendedAction: string;
  patientOnBed?: boolean;
  hourlyMetrics: SmartRcaHourlyMetric[];
  summary: {
    isCurrentlyPaired: boolean;
    currentUser: string | null;
    bed: string | null;
    ward: string | null;
    orgName: string | null;
    totalPairLogs: number;
    totalFsrSamples: number;
    avgFsr: number | null;
    lowFsrCount: number;
    fsrLowerLimit: number;
    totalVitalSamples: number;
    avgHeartRate: number | null;
    avgBreathRate: number | null;
    allHoursHaveMoreThan5Vitals: boolean;
    totalHoursAnalyzed: number;
    hoursWithOver5Vitals: number;
    hoursWithZeroVitals: number;
    hasPrecomputeLogs: boolean;
    isLowFsr: boolean;
    lastOccupancyEvent?: any;
    latestWifiRssi?: string | null;
    latestWifiSpeed?: string | null;
    weakWifiCount?: number;
    totalWifiSamples?: number;
  };
}
