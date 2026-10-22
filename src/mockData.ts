import { DeviceRecord, TimelineEvent, DeviceStatus } from './types';

const generateEvents = (status: DeviceStatus): TimelineEvent[] => {
  const now = Math.floor(Date.now() / 1000);
  const baseEvents: TimelineEvent[] = [
    // Firmware Diagnostics
    { timestamp: now - 14400, text: 'Device firmware version reported [EVN_SE_GIT_TAG_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_SE_GIT_TAG_ID' },
    { timestamp: now - 14380, text: 'Device restarted after power on [EVN_RESTART_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_RESTART_ID' },
    { timestamp: now - 14360, text: 'Device uptime reported [EVN_SYS_UPTIME_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_SYS_UPTIME_ID' },
    { timestamp: now - 14340, text: 'RTC is working correctly [EVN_RTC_OK_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_RTC_OK_ID' },
    
    // Sensor
    { timestamp: now - 10800, text: 'Sensor sheet connection detected [EVN_SH_ONE_CONN_ID]', type: 'sensor', category: 'SENSOR', eventId: 'EVN_SH_ONE_CONN_ID' },
    
    // Storage
    { timestamp: now - 9000, text: 'SD card connected and detected [EVN_SDCARD_CONN_ID]', type: 'storage', category: 'STORAGE', eventId: 'EVN_SDCARD_CONN_ID' },
    
    // Network
    { timestamp: now - 7200, text: 'Device reported online status [EVN_DEV_ONLINE_ID]', type: 'network', category: 'NETWORK', eventId: 'EVN_DEV_ONLINE_ID' },
    { timestamp: now - 7180, text: 'Wi-Fi signal strength reported by the device [EVN_RSSI_ID] (-65 dBm, 54 Mbps)', type: 'network', category: 'NETWORK', eventId: 'EVN_RSSI_ID' },
    
    // Upload
    { timestamp: now - 5400, text: 'FSR threshold received from server and applied [EVN_FSRTH_SERVER_SET_ID]', type: 'upload', category: 'UPLOAD', eventId: 'EVN_FSRTH_SERVER_SET_ID' },
  ];

  if (status === 'Sheet Disconnected') {
    return [
      ...baseEvents,
      { timestamp: now - 3600, text: 'Sensor sheet disconnection detected [EVN_SH_ONE_DIS_ID]', type: 'sensor', category: 'SENSOR', eventId: 'EVN_SH_ONE_DIS_ID' }
    ];
  }
  if (status === 'Low FSR (Not Occupied)') {
    return [
      ...baseEvents,
      { timestamp: now - 1800, text: 'Patient is off the bed [EVN_OFF_BED_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_OFF_BED_ID' }
    ];
  }
  return [
    ...baseEvents,
    { timestamp: now - 3600, text: 'Patient is on the bed [EVN_ON_BED_ID]', type: 'fw_diagnostics', category: 'FW_DIAGNOSTICS', eventId: 'EVN_ON_BED_ID' }
  ];
};

const MOCK_DEVICES: DeviceRecord[] = [
  {
    devicename: 'DOZ-10401',
    organizationId: '136adb76-b9b9-44f4-bd29-a495db672340',
    orgName: 'GC - Corrigan Care and Rehab Center',
    lastSeenLog: Math.floor(Date.now() / 1000),
    lastComputeworkerLog: Math.floor(Date.now() / 1000),
    rawEvents: '',
    events: generateEvents('Healthy'),
    status: 'Healthy',
    issues: [],
    alertCount: 0,
    disconnectCount: 0,
    wifiDisconnectCount: 0,
    lastEventTime: Math.floor(Date.now() / 1000),
    lastUploadTime: Math.floor(Date.now() / 1000),
    deviceType: 'VS',
    facility: 'GC - Corrigan Care',
    wifiAvgRssi: -53,
    fsrAvg: 880,
    vitalsQuality: 'High',
    hrConfidence: 0.95,
    brConfidence: 0.92,
    bedOccupancy: true,
    weak_wifi_count: 0
  },
  {
    devicename: 'DOZ-11668',
    organizationId: 'fd20c886-ebb4-48ee-93f8-8f154c35a78f',
    orgName: 'Golden Acres',
    lastSeenLog: Math.floor(Date.now() / 1000) - 86400,
    lastComputeworkerLog: null,
    rawEvents: '',
    events: generateEvents('Sheet Disconnected'),
    status: 'Sheet Disconnected',
    issues: ['Sheet Disconnected', 'Zero Pipeline Activity'],
    alertCount: 0,
    disconnectCount: 147,
    wifiDisconnectCount: 0,
    lastEventTime: Math.floor(Date.now() / 1000) - 86400,
    lastUploadTime: null,
    deviceType: 'VS',
    facility: 'Golden Acres',
    wifiAvgRssi: -60,
    fsrAvg: 0,
    vitalsQuality: 'Low',
    hrConfidence: 0,
    brConfidence: 0,
    bedOccupancy: false,
    weak_wifi_count: 0
  },
  {
    devicename: 'DOZ-9074',
    organizationId: 'fb909737-8c36-457a-bc00-07abe36e97aa',
    orgName: 'Vibrant Living',
    lastSeenLog: Math.floor(Date.now() / 1000),
    lastComputeworkerLog: Math.floor(Date.now() / 1000) - 7200,
    rawEvents: '',
    events: [
      { timestamp: Math.floor(Date.now() / 1000) - 1800, text: 'Device cannot upload data to server', type: 'critical', label: 'Upload Stuck' }
    ],
    status: 'Critical',
    issues: ['Poor WiFi Signal', 'Upload Queue Stuck'],
    alertCount: 142,
    disconnectCount: 0,
    wifiDisconnectCount: 0,
    lastEventTime: Math.floor(Date.now() / 1000) - 1800,
    lastUploadTime: Math.floor(Date.now() / 1000) - 7200,
    deviceType: 'SE',
    facility: 'Vibrant',
    wifiAvgRssi: -86,
    fsrAvg: 730,
    vitalsQuality: 'Moderate',
    hrConfidence: 0.7,
    brConfidence: 0.65,
    dewsScore: 8,
    bedOccupancy: true,
    uploadStuckCount: 142,
    weak_wifi_count: 15
  }
];

export const getMockDevices = (): DeviceRecord[] => MOCK_DEVICES;
