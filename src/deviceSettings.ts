/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DeviceTypeThresholds {
  wifiDisconnectCount: number;
  weakWifiCount: number;
  fileStuckLimit: number;
  sampleDropLimit: number;
  offlineThreshold: number;
  fsrBaseline: number;
  fsrThreshold: number;
}

export type DeviceCategory = 'VS' | 'SE' | 'Others';

export const DEFAULT_DEVICE_THRESHOLDS: Record<DeviceCategory, DeviceTypeThresholds> = {
  VS: {
    wifiDisconnectCount: 8,
    weakWifiCount: 80,
    fileStuckLimit: 2,
    sampleDropLimit: 25,
    offlineThreshold: 45, // heartbeat in minutes
    fsrBaseline: 1024,
    fsrThreshold: 874,
  },
  SE: {
    wifiDisconnectCount: 4,
    weakWifiCount: 40,
    fileStuckLimit: 1,
    sampleDropLimit: 15,
    offlineThreshold: 30, // heartbeat in minutes
    fsrBaseline: 1024,
    fsrThreshold: 874,
  },
  Others: {
    wifiDisconnectCount: 5,
    weakWifiCount: 50,
    fileStuckLimit: 1,
    sampleDropLimit: 10,
    offlineThreshold: 30, // heartbeat in minutes
    fsrBaseline: 1024,
    fsrThreshold: 874,
  }
};

export const getDeviceCategory = (devicename?: string, model?: string): DeviceCategory => {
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

export const loadDeviceCategoryThresholds = (): Record<DeviceCategory, DeviceTypeThresholds> => {
  try {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('DOZEE_DEVICE_TYPE_THRESHOLDS') : null;
    if (saved) {
      const parsed = JSON.parse(saved);
      // Ensure all categories are fully initialized
      return {
        VS: { ...DEFAULT_DEVICE_THRESHOLDS.VS, ...parsed.VS },
        SE: { ...DEFAULT_DEVICE_THRESHOLDS.SE, ...parsed.SE },
        Others: { ...DEFAULT_DEVICE_THRESHOLDS.Others, ...parsed.Others }
      };
    }
  } catch (e) {
    console.error('Failed to load device thresholds from localStorage', e);
  }
  return {
    VS: { ...DEFAULT_DEVICE_THRESHOLDS.VS },
    SE: { ...DEFAULT_DEVICE_THRESHOLDS.SE },
    Others: { ...DEFAULT_DEVICE_THRESHOLDS.Others }
  };
};

export const saveDeviceCategoryThresholds = (thresholds: Record<DeviceCategory, DeviceTypeThresholds>) => {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('DOZEE_DEVICE_TYPE_THRESHOLDS', JSON.stringify(thresholds));
      window.dispatchEvent(new Event('DEVICE_THRESHOLDS_UPDATED'));
    }
  } catch (e) {
    console.error('Failed to save device thresholds to localStorage', e);
  }
};
