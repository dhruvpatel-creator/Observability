// Dozee Revenue & Activity Data Analytics Data Model
// Versioned & Configurable Metric Specification

export interface HourlyDeviceRecord {
  device_id: string;
  facility_id: string;
  facility_name: string;
  timestamp: string; // ISO String or 'YYYY-MM-DD HH:00:00'
  date: string; // 'YYYY-MM-DD'
  hour: number; // 0..23
  vital_count: number;
  online_status: boolean | number;
  paired_status: boolean | number;
  upload_count: number;
  occupancy_minutes?: number;
  // firmware_version?: string;
  model?: string;
  rssi?: number;
}

export type BillingCriteriaMode = 'ACTIVE_DAYS' | 'ACTIVE_HOURS' | 'BOTH';

export interface RevenueBillingConfig {
  rulesVersion: string;
  minVitalsForActiveHour: number;            // Default: 1 (vital_count > 0)
  minUploadsForSuccessHour: number;          // Default: 1 (upload_count > 0)
  minActiveHoursForActiveDay: number;        // Default: 1 (Active Hours > 0)
  minActiveDaysForWeeklyActive: number;      // Default: 1 active day / week
  minActiveDaysForMonthlyRevenueDevice: number; // Default: 16 active days / month (CMS RPM 16-day rule)
  minActiveHoursForMonthlyRevenueDevice: number;// Default: 16 total active hours / month
  billingCriteriaMode: BillingCriteriaMode;   // 'ACTIVE_DAYS' | 'ACTIVE_HOURS' | 'BOTH'
}

export const DEFAULT_REVENUE_BILLING_CONFIG: RevenueBillingConfig = {
  rulesVersion: 'v1.0.0-cms-rpm-standard',
  minVitalsForActiveHour: 1,
  minUploadsForSuccessHour: 1,
  minActiveHoursForActiveDay: 1,
  minActiveDaysForWeeklyActive: 1,
  minActiveDaysForMonthlyRevenueDevice: 16,
  minActiveHoursForMonthlyRevenueDevice: 16,
  billingCriteriaMode: 'ACTIVE_DAYS',
};

// Derived Hourly Flags (Evaluated on-the-fly without persistent redundancy)
export interface DerivedHourlyFlags {
  active_hour: boolean;    // vital_count >= minVitalsForActiveHour
  upload_success: boolean; // upload_count >= minUploadsForSuccessHour
  online: boolean;         // online_status is true/1
  paired: boolean;         // paired_status is true/1
}

export interface DerivedHourlyRecord extends HourlyDeviceRecord, DerivedHourlyFlags {}

// Device Level Aggregated Metrics
export interface DeviceDailyMetric {
  device_id: string;
  facility_id: string;
  facility_name: string;
  date: string;
  active_hours: number;
  total_vital_count: number;
  total_upload_count: number;
  total_occupancy_minutes: number;
  is_active_device: boolean; // active_hours >= minActiveHoursForActiveDay
  is_paired: boolean;
  is_online: boolean;
}

export interface DeviceWeeklyMetric {
  device_id: string;
  facility_id: string;
  facility_name: string;
  week_key: string;          // e.g., '2026-W30' or '2026-07-20_to_2026-07-26'
  week_start_date: string;
  week_end_date: string;
  active_days: number;       // Days where is_active_device === true
  total_active_hours: number;
  total_vitals: number;
  weekly_activity_rate: number; // active_days / 7 (0.0 to 1.0)
  is_weekly_active: boolean;    // active_days >= minActiveDaysForWeeklyActive
  is_paired: boolean;
}

export interface DeviceMonthlyMetric {
  device_id: string;
  facility_id: string;
  facility_name: string;
  month_key: string;            // 'YYYY-MM'
  total_days_in_month: number;
  active_days: number;          // Count of daily active days in month
  total_active_hours: number;   // Sum of active hours in month
  total_vitals: number;
  monthly_activity_rate: number;// active_days / total_days_in_month (0.0 to 1.0)
  is_revenue_active_device: boolean; // True if satisfies billing rule thresholds
  is_paired: boolean;
}

// Facility Level Metrics
export interface FacilityMetricsSummary {
  facility_id: string;
  facility_name: string;
  period_type: 'daily' | 'weekly' | 'monthly';
  period_key: string; // 'YYYY-MM-DD' | 'YYYY-Wxx' | 'YYYY-MM'
  
  total_paired_devices: number;
  total_registered_devices: number;
  
  daily_active_devices?: number;
  weekly_active_devices?: number;
  monthly_revenue_active_devices?: number;
  
  daily_activity_rate?: number;       // daily_active_devices / total_paired_devices
  weekly_activity_rate?: number;      // weekly_active_devices / total_paired_devices
  monthly_revenue_activity_rate?: number; // monthly_revenue_active_devices / total_paired_devices
  
  total_monitoring_hours: number;
  total_vital_count: number;
}

// Global Metrics
export interface GlobalMetricsSummary {
  period_type: 'daily' | 'weekly' | 'monthly';
  period_key: string;
  config_version_used: string;
  
  total_facilities: number;
  total_paired_devices: number;
  total_active_devices: number;         // Active on day / week
  revenue_active_devices: number;       // Monthly Revenue Active Devices
  
  overall_activity_rate: number;        // total_active_devices / total_paired_devices
  overall_revenue_activity_rate: number;// revenue_active_devices / total_paired_devices
  
  total_monitoring_hours: number;
  total_vital_count: number;
}

// Full Revenue Engine Calculation Result Object
export interface RevenueAnalyticsEngineResult {
  config: RevenueBillingConfig;
  calculatedAt: string;
  hourlyRecordsProcessed: number;
  
  deviceDailyMetrics: DeviceDailyMetric[];
  deviceWeeklyMetrics: DeviceWeeklyMetric[];
  deviceMonthlyMetrics: DeviceMonthlyMetric[];
  
  facilitySummaries: FacilityMetricsSummary[];
  globalSummary: GlobalMetricsSummary;
}
