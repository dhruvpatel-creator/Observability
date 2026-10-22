import * as XLSX from 'xlsx';
import { DeviceRecord, TimelineEvent } from '../types';
import { getFwEventByEventId, FW_EVENTS_CATALOG, getFwEventByMetadata, resolvePipeline } from './fwEventsCatalog';

interface ExportContext {
  analysisStart?: number; // epoch ms or sec
  analysisEnd?: number;   // epoch ms or sec
  durationStr?: string;
  facilityName?: string;
  sourceTab?: string;
}

const formatUtc = (val: any): string => {
  if (!val) return 'N/A';
  try {
    let ms = 0;
    if (typeof val === 'number') {
      if (val > 1000000000000000) ms = Math.floor(val / 1000); // microsec
      else if (val > 1000000000000) ms = val;                 // ms
      else if (val > 1000000000) ms = val * 1000;             // sec
      else ms = val;
    } else {
      ms = new Date(val).getTime();
    }
    if (isNaN(ms) || ms <= 0) return String(val);
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return String(val);
  }
};

const getCategoryFromType = (type: string): string => {
  const t = (type || '').toLowerCase();
  if (t.includes('alert')) return 'ALERT';
  if (t.includes('fw_diagnostics') || t.includes('diagnostics') || t.includes('fw') || t.includes('git') || t.includes('restart') || t.includes('uptime') || t.includes('rtc')) return 'FW Diagnostics';
  if (t.includes('disconnect') || t.includes('sensor')) return 'Sensor';
  if (t.includes('wifi') || t.includes('network') || t.includes('ping') || t.includes('rssi')) return 'Network';
  if (t.includes('upload') || t.includes('http') || t.includes('ota') || t.includes('cldt')) return 'Upload';
  if (t.includes('storage') || t.includes('file') || t.includes('sdcard') || t.includes('rec')) return 'Storage';
  if (t.includes('postcompute')) return 'Post-Comp';
  if (t.includes('compute') || t.includes('worker') || t.includes('confidence')) return 'Compute';
  if (t.includes('precompute')) return 'Pre-Comp';
  if (t.includes('monitoring') || t.includes('fsr')) return 'Monitoring';
  return 'Monitoring';
};

const getDeviceCategory = (devicename: string, model?: string): string => {
  const name = String(devicename || '').toUpperCase();
  const mdl = String(model || '').toUpperCase();
  
  // Prioritize prefix / name indicators strictly to prevent models overriding it
  if (name.startsWith('VS') || name.includes('VS-') || name.includes('VS_')) return 'VS';
  if (name.startsWith('SE') || name.includes('SE-') || name.includes('SE_')) return 'SE';
  
  // If the name doesn't specify, check the model name
  if (mdl.includes('SE')) return 'SE';
  if (mdl.includes('VS')) return 'VS';
  
  return 'Others';
};

/**
 * Helper to build standard inventory rows for devices
 */
export function buildInventoryRows(devices: DeviceRecord[]): any[] {
  return devices.map(d => {
    const fsrBaseline = d.fsrProperties?.FsrBaseline;
    const fsrThreshold = d.fsrProperties?.FsrThreshold;
    const calculatedCutoff = (fsrBaseline !== undefined && fsrThreshold !== undefined)
      ? fsrBaseline - fsrThreshold
      : 'N/A';

    const occBaseline = d.fsrProperties?.OccupancyFsrBaseline;
    const occDelta = d.fsrProperties?.OccupancyFsrDelta;
    const calculatedOccupancy = (occBaseline !== undefined && occDelta !== undefined)
      ? occBaseline + occDelta
      : 'N/A';

    const totalVitals = d.vitalCount ?? (d.telemetry?.userRecords?.length ?? d.deepDive?.userRecords?.length ?? 0);
    const vitalsSource = d.vitalsSource || d.telemetry?.vitalsSource || d.deepDive?.vitalsSource || (totalVitals > 0 ? 'OpenObserve' : 'N/A');

    // Filter precompute logs for Files Received KPI
    const precomputeLogs = d.events ? d.events.filter(e => {
      const text = (e.text || '').toLowerCase();
      const type = (e.type || '').toLowerCase();
      const eventName = (e.eventName || '').toLowerCase();
      return type === 'precompute' || text.includes('precompute') || eventName.includes('precompute');
    }) : [];
    const filesReceivedCount = precomputeLogs.length;

    // Filter online/offline events for Online Status KPI
    let onlineEventsCount = 0;
    let offlineEventsCount = 0;
    if (Array.isArray(d.events)) {
      onlineEventsCount = d.events.filter(e => {
        const text = (e.text || '').toLowerCase();
        const type = e.type || '';
        return type === 'online' || text.includes('online') || (e.category === 'NETWORK' && text.includes('connected') && !text.includes('disconnected'));
      }).length;
      offlineEventsCount = d.events.filter(e => {
        const text = (e.text || '').toLowerCase();
        const type = e.type || '';
        return type === 'offline' || text.includes('offline') || (e.category === 'NETWORK' && text.includes('disconnected'));
      }).length;
    }
    const finalOnlineCount = (d.online_status_events !== undefined && d.online_status_events !== null)
      ? d.online_status_events
      : onlineEventsCount;
    const onlineMinutes = finalOnlineCount * 2;

    // Calculate FSR range from trend points
    const fsrDataPoints = d.fsrData || [];
    const fsrPoints = fsrDataPoints.map(f => f.FsrValue ?? (f as any).fsr).filter((v): v is number => typeof v === 'number' && !isNaN(v));
    const fsrRangeStr = fsrPoints.length > 0 ? `${Math.round(Math.min(...fsrPoints))} - ${Math.round(Math.max(...fsrPoints))}` : 'Insufficient data';

    return {
      'Device Name': d.devicename || 'N/A',
      'Device ID / Recorder ID': d.recorderId || 'N/A',
      'Paired Status': (d.allUserIds && d.allUserIds !== 'N/A') ? `Paired (${d.allUserIds})` : 'Unpaired',
      'User ID': d.allUserIds || 'N/A',
      'Hardware Category': getDeviceCategory(d.devicename, d.model),
      'Device Model': d.model || 'N/A',
      'Firmware (GIT_TAG/ESP_VERSION)': d.fwVersion || 'N/A',
      'Facility / Organization': d.facility || d.orgName || 'N/A',
      'Ward': d.ward || 'N/A',
      'Bed': d.bed || 'N/A',
      'Last Seen (UTC)': d.lastSeenLog ? formatUtc(d.lastSeenLog * 1000) : 'N/A',
      'Last Upload (UTC)': d.lastUploadTime ? formatUtc(d.lastUploadTime * 1000) : 'N/A',
      'Latest WiFi RSSI (dBm)': d.latest_wifi_rssi || 'N/A',
      'Latest WiFi Speed': d.latest_wifi_speed || 'N/A',
      'Latest WiFi Raw Payload': d.latest_wifi_raw || 'N/A',
      'Online Status': d.latest_online_status || 'N/A',
      'Offline Events Count': offlineEventsCount,
      'Online Duration (Minutes)': onlineMinutes,
      'Sheet Disconnect Count': d.sheet_disconnect_count ?? d.disconnectCount ?? 0,
      'File Stuck Count': d.file_stuck_count ?? 0,
      'File Backlog Events': d.file_backlog_events ?? 0,
      'Latest Upload Queue': d.latest_upload_queue ?? 'N/A',
      'Files Received (Precompute Logs Count)': filesReceivedCount,
      'FSR Baseline (Unloaded)': fsrBaseline ?? 'N/A',
      'FSR Threshold (Delta)': fsrThreshold ?? 'N/A',
      'FSR Cutoff (Calculated)': calculatedCutoff,
      'Occupancy Baseline': occBaseline ?? 'N/A',
      'Occupancy Delta': occDelta ?? 'N/A',
      'Occupancy Trigger (Calculated)': calculatedOccupancy,
      'FSR Range (Trend)': fsrRangeStr,
      'Total Vitals Count': totalVitals,
      'Vitals Source': vitalsSource,
    };
  });
}

/**
 * Generate and download a comprehensive Multi-Tab Excel (.xlsx) workbook
 * containing all device telemetry, health stats, waveforms, and events.
 */
export function exportAllDevicesToExcel(
  devices: DeviceRecord[], 
  context?: ExportContext,
  customFilename?: string
): void {
  if (!devices || devices.length === 0) {
    alert("No device data available to export.");
    return;
  }

  const wb = XLSX.utils.book_new();
  const nowUtcStr = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

  // -------------------------------------------------------------
  // Sheet 1: Device Inventory & Health (1 row per device)
  // -------------------------------------------------------------
  const inventoryRows = buildInventoryRows(devices);

  const wsInventory = XLSX.utils.json_to_sheet(inventoryRows);
  XLSX.utils.book_append_sheet(wb, wsInventory, 'Device Inventory & Health');

  // -------------------------------------------------------------
  // Sheet 2: Pipeline Health & Observability Events
  // -------------------------------------------------------------
  const pipelineEventsRows: any[] = [];
  devices.forEach(d => {
    const evs = d.events || [];
    evs.forEach(ev => {
      let lookupEvent = ev.eventId ? getFwEventByEventId(ev.eventId) : undefined;
      if (!lookupEvent) {
        const cleanText = (ev.text || '').trim();
        const cleanLabel = (ev.label || '').trim();
        lookupEvent = getFwEventByEventId(cleanText) || getFwEventByEventId(cleanLabel);
      }
      if (!lookupEvent && (ev.eventName || ev.eventType)) {
        lookupEvent = getFwEventByMetadata(ev.eventName, ev.eventType);
      }

      const resolvedPipe = resolvePipeline(ev.eventName, ev.eventType, lookupEvent, ev.category);

      if (lookupEvent) {
        pipelineEventsRows.push({
          'Device Name': d.devicename || 'N/A',
          'Timestamp (UTC)': formatUtc(ev.timestamp),
          'Pipeline Layer': resolvedPipe, // Sensor, Storage, Network, Upload, FW Diagnostics
          'EVENT_ID': lookupEvent.eventId,
          'Event Type': lookupEvent.eventType,
          'Event Name': lookupEvent.eventName,
          'Data Type': lookupEvent.dataType,
          'Value/State': ev.level || lookupEvent.value,
          'Category/Tag': lookupEvent.category,
          'Priority': lookupEvent.priority,
          'Level/Severity': lookupEvent.level,
          'Event Title': ev.text || lookupEvent.logSummary,
          'Log Summary / Details': ev.body_log_summary || lookupEvent.logSummary
        });
      } else {
        pipelineEventsRows.push({
          'Device Name': d.devicename || 'N/A',
          'Timestamp (UTC)': formatUtc(ev.timestamp),
          'Pipeline Layer': resolvedPipe,
          'EVENT_ID': ev.eventId || 'N/A',
          'Event Type': ev.eventType || 'N/A',
          'Event Name': ev.eventName || 'N/A',
          'Data Type': 'N/A',
          'Value/State': '—',
          'Category/Tag': 'N/A',
          'Priority': ev.priority || 0,
          'Level/Severity': ev.type === 'critical' ? 'CRITICAL' : ev.type === 'warning' ? 'WARNING' : 'INFO',
          'Event Title': ev.text || ev.label || 'Event Log',
          'Log Summary / Details': ev.body_log_summary || ''
        });
      }
    });
  });

  const wsPipeline = XLSX.utils.json_to_sheet(
    pipelineEventsRows.length > 0 
      ? pipelineEventsRows 
      : [{ 'Device Name': 'N/A', 'Timestamp (UTC)': 'N/A', 'Pipeline Layer': 'N/A', 'EVENT_ID': 'N/A', 'Event Type': 'N/A', 'Event Name': 'N/A', 'Data Type': 'N/A', 'Value/State': 'N/A', 'Category/Tag': 'N/A', 'Priority': 'N/A', 'Level/Severity': 'N/A', 'Event Title': 'No pipeline events recorded', 'Log Summary / Details': '' }]
  );
  XLSX.utils.book_append_sheet(wb, wsPipeline, 'Pipeline Health & Events');

  // -------------------------------------------------------------
  // Sheet 3: Vitals Telemetry (HR & BR)
  // -------------------------------------------------------------
  const vitalsRows: any[] = [];
  devices.forEach(d => {
    const records = d.telemetry?.userRecords || d.deepDive?.userRecords || [];
    records.forEach(r => {
      vitalsRows.push({
        'Device Name': d.devicename,
        'Timestamp (UTC)': formatUtc(r.Timestamp),
        'Heart Rate (BPM)': r.HeartRate ?? r.SelectedHeartRate ?? 'N/A',
        'Breathing Rate (RPM)': r.BreathRate ?? 'N/A',
        'HR Confidence': r.HeartRateConfidence !== null && r.HeartRateConfidence !== undefined ? r.HeartRateConfidence : 'N/A',
        'BR Confidence': r.BreathRateConfidence !== null && r.BreathRateConfidence !== undefined ? r.BreathRateConfidence : 'N/A',
        'SpO2 (%)': r.Spo2 ?? 'N/A',
        'Blood Pressure (Sys)': r.BpSys ?? 'N/A',
        'Blood Pressure (Dia)': r.BpDia ?? 'N/A',
        'User / Patient ID': r.UserId || 'N/A'
      });
    });
  });

  const wsVitals = XLSX.utils.json_to_sheet(
    vitalsRows.length > 0
      ? vitalsRows
      : [{ 'Device Name': 'N/A', 'Timestamp (UTC)': 'N/A', 'Heart Rate (BPM)': 'N/A', 'Breathing Rate (RPM)': 'N/A', 'HR Confidence': 'N/A', 'BR Confidence': 'N/A', 'SpO2 (%)': 'N/A', 'Blood Pressure (Sys)': 'N/A', 'Blood Pressure (Dia)': 'N/A', 'User / Patient ID': 'N/A' }]
  );
  XLSX.utils.book_append_sheet(wb, wsVitals, 'Vitals Telemetry (HR & BR)');

  // -------------------------------------------------------------
  // Sheet 4: WiFi Telemetry Stream (RSSI & Speed)
  // -------------------------------------------------------------
  const wifiRows: any[] = [];
  devices.forEach(d => {
    const wifiData = d.wifiData || [];
    wifiData.forEach(w => {
      const rssiVal = typeof w.rssi === 'number' ? w.rssi : Number(w.rssi);
      const quality = !isNaN(rssiVal)
        ? (rssiVal >= -75 ? 'Good Signal' : rssiVal >= -85 ? 'Fair / Weak' : 'Poor / Critical')
        : 'N/A';

      wifiRows.push({
        'Device Name': d.devicename,
        'Timestamp (UTC)': formatUtc(w.timestamp),
        'RSSI (dBm)': !isNaN(rssiVal) ? rssiVal : 'N/A',
        'Signal Quality': quality,
        'Bandwidth (Kbps)': w.bandwidth ?? 'N/A',
        'Speed (Mbps)': typeof w.bandwidth === 'number' ? (w.bandwidth / 1000).toFixed(2) : 'N/A',
        'Speed Formatted': w.speedFormatted || (w.bandwidth ? `${w.bandwidth} Kbps` : 'N/A'),
        'Raw Telemetry String': w.raw || 'N/A'
      });
    });
  });

  const wsWifi = XLSX.utils.json_to_sheet(
    wifiRows.length > 0
      ? wifiRows
      : [{ 'Device Name': 'N/A', 'Timestamp (UTC)': 'N/A', 'RSSI (dBm)': 'N/A', 'Signal Quality': 'N/A', 'Bandwidth (Kbps)': 'N/A', 'Speed (Mbps)': 'N/A', 'Speed Formatted': 'N/A', 'Raw Telemetry String': 'N/A' }]
  );
  XLSX.utils.book_append_sheet(wb, wsWifi, 'WiFi Telemetry');

  // -------------------------------------------------------------
  // Sheet 5: FSR Signal & Occupancy
  // -------------------------------------------------------------
  const fsrRows: any[] = [];
  devices.forEach(d => {
    const fsrData = d.fsrData || [];
    const baseline = d.fsrProperties?.FsrBaseline;
    const threshold = d.fsrProperties?.FsrThreshold;
    const cutoff = (baseline !== undefined && threshold !== undefined) ? baseline - threshold : 150;

    fsrData.forEach(f => {
      const val = f.FsrValue;
      const isLow = typeof val === 'number' ? val < cutoff : false;
      fsrRows.push({
        'Device Name': d.devicename,
        'Timestamp (UTC)': formatUtc(f.Timestamp || f.unixTimestamp),
        'FSR Value': val ?? 'N/A',
        'Sensor 1': f.values?.[0] ?? 'N/A',
        'Sensor 2': f.values?.[1] ?? 'N/A',
        'Sensor 3': f.values?.[2] ?? 'N/A',
        'Sensor 4': f.values?.[3] ?? 'N/A',
        'FSR Cutoff Threshold': cutoff,
        'Occupancy State': f.isOccupied === true ? 'Occupied' : (f.isOccupied === false ? 'Unoccupied' : (isLow ? 'Not Occupied' : 'Occupied')),
        'Low FSR Status': isLow ? 'Low FSR (Alert)' : 'Normal'
      });
    });
  });

  const wsFsr = XLSX.utils.json_to_sheet(
    fsrRows.length > 0
      ? fsrRows
      : [{ 'Device Name': 'N/A', 'Timestamp (UTC)': 'N/A', 'FSR Value': 'N/A', 'Sensor 1': 'N/A', 'Sensor 2': 'N/A', 'Sensor 3': 'N/A', 'Sensor 4': 'N/A', 'FSR Cutoff Threshold': 'N/A', 'Occupancy State': 'N/A', 'Low FSR Status': 'N/A' }]
  );
  XLSX.utils.book_append_sheet(wb, wsFsr, 'FSR Telemetry & Occupancy');

  // -------------------------------------------------------------
  // Sheet 6: Pairing Event History
  // -------------------------------------------------------------
  const pairRows: any[] = [];
  devices.forEach(d => {
    const pairLogs = d.telemetry?.pairLogs || d.deepDive?.pairLogs || [];
    const sorted = [...pairLogs].sort((a, b) => {
      const tsA = new Date(a.CreatedAt || (a as any).timestamp || 0).getTime();
      const tsB = new Date(b.CreatedAt || (b as any).timestamp || 0).getTime();
      return tsA - tsB;
    });

    sorted.forEach((log, idx) => {
      const act = (log.Action || (log as any).action || 'PAIRED').toUpperCase();
      const prev = idx > 0 ? sorted[idx - 1] : null;
      const prevAct = prev ? (prev.Action || (prev as any).action || '').toUpperCase() : '';
      const isConsecutivePair = act === 'PAIRED' && prevAct === 'PAIRED';

      pairRows.push({
        'Device Name': d.devicename,
        'Timestamp (UTC)': formatUtc(log.CreatedAt || (log as any).timestamp),
        'Action': act,
        'Patient / User ID': log.UserId || (log as any).user_id || 'N/A',
        'Recorder ID': log.RecorderId || (log as any).recorder_id || 'N/A',
        'Session Status': idx === sorted.length - 1 && act === 'PAIRED' ? 'Active Session' : 'Historical Record',
        'Anomaly Flag': isConsecutivePair ? 'Consecutive PAIRED Anomaly' : 'Normal Sequence'
      });
    });
  });

  const wsPairing = XLSX.utils.json_to_sheet(
    pairRows.length > 0
      ? pairRows
      : [{ 'Device Name': 'N/A', 'Timestamp (UTC)': 'N/A', 'Action': 'N/A', 'Patient / User ID': 'N/A', 'Recorder ID': 'N/A', 'Session Status': 'N/A', 'Anomaly Flag': 'N/A' }]
  );
  XLSX.utils.book_append_sheet(wb, wsPairing, 'Pairing Event History');

  // -------------------------------------------------------------
  // Sheet 7: Executive & Context Overview
  // -------------------------------------------------------------
  const overviewRows = [
    { 'Metric / Parameter': 'Export Generated At', 'Value': nowUtcStr },
    { 'Metric / Parameter': 'Analysis Window Start', 'Value': context?.analysisStart ? formatUtc(context.analysisStart) : 'N/A' },
    { 'Metric / Parameter': 'Analysis Window End', 'Value': context?.analysisEnd ? formatUtc(context.analysisEnd) : 'N/A' },
    { 'Metric / Parameter': 'Window Duration', 'Value': context?.durationStr || '24.0h' },
    { 'Metric / Parameter': 'Selected Facility Scope', 'Value': context?.facilityName || 'All Facilities / Batch' },
    { 'Metric / Parameter': 'Total Devices Exported', 'Value': devices.length },
    { 'Metric / Parameter': 'Active Operational Devices', 'Value': devices.filter(d => d.operationalStatus === 'Active').length },
    { 'Metric / Parameter': 'Inactive Operational Devices', 'Value': devices.filter(d => d.operationalStatus === 'Inactive').length },
    { 'Metric / Parameter': 'Unpaired Operational Devices', 'Value': devices.filter(d => d.operationalStatus === 'Unpaired').length },
    { 'Metric / Parameter': 'Total Pipeline Events Exported', 'Value': pipelineEventsRows.length },
    { 'Metric / Parameter': 'Total Vitals Records Exported', 'Value': vitalsRows.length },
    { 'Metric / Parameter': 'Total WiFi Records Exported', 'Value': wifiRows.length },
    { 'Metric / Parameter': 'Total FSR Records Exported', 'Value': fsrRows.length },
    { 'Metric / Parameter': 'Total Pairing Records Exported', 'Value': pairRows.length },
  ];

  const wsOverview = XLSX.utils.json_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Executive Overview');

  // Apply auto-column widths to all sheets for professional spreadsheet presentation
  const setSheetCols = (ws: XLSX.WorkSheet, data: any[]) => {
    if (!data || data.length === 0) return;
    const keys = Object.keys(data[0] || {});
    ws['!cols'] = keys.map(k => {
      let maxLen = k.length;
      for (let i = 0; i < Math.min(data.length, 100); i++) {
        const val = data[i][k];
        const len = val !== null && val !== undefined ? String(val).length : 0;
        if (len > maxLen) maxLen = len;
      }
      return { wch: Math.min(Math.max(maxLen + 3, 10), 45) };
    });
  };

  setSheetCols(wsInventory, inventoryRows);
  setSheetCols(wsPipeline, pipelineEventsRows);
  setSheetCols(wsVitals, vitalsRows);
  setSheetCols(wsWifi, wifiRows);
  setSheetCols(wsFsr, fsrRows);
  setSheetCols(wsPairing, pairRows);
  setSheetCols(wsOverview, overviewRows);

  // Trigger browser download
  const cleanDate = new Date().toISOString().slice(0, 10);
  const targetName = customFilename || `Dozee_Fleet_Analysis_Export_${cleanDate}.xlsx`;
  XLSX.writeFile(wb, targetName);
}

/**
 * Generate and download a comprehensive Multi-Tab Excel (.xlsx) workbook
 * for a single focused device.
 */
export function exportSingleDeviceToExcel(
  device: DeviceRecord,
  context?: ExportContext
): void {
  if (!device) {
    alert("No device selected for export.");
    return;
  }
  const cleanDate = new Date().toISOString().slice(0, 10);
  const name = (device.devicename || device.recorderId || 'Device').replace(/[^a-zA-Z0-9_-]/g, '_');
  exportAllDevicesToExcel([device], context, `Dozee_DeviceAnalysis_${name}_${cleanDate}.xlsx`);
}

/**
 * Generate and download a comprehensive CSV report containing the device inventory and health metrics for all devices.
 */
export function exportAllDevicesToCsv(
  devices: DeviceRecord[],
  context?: ExportContext,
  customFilename?: string
): void {
  if (!devices || devices.length === 0) {
    alert("No device data available to export.");
    return;
  }

  const inventoryRows = buildInventoryRows(devices);
  const ws = XLSX.utils.json_to_sheet(inventoryRows);
  const csvContent = XLSX.utils.sheet_to_csv(ws);

  // Trigger browser download
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cleanDate = new Date().toISOString().slice(0, 10);
  const filename = customFilename || `Dozee_Fleet_Analysis_Export_${cleanDate}.csv`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generate and download a CSV report for a single focused device.
 */
export function exportSingleDeviceToCsv(
  device: DeviceRecord,
  context?: ExportContext
): void {
  if (!device) {
    alert("No device selected for export.");
    return;
  }
  const cleanDate = new Date().toISOString().slice(0, 10);
  const name = (device.devicename || device.recorderId || 'Device').replace(/[^a-zA-Z0-9_-]/g, '_');
  exportAllDevicesToCsv([device], context, `Dozee_DeviceAnalysis_${name}_${cleanDate}.csv`);
}

/**
 * Generate and download a comprehensive JSON report containing the device inventory and health metrics for all devices.
 */
export function exportAllDevicesToJson(
  devices: DeviceRecord[],
  context?: ExportContext,
  customFilename?: string
): void {
  if (!devices || devices.length === 0) {
    alert("No device data available to export.");
    return;
  }

  const inventoryRows = buildInventoryRows(devices);
  const jsonContent = JSON.stringify(inventoryRows, null, 2);

  // Trigger browser download
  const blob = new Blob([jsonContent], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const cleanDate = new Date().toISOString().slice(0, 10);
  const filename = customFilename || `Dozee_Fleet_Analysis_Export_${cleanDate}.json`;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Generate and download a JSON report for a single focused device.
 */
export function exportSingleDeviceToJson(
  device: DeviceRecord,
  context?: ExportContext
): void {
  if (!device) {
    alert("No device selected for export.");
    return;
  }
  const cleanDate = new Date().toISOString().slice(0, 10);
  const name = (device.devicename || device.recorderId || 'Device').replace(/[^a-zA-Z0-9_-]/g, '_');
  exportAllDevicesToJson([device], context, `Dozee_DeviceAnalysis_${name}_${cleanDate}.json`);
}


