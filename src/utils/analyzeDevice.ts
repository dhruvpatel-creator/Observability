/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TimelineEvent, Config } from '../types';

export const INVESTIGATION_RULES = {
  WIFI_POOR_RSSI: {
    threshold: -80,
    requiredPercentage: 50,
    windowMinutes: 60
  },
  UPLOAD_STUCK: {
    count: 5,
    windowMinutes: 30
  },
  LOW_FSR: {
    threshold: 400,
    consecutiveCycles: 5
  },
  SHEET_DISCONNECT_CRITICAL: {
    disconnectLimit: 60,
    eventsLimit: 10
  },
  WIFI_DISCONNECT_CRITICAL: {
    limit: 5
  },
  SAMPLE_DROP_CRITICAL: {
    limit: 100
  },
  FILE_STUCK_CRITICAL: {
    limit: 5
  }
};

export interface AnalysisResult {
  deviceId: string;
  deviceType: string;
  analysisWindow: {
    startTime: number | null;
    endTime: number | null;
    durationHours: number;
  };
  deviceSide: {
    sheet: {
      state: "CONNECTED" | "DISCONNECTED" | "WARNING" | "UNKNOWN";
      sheet1DisconnectCount: number;
      sheet2DisconnectCount: number;
      evidence: string[];
    };
    fsr: {
      state: "HEALTHY" | "LOW" | "CRITICAL" | "UNKNOWN";
      average: number;
      min: number;
      max: number;
      threshold: number;
      lowFsrPeriods: number;
      evidence: string[];
    };
    occupancy: {
      totalOccupancyEvents: number;
      onBedCount: number;
      offBedCount: number;
      timeline: { timestamp: number; event: string }[];
      evidence: string[];
    };
    recording: {
      hasResumed: boolean;
      hasPaused: boolean;
      hasError: boolean;
      eventsCount: number;
      evidence: string[];
    };
    storage: {
      sdDisconnected: boolean;
      sdErrors: boolean;
      degradedMode: boolean;
      formattingEvents: boolean;
      evidence: string[];
    };
    restarts: {
      restartCount: number;
      hwReasons: string[];
      sysReasons: string[];
      uptimeStr: string;
      evidence: string[];
    };
    systemHealth: {
      rtcError: boolean;
      threadAnom: boolean;
      heapAnom: boolean;
      wdtAnom: boolean;
      evidence: string[];
    };
    firmwareOTA: {
      started: boolean;
      success: boolean;
      chunksDownloaded: number;
      failuresCount: number;
      currentFw: string;
      evidence: string[];
    };
  };
  connectivity: {
    wifi: {
      rssiCount: number;
      average: number | null;
      median: number | null;
      min: number | null;
      max: number | null;
      percentBelow80: number;
      evidence: string[];
    };
    wifiDisconnects: {
      count: number;
      reasons: number[];
      evidence: string[];
    };
    upload: {
      latestQueue: string;
      uploadStuckCount: number;
      uploadTaskEvents: number;
      uploadErrorCount: number;
      evidence: string[];
    };
    httpErrors: {
      count: number;
      list: string[];
      evidence: string[];
    };
  };
  pipeline: {
    daq: {
      success: boolean;
      evidence: string[];
    };
    precompute: {
      startedCount: number;
      finishedCount: number;
      dropPercent: number;
      lastPrecomputeLog: number;
      evidence: string[];
    };
    computeWorker: {
      startedCount: number;
      finishedCount: number;
      lowConfidenceCount: number;
      lastComputeworkerLog: number;
      evidence: string[];
    };
    postcompute: {
      started: number;
      finished: number;
      lastPostcomputeLog: number;
      evidence: string[];
    };
    xdb: {
      success: boolean;
      evidence: string[];
    };
    vitalsInt: {
      success: boolean;
      evidence: string[];
    };
  };
  outputs: {
    vitals: {
      hasVitals: boolean;
      evidence: string[];
    };
    alerts: {
      alertCount: number;
      list: string[];
      evidence: string[];
    };
    dashboardOutput: {
      success: boolean;
      evidence: string[];
    };
  };
  issues: {
    category: string;
    issue: string;
    evidence: string[];
  }[];
  earliestFailure: {
    stage: string;
    detail: string;
  };
  primaryStatus: "HEALTHY" | "WARNING" | "DEGRADED" | "INACTIVE" | "CRITICAL" | "UNKNOWN";
  evidence: string[];
  report: string;
}

// Step 2 — Device context
export function getDeviceContext(deviceData: any) {
  const deviceId = deviceData.devicename || deviceData.DeviceName || 'Unknown';
  const model = deviceData.Properties?.Model || deviceData.Model || deviceData.Properties?.model || deviceData.DeviceModel || deviceData.dozeeDevice || '';
  const deviceUUID = deviceData.DeviceUUID || deviceData.DeviceUuid || deviceData.device_uuid || null;
  const userId = deviceData.all_user_ids || deviceData.userId || '';
  const organizationId = deviceData.organization_id || null;

  return {
    deviceId,
    deviceUUID,
    model,
    userId,
    organizationId
  };
}

// Step 3 — Time window
export function determineAnalysisWindow(deviceData: any, window?: { start: number; end: number }) {
  const startTime = window ? window.start : null;
  const endTime = window ? window.end : null;
  const durationHours = (startTime && endTime) ? Math.round((endTime - startTime) / 3600) : 24;

  return {
    startTime,
    endTime,
    durationHours
  };
}

// Step 4 — Device-side investigation
export function checkSheet(deviceData: any, events: TimelineEvent[]) {
  const disconnects = events.filter(e => e.category === 'SENSOR' && e.text.toLowerCase().includes('disconnect'));
  const sheet1DisconnectCount = Number(deviceData.sheet_disconnect_count || disconnects.length);
  const sheet2DisconnectCount = 0;

  const lastSensorEvents = events.filter(e => e.category === 'SENSOR').slice(-3);
  const isConsecutiveDisconnect = lastSensorEvents.length >= 3 && lastSensorEvents.every(e => e.text.toLowerCase().includes('disconnect'));

  const state: "CONNECTED" | "DISCONNECTED" | "WARNING" | "UNKNOWN" = (isConsecutiveDisconnect || sheet1DisconnectCount >= INVESTIGATION_RULES.SHEET_DISCONNECT_CRITICAL.eventsLimit) 
    ? "DISCONNECTED" 
    : (sheet1DisconnectCount > 0 ? "WARNING" : "CONNECTED");

  const evidence: string[] = [];
  if (sheet1DisconnectCount > 0) {
    evidence.push(`Sheet 1 reported ${sheet1DisconnectCount} disconnect events.`);
  }
  if (isConsecutiveDisconnect) {
    evidence.push(`Detected >3 consecutive sheet disconnect cycles, indicating likely physical disconnect.`);
  }

  return { state, sheet1DisconnectCount, sheet2DisconnectCount, evidence };
}

export function checkFSR(deviceData: any, events: TimelineEvent[]) {
  const fsrEvents = events.filter(e => e.text.toLowerCase().includes('fsr') || e.type === 'low_fsr');
  const lowFsrPeriods = Number(deviceData.low_fsr_count || fsrEvents.length);

  const average = deviceData.fsr_avg !== undefined ? Number(deviceData.fsr_avg) : 512;
  const min = deviceData.fsr_min !== undefined ? Number(deviceData.fsr_min) : 0;
  const max = deviceData.fsr_max !== undefined ? Number(deviceData.fsr_max) : 1023;
  const threshold = INVESTIGATION_RULES.LOW_FSR.threshold;

  let state: "HEALTHY" | "LOW" | "CRITICAL" | "UNKNOWN" = "HEALTHY";
  if (lowFsrPeriods >= INVESTIGATION_RULES.LOW_FSR.consecutiveCycles || average < threshold) {
    state = "CRITICAL";
  } else if (lowFsrPeriods > 0) {
    state = "LOW";
  }

  const evidence: string[] = [];
  if (lowFsrPeriods > 0) {
    evidence.push(`Low FSR (Not Occupied) events detected: ${lowFsrPeriods}`);
  }
  if (average < threshold) {
    evidence.push(`Average raw FSR value (${average}) is below threshold (${threshold}).`);
  }

  return { state, average, min, max, threshold, lowFsrPeriods, evidence };
}

export function checkOccupancy(deviceData: any, events: TimelineEvent[]) {
  const occEvents = events.filter(e => 
    e.text.toLowerCase().includes('occupancy') || 
    e.text.toLowerCase().includes('bed_occupancy') || 
    e.text.toLowerCase().includes('on_bed') || 
    e.text.toLowerCase().includes('off_bed') ||
    e.text.toLowerCase().includes('out_of_bed')
  );

  const totalOccupancyEvents = Number(deviceData.occupancy_events || occEvents.length);
  const onBedCount = occEvents.filter(e => e.text.toLowerCase().includes('on_bed') || e.text.toLowerCase().includes('on-bed')).length;
  const offBedCount = occEvents.filter(e => e.text.toLowerCase().includes('off_bed') || e.text.toLowerCase().includes('out_of_bed')).length;

  const timeline = occEvents.map(e => ({
    timestamp: e.timestamp,
    event: e.text
  }));

  const evidence: string[] = [];
  if (totalOccupancyEvents > 0) {
    evidence.push(`Processed ${totalOccupancyEvents} occupancy state transitions (${onBedCount} ON, ${offBedCount} OFF).`);
  }

  return { totalOccupancyEvents, onBedCount, offBedCount, timeline, evidence };
}

export function checkRecording(deviceData: any, events: TimelineEvent[]) {
  const recEvents = events.filter(e => 
    e.text.toLowerCase().includes('recording_id') || 
    e.text.toLowerCase().includes('recording_fnum') || 
    e.text.toLowerCase().includes('rec_task_stat') ||
    e.text.toLowerCase().includes('recording started') ||
    e.text.toLowerCase().includes('recording stopped')
  );

  const hasResumed = events.some(e => e.text.toUpperCase().includes('RESUMED'));
  const hasPaused = events.some(e => e.text.toUpperCase().includes('PAUSED'));
  const hasError = events.some(e => e.text.toUpperCase().includes('ERROR') && e.text.toLowerCase().includes('rec'));

  const evidence: string[] = [];
  if (hasResumed) evidence.push("Device-side recording RESUMED event recorded.");
  if (hasPaused) evidence.push("Device-side recording PAUSED event recorded.");
  if (hasError) evidence.push("Device-side recording task reported an ERROR.");

  return { hasResumed, hasPaused, hasError, eventsCount: recEvents.length, evidence };
}

export function checkStorage(deviceData: any, events: TimelineEvent[]) {
  const storageEvents = events.filter(e => e.category === 'STORAGE' || e.type === 'storage');

  const sdDisconnected = storageEvents.some(e => e.text.toLowerCase().includes('sd disconnected') || e.text.toLowerCase().includes('no sd'));
  const sdErrors = storageEvents.some(e => e.text.toLowerCase().includes('sd error') || e.text.toLowerCase().includes('fs error') || e.text.toLowerCase().includes('format'));
  const degradedMode = storageEvents.some(e => e.text.toLowerCase().includes('degraded_mode') || e.text.toLowerCase().includes('degraded'));
  const formattingEvents = storageEvents.some(e => e.text.toLowerCase().includes('format'));

  const evidence: string[] = [];
  if (sdDisconnected) evidence.push("SD card reported physically disconnected or unavailable.");
  if (sdErrors) evidence.push("SD card file system errors or write failures detected.");
  if (degradedMode) evidence.push("Device entered DEGRADED_MODE due to storage subsystem failure.");
  if (formattingEvents) evidence.push("SD card format command was triggered on the device.");

  return { sdDisconnected, sdErrors, degradedMode, formattingEvents, evidence };
}

export function checkRestarts(deviceData: any, events: TimelineEvent[]) {
  const restartEvents = events.filter(e => e.text.toUpperCase().includes('RESTART') || e.text.toUpperCase().includes('BOOT'));
  const restartCount = restartEvents.length;

  const hwReasons = restartEvents.filter(e => e.text.includes('RESTART_HW_REASON')).map(e => e.text);
  const sysReasons = restartEvents.filter(e => e.text.includes('RESTART_SYS_REQ_REASON')).map(e => e.text);
  const uptimeStr = restartEvents.find(e => e.text.toLowerCase().includes('uptime'))?.text || '';

  const evidence: string[] = [];
  if (restartCount > 0) {
    evidence.push(`Device rebooted ${restartCount} times during the analysis window.`);
  }
  hwReasons.forEach(r => evidence.push(`Hardware restart reason: ${r}`));
  sysReasons.forEach(r => evidence.push(`System restart request reason: ${r}`));

  return { restartCount, hwReasons, sysReasons, uptimeStr, evidence };
}

export function checkSystemHealth(deviceData: any, events: TimelineEvent[]) {
  const rtcError = events.some(e => e.text.toUpperCase().includes('RTC ERROR') || e.text.toUpperCase().includes('RTC_ERR'));
  const threadAnom = events.some(e => e.text.toUpperCase().includes('THREAD_ANOM') || e.text.toLowerCase().includes('thread crash'));
  const heapAnom = events.some(e => e.text.toUpperCase().includes('HEAP_ANOM') || e.text.toLowerCase().includes('out of memory'));
  const wdtAnom = events.some(e => e.text.toUpperCase().includes('WDT_ANOM') || e.text.toLowerCase().includes('watchdog reset'));

  const evidence: string[] = [];
  if (rtcError) evidence.push("Real-Time Clock (RTC) chip failure detected or drift exceeded safety limit.");
  if (threadAnom) evidence.push("Abnormal firmware thread termination (THREAD_ANOM) detected.");
  if (heapAnom) evidence.push("Heap memory allocations anomalously saturated heap limits.");
  if (wdtAnom) evidence.push("Hardware Watchdog Timer (WDT) triggered a hardware reset.");

  return { rtcError, threadAnom, heapAnom, wdtAnom, evidence };
}

export function checkFirmwareOTA(deviceData: any, events: TimelineEvent[]) {
  const otaEvents = events.filter(e => e.text.toUpperCase().includes('OTA') || e.text.toUpperCase().includes('FIRMWARE') || e.text.toUpperCase().includes('FW_VERSION'));

  const started = otaEvents.some(e => e.text.toUpperCase().includes('OTA STARTED') || e.text.toUpperCase().includes('OTA_START'));
  const success = otaEvents.some(e => e.text.toUpperCase().includes('OTA SUCCESS') || e.text.toUpperCase().includes('OTA_COMPLETED') || e.text.toUpperCase().includes('OTA_DONE'));
  const chunkEvents = otaEvents.filter(e => e.text.toUpperCase().includes('OTA_CHUNK') || e.text.toUpperCase().includes('CHUNK'));
  const failures = otaEvents.filter(e => e.text.toUpperCase().includes('OTA ERROR') || e.text.toUpperCase().includes('OTA_FAIL') || e.text.toUpperCase().includes('REJECT'));
  const currentFw = String(deviceData.fw_version || deviceData.fwVersion || '');

  const evidence: string[] = [];
  if (started) evidence.push("Firmware Over-The-Air (OTA) upgrade initiated.");
  if (success) evidence.push(`OTA upgrade finished successfully. Current firmware: ${currentFw}`);
  failures.forEach(f => evidence.push(`OTA error encountered: ${f.text}`));

  return { started, success, chunksDownloaded: chunkEvents.length, failuresCount: failures.length, currentFw, evidence };
}

export function checkDeviceSide(deviceData: any, events: TimelineEvent[]) {
  const sheet = checkSheet(deviceData, events);
  const fsr = checkFSR(deviceData, events);
  const occupancy = checkOccupancy(deviceData, events);
  const recording = checkRecording(deviceData, events);
  const storage = checkStorage(deviceData, events);
  const restarts = checkRestarts(deviceData, events);
  const systemHealth = checkSystemHealth(deviceData, events);
  const firmwareOTA = checkFirmwareOTA(deviceData, events);

  return {
    sheet,
    fsr,
    occupancy,
    recording,
    storage,
    restarts,
    systemHealth,
    firmwareOTA
  };
}

// Step 5 — Connectivity investigation
export function checkWiFi(deviceData: any, events: TimelineEvent[], wifiData: any[]) {
  const rssiCount = wifiData.length;
  const values = wifiData.map(w => w.rssi);

  const average = rssiCount > 0 ? Math.round(values.reduce((a, b) => a + b, 0) / rssiCount) : null;
  const sorted = [...values].sort((a, b) => a - b);
  const median = rssiCount > 0 ? sorted[Math.floor(rssiCount / 2)] : null;
  const min = rssiCount > 0 ? sorted[0] : null;
  const max = rssiCount > 0 ? sorted[rssiCount - 1] : null;

  const countBelow80 = values.filter(v => v < INVESTIGATION_RULES.WIFI_POOR_RSSI.threshold).length;
  const percentBelow80 = rssiCount > 0 ? Math.round((countBelow80 / rssiCount) * 100) : 0;

  const weakWifiCountFromSql = Number(deviceData.weak_wifi_count || 0);

  const evidence: string[] = [];
  if (rssiCount > 0) {
    evidence.push(`Analyzed ${rssiCount} WiFi RSSI readings. Avg RSSI: ${average} dBm, Median: ${median} dBm.`);
    if (percentBelow80 >= INVESTIGATION_RULES.WIFI_POOR_RSSI.requiredPercentage) {
      evidence.push(`${percentBelow80}% of RSSI samples fell below ${INVESTIGATION_RULES.WIFI_POOR_RSSI.threshold} dBm.`);
    }
  } else if (weakWifiCountFromSql > 0) {
    evidence.push(`WiFi signal warnings detected in SQL metrics (Count: ${weakWifiCountFromSql}).`);
  }

  return { rssiCount, average, median, min, max, percentBelow80, evidence };
}

export function checkWiFiDisconnects(deviceData: any, events: TimelineEvent[]) {
  const discEvents = events.filter(e => e.text.toUpperCase().includes('DISCONNECTED') && e.type === 'wifi_issue');
  const count = Number(deviceData.wifi_disconnect_count || discEvents.length);

  const reasons = events
    .filter(e => e.text.toUpperCase().includes('REASON('))
    .map(e => {
      const match = e.text.match(/REASON\((\d+)\)/);
      return match ? Number(match[1]) : null;
    })
    .filter((v): v is number => v !== null);

  const evidence: string[] = [];
  if (count > 0) {
    evidence.push(`WiFi disconnected ${count} times during the analysis window.`);
  }
  reasons.forEach(r => {
    let explanation = `Reason code ${r}`;
    if (r === 2) explanation = "REASON(2) - Authentication failure (WPA handshaking failed)";
    else if (r === 4) explanation = "REASON(4) - Association failed (SSID/AP rejected client)";
    else if (r === 8) explanation = "REASON(8) - Client initiated disconnect";
    else if (r === 200) explanation = "REASON(200) - Beacon timeout / AP disappeared";
    else if (r === 201) explanation = "REASON(201) - Handshake timeout";
    else if (r === 204) explanation = "REASON(204) - DHCP lease acquisition failure";
    evidence.push(`Connection dropped: ${explanation}`);
  });

  return { count, reasons, evidence };
}

export function checkUpload(deviceData: any, events: TimelineEvent[]) {
  const queueEvents = events.filter(e => e.text.toLowerCase().includes('queue='));
  const latestQueue = queueEvents.length > 0 ? queueEvents[queueEvents.length - 1].text : (deviceData.latest_upload_queue || '');
  const uploadStuckCount = Number(deviceData.file_stuck_count || events.filter(e => e.type === 'file_stuck').length);

  const uploadTaskEvents = Number(deviceData.upload_task_events || 0);
  const uploadErrorCount = Number(deviceData.upload_error_count || 0);

  const evidence: string[] = [];
  if (uploadStuckCount > 0) {
    evidence.push(`Log files reporting upload backlog state (Count: ${uploadStuckCount}).`);
  }
  if (latestQueue) {
    evidence.push(`Latest queue state reported: ${latestQueue}`);
  }
  if (uploadErrorCount > 0) {
    evidence.push(`Encountered ${uploadErrorCount} upload file network layer errors.`);
  }

  return { latestQueue, uploadStuckCount, uploadTaskEvents, uploadErrorCount, evidence };
}

export function checkHTTPErrors(deviceData: any, events: TimelineEvent[]) {
  const httpErrorEvents = events.filter(e => e.text.toUpperCase().includes('HTTP_ERR') || e.text.toUpperCase().includes('HTTP ERROR') || e.text.toUpperCase().includes('SYNC_FAIL'));
  const list = httpErrorEvents.map(e => e.text);

  const evidence: string[] = [];
  list.forEach(err => {
    evidence.push(`Failing endpoint/operation: ${err}`);
  });

  return { count: list.length, list, evidence };
}

export function checkConnectivity(deviceData: any, events: TimelineEvent[], wifiData: any[], config: Config) {
  const wifi = checkWiFi(deviceData, events, wifiData);
  const wifiDisconnects = checkWiFiDisconnects(deviceData, events);
  const upload = checkUpload(deviceData, events);
  const httpErrors = checkHTTPErrors(deviceData, events);

  return {
    wifi,
    wifiDisconnects,
    upload,
    httpErrors
  };
}

// Step 6 — Server pipeline investigation
export function checkDAQ(deviceData: any, events: TimelineEvent[]) {
  const daqLogs = events.filter(e => e.text.toUpperCase().includes('DAQ') || e.text.toLowerCase().includes('received file'));
  const success = daqLogs.length > 0 || Number(deviceData.last_seen_log || 0) > 0;

  const evidence: string[] = [];
  if (success) {
    evidence.push("Data Acquisition (DAQ) layer successfully ingested telemetry logs.");
  } else {
    evidence.push("No telemetry log ingest events recorded at the DAQ layer.");
  }

  return { success, evidence };
}

export function checkPrecompute(deviceData: any, events: TimelineEvent[]) {
  const precomputeEvents = events.filter(e => e.text.toLowerCase().includes('precompute') || e.type === 'precompute');

  const startedCount = precomputeEvents.filter(e => e.text.toLowerCase().includes('started')).length;
  const finishedCount = precomputeEvents.filter(e => e.text.toLowerCase().includes('finished') || e.text.toLowerCase().includes('completed')).length;

  const diff = startedCount - finishedCount;
  const dropPercent = startedCount > 0 ? Math.round((diff / startedCount) * 100) : 0;

  const lastPrecomputeLog = Number(deviceData.last_precompute_log || 0);

  const evidence: string[] = [];
  if (startedCount > 0) {
    evidence.push(`Precompute started: ${startedCount}, finished: ${finishedCount}. Drop/Loss count: ${diff} (${dropPercent}%).`);
  }
  if (lastPrecomputeLog > 0) {
    evidence.push(`Last precompute activity recorded at timestamp ${lastPrecomputeLog}.`);
  }

  return { startedCount, finishedCount, dropPercent, lastPrecomputeLog, evidence };
}

export function checkComputeWorker(deviceData: any, events: TimelineEvent[]) {
  const workerEvents = events.filter(e => e.text.toLowerCase().includes('computeworker') || e.type === 'computeworker');

  const startedCount = workerEvents.filter(e => e.text.toLowerCase().includes('started')).length;
  const finishedCount = workerEvents.filter(e => e.text.toLowerCase().includes('finished') || e.text.toLowerCase().includes('completed')).length;

  const lowConfidenceCount = Number(deviceData.low_confidence_count || events.filter(e => e.type === 'low_confidence').length);
  const lastComputeworkerLog = Number(deviceData.lastComputeworkerLog || deviceData.last_seen_log || 0);

  const evidence: string[] = [];
  if (startedCount > 0) {
    evidence.push(`ComputeWorker algorithm loops: ${startedCount} started, ${finishedCount} finished.`);
  }
  if (lowConfidenceCount > 0) {
    evidence.push(`ComputeWorker generated low confidence flags for ${lowConfidenceCount} vitals epoch frames.`);
  }

  return { startedCount, finishedCount, lowConfidenceCount, lastComputeworkerLog, evidence };
}

export function checkPostcompute(deviceData: any, events: TimelineEvent[]) {
  const postEvents = events.filter(e => e.text.toLowerCase().includes('postcompute') || e.type === 'postcompute');
  const started = postEvents.filter(e => e.text.toLowerCase().includes('started')).length;
  const finished = postEvents.filter(e => e.text.toLowerCase().includes('finished') || e.text.toLowerCase().includes('completed')).length;

  const lastPostcomputeLog = Number(deviceData.last_postcompute_log || 0);

  const evidence: string[] = [];
  if (started > 0) {
    evidence.push(`Postcompute formatting cycles: ${started} started, ${finished} finished.`);
  }
  if (lastPostcomputeLog > 0) {
    evidence.push(`Last postcompute activity logged at timestamp ${lastPostcomputeLog}.`);
  }

  return { started, finished, lastPostcomputeLog, evidence };
}

export function checkXDB(deviceData: any, events: TimelineEvent[]) {
  const xdbLogs = events.filter(e => e.text.toLowerCase().includes('xdb') || e.text.toLowerCase().includes('record inserted'));
  const success = xdbLogs.length > 0 || Number(deviceData.lastComputeworkerLog || 0) > 0;

  const evidence: string[] = [];
  if (success) {
    evidence.push("Durable records successfully written to xdb datastore.");
  } else {
    evidence.push("No record insertions logged for xdb database storage layer.");
  }

  return { success, evidence };
}

export function checkVitalsINT(deviceData: any, events: TimelineEvent[]) {
  const vitalsIntLogs = events.filter(e => e.text.toLowerCase().includes('vitalsint') || e.text.toLowerCase().includes('pushed vitals'));
  const success = vitalsIntLogs.length > 0;

  const evidence: string[] = [];
  if (success) {
    evidence.push("Vitals processed successfully pushed to external integration interfaces (VitalsINT).");
  }

  return { success, evidence };
}

export function checkPipeline(deviceData: any, events: TimelineEvent[]) {
  const daq = checkDAQ(deviceData, events);
  const precompute = checkPrecompute(deviceData, events);
  const computeWorker = checkComputeWorker(deviceData, events);
  const postcompute = checkPostcompute(deviceData, events);
  const xdb = checkXDB(deviceData, events);
  const vitalsInt = checkVitalsINT(deviceData, events);

  return {
    daq,
    precompute,
    computeWorker,
    postcompute,
    xdb,
    vitalsInt
  };
}

// Step 7 — Output investigation
export function checkVitals(deviceData: any, events: TimelineEvent[]) {
  const hasVitals = Number(deviceData.vitalCount || 0) > 0 || Number(deviceData.lastComputeworkerLog || 0) > 0;

  const evidence: string[] = [];
  if (hasVitals) {
    evidence.push("xrecords containing authoritative, final clinical vitals are present in query results.");
  } else {
    evidence.push("xrecords are missing or empty for this device in the query results.");
  }

  return { hasVitals, evidence };
}

export function checkAlerts(deviceData: any, events: TimelineEvent[]) {
  const alertsList = events.filter(e => e.category === 'ALERT' || e.type === 'alert_gen');
  const alertCount = Number(deviceData.alertCount || deviceData.alert_count || alertsList.length);

  const evidence: string[] = [];
  if (alertCount > 0) {
    evidence.push(`Detected ${alertCount} clinical or technical alerts trigger events.`);
  }

  return { alertCount, list: alertsList.map(e => e.text), evidence };
}

export function checkDashboardOutput(deviceData: any, events: TimelineEvent[]) {
  const evidence: string[] = [];
  return { success: true, evidence };
}

export function checkOutputs(deviceData: any, events: TimelineEvent[]) {
  const vitals = checkVitals(deviceData, events);
  const alerts = checkAlerts(deviceData, events);
  const dashboardOutput = checkDashboardOutput(deviceData, events);

  return {
    vitals,
    alerts,
    dashboardOutput
  };
}

// Step 8 — Identify earliest failure
export function identifyEarliestFailure(
  deviceSide: any,
  connectivity: any,
  pipeline: any,
  outputs: any
) {
  if (deviceSide.sheet.state === "DISCONNECTED") {
    return { stage: "SENSOR_SHEET", detail: "FSR Sensor Sheet physically disconnected." };
  }

  if (deviceSide.systemHealth.rtcError || deviceSide.systemHealth.threadAnom || deviceSide.systemHealth.wdtAnom) {
    return { stage: "POD", detail: "Pod system health anomaly or watchdog reset." };
  }

  if (deviceSide.recording.hasError) {
    return { stage: "RECORDING", detail: "Pod firmware recording task reported an error." };
  }

  if (deviceSide.storage.sdDisconnected || deviceSide.storage.sdErrors) {
    return { stage: "STORAGE", detail: "Pod SD Card failure or filesystem degradation." };
  }

  if (connectivity.wifiDisconnects.count >= INVESTIGATION_RULES.WIFI_DISCONNECT_CRITICAL.limit ||
      connectivity.wifi.percentBelow80 >= INVESTIGATION_RULES.WIFI_POOR_RSSI.requiredPercentage) {
    return { stage: "CONNECTIVITY", detail: "WiFi connection is highly unstable or has extremely poor signal strength." };
  }

  if (connectivity.upload.uploadStuckCount >= INVESTIGATION_RULES.FILE_STUCK_CRITICAL.limit ||
      connectivity.upload.uploadErrorCount > 10) {
    return { stage: "UPLOAD", detail: "Log upload stuck or file backlog pipeline failure." };
  }

  if (!pipeline.daq.success) {
    return { stage: "DAQ", detail: "No telemetry logs ingested by the Data Acquisition layer." };
  }

  if (pipeline.precompute.dropPercent >= 5) {
    return { stage: "PRECOMPUTE", detail: "Precompute stage reported a sample packet drop >5%." };
  }

  if (pipeline.computeWorker.lowConfidenceCount >= INVESTIGATION_RULES.SAMPLE_DROP_CRITICAL.limit) {
    return { stage: "COMPUTE_WORKER", detail: "ComputeWorker reports excessive low confidence sample drops." };
  }

  if (pipeline.postcompute.started > 0 && pipeline.postcompute.finished === 0) {
    return { stage: "POSTCOMPUTE", detail: "Postcompute processing gap or stalled formatter cycle." };
  }

  if (!pipeline.xdb.success) {
    return { stage: "XDB", detail: "Failed to insert processed records into the xdb datastore." };
  }

  if (pipeline.vitalsInt.success === false) {
    return { stage: "VITALSINT", detail: "Pushed vitals integration handler failure." };
  }

  if (!outputs.vitals.hasVitals) {
    return { stage: "FINAL_OUTPUT", detail: "Authoritative final vitals are empty in results." };
  }

  return { stage: "NONE", detail: "All pipeline and hardware stages reporting healthy." };
}

// Step 9 — Issue classification
export function classifyIssues(
  deviceSide: any,
  connectivity: any,
  pipeline: any,
  outputs: any,
  earliestFailure: any
) {
  const issues: { category: string; issue: string; evidence: string[] }[] = [];

  if (deviceSide.sheet.state === "DISCONNECTED") {
    issues.push({
      category: "SENSOR",
      issue: "PHYSICAL_SHEET_DISCONNECTED",
      evidence: deviceSide.sheet.evidence
    });
  }

  if (deviceSide.fsr.state === "CRITICAL" || deviceSide.fsr.state === "LOW") {
    issues.push({
      category: "SENSOR",
      issue: "LOW_FSR_UNOCCUPIED",
      evidence: deviceSide.fsr.evidence
    });
  }

  if (deviceSide.recording.hasError || deviceSide.recording.hasPaused) {
    issues.push({
      category: "RECORDING",
      issue: "RECORDING_STALLED",
      evidence: deviceSide.recording.evidence
    });
  }

  if (deviceSide.storage.sdDisconnected || deviceSide.storage.sdErrors || deviceSide.storage.degradedMode) {
    issues.push({
      category: "STORAGE",
      issue: "STORAGE_FAILED",
      evidence: deviceSide.storage.evidence
    });
  }

  if (connectivity.wifi.percentBelow80 >= INVESTIGATION_RULES.WIFI_POOR_RSSI.requiredPercentage) {
    issues.push({
      category: "CONNECTIVITY",
      issue: "POOR_WIFI_RSSI",
      evidence: connectivity.wifi.evidence
    });
  }

  if (connectivity.wifiDisconnects.count > 0) {
    issues.push({
      category: "CONNECTIVITY",
      issue: "WIFI_DISCONNECTS_DETECTED",
      evidence: connectivity.wifiDisconnects.evidence
    });
  }

  if (connectivity.upload.uploadStuckCount > 0) {
    issues.push({
      category: "UPLOAD",
      issue: "UPLOAD_BACKLOG_STUCK",
      evidence: connectivity.upload.evidence
    });
  }

  if (pipeline.precompute.dropPercent >= 5) {
    issues.push({
      category: "PIPELINE",
      issue: "PRECOMPUTE_PACKET_LOSS",
      evidence: pipeline.precompute.evidence
    });
  }

  if (pipeline.computeWorker.lowConfidenceCount > 0) {
    issues.push({
      category: "COMPUTE",
      issue: "LOW_CONFIDENCE_SAMPLES",
      evidence: pipeline.computeWorker.evidence
    });
  }

  return issues;
}

// Step 10 — Primary status
export function determinePrimaryStatus(issues: any[], earliestFailure: any): "HEALTHY" | "WARNING" | "DEGRADED" | "INACTIVE" | "CRITICAL" | "UNKNOWN" {
  if (earliestFailure.stage !== "NONE") {
    if (earliestFailure.stage === "SENSOR_SHEET") {
      return "CRITICAL";
    }
    if (earliestFailure.stage === "CONNECTIVITY" || earliestFailure.stage === "UPLOAD") {
      return "DEGRADED";
    }
    return "CRITICAL";
  }

  if (issues.length > 0) {
    return "WARNING";
  }

  return "HEALTHY";
}

// Step 11 — Evidence generator
export function buildEvidence(
  deviceSide: any,
  connectivity: any,
  pipeline: any,
  outputs: any,
  issues: any[]
) {
  const allEvidence: string[] = [];
  issues.forEach(iss => {
    iss.evidence.forEach((ev: string) => {
      if (!allEvidence.includes(ev)) {
        allEvidence.push(ev);
      }
    });
  });
  return allEvidence;
}

// Step 12 — Final report
export function generateDeviceReport(
  deviceId: string,
  primaryStatus: string,
  earliestFailure: any,
  issues: any[],
  evidence: string[]
) {
  const issuesStr = issues.length > 0
    ? issues.map(i => `[${i.category}] ${i.issue}: ${i.evidence.join(', ')}`).join('\n')
    : 'None';

  return `
--- DEVICE DIAGNOSTIC REPORT: ${deviceId} ---
PRIMARY STATUS: ${primaryStatus}
EARLIEST FAILURE STAGE: ${earliestFailure.stage} (${earliestFailure.detail})
AFFECTED PIPELINE STAGE: ${earliestFailure.stage}

EVIDENCE & QUANTITATIVE DETAILS:
${evidence.map(e => `- ${e}`).join('\n')}

CLASSIFIED ISSUES:
${issuesStr}

RECOMMENDED ACTION:
${getRecommendedAction(earliestFailure.stage)}
  `.trim();
}

function getRecommendedAction(stage: string): string {
  switch (stage) {
    case "SENSOR_SHEET":
      return "Physically inspect under-mattress FSR sheet connection to the POD USB-C port.";
    case "POD":
      return "Power-cycle the Pod and inspect system health logs for hardware anomalies.";
    case "RECORDING":
      return "Re-trigger recording session initialization via platform command.";
    case "STORAGE":
      return "Format SD card on the device or replace degraded storage module.";
    case "CONNECTIVITY":
      return "Reposition POD closer to WiFi Access Point or adjust network security configs.";
    case "UPLOAD":
      return "Flush stuck log files queue from device or verify backend ingest server availability.";
    case "DAQ":
      return "Check public endpoint ingress status and verify Pod cellular/WiFi uploads.";
    case "PRECOMPUTE":
      return "Inspect Precompute worker logs for packet structure parsing failures.";
    case "COMPUTE_WORKER":
      return "Validate HR/BR confidence algorithm filters or inspect environment vibration logs.";
    case "POSTCOMPUTE":
      return "Inspect Postcompute serializer queue and database locking contention.";
    case "XDB":
      return "Verify database storage engine write permissions and schema compatibility.";
    case "VITALSINT":
      return "Check webhook endpoints or push synchronization logs for external integrations.";
    case "FINAL_OUTPUT":
      return "Verify the frontend rendering engine parameters and caching layer status.";
    default:
      return "Device pipeline is fully functional. No corrective intervention required.";
  }
}

// Step 1 — Create one master function
export function analyzeDevice(
  deviceData: any,
  events: TimelineEvent[],
  wifiData: any[],
  config: Config,
  currentTime: number,
  window?: { start: number; end: number }
): AnalysisResult {
  const { deviceId, model } = getDeviceContext(deviceData);
  const analysisWindow = determineAnalysisWindow(deviceData, window);

  const deviceSide = checkDeviceSide(deviceData, events);
  const connectivity = checkConnectivity(deviceData, events, wifiData, config);
  const pipeline = checkPipeline(deviceData, events);
  const outputs = checkOutputs(deviceData, events);

  const earliestFailure = identifyEarliestFailure(deviceSide, connectivity, pipeline, outputs);
  const issues = classifyIssues(deviceSide, connectivity, pipeline, outputs, earliestFailure);
  const primaryStatus = determinePrimaryStatus(issues, earliestFailure);
  const evidence = buildEvidence(deviceSide, connectivity, pipeline, outputs, issues);
  const report = generateDeviceReport(deviceId, primaryStatus, earliestFailure, issues, evidence);

  return {
    deviceId,
    deviceType: model,
    analysisWindow,
    deviceSide,
    connectivity,
    pipeline,
    outputs,
    issues,
    earliestFailure,
    primaryStatus,
    evidence,
    report
  };
}
