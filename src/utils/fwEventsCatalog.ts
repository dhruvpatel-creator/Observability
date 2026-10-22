/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface FwCatalogEvent {
  index: number;
  pipeline: 'Sensor' | 'Storage' | 'Network' | 'Upload' | 'FW Diagnostics';
  eventId: string;
  eventType: string;
  eventName: string;
  dataType: string;
  value: string;
  category: string;
  priority: number;
  level: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL';
  logSummary: string;
}

export const FW_EVENTS_CATALOG: Record<string, FwCatalogEvent> = {
  // Sensor Events
  EVN_SCB_IMU_ID: {
    index: 1,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_IMU_ID',
    eventType: 'BED_ANGLE',
    eventName: 'BED_ANGLE',
    dataType: 'INT',
    value: '—',
    category: 'OPS',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Bed angle measured from IMU.'
  },
  EVN_SCB_IMU_FAIL_ID: {
    index: 2,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_IMU_FAIL_ID',
    eventType: 'BED_ANGLE',
    eventName: 'BED_ANGLE',
    dataType: 'CONST',
    value: 'FAIL',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Bed angle measurement failed.'
  },
  EVN_SCB_UUID_ID: {
    index: 3,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_UUID_ID',
    eventType: 'SCB',
    eventName: 'SCB_UUID',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor control board UUID reported.'
  },
  EVN_SCB_UUID_FAIL_ID: {
    index: 4,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_UUID_FAIL_ID',
    eventType: 'SCB',
    eventName: 'SCB_UUID',
    dataType: 'CONST',
    value: 'FAIL',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Failed to read sensor control board UUID.'
  },
  EVN_SCB_NAME_ID: {
    index: 5,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_NAME_ID',
    eventType: 'SCB',
    eventName: 'SCB_NAME',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor control board name reported.'
  },
  EVN_SCB_NAME_FAIL_ID: {
    index: 6,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_NAME_FAIL_ID',
    eventType: 'SCB',
    eventName: 'SCB_UUID',
    dataType: 'CONST',
    value: 'FAIL',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Failed to read sensor control board name.'
  },
  EVN_SCB_FW_VER_ID: {
    index: 7,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_FW_VER_ID',
    eventType: 'SCB',
    eventName: 'SCB_FW_VERSION',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor control board firmware version reported.'
  },
  EVN_SCB_FW_VER_FAIL_ID: {
    index: 8,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_FW_VER_FAIL_ID',
    eventType: 'SCB',
    eventName: 'SCB_FW_VERSION',
    dataType: 'CONST',
    value: 'FAIL',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Failed to read sensor control board firmware version.'
  },
  EVN_SCB_HW_VER_ID: {
    index: 9,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_HW_VER_ID',
    eventType: 'SCB',
    eventName: 'SCB_HW_VERSION',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor control board hardware version reported.'
  },
  EVN_SCB_HW_VER_FAIL_ID: {
    index: 10,
    pipeline: 'Sensor',
    eventId: 'EVN_SCB_HW_VER_FAIL_ID',
    eventType: 'SCB',
    eventName: 'SCB_HW_VERSION',
    dataType: 'CONST',
    value: 'FAIL',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Failed to read sensor control board hardware version.'
  },
  EVN_SH_ONE_CONN_ID: {
    index: 11,
    pipeline: 'Sensor',
    eventId: 'EVN_SH_ONE_CONN_ID',
    eventType: 'SHEET',
    eventName: 'SHEET1',
    dataType: 'CONST',
    value: 'CONNECTED',
    category: 'OPS',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor sheet connection detected.'
  },
  EVN_SH_ONE_DIS_ID: {
    index: 12,
    pipeline: 'Sensor',
    eventId: 'EVN_SH_ONE_DIS_ID',
    eventType: 'SHEET',
    eventName: 'SHEET1',
    dataType: 'CONST',
    value: 'DISCONNECTED',
    category: 'OPS',
    priority: 0,
    level: 'WARN',
    logSummary: 'Sensor sheet disconnection detected.'
  },
  EVN_SH_TWO_CONN_ID: {
    index: 13,
    pipeline: 'Sensor',
    eventId: 'EVN_SH_TWO_CONN_ID',
    eventType: 'SHEET',
    eventName: 'SHEET2',
    dataType: 'CONST',
    value: 'CONNECTED',
    category: 'OPS',
    priority: 0,
    level: 'INFO',
    logSummary: 'Sensor sheet connection detected.'
  },
  EVN_SH_TWO_DIS_ID: {
    index: 14,
    pipeline: 'Sensor',
    eventId: 'EVN_SH_TWO_DIS_ID',
    eventType: 'SHEET',
    eventName: 'SHEET2',
    dataType: 'CONST',
    value: 'DISCONNECTED',
    category: 'OPS',
    priority: 0,
    level: 'WARN',
    logSummary: 'Sensor sheet disconnection detected.'
  },
  EVN_ACQ_UART_DELTA_ID: {
    index: 15,
    pipeline: 'Sensor',
    eventId: 'EVN_ACQ_UART_DELTA_ID',
    eventType: 'DEV',
    eventName: 'ACQ_UART_DELTA',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Acquisition UART delta detected.'
  },
  EVN_ACQ_DATA_DELTA_ID: {
    index: 16,
    pipeline: 'Sensor',
    eventId: 'EVN_ACQ_DATA_DELTA_ID',
    eventType: 'DEV',
    eventName: 'ACQ_DATA_DELTA',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Acquisition data delta detected.'
  },
  EVN_ACQ_FLOW_DELTA_ID: {
    index: 17,
    pipeline: 'Sensor',
    eventId: 'EVN_ACQ_FLOW_DELTA_ID',
    eventType: 'DEV',
    eventName: 'ACQ_FLOW_DELTA',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Acquisition flow delta detected.'
  },

  // Storage Events
  EVN_SDCARD_DIS_ID: {
    index: 18,
    pipeline: 'Storage',
    eventId: 'EVN_SDCARD_DIS_ID',
    eventType: 'SDCARD',
    eventName: 'SDCARD',
    dataType: 'CONST',
    value: 'DISCONNECTED',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'SD card disconnected or not detected.'
  },
  EVN_SDCARD_CONN_ID: {
    index: 19,
    pipeline: 'Storage',
    eventId: 'EVN_SDCARD_CONN_ID',
    eventType: 'SDCARD',
    eventName: 'SDCARD',
    dataType: 'CONST',
    value: 'CONNECTED',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'SD card connected and detected.'
  },
  EVN_SDCARD_SIZE_ID: {
    index: 20,
    pipeline: 'Storage',
    eventId: 'EVN_SDCARD_SIZE_ID',
    eventType: 'SDCARD',
    eventName: 'SDCARD_SIZE',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'SD card storage size reported.'
  },
  EVN_SDCARD_FRMT_ID: {
    index: 21,
    pipeline: 'Storage',
    eventId: 'EVN_SDCARD_FRMT_ID',
    eventType: 'SDCARD',
    eventName: 'SDCARD',
    dataType: 'CONST',
    value: 'FORMATTING',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'SD card formatting started.'
  },
  EVN_SDCARD_FRMT_OK_ID: {
    index: 22,
    pipeline: 'Storage',
    eventId: 'EVN_SDCARD_FRMT_OK_ID',
    eventType: 'SDCARD',
    eventName: 'SDCARD',
    dataType: 'CONST',
    value: 'FORMATTED',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'SD card formatting completed successfully.'
  },
  EVN_REC_DIR_ID: {
    index: 23,
    pipeline: 'Storage',
    eventId: 'EVN_REC_DIR_ID',
    eventType: 'RECORDING',
    eventName: 'RECORDING_ID',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Recording directory reported.'
  },
  EVN_REC_FNUM_ID: {
    index: 24,
    pipeline: 'Storage',
    eventId: 'EVN_REC_FNUM_ID',
    eventType: 'RECORDING',
    eventName: 'RECORDING_FNUM',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Current recording file number reported.'
  },
  EVN_REC_RESUMED_ID: {
    index: 25,
    pipeline: 'Storage',
    eventId: 'EVN_REC_RESUMED_ID',
    eventType: 'RECORDING',
    eventName: 'REC_TASK_STAT',
    dataType: 'CONST',
    value: 'RESUMED',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Recording task resumed.'
  },
  EVN_REC_PAUSED_ID: {
    index: 26,
    pipeline: 'Storage',
    eventId: 'EVN_REC_PAUSED_ID',
    eventType: 'RECORDING',
    eventName: 'REC_TASK_STAT',
    dataType: 'CONST',
    value: 'PAUSED',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Recording task paused.'
  },
  EVN_REC_ERROR_ID: {
    index: 27,
    pipeline: 'Storage',
    eventId: 'EVN_REC_ERROR_ID',
    eventType: 'RECORDING',
    eventName: 'REC_TASK_STAT',
    dataType: 'CONST',
    value: 'ERROR',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Recording task failed with an error.'
  },
  EVN_LOG_LST_ID: {
    index: 28,
    pipeline: 'Storage',
    eventId: 'EVN_LOG_LST_ID',
    eventType: 'DEV',
    eventName: 'LOGS_QUEUE',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Current events queue length reported.'
  },
  EVN_OPS_LST_ID: {
    index: 29,
    pipeline: 'Storage',
    eventId: 'EVN_OPS_LST_ID',
    eventType: 'DEV',
    eventName: 'OPS_QUEUE',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Current operations queue length reported.'
  },

  // Network Events
  EVN_PING_MS_ID: {
    index: 30,
    pipeline: 'Network',
    eventId: 'EVN_PING_MS_ID',
    eventType: 'WIFI',
    eventName: 'EVN_PING',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Network ping latency measured in milliseconds.'
  },
  EVN_PING_FAIL_ID: {
    index: 31,
    pipeline: 'Network',
    eventId: 'EVN_PING_FAIL_ID',
    eventType: 'WIFI',
    eventName: 'EVN_PING_FAIL',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Network ping failed; device could not reach the target.'
  },
  EVN_RSSI_ID: {
    index: 32,
    pipeline: 'Network',
    eventId: 'EVN_RSSI_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_RSSI',
    dataType: 'STR',
    value: '—',
    category: 'OPS',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Wi-Fi signal strength reported by the device.'
  },
  EVN_WIFI_CH_ID: {
    index: 33,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_CH_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_CHANNEL',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Current Wi-Fi channel reported by the device.'
  },
  EVN_WIFI_MODE_ID: {
    index: 34,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_MODE_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_MODE',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Current Wi-Fi mode reported.'
  },
  EVN_WIFI_SEC_ID: {
    index: 35,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_SEC_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_SECURITY',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Current Wi-Fi security mode reported.'
  },
  EVN_WIFI_HEALTH_ID: {
    index: 36,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_HEALTH_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_HEALTH',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Overall Wi-Fi health status reported.'
  },
  EVN_WIFI_STAT_ID: {
    index: 37,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_STAT_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_STATUS',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Wi-Fi connection status reported.'
  },
  EVN_WIFI_IF_STAT_ID: {
    index: 38,
    pipeline: 'Network',
    eventId: 'EVN_WIFI_IF_STAT_ID',
    eventType: 'WIFI',
    eventName: 'WIFI_IF_STATUS',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Wi-Fi interface status reported.'
  },
  EVN_IP_ID: {
    index: 39,
    pipeline: 'Network',
    eventId: 'EVN_IP_ID',
    eventType: 'WIFI',
    eventName: 'IP',
    dataType: 'CONST',
    value: 'IP_ASSIGNED',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'IP address assigned to the device.'
  },
  EVN_DEV_ONLINE_ID: {
    index: 40,
    pipeline: 'Network',
    eventId: 'EVN_DEV_ONLINE_ID',
    eventType: 'WIFI',
    eventName: 'ONLINE_STATUS',
    dataType: 'CONST',
    value: 'ONLINE',
    category: 'OPS',
    priority: 0,
    level: 'INFO',
    logSummary: 'Device reported online status.'
  },
  EVN_ENDPOINT_ID: {
    index: 41,
    pipeline: 'Network',
    eventId: 'EVN_ENDPOINT_ID',
    eventType: 'DEV',
    eventName: 'CLOUD_ENDPOINT',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Configured cloud endpoint reported.'
  },
  EVN_ROUTE_ID: {
    index: 42,
    pipeline: 'Network',
    eventId: 'EVN_ROUTE_ID',
    eventType: 'DEV',
    eventName: 'CLOUD_ROUTE',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Configured cloud route reported.'
  },

  // Upload Events
  EVN_UPL_LST_ID: {
    index: 43,
    pipeline: 'Upload',
    eventId: 'EVN_UPL_LST_ID',
    eventType: 'UPLOAD_QUEUE',
    eventName: 'UPLOAD_QUEUE',
    dataType: 'INT',
    value: '—',
    category: 'OPS',
    priority: 0,
    level: 'INFO',
    logSummary: 'Current upload queue length reported.'
  },
  EVN_UPTS_ERROR_ID: {
    index: 44,
    pipeline: 'Upload',
    eventId: 'EVN_UPTS_ERROR_ID',
    eventType: 'UPLOAD',
    eventName: 'UPLOAD_TASK_STAT',
    dataType: 'CONST',
    value: 'ERROR',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Upload task failed with an error.'
  },
  EVN_BCG_FILE_UPLOADED_ID: {
    index: 45,
    pipeline: 'Upload',
    eventId: 'EVN_BCG_FILE_UPLOADED_ID',
    eventType: 'DEV',
    eventName: 'BCG_FILE_UPLOADED',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Number of BCG files uploaded to server.'
  },
  EVN_BCG_HTTP_ERR_ID: {
    index: 46,
    pipeline: 'Upload',
    eventId: 'EVN_BCG_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'BCG_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while uploading BCG data.'
  },
  EVN_EVENTS_HTTP_ERR_ID: {
    index: 47,
    pipeline: 'Upload',
    eventId: 'EVN_EVENTS_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'EVENTS_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while uploading event logs.'
  },
  EVN_DYN_HTTP_ERR_ID: {
    index: 48,
    pipeline: 'Upload',
    eventId: 'EVN_DYN_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'DYN_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'Dynamic HTTP error.'
  },
  EVN_PING_HTTP_ERR_ID: {
    index: 49,
    pipeline: 'Upload',
    eventId: 'EVN_PING_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'DAQ_PING_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while sending ping request.'
  },
  EVN_FSR_SYNC_HTTP_ERR_ID: {
    index: 50,
    pipeline: 'Upload',
    eventId: 'EVN_FSR_SYNC_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'FSR_SYNC_FAIL_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error during FSR synchronization.'
  },
  EVN_FSR_GET_HTTP_ERR_ID: {
    index: 51,
    pipeline: 'Upload',
    eventId: 'EVN_FSR_GET_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'FSR_GET_HTTP_ERR_ID',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while getting FSR configuration.'
  },
  EVN_CLDT_ON_BLE_ID: {
    index: 52,
    pipeline: 'Upload',
    eventId: 'EVN_CLDT_ON_BLE_ID',
    eventType: 'CLDT',
    eventName: 'CLDT_RECEIVED',
    dataType: 'CONST',
    value: 'BLE',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'CLDT command received through BLE.'
  },
  EVN_CLDT_THROUGH_SERVER_ID: {
    index: 53,
    pipeline: 'Upload',
    eventId: 'EVN_CLDT_THROUGH_SERVER_ID',
    eventType: 'CLDT',
    eventName: 'CLDT_RECEIVED',
    dataType: 'CONST',
    value: 'SERVER',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'CLDT command received through server.'
  },
  EVN_FSRTH_SERVER_SET_ID: {
    index: 54,
    pipeline: 'Upload',
    eventId: 'EVN_FSRTH_SERVER_SET_ID',
    eventType: 'OCCUPANCY',
    eventName: 'FSR_TH_CHANGED_VIA_SERVER',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'FSR threshold received from server and applied.'
  },
  EVN_FSRTH_BLE_SET_ID: {
    index: 55,
    pipeline: 'Upload',
    eventId: 'EVN_FSRTH_BLE_SET_ID',
    eventType: 'OCCUPANCY',
    eventName: 'FSR_TH_CHANGED_VIA_BLE',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'FSR threshold received over BLE and applied.'
  },
  EVN_FSRTH_EBC_SET_ID: {
    index: 56,
    pipeline: 'Upload',
    eventId: 'EVN_FSRTH_EBC_SET_ID',
    eventType: 'OCCUPANCY',
    eventName: 'FSR_TH_CHANGED_VIA_EBC',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'FSR threshold changed through EBC.'
  },
  EVN_FSRTH_SYNC_SERVER_ID: {
    index: 57,
    pipeline: 'Upload',
    eventId: 'EVN_FSRTH_SYNC_SERVER_ID',
    eventType: 'OCCUPANCY',
    eventName: 'FSR_TH_SYNCED_TO_SERVER',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'FSR threshold synchronized to server.'
  },
  EVN_FSRTH_SYNC_SERVER_FAIL_ID: {
    index: 58,
    pipeline: 'Upload',
    eventId: 'EVN_FSRTH_SYNC_SERVER_FAIL_ID',
    eventType: 'OCCUPANCY',
    eventName: 'FSR_TH_SYNC_TO_SERVER_FAILED',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'FSR threshold synchronization to server failed.'
  },
  EVN_NEW_FW_VERSION_ID: {
    index: 59,
    pipeline: 'Upload',
    eventId: 'EVN_NEW_FW_VERSION_ID',
    eventType: 'OTA',
    eventName: 'NEW_FW_VERSION',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'New firmware version availability reported.'
  },
  EVN_OTA_START_ID: {
    index: 60,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_START_ID',
    eventType: 'OTA',
    eventName: 'OTA',
    dataType: 'CONST',
    value: 'STARTED',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'OTA firmware update started.'
  },
  EVN_OTA_CHUNK_ID: {
    index: 61,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_CHUNK_ID',
    eventType: 'OTA',
    eventName: 'OTA_CHUNK',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'OTA chunk progress reported.'
  },
  EVN_OTA_FAIL_ID: {
    index: 62,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_FAIL_ID',
    eventType: 'OTA',
    eventName: 'OTA',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'OTA firmware update failed.'
  },
  EVN_OTA_OK_ID: {
    index: 63,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_OK_ID',
    eventType: 'OTA',
    eventName: 'OTA',
    dataType: 'CONST',
    value: 'SUCCESS',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'OTA firmware update completed successfully.'
  },
  EVN_OTA_OPEN_HTTP_ERR_ID: {
    index: 64,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_OPEN_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'OTA_OPEN_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while opening OTA upload.'
  },
  EVN_OTA_CHUNK_HTTP_ERR_ID: {
    index: 65,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_CHUNK_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'OTA_CHUNK_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while uploading OTA chunk.'
  },
  EVN_OTA_CLOSE_HTTP_ERR_ID: {
    index: 66,
    pipeline: 'Upload',
    eventId: 'EVN_OTA_CLOSE_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'OTA_CLOSE_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while closing OTA upload.'
  },
  EVN_NEW_VER_HTTP_ERR_ID: {
    index: 67,
    pipeline: 'Upload',
    eventId: 'EVN_NEW_VER_HTTP_ERR_ID',
    eventType: 'HTTP_ERR',
    eventName: 'NEW_VERSION_HTTP_ERR',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'HTTP error while checking new firmware version.'
  },
  EVN_NEW_FW_VERSION_REJECT_ID: {
    index: 68,
    pipeline: 'Upload',
    eventId: 'EVN_NEW_FW_VERSION_REJECT_ID',
    eventType: 'OTA',
    eventName: 'NEW_FW_REJECT_VERSION',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'New firmware version rejected.'
  },

  // FW Diagnostics Events
  EVN_SE_GIT_TAG_ID: {
    index: 69,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_SE_GIT_TAG_ID',
    eventType: 'DEV',
    eventName: 'GIT_TAG',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device firmware version reported.'
  },
  EVN_SE_GIT_SHA_ID: {
    index: 70,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_SE_GIT_SHA_ID',
    eventType: 'DEV',
    eventName: 'GIT_SHA',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device software git commit SHA reported.'
  },
  EVN_SE_GIT_BRANCH_ID: {
    index: 71,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_SE_GIT_BRANCH_ID',
    eventType: 'DEV',
    eventName: 'GIT_BRANCH',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device software git branch reported.'
  },
  EVN_SE_GIT_DESCRIBE_ID: {
    index: 72,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_SE_GIT_DESCRIBE_ID',
    eventType: 'DEV',
    eventName: 'GIT_DESCRIBE',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device software git describe value reported.'
  },
  EVN_RESTART_ID: {
    index: 73,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RESTART_ID',
    eventType: 'RESTART',
    eventName: 'RESTART',
    dataType: 'CONST',
    value: 'POWER_ON',
    category: 'LOG',
    priority: 0,
    level: 'INFO',
    logSummary: 'Device restarted after power on.'
  },
  EVN_RESTART_HW_REASON_ID: {
    index: 74,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RESTART_HW_REASON_ID',
    eventType: 'RESTART',
    eventName: 'RESTART_HW_REASON',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Hardware restart reason reported.'
  },
  EVN_RESTART_SYS_REQ_REASON_ID: {
    index: 75,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RESTART_SYS_REQ_REASON_ID',
    eventType: 'RESTART',
    eventName: 'RESTART_SYS_REQ_REASON',
    dataType: 'CONST',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'System-requested reason for restart reported.'
  },
  EVN_RESTART_COUNT_ID: {
    index: 76,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RESTART_COUNT_ID',
    eventType: 'RESTART',
    eventName: 'RESTART_COUNT',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device restart count reported.'
  },
  EVN_SYS_UPTIME_ID: {
    index: 77,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_SYS_UPTIME_ID',
    eventType: 'DEV',
    eventName: 'DEV_UPTIME',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Device uptime reported.'
  },
  EVN_RTC_OK_ID: {
    index: 78,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RTC_OK_ID',
    eventType: 'RTC',
    eventName: 'RTC',
    dataType: 'CONST',
    value: 'OK',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'RTC is working correctly.'
  },
  EVN_RTC_TIME_ID: {
    index: 79,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RTC_TIME_ID',
    eventType: 'RTC',
    eventName: 'RTC',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Current RTC timestamp reported.'
  },
  EVN_RTC_ERR_ID: {
    index: 80,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_RTC_ERR_ID',
    eventType: 'RTC',
    eventName: 'RTC',
    dataType: 'CONST',
    value: 'ERROR',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'RTC error detected; system time may be unreliable.'
  },
  EVN_HW_VER_ID: {
    index: 81,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_HW_VER_ID',
    eventType: 'DEV',
    eventName: 'HW_VERSION',
    dataType: 'INT',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Hardware version reported.'
  },
  EVN_HEAP_DUMP_ID: {
    index: 82,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_HEAP_DUMP_ID',
    eventType: 'MEMORY',
    eventName: 'HEAP_DUMP',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Heap diagnostic dump captured.'
  },
  EVN_HEAP_ANOM_ID: {
    index: 83,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_HEAP_ANOM_ID',
    eventType: 'MEMORY',
    eventName: 'HEAP_ANOM',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Heap anomaly detected.'
  },
  EVN_THREAD_DUMP_ID: {
    index: 84,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_THREAD_DUMP_ID',
    eventType: 'THREAD',
    eventName: 'THREAD_DUMP',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Thread diagnostic dump captured.'
  },
  EVN_THREAD_ANOM_ID: {
    index: 85,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_THREAD_ANOM_ID',
    eventType: 'THREAD',
    eventName: 'THREAD_ANOM',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Thread anomaly detected.'
  },
  EVN_WDT_DUMP_ID: {
    index: 86,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_WDT_DUMP_ID',
    eventType: 'WATCHDOG',
    eventName: 'WDT_DUMP',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'Watchdog diagnostic dump captured.'
  },
  EVN_WDT_ANOM_ID: {
    index: 87,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_WDT_ANOM_ID',
    eventType: 'WATCHDOG',
    eventName: 'WDT_ANOM',
    dataType: 'STR',
    value: '—',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Watchdog anomaly detected.'
  },
  EVN_MODE_SD_DEGRADED_ID: {
    index: 88,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_MODE_SD_DEGRADED_ID',
    eventType: 'DEV',
    eventName: 'DEGRADED_MODE',
    dataType: 'CONST',
    value: 'SD_DEGRADED_MODE',
    category: 'LOG',
    priority: 0,
    level: 'CRITICAL',
    logSummary: 'Device entered SD degraded mode.'
  },
  EVN_MODE_RTC_DEGRADED_ID: {
    index: 89,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_MODE_RTC_DEGRADED_ID',
    eventType: 'DEV',
    eventName: 'DEGRADED_MODE',
    dataType: 'CONST',
    value: 'RTC_DEGRADED_MODE',
    category: 'LOG',
    priority: 0,
    level: 'WARN',
    logSummary: 'Device entered RTC degraded mode.'
  },
  EVN_ON_BED_ID: {
    index: 90,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_ON_BED_ID',
    eventType: 'OCCUPANCY',
    eventName: 'BED_OCCUPANCY',
    dataType: 'CONST',
    value: 'ON_BED',
    category: 'OPS',
    priority: 5,
    level: 'INFO',
    logSummary: 'Patient is on the bed.'
  },
  EVN_OFF_BED_ID: {
    index: 91,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_OFF_BED_ID',
    eventType: 'OCCUPANCY',
    eventName: 'BED_OCCUPANCY',
    dataType: 'CONST',
    value: 'OFF_BED',
    category: 'OPS',
    priority: 5,
    level: 'INFO',
    logSummary: 'Patient is off the bed.'
  },
  EVN_EBC_STARTED_ID: {
    index: 92,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_EBC_STARTED_ID',
    eventType: 'OCCUPANCY',
    eventName: 'EBC',
    dataType: 'CONST',
    value: 'STARTED',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'EBC process started.'
  },
  EVN_EBC_FAILED_ID: {
    index: 93,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_EBC_FAILED_ID',
    eventType: 'OCCUPANCY',
    eventName: 'EBC',
    dataType: 'CONST',
    value: 'FAILED',
    category: 'LOG',
    priority: 0,
    level: 'ERROR',
    logSummary: 'EBC process failed.'
  },
  EVN_EBC_COMPLETED_ID: {
    index: 94,
    pipeline: 'FW Diagnostics',
    eventId: 'EVN_EBC_COMPLETED_ID',
    eventType: 'OCCUPANCY',
    eventName: 'EBC',
    dataType: 'CONST',
    value: 'COMPLETED',
    category: 'LOG',
    priority: 0,
    level: 'DEBUG',
    logSummary: 'EBC process completed successfully.'
  }
};

export const getFwEventByEventId = (eventId: string): FwCatalogEvent | undefined => {
  return FW_EVENTS_CATALOG[eventId] || FW_EVENTS_CATALOG[eventId.toUpperCase()];
};

export const getFwEventByMetadata = (eventName?: string, eventType?: string): FwCatalogEvent | undefined => {
  if (!eventName && !eventType) return undefined;

  const normName = eventName?.trim().toUpperCase();
  const normType = eventType?.trim().toUpperCase();

  // 1. Try exact match on eventName + eventType in official catalog
  if (normName && normType) {
    const match = Object.values(FW_EVENTS_CATALOG).find(
      e => e.eventName.toUpperCase() === normName && e.eventType.toUpperCase() === normType
    );
    if (match) return match;
  }

  // 2. Try exact match on eventName only in official catalog
  if (normName) {
    const match = Object.values(FW_EVENTS_CATALOG).find(
      e => e.eventName.toUpperCase() === normName
    );
    if (match) return match;
  }

  // 3. Try fuzzy/substring match on eventName in official catalog to resolve fallback mapping
  if (normName) {
    const fallbackMatch = Object.values(FW_EVENTS_CATALOG).find(e => {
      const catName = e.eventName.toUpperCase();
      return normName.includes(catName) || catName.includes(normName);
    });
    if (fallbackMatch) return fallbackMatch;
  }

  return undefined;
};

export const resolvePipeline = (eventName?: string, eventType?: string, lookupEvent?: FwCatalogEvent, category?: string): 'Sensor' | 'Storage' | 'Network' | 'Upload' | 'FW Diagnostics' => {
  if (lookupEvent?.pipeline) return lookupEvent.pipeline;

  const name = eventName?.trim().toUpperCase() || '';
  const type = eventType?.trim().toUpperCase() || '';
  const upperCat = category?.trim().toUpperCase() || '';

  // 1. Sensor
  if (
    ['SHEET1', 'SHEET2', 'SAMPLE_DROPS', 'SHT_VERSION', 'DEVICE_BLE_STATUS', 'IMU', 'BED_ANGLE', 'SHEET', 'DEV_ACQ_UART_DELTA', 'DEV_ACQ_DATA_DELTA', 'DEV_ACQ_FLOW_DELTA', 'SCB', 'SCB_UUID', 'SCB_NAME', 'SCB_FW_VERSION', 'SCB_HW_VERSION', 'ACQ_UART_DELTA', 'ACQ_DATA_DELTA', 'ACQ_FLOW_DELTA'].includes(name) ||
    ['SHEET1', 'SHEET2', 'SAMPLE_DROPS', 'SHT_VERSION', 'DEVICE_BLE_STATUS', 'IMU', 'BED_ANGLE', 'SHEET', 'DEV_ACQ_UART_DELTA', 'DEV_ACQ_DATA_DELTA', 'DEV_ACQ_FLOW_DELTA', 'SCB', 'SCB_UUID', 'SCB_NAME', 'SCB_FW_VERSION', 'SCB_HW_VERSION', 'ACQ_UART_DELTA', 'ACQ_DATA_DELTA', 'ACQ_FLOW_DELTA'].includes(type)
  ) {
    return 'Sensor';
  }

  // 2. Storage
  if (
    ['RECORDING', 'RECORDING_TASK_STATE', 'RECORDING_FNUM', 'RECORDING_ID', 'REC_TASK_STAT', 'SDCARD_STATE', 'SDCARD', 'STORAGE', 'FILEFOLDERCOUNT', 'LOGS_QUEUE', 'OPS_QUEUE', 'SDCARD_SIZE', 'RECORDING_DIRECTORY', 'REC_DIR', 'REC_FNUM'].includes(name) ||
    ['RECORDING', 'RECORDING_TASK_STATE', 'RECORDING_FNUM', 'RECORDING_ID', 'REC_TASK_STAT', 'SDCARD_STATE', 'SDCARD', 'STORAGE', 'FILEFOLDERCOUNT', 'LOGS_QUEUE', 'OPS_QUEUE', 'SDCARD_SIZE', 'RECORDING_DIRECTORY', 'REC_DIR', 'REC_FNUM'].includes(type)
  ) {
    return 'Storage';
  }

  // 3. Network
  if (
    ['WIFI_RSSI', 'WIFI_STAT', 'WIFI_STATUS', 'WIFI_HEALTH', 'WIFI_CHANNEL', 'WIFI_MODE', 'WIFI_SECURITY', 'WIFI_IF_STATUS', 'ESP_RETRY_CNT', 'ONLINE_STATUS', 'WIFI', 'IP', 'PING', 'EVN_PING', 'EVN_PING_FAIL', 'CLOUD_ENDPOINT', 'CLOUD_ROUTE'].includes(name) ||
    ['WIFI_RSSI', 'WIFI_STAT', 'WIFI_STATUS', 'WIFI_HEALTH', 'WIFI_CHANNEL', 'WIFI_MODE', 'WIFI_SECURITY', 'WIFI_IF_STATUS', 'ESP_RETRY_CNT', 'ONLINE_STATUS', 'WIFI', 'IP', 'PING', 'EVN_PING', 'EVN_PING_FAIL', 'CLOUD_ENDPOINT', 'CLOUD_ROUTE'].includes(type)
  ) {
    return 'Network';
  }

  // 4. Upload
  if (
    ['UPLOAD_QUEUE', 'UPLOAD_TASK_STATE', 'UPLOAD_TASK_STAT', 'UPLOAD_HOST', 'OTA', 'OTA_CHUNK', 'FSR_TH_CHANGED_VIA_SERVER', 'FSR_TH_CHANGED_VIA_BLE', 'FSR_TH_CHANGED_VIA_EBC', 'FSR_TH_SYNCED_TO_SERVER', 'FSR_TH_SYNC_TO_SERVER_FAILED', 'HTTP_ERR', 'BCG_HTTP_ERR', 'EVENTS_HTTP_ERR', 'DYN_HTTP_ERR', 'DAQ_PING_HTTP_ERR', 'FSR_SYNC_FAIL_HTTP_ERR', 'FSR_GET_HTTP_ERR_ID', 'CLDT', 'CLDT_RECEIVED', 'OTA_OPEN_HTTP_ERR', 'OTA_CHUNK_HTTP_ERR', 'OTA_CLOSE_HTTP_ERR', 'NEW_VERSION_HTTP_ERR', 'NEW_FW_REJECT_VERSION', 'BCG_FILE_UPLOADED', 'NEW_FW_VERSION'].includes(name) ||
    ['UPLOAD_QUEUE', 'UPLOAD_TASK_STATE', 'UPLOAD_TASK_STAT', 'UPLOAD_HOST', 'OTA', 'OTA_CHUNK', 'FSR_TH_CHANGED_VIA_SERVER', 'FSR_TH_CHANGED_VIA_BLE', 'FSR_TH_CHANGED_VIA_EBC', 'FSR_TH_SYNCED_TO_SERVER', 'FSR_TH_SYNC_TO_SERVER_FAILED', 'HTTP_ERR', 'BCG_HTTP_ERR', 'EVENTS_HTTP_ERR', 'DYN_HTTP_ERR', 'DAQ_PING_HTTP_ERR', 'FSR_SYNC_FAIL_HTTP_ERR', 'FSR_GET_HTTP_ERR_ID', 'CLDT', 'CLDT_RECEIVED', 'OTA_OPEN_HTTP_ERR', 'OTA_CHUNK_HTTP_ERR', 'OTA_CLOSE_HTTP_ERR', 'NEW_VERSION_HTTP_ERR', 'NEW_FW_REJECT_VERSION', 'BCG_FILE_UPLOADED', 'NEW_FW_VERSION'].includes(type)
  ) {
    return 'Upload';
  }

  // 5. FW Diagnostics
  if (
    ['POWER', 'RTC', 'ESP_VERSION', 'GIT_TAG', 'RESTART', 'RESTART_COUNT', 'DEV_UPTIME', 'DEV_NAME', 'GIT_SHA', 'GIT_BRANCH', 'GIT_DESCRIBE', 'HW_VERSION', 'HEAP_DUMP', 'HEAP_ANOM', 'THREAD_DUMP', 'THREAD_ANOM', 'WDT_DUMP', 'WDT_ANOM', 'DEGRADED_MODE', 'EBC', 'RESTART_HW_REASON', 'RESTART_SYS_REQ_REASON', 'DEV_UPTIME', 'MEMORY', 'THREAD', 'WATCHDOG', 'OCCUPANCY', 'BED_OCCUPANCY'].includes(name) ||
    ['POWER', 'RTC', 'ESP_VERSION', 'GIT_TAG', 'RESTART', 'RESTART_COUNT', 'DEV_UPTIME', 'DEV_NAME', 'GIT_SHA', 'GIT_BRANCH', 'GIT_DESCRIBE', 'HW_VERSION', 'HEAP_DUMP', 'HEAP_ANOM', 'THREAD_DUMP', 'THREAD_ANOM', 'WDT_DUMP', 'WDT_ANOM', 'DEGRADED_MODE', 'EBC', 'RESTART_HW_REASON', 'RESTART_SYS_REQ_REASON', 'DEV_UPTIME', 'MEMORY', 'THREAD', 'WATCHDOG', 'OCCUPANCY', 'BED_OCCUPANCY'].includes(type)
  ) {
    return 'FW Diagnostics';
  }

  // Check strong category direct mapping
  if (upperCat === 'SENSOR') return 'Sensor';
  if (upperCat === 'STORAGE') return 'Storage';
  if (upperCat === 'NETWORK') return 'Network';
  if (upperCat === 'UPLOAD') return 'Upload';
  if (upperCat === 'FW_DIAGNOSTICS') return 'FW Diagnostics';

  // Heuristics for substring safety
  const combined = (name + '_' + type + '_' + (category || '')).toLowerCase();
  if (combined.includes('fsr') || combined.includes('imu') || combined.includes('sheet') || combined.includes('angle') || combined.includes('acq')) {
    return 'Sensor';
  }
  if (combined.includes('sdcard') || combined.includes('rec') || combined.includes('storage') || combined.includes('queue') && (combined.includes('log') || combined.includes('ops'))) {
    return 'Storage';
  }
  if (combined.includes('wifi') || combined.includes('rssi') || combined.includes('ping') || combined.includes('ip') || combined.includes('online')) {
    return 'Network';
  }
  if (combined.includes('upl') || combined.includes('upload') || combined.includes('ota') || combined.includes('http') || combined.includes('cldt')) {
    return 'Upload';
  }

  return 'FW Diagnostics';
};
