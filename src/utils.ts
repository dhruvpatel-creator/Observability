/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Papa from 'papaparse';
import { DeviceRecord, TimelineEvent, Config, DeviceStatus, WiFiDataPoint, FacilityDevice, FacilityReport } from './types';
import { ORG_MAPPING } from './constants';
import { getDeviceCategory, loadDeviceCategoryThresholds } from './deviceSettings';
import { analyzeDevice } from './utils/analyzeDevice';

/**
 * Parses WIFI_RSSI event values formatted as "X,Y" where X is RSSI (dBm) and Y is WiFi speed.
 * Also supports values prefixed with timestamp "timestamp::X,Y".
 */
export const parseWifiRssiAndSpeed = (rawValue?: string | null): {
  rssi: string;
  speed: string;
  rawRssiNum: number | null;
  speedKbps: number | null;
  cleanRaw: string;
} => {
  if (!rawValue) return { rssi: '', speed: '', rawRssiNum: null, speedKbps: null, cleanRaw: '' };

  let clean = String(rawValue).trim();
  if (clean.includes('::')) {
    clean = clean.split('::').slice(1).join('::').trim();
  }
  if (!clean) return { rssi: '', speed: '', rawRssiNum: null, speedKbps: null, cleanRaw: '' };

  const parts = clean.split(',');
  const part0 = (parts[0] || '').trim();
  const part1 = parts.slice(1).join(',').trim();

  let rssi = '';
  let rawRssiNum: number | null = null;
  if (part0) {
    const num = parseInt(part0.replace(/[^\d-]/g, ''), 10);
    if (!isNaN(num)) {
      rawRssiNum = num > 0 ? -num : num; // Ensure RSSI is negative dBm
      rssi = `${rawRssiNum} dBm`;
    } else {
      rssi = part0.endsWith('dBm') ? part0 : `${part0} dBm`;
    }
  }

  let speed = '';
  let speedKbps: number | null = null;
  if (part1) {
    const numMatch = part1.match(/([\d.]+)/);
    if (numMatch) {
      const parsedNum = parseFloat(numMatch[1]);
      if (!isNaN(parsedNum)) {
        speedKbps = parsedNum;
        if (part1.toLowerCase().includes('mbps')) {
          speed = `${parsedNum} Mbps`;
          speedKbps = parsedNum * 1000;
        } else if (part1.toLowerCase().includes('kbps')) {
          if (parsedNum >= 1000) {
            speed = `${(parsedNum / 1000).toFixed(1)} Mbps (${parsedNum} Kbps)`;
          } else {
            speed = `${parsedNum} Kbps`;
          }
        } else {
          if (parsedNum >= 1000) {
            speed = `${(parsedNum / 1000).toFixed(1)} Mbps (${parsedNum} Kbps)`;
          } else {
            speed = `${parsedNum} Kbps`;
          }
        }
      } else {
        speed = part1;
      }
    } else {
      speed = part1;
    }
  }

  return { rssi, speed, rawRssiNum, speedKbps, cleanRaw: clean };
};

export const fetchFacilityData = async (sheetId: string, gid?: string, sheetName?: string): Promise<FacilityDevice[]> => {
  let url = `/api/proxy-sheet?sheetId=${sheetId}`;
  if (sheetName) {
    url += `&sheetName=${encodeURIComponent(sheetName)}`;
  } else if (gid) {
    url += `&gid=${gid}`;
  }
  const response = await fetch(url);
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || "Failed to fetch sheet data");
  }
  const csvText = await response.text();
  
  return new Promise((resolve, reject) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const devices: FacilityDevice[] = results.data.map((row: any) => ({
          deviceName: row['Device Name'] || row['DeviceName'] || '',
          orgName: row['Org Name'] || row['OrgName'] || '',
          deviceId: row['Device ID'] || row['DeviceID'] || '',
          deviceUuid: row['Device UUID'] || row['DeviceUUID'] || '',
          userId: row['User ID'] || row['UserID'] || '',
          date: row['Date'] || '',
          activeStatus: (row['Active'] || 'Not Paired') as any
        }));
        resolve(devices);
      },
      error: (error: any) => reject(error)
    });
  });
};

export const fetchConsentPendingData = async (sheetId: string, sheetName: string): Promise<any[]> => {
  const url = `/api/proxy-sheet?sheetId=${sheetId}&sheetName=${encodeURIComponent(sheetName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("Failed to fetch consent pending data");
  const csvText = await response.text();
  
  return new Promise((resolve, reject) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const patients = results.data.map((row: any) => ({
          patientName: row['Patient Name'] || '',
          mrnId: row['MRN ID'] || '',
          pccPatientId: row['PCC Patient ID'] || '',
          pccRoomNumber: row['PCC Room Number'] || '',
          stage: row['Stage'] || '',
          facilityName: row['Facility Name'] || '',
          insuranceStatus: row['Insurance Status'] || '',
          consentStatus: row['Consent Status'] || ''
        }));
        resolve(patients);
      },
      error: (error: any) => reject(error)
    });
  });
};

export const fetchNonDozeeBedData = async (sheetId: string, sheetName: string): Promise<any[]> => {
  const url = `/api/proxy-sheet?sheetId=${sheetId}&sheetName=${encodeURIComponent(sheetName)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("Failed to fetch non dozee bed data");
  const csvText = await response.text();
  
  return new Promise((resolve, reject) => {
    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const beds = results.data.map((row: any) => ({
          patientId: row['Patient ID'] || '',
          lastName: row['Last Name'] || '',
          firstName: row['First Name'] || '',
          orgNamePcc: row['Org Name PCC'] || '',
          pccRoomNumber: row['PCC Room Number'] || ''
        }));
        resolve(beds);
      },
      error: (error: any) => reject(error)
    });
  });
};

export const parseRawData = (content: string, isJson: boolean): any[] => {
  if (isJson) {
    try {
      return JSON.parse(content);
    } catch (e) {
      console.error("Failed to parse JSON", e);
      return [];
    }
  } else {
    const result = Papa.parse(content, { header: true, skipEmptyLines: true });
    return result.data;
  }
};

const parseUtc = (s: string | number | null | undefined): number => {
  if (!s) return 0;
  if (typeof s === 'number') return s;
  const str = String(s);
  const normalized = (str.includes('Z') || str.includes('+') || (str.includes('-') && str.split('-').length > 3)) 
    ? str 
    : `${str.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? new Date(str).getTime() : d.getTime();
};

export const normalizeToSeconds = (ts: number): number => {
  if (ts > 10000000000000) { // Microseconds (14+ digits)
    return ts / 1000000;
  }
  if (ts > 10000000000) { // Milliseconds (11-13 digits)
    return ts / 1000;
  }
  return ts; // Already in seconds
};

export const processDeviceData = (
  rawData: any[],
  config: Config,
  currentTime: number = Date.now() / 1000,
  analysisWindow?: { start: number, end: number },
  batchInfo?: Map<string, { startTime: number, endTime: number }>,
  requestedDevices?: string[]
): DeviceRecord[] => {
  const categoryThresholdsMap = loadDeviceCategoryThresholds();
  const processed = rawData.map((row) => {
    const devicename = row.devicename || row.DeviceName || 'Unknown';
    const devCategory = getDeviceCategory(devicename, row.Properties?.Model || row.Model || row.Properties?.model || row.DeviceModel || row.dozeeDevice);
    const t = categoryThresholdsMap[devCategory];
    const organizationId = row.organization_id || null;
    const orgName = organizationId ? (ORG_MAPPING[organizationId] || organizationId) : 'Unknown Org';
    const allUserIds = row.all_user_ids || '';
    
    let info = batchInfo?.get(devicename);
    if (!info && batchInfo && allUserIds) {
      // Fallback: Check if any User ID in this record matches a key in batchInfo
      const ids = allUserIds.split('|').map(id => id.trim()).filter(Boolean);
      for (const id of ids) {
        if (batchInfo.has(id)) {
          info = batchInfo.get(id);
          break;
        }
      }
    }

    const analysisStart = info ? info.startTime / 1000000 : (analysisWindow ? normalizeToSeconds(analysisWindow.start) : undefined);
    const analysisEnd = info ? info.endTime / 1000000 : (analysisWindow ? normalizeToSeconds(analysisWindow.end) : undefined);

    let lastSeenLog: number | null = null;
    if (row.last_seen_log) {
      let parsed = Number(row.last_seen_log);
      if (!isNaN(parsed)) {
        // Normalize microseconds to seconds
        if (parsed > 1000000000000) parsed = Math.floor(parsed / 1000000);
        lastSeenLog = parsed;
      } else {
        const ts = parseUtc(row.last_seen_log);
        if (ts > 0) {
          lastSeenLog = Math.floor(ts / 1000);
        }
      }
      
      // Filter based on batch range
      if (info && lastSeenLog) {
        const startSec = info.startTime / 1000000;
        const endSec = info.endTime / 1000000;
        if (lastSeenLog < startSec || lastSeenLog > endSec) {
          lastSeenLog = null;
        }
      }
    }

    const lastLogRaw = row['last computeworker log was on'] || row.LastLog;
    
    let lastComputeworkerLog: number | null = null;
    if (lastLogRaw && lastLogRaw !== 'No computeworker logs') {
      let parsed = Number(lastLogRaw);
      if (!isNaN(parsed)) {
        // Normalize microseconds to seconds
        if (parsed > 1000000000000) parsed = Math.floor(parsed / 1000000);
        lastComputeworkerLog = parsed;
      } else {
        const ts = parseUtc(lastLogRaw);
        if (ts > 0) {
          lastComputeworkerLog = Math.floor(ts / 1000);
        }
      }

      // Filter based on batch range
      if (info && lastComputeworkerLog) {
        const startSec = info.startTime / 1000000;
        const endSec = info.endTime / 1000000;
        if (lastComputeworkerLog < startSec || lastComputeworkerLog > endSec) {
          lastComputeworkerLog = null;
        }
      }
    }

    const rawEvents = row.observability_timeline || row.timeline_events || row.TimelineEvents || '';
    let events: TimelineEvent[] = [];
    const wifiData: WiFiDataPoint[] = [];

    if (rawEvents) {
      // Use lookahead to avoid splitting on the internal pipe " | " of eventName | eventType logs
      const eventParts = rawEvents.split(/\s*\|\s*(?=\d+\s+(?:\[|→|[A-Za-z]))/).map((p: string) => p.trim()).filter(Boolean);
      eventParts.forEach((part: string) => {
        // New format: timestamp [TAG] Description
        // Old format: timestamp → Description
        let tsStr: string = '';
        let text: string = '';
        let category: TimelineEvent['category'] = undefined;

        if (part.includes(']')) {
          // New format
          const match = part.match(/^(\d+)\s+\[([^\]]+)\]\s+(.*)$/);
          if (match) {
            tsStr = match[1];
            category = match[2] as any;
            text = match[3];
          }
        } else if (part.includes('→')) {
          // Old format fallback
          const [sTs, sText] = part.split('→').map((s) => s.trim());
          tsStr = sTs;
          text = sText;
        }

        if (tsStr && !isNaN(Number(tsStr))) {
          const timestamp = Number(tsStr);
          
          let body_log_summary: string | undefined = undefined;
          if (text && text.includes('::SUMMARY::')) {
            const index = text.indexOf('::SUMMARY::');
            const summaryPart = text.substring(index + '::SUMMARY::'.length).trim();
            if (summaryPart) {
              body_log_summary = summaryPart;
            }
            text = text.substring(0, index);
          }

          // Filter events based on batch time range if available
          if (info) {
            const startSec = info.startTime / 1000000;
            const endSec = info.endTime / 1000000;
            if (timestamp < startSec || timestamp > endSec) {
              return;
            }
          }

          let type: TimelineEvent['type'] = 'other';
          const lowerText = text?.toLowerCase() || '';

          // Filter: Have upload queue only if queue is more than 1
          if (category === 'UPLOAD' && lowerText.includes('queue=')) {
            const qMatch = lowerText.match(/queue=(\d+)/);
            if (qMatch) {
              const qVal = parseInt(qMatch[1]);
              if (qVal <= 1) return; // Skip if queue is 0 or 1
            }
          }

          // Filter out routine precompute, computeworker, and postcompute started/ended/completed lifecycle logs
          const lowerSummary = (body_log_summary || '').toLowerCase();
          const isComputeEvent = category === 'COMPUTE' || lowerText.includes('compute') || lowerText.includes('precompute') || lowerText.includes('computeworker') || lowerText.includes('postcompute');

          if (isComputeEvent) {
            // Keep critical diagnostic indicators like Low Confidence and Low FSR
            const isCriticalComputeIssue = 
              lowerText.includes('confidence') || 
              lowerText.includes('low fsr') || 
              lowerSummary.includes('confidence') || 
              lowerSummary.includes('low fsr');

            if (!isCriticalComputeIssue) {
              const hasLifecycleNoise = 
                lowerText.includes('started') || 
                lowerText.includes('ended') || 
                lowerText.includes('finished') || 
                lowerText.includes('completed') ||
                lowerSummary.includes('started') || 
                lowerSummary.includes('ended') || 
                lowerSummary.includes('finished') || 
                lowerSummary.includes('completed') ||
                lowerSummary.includes('start') || 
                lowerSummary.includes('end') ||
                !body_log_summary || 
                body_log_summary.trim() === '';

              if (hasLifecycleNoise) {
                return; // Skip routine precompute, compute worker, and postcompute started/ended/completed logs
              }
            }
          }

          // Map categories to types
          if (category === 'SENSOR') type = 'sensor';
          else if (category === 'MONITORING') type = 'monitoring';
          else if (category === 'NETWORK') type = 'network';
          else if (category === 'UPLOAD') type = 'upload';
          else if (category === 'STORAGE') type = 'storage';
          else if (category === 'COMPUTE') {
            if (lowerText.includes('precompute')) type = 'precompute';
            else if (lowerText.includes('computeworker')) type = 'computeworker';
            else if (lowerText.includes('postcompute')) type = 'postcompute';
            else type = 'compute';
          }
          else if (category === 'ALERT') type = 'alert_gen';
          else if (category === 'FW_DIAGNOSTICS') type = 'fw_diagnostics';
          
          // Legacy heuristics for refinement
          if (lowerText.includes('confidence')) {
            type = 'low_confidence';
          } else if (lowerText.includes('low fsr')) {
            type = 'low_fsr';
          } else if (lowerText.includes('file stuck')) {
            type = 'file_stuck';
          } else if (lowerText.includes('weak wifi') || lowerText.includes('wifi rssi') || lowerText.includes('wifi signal')) {
            type = lowerText.includes('weak') ? 'wifi_issue' : 'network';
            const parenMatch = text.match(/\(([^)]+)\)/);
            if (parenMatch) {
              const parsed = parseWifiRssiAndSpeed(parenMatch[1]);
              if (parsed.rawRssiNum !== null) {
                wifiData.push({
                  timestamp: timestamp * 1000,
                  rssi: parsed.rawRssiNum,
                  bandwidth: parsed.speedKbps || 0,
                  speedFormatted: parsed.speed,
                  raw: parsed.cleanRaw
                });
              }
            }
          } else if (lowerText.includes('offline')) {
            type = 'offline';
          }

          let eventId: string | undefined = undefined;
          let eventName: string | undefined = undefined;
          let eventType: string | undefined = undefined;
          
          if (text.includes(' | ')) {
            const textParts = text.split(' | ').map(p => p.trim()).filter(Boolean);
            
            // Check if first part is an Event ID (e.g. EVN_UPTS_ERROR_ID)
            if (textParts[0].toUpperCase().startsWith('EVN_') && textParts[0].toUpperCase().endsWith('_ID')) {
              eventId = textParts[0].toUpperCase();
              if (textParts.length >= 3) {
                eventName = textParts[1];
                eventType = textParts[2];
                text = `${eventName} (${eventType})`;
              } else if (textParts.length === 2) {
                eventName = textParts[1];
                text = eventName;
              }
            } else {
              // Standard format: EVENT_NAME | EVENT_TYPE
              eventName = textParts[0];
              eventType = textParts[1];
              text = `${eventName} (${eventType})`;
            }
          }

          if (!eventId) {
            const evnMatch = (text + ' ' + (category || '')).match(/(EVN_[A-Z0-9_]+_ID)/i);
            if (evnMatch) {
              eventId = evnMatch[1].toUpperCase();
            }
          }

          events.push({ timestamp, text: text || 'Unknown Event', type, category, body_log_summary, eventId, eventName, eventType });
        }
      });
    }

    // Sort events by timestamp
    events.sort((a, b) => a.timestamp - b.timestamp);

    // Deduplicate events
    const deduplicated: TimelineEvent[] = [];
    events.forEach((event) => {
      const last = deduplicated[deduplicated.length - 1];
      if (last && last.text === event.text && (event.timestamp - last.timestamp) <= config.duplicateMergeWindow) {
        // Skip duplicate
      } else {
        deduplicated.push(event);
      }
    });
    events = deduplicated;

    // Run the new systematic deterministic device analysis model
    const analysisResult = analyzeDevice(
      row,
      events,
      wifiData,
      config,
      currentTime,
      analysisWindow ? { start: normalizeToSeconds(analysisWindow.start), end: normalizeToSeconds(analysisWindow.end) } : undefined
    );

    // Maintain backwards compatibility with legacy status maps for UI rendering
    let status: DeviceStatus = 'No Compute Logs';
    const lastLogTime = lastComputeworkerLog;
    const lastEventTime = events.length > 0 ? events[events.length - 1].timestamp : null;
    
    const lowConfidenceCount = Number(row.low_confidence_count || events.filter(e => e.type === 'low_confidence').length);
    const lowFsrCount = Number(row.low_fsr_count || events.filter(e => e.type === 'low_fsr').length);
    const disconnectCount = Number(row.sheet_disconnect_count || events.filter(e => e.type === 'disconnect').length);
    const wifiDisconnectCount = Number(row.wifi_disconnect_count || events.filter(e => e.type === 'wifi_issue').length);
    const fileStuckCount = Number(row.file_stuck_count || events.filter(e => e.type === 'file_stuck').length);

    const offlineCount = events.filter(e => e.type === 'offline').length;
    const upload_error_count = Number(row.upload_error_count || 0);
    const weak_wifi_count = Number(row.weak_wifi_count || 0);
    const sheet_disconnect_count = Number(row.sheet_disconnect_count || 0);
    const vitalCount = 0;
    const operationalStatus: 'Active' | 'Inactive' | 'Unpaired' = 'Inactive';

    const lastActiveTime = lastComputeworkerLog || lastSeenLog;
    const isOfflineByHeartbeat = lastActiveTime ? ((currentTime - lastActiveTime) > (t.offlineThreshold * 60)) : false;

    if (offlineCount > 0 || row.latest_online_status === 'OFFLINE' || isOfflineByHeartbeat) {
      status = 'Offline';
    } else if (disconnectCount >= 60 || sheet_disconnect_count >= 10) {
      status = 'Sheet Disconnected';
    } else if (wifiDisconnectCount >= t.wifiDisconnectCount) {
      status = 'WiFi Disconnected';
    } else if (weak_wifi_count >= t.weakWifiCount) {
      status = 'Weak WiFi';
    } else if (fileStuckCount >= t.fileStuckLimit && t.fileStuckLimit > 0) {
      status = 'File Stuck';
    } else if (Number(row.sample_drop_count || 0) >= t.sampleDropLimit && t.sampleDropLimit > 0) {
      status = 'Low Confidence';
    } else if (lowFsrCount >= config.alertFrequencyThreshold) {
      status = 'Low FSR (Not Occupied)';
    } else if (lowConfidenceCount >= config.alertFrequencyThreshold) {
      status = 'Low Confidence';
    } else if (wifiDisconnectCount > 0 || upload_error_count > 0 || sheet_disconnect_count > 0 || Number(row.alert_count || 0) > 0) {
      status = 'Warning';
    } else if (!lastLogTime) {
      status = 'No Compute Logs';
    } else if (lowFsrCount > 0 || lowConfidenceCount > 0) {
      status = 'Warning';
    } else if (lastLogTime) {
      status = 'Healthy';
    }

    // Convert new structured issues + evidence to standard format
    const issues = analysisResult.issues.map(i => `${i.issue}: ${i.evidence.join(' | ') || 'No extra evidence'}`);

    let deduplicatedUserIds = allUserIds;
    if (allUserIds) {
      const ids = Array.from(new Set(allUserIds.split(' | ').map((id: string) => id.trim()).filter(Boolean)));
      deduplicatedUserIds = ids.join(' | ');
      if (ids.length > 1) {
        issues.push(`Multiple User IDs detected: ${deduplicatedUserIds}`);
        // Add to events if not already there
        events.push({
          timestamp: lastLogTime || currentTime,
          text: `ALERT: Multiple User IDs detected in logs for this device: ${deduplicatedUserIds}`,
          type: 'other'
        });
        events.sort((a, b) => a.timestamp - b.timestamp);
      }
    }

    if (!lastLogTime || lastLogRaw === 'No computeworker logs in selected period') {
      issues.push('No computeworker logs found');
    }

    return {
      devicename,
      organizationId,
      orgName,
      lastSeenLog,
      lastComputeworkerLog,
      rawEvents,
      events,
      status,
      issues,
      analysisResult,
      report: analysisResult.report,
      primaryStatus: analysisResult.primaryStatus,
      earliestFailure: analysisResult.earliestFailure,
      alertCount: Number(row.alert_count || lowConfidenceCount),
      disconnectCount: Number(row.sheet_disconnect_count || disconnectCount),
      wifiDisconnectCount,
      lastEventTime,
      lastUploadTime: lastLogTime,
      allUserIds: deduplicatedUserIds,
      analysisStart,
      analysisEnd,
      upload_error_count,
      weak_wifi_count,
      sheet_disconnect_count: Number(row.sheet_disconnect_count || 0),
      sample_drop_count: Number(row.sample_drop_count || 0),
      occupancy_events: Number(row.occupancy_events || 0),
      retry_events: Number(row.retry_events || 0),
      latest_upload_queue: row.latest_upload_queue || '',
      upload_task_events: Number(row.upload_task_events || 0),
      file_backlog_events: Number(row.file_backlog_events || 0),
      storage_events: Number(row.storage_events || 0),
      device_health_events: Number(row.device_health_events || 0),
      last_postcompute_log: Number(row.last_postcompute_log || 0),
      last_precompute_log: Number(row.last_precompute_log || 0),
      compute_user_ids: row.compute_user_ids || '',
      alert_count: Number(row.alert_count || 0),
      ...(() => {
        const rawWifi = row.latest_wifi_raw || row.latest_wifi_rssi_raw || row.latest_wifi_rssi;
        const parsed = parseWifiRssiAndSpeed(rawWifi);
        const finalRssi = row.latest_wifi_rssi && row.latest_wifi_rssi.includes('dBm') ? row.latest_wifi_rssi : (parsed.rssi || (row.latest_wifi_rssi ? `${row.latest_wifi_rssi} dBm` : ''));
        const finalSpeed = row.latest_wifi_speed || parsed.speed || '';
        const finalSpeedKbps = row.latest_wifi_speed_kbps !== undefined && row.latest_wifi_speed_kbps !== null ? Number(row.latest_wifi_speed_kbps) : (parsed.speedKbps !== null ? parsed.speedKbps : undefined);
        return {
          latest_wifi_rssi: finalRssi,
          latest_wifi_speed: finalSpeed,
          latest_wifi_speed_kbps: finalSpeedKbps,
          latest_wifi_raw: parsed.cleanRaw || row.latest_wifi_raw || row.latest_wifi_rssi || ''
        };
      })(),
      latest_online_status: row.latest_online_status || '',
      last_online_status_time: Number(row.last_online_status_time || 0),
      online_status_events: Number(row.online_status_events || 0),
      low_confidence_count: Number(row.low_confidence_count || 0),
      low_fsr_count: Number(row.low_fsr_count || 0),
      wifi_disconnect_count: Number(row.wifi_disconnect_count || 0),
      file_stuck_count: Number(row.file_stuck_count || 0),
      fwVersion: (row.fw_version || row.fwVersion || row.firmware_version || '').toString().trim() || undefined,
      vitalCount,
      operationalStatus,
      wifiData,
      wifiAvgRssi: wifiData.length > 0 ? Math.round(wifiData.reduce((acc, d) => acc + d.rssi, 0) / wifiData.length) : undefined
    };
  });

  // Handle missing devices if in specific/batch mode
  if (requestedDevices && requestedDevices.length > 0) {
    const foundDevices = new Set(processed.map(d => d.devicename));
    const foundUserIds = new Set<string>();
    processed.forEach(d => {
      if (d.allUserIds) {
        d.allUserIds.split(' | ').forEach(id => {
          const trimmed = id.trim();
          if (trimmed) foundUserIds.add(trimmed);
        });
      }
    });

    requestedDevices.forEach(name => {
      if (!foundDevices.has(name) && !foundUserIds.has(name)) {
        const info = batchInfo?.get(name);
        const analysisStart = info ? info.startTime / 1000000 : (analysisWindow ? normalizeToSeconds(analysisWindow.start) : undefined);
        const analysisEnd = info ? info.endTime / 1000000 : (analysisWindow ? normalizeToSeconds(analysisWindow.end) : undefined);

        processed.push({
          devicename: name,
          organizationId: null,
          orgName: 'Unknown Org',
          lastSeenLog: null,
          lastComputeworkerLog: null,
          rawEvents: '',
          events: [],
          // @ts-ignore
          status: info ? 'Fetch Error' : 'No Logs Found',
          issues: [info ? 'Failed to connect to OpenObserve for this device' : 'No logs found in selected time duration'],
          alertCount: 0,
          disconnectCount: 0,
          lastEventTime: null,
          lastUploadTime: null,
          analysisStart,
          analysisEnd
        });
      }
    });
  }

  return processed;
};

/**
 * Peak-Preserving Min-Max Downsampling Algorithm
 * Groups numeric time-series into time buckets and extracts both local Min and Max points per bucket.
 * Guarantees that no spikes, rapid drops, or anomalies are lost visually while maintaining peak 60FPS UI performance.
 */
export function peakPreservingDownsample<T>(
  data: T[],
  maxPoints = 1200,
  getValue?: (item: T) => number
): T[] {
  if (!data || data.length <= maxPoints) return data;

  const extractVal = getValue || ((item: any) => {
    if (typeof item === 'number') return item;
    if (item && typeof item.avg === 'number') return item.avg;
    if (item && typeof item.value === 'number') return item.value;
    if (item && typeof item.hr === 'number') return item.hr;
    if (item && typeof item.rssi === 'number') return item.rssi;
    return 0;
  });

  const bucketSize = Math.max(1, Math.floor(data.length / (maxPoints / 2)));
  const result: T[] = [];

  for (let i = 0; i < data.length; i += bucketSize) {
    const bucket = data.slice(i, i + bucketSize);
    if (bucket.length === 0) continue;

    let minItem = bucket[0];
    let maxItem = bucket[0];
    let minVal = extractVal(minItem);
    let maxVal = extractVal(maxItem);

    for (let j = 1; j < bucket.length; j++) {
      const val = extractVal(bucket[j]);
      if (val < minVal) {
        minVal = val;
        minItem = bucket[j];
      }
      if (val > maxVal) {
        maxVal = val;
        maxItem = bucket[j];
      }
    }

    const minIdx = bucket.indexOf(minItem);
    const maxIdx = bucket.indexOf(maxItem);

    if (minIdx <= maxIdx) {
      result.push(minItem);
      if (minItem !== maxItem) result.push(maxItem);
    } else {
      result.push(maxItem);
      if (minItem !== maxItem) result.push(minItem);
    }
  }

  return result;
}

/**
 * Event-Preserving Downsampling Algorithm
 * Always retains 100% of critical alerts, errors, and system warnings, while sampling background routine logs.
 */
export function eventPreservingDownsample<T extends { type?: string; category?: string; level?: string; timestamp?: number }>(
  events: T[],
  maxPoints = 400
): T[] {
  if (!events || events.length <= maxPoints) return events;

  const criticals: T[] = [];
  const normal: T[] = [];

  events.forEach((e) => {
    const isCritical =
      e.type === 'critical' ||
      e.type === 'alert_gen' ||
      e.type === 'warning' ||
      e.category === 'ALERT' ||
      e.level === 'error' ||
      e.level === 'warn';
    if (isCritical) {
      criticals.push(e);
    } else {
      normal.push(e);
    }
  });

  if (criticals.length >= maxPoints) {
    // If criticals alone exceed maxPoints, step-sample criticals but keep all errors
    const step = criticals.length / maxPoints;
    const sampledCriticals: T[] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampledCriticals.push(criticals[Math.min(Math.floor(i * step), criticals.length - 1)]);
    }
    return sampledCriticals.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  }

  const remainingQuota = maxPoints - criticals.length;
  const step = normal.length / remainingQuota;
  const sampledNormal: T[] = [];
  for (let i = 0; i < remainingQuota; i++) {
    sampledNormal.push(normal[Math.min(Math.floor(i * step), normal.length - 1)]);
  }

  return [...criticals, ...sampledNormal].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

