import {
  HourlyDeviceRecord,
  RevenueBillingConfig,
  DEFAULT_REVENUE_BILLING_CONFIG,
  DerivedHourlyFlags,
  DerivedHourlyRecord,
  DeviceDailyMetric,
  DeviceWeeklyMetric,
  DeviceMonthlyMetric,
  FacilityMetricsSummary,
  GlobalMetricsSummary,
  RevenueAnalyticsEngineResult
} from '../types/revenueAnalytics';

/**
 * Pure Functional Revenue & Activity Analytics Engine for Dozee Platform.
 * Designed to compute derived metrics dynamically from raw hourly telemetry without modifying historical DB records.
 */

// Helper: Calculate number of days in a given 'YYYY-MM' month
export function getDaysInMonth(yearMonthStr: string): number {
  const [yearStr, monthStr] = yearMonthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  if (isNaN(year) || isNaN(month)) return 30;
  return new Date(year, month, 0).getDate();
}

// Helper: Get ISO Week Key ('YYYY-Wxx') for a given YYYY-MM-DD date
export function getISOWeekKey(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return `${dateStr.substring(0, 4)}-W01`;
  
  // ISO week calculation
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${weekNo < 10 ? '0' : ''}${weekNo}`;
}

/**
 * Step 1: Derive Hourly Flags on-the-fly based on current Billing Configuration
 */
export function deriveHourlyFlags(
  record: HourlyDeviceRecord,
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): DerivedHourlyFlags {
  return {
    active_hour: record.vital_count >= config.minVitalsForActiveHour,
    upload_success: record.upload_count >= config.minUploadsForSuccessHour,
    online: Boolean(record.online_status),
    paired: Boolean(record.paired_status)
  };
}

export function attachDerivedHourlyRecord(
  record: HourlyDeviceRecord,
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): DerivedHourlyRecord {
  const flags = deriveHourlyFlags(record, config);
  return {
    ...record,
    ...flags
  };
}

/**
 * Step 2: Calculate Device-Level Daily Metrics
 */
export function calculateDeviceDailyMetrics(
  hourlyRecords: HourlyDeviceRecord[],
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): DeviceDailyMetric[] {
  const dailyMap = new Map<string, {
    device_id: string;
    facility_id: string;
    facility_name: string;
    date: string;
    active_hours: number;
    total_vital_count: number;
    total_upload_count: number;
    total_occupancy_minutes: number;
    paired_count: number;
    online_count: number;
    total_records: number;
  }>();

  for (const record of hourlyRecords) {
    const flags = deriveHourlyFlags(record, config);
    const key = `${record.device_id}_${record.date}`;

    if (!dailyMap.has(key)) {
      dailyMap.set(key, {
        device_id: record.device_id,
        facility_id: record.facility_id || 'UNKNOWN_FACILITY',
        facility_name: record.facility_name || 'Unassigned Facility',
        date: record.date,
        active_hours: 0,
        total_vital_count: 0,
        total_upload_count: 0,
        total_occupancy_minutes: 0,
        paired_count: 0,
        online_count: 0,
        total_records: 0
      });
    }

    const entry = dailyMap.get(key)!;
    if (flags.active_hour) entry.active_hours += 1;
    entry.total_vital_count += record.vital_count || 0;
    entry.total_upload_count += record.upload_count || 0;
    entry.total_occupancy_minutes += record.occupancy_minutes || 0;
    if (flags.paired) entry.paired_count += 1;
    if (flags.online) entry.online_count += 1;
    entry.total_records += 1;
  }

  const results: DeviceDailyMetric[] = [];
  for (const entry of dailyMap.values()) {
    results.push({
      device_id: entry.device_id,
      facility_id: entry.facility_id,
      facility_name: entry.facility_name,
      date: entry.date,
      active_hours: entry.active_hours,
      total_vital_count: entry.total_vital_count,
      total_upload_count: entry.total_upload_count,
      total_occupancy_minutes: entry.total_occupancy_minutes,
      is_active_device: entry.active_hours >= config.minActiveHoursForActiveDay,
      is_paired: entry.paired_count > 0,
      is_online: entry.online_count > 0
    });
  }

  return results.sort((a, b) => a.date.localeCompare(b.date) || a.device_id.localeCompare(b.device_id));
}

/**
 * Step 3: Calculate Device-Level Weekly Metrics
 */
export function calculateDeviceWeeklyMetrics(
  dailyMetrics: DeviceDailyMetric[],
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): DeviceWeeklyMetric[] {
  const weeklyMap = new Map<string, {
    device_id: string;
    facility_id: string;
    facility_name: string;
    week_key: string;
    dates: string[];
    active_days: number;
    total_active_hours: number;
    total_vitals: number;
    is_paired: boolean;
  }>();

  for (const daily of dailyMetrics) {
    const weekKey = getISOWeekKey(daily.date);
    const mapKey = `${daily.device_id}_${weekKey}`;

    if (!weeklyMap.has(mapKey)) {
      weeklyMap.set(mapKey, {
        device_id: daily.device_id,
        facility_id: daily.facility_id,
        facility_name: daily.facility_name,
        week_key: weekKey,
        dates: [],
        active_days: 0,
        total_active_hours: 0,
        total_vitals: 0,
        is_paired: daily.is_paired
      });
    }

    const entry = weeklyMap.get(mapKey)!;
    entry.dates.push(daily.date);
    if (daily.is_active_device) entry.active_days += 1;
    entry.total_active_hours += daily.active_hours;
    entry.total_vitals += daily.total_vital_count;
    if (daily.is_paired) entry.is_paired = true;
  }

  const results: DeviceWeeklyMetric[] = [];
  for (const entry of weeklyMap.values()) {
    entry.dates.sort();
    const startDate = entry.dates[0] || '';
    const endDate = entry.dates[entry.dates.length - 1] || '';
    const rate = Math.min(1.0, Math.round((entry.active_days / 7) * 1000) / 1000);

    results.push({
      device_id: entry.device_id,
      facility_id: entry.facility_id,
      facility_name: entry.facility_name,
      week_key: entry.week_key,
      week_start_date: startDate,
      week_end_date: endDate,
      active_days: entry.active_days,
      total_active_hours: entry.total_active_hours,
      total_vitals: entry.total_vitals,
      weekly_activity_rate: rate,
      is_weekly_active: entry.active_days >= config.minActiveDaysForWeeklyActive,
      is_paired: entry.is_paired
    });
  }

  return results.sort((a, b) => a.week_key.localeCompare(b.week_key) || a.device_id.localeCompare(b.device_id));
}

/**
 * Step 4: Calculate Device-Level Monthly Metrics (including Revenue Active Device status)
 */
export function calculateDeviceMonthlyMetrics(
  dailyMetrics: DeviceDailyMetric[],
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): DeviceMonthlyMetric[] {
  const monthlyMap = new Map<string, {
    device_id: string;
    facility_id: string;
    facility_name: string;
    month_key: string;
    active_days: number;
    total_active_hours: number;
    total_vitals: number;
    is_paired: boolean;
  }>();

  for (const daily of dailyMetrics) {
    const monthKey = daily.date.substring(0, 7); // 'YYYY-MM'
    const mapKey = `${daily.device_id}_${monthKey}`;

    if (!monthlyMap.has(mapKey)) {
      monthlyMap.set(mapKey, {
        device_id: daily.device_id,
        facility_id: daily.facility_id,
        facility_name: daily.facility_name,
        month_key: monthKey,
        active_days: 0,
        total_active_hours: 0,
        total_vitals: 0,
        is_paired: daily.is_paired
      });
    }

    const entry = monthlyMap.get(mapKey)!;
    if (daily.is_active_device) entry.active_days += 1;
    entry.total_active_hours += daily.active_hours;
    entry.total_vitals += daily.total_vital_count;
    if (daily.is_paired) entry.is_paired = true;
  }

  const results: DeviceMonthlyMetric[] = [];
  for (const entry of monthlyMap.values()) {
    const totalDaysInMonth = getDaysInMonth(entry.month_key);
    const rate = Math.min(1.0, Math.round((entry.active_days / totalDaysInMonth) * 1000) / 1000);

    // Evaluate configurable Revenue Active Device billing status
    let isRevenueActive = false;
    if (config.billingCriteriaMode === 'ACTIVE_DAYS') {
      isRevenueActive = entry.active_days >= config.minActiveDaysForMonthlyRevenueDevice;
    } else if (config.billingCriteriaMode === 'ACTIVE_HOURS') {
      isRevenueActive = entry.total_active_hours >= config.minActiveHoursForMonthlyRevenueDevice;
    } else if (config.billingCriteriaMode === 'BOTH') {
      isRevenueActive =
        entry.active_days >= config.minActiveDaysForMonthlyRevenueDevice &&
        entry.total_active_hours >= config.minActiveHoursForMonthlyRevenueDevice;
    }

    results.push({
      device_id: entry.device_id,
      facility_id: entry.facility_id,
      facility_name: entry.facility_name,
      month_key: entry.month_key,
      total_days_in_month: totalDaysInMonth,
      active_days: entry.active_days,
      total_active_hours: entry.total_active_hours,
      total_vitals: entry.total_vitals,
      monthly_activity_rate: rate,
      is_revenue_active_device: isRevenueActive,
      is_paired: entry.is_paired
    });
  }

  return results.sort((a, b) => a.month_key.localeCompare(b.month_key) || a.device_id.localeCompare(b.device_id));
}

/**
 * Step 5: Calculate Facility-Level Summary Metrics
 */
export function calculateFacilitySummaries(
  dailyMetrics: DeviceDailyMetric[],
  weeklyMetrics: DeviceWeeklyMetric[],
  monthlyMetrics: DeviceMonthlyMetric[],
  periodType: 'daily' | 'weekly' | 'monthly' = 'monthly'
): FacilityMetricsSummary[] {
  const facilityMap = new Map<string, {
    facility_id: string;
    facility_name: string;
    period_key: string;
    paired_devices: Set<string>;
    all_registered_devices: Set<string>;
    active_devices: Set<string>;
    revenue_active_devices: Set<string>;
    total_monitoring_hours: number;
    total_vital_count: number;
    total_active_days_sum: number;
  }>();

  if (periodType === 'daily') {
    for (const d of dailyMetrics) {
      const mapKey = `${d.facility_id}_${d.date}`;
      if (!facilityMap.has(mapKey)) {
        facilityMap.set(mapKey, {
          facility_id: d.facility_id,
          facility_name: d.facility_name,
          period_key: d.date,
          paired_devices: new Set(),
          all_registered_devices: new Set(),
          active_devices: new Set(),
          revenue_active_devices: new Set(),
          total_monitoring_hours: 0,
          total_vital_count: 0,
          total_active_days_sum: 0
        });
      }
      const entry = facilityMap.get(mapKey)!;
      entry.all_registered_devices.add(d.device_id);
      if (d.is_paired) entry.paired_devices.add(d.device_id);
      if (d.is_active_device) entry.active_devices.add(d.device_id);
      entry.total_monitoring_hours += d.active_hours;
      entry.total_vital_count += d.total_vital_count;
    }
  } else if (periodType === 'weekly') {
    for (const w of weeklyMetrics) {
      const mapKey = `${w.facility_id}_${w.week_key}`;
      if (!facilityMap.has(mapKey)) {
        facilityMap.set(mapKey, {
          facility_id: w.facility_id,
          facility_name: w.facility_name,
          period_key: w.week_key,
          paired_devices: new Set(),
          all_registered_devices: new Set(),
          active_devices: new Set(),
          revenue_active_devices: new Set(),
          total_monitoring_hours: 0,
          total_vital_count: 0,
          total_active_days_sum: 0
        });
      }
      const entry = facilityMap.get(mapKey)!;
      entry.all_registered_devices.add(w.device_id);
      if (w.is_paired) entry.paired_devices.add(w.device_id);
      if (w.is_weekly_active) entry.active_devices.add(w.device_id);
      entry.total_monitoring_hours += w.total_active_hours;
      entry.total_vital_count += w.total_vitals;
      entry.total_active_days_sum += w.active_days;
    }
  } else {
    // Monthly
    for (const m of monthlyMetrics) {
      const mapKey = `${m.facility_id}_${m.month_key}`;
      if (!facilityMap.has(mapKey)) {
        facilityMap.set(mapKey, {
          facility_id: m.facility_id,
          facility_name: m.facility_name,
          period_key: m.month_key,
          paired_devices: new Set(),
          all_registered_devices: new Set(),
          active_devices: new Set(),
          revenue_active_devices: new Set(),
          total_monitoring_hours: 0,
          total_vital_count: 0,
          total_active_days_sum: 0
        });
      }
      const entry = facilityMap.get(mapKey)!;
      entry.all_registered_devices.add(m.device_id);
      if (m.is_paired) entry.paired_devices.add(m.device_id);
      if (m.active_days > 0) entry.active_devices.add(m.device_id);
      if (m.is_revenue_active_device) entry.revenue_active_devices.add(m.device_id);
      entry.total_monitoring_hours += m.total_active_hours;
      entry.total_vital_count += m.total_vitals;
      entry.total_active_days_sum += m.active_days;
    }
  }

  const summaries: FacilityMetricsSummary[] = [];
  for (const entry of facilityMap.values()) {
    const totalPaired = entry.paired_devices.size || entry.all_registered_devices.size;
    
    if (periodType === 'daily') {
      const activeDevs = entry.active_devices.size;
      const rate = totalPaired > 0 ? Math.round((activeDevs / totalPaired) * 1000) / 1000 : 0;
      summaries.push({
        facility_id: entry.facility_id,
        facility_name: entry.facility_name,
        period_type: 'daily',
        period_key: entry.period_key,
        total_paired_devices: totalPaired,
        total_registered_devices: entry.all_registered_devices.size,
        daily_active_devices: activeDevs,
        daily_activity_rate: rate,
        total_monitoring_hours: entry.total_monitoring_hours,
        total_vital_count: entry.total_vital_count
      });
    } else if (periodType === 'weekly') {
      const activeDevs = entry.active_devices.size;
      const rate = totalPaired > 0 ? Math.round((activeDevs / totalPaired) * 1000) / 1000 : 0;
      summaries.push({
        facility_id: entry.facility_id,
        facility_name: entry.facility_name,
        period_type: 'weekly',
        period_key: entry.period_key,
        total_paired_devices: totalPaired,
        total_registered_devices: entry.all_registered_devices.size,
        weekly_active_devices: activeDevs,
        weekly_activity_rate: rate,
        total_monitoring_hours: entry.total_monitoring_hours,
        total_vital_count: entry.total_vital_count
      });
    } else {
      const revenueDevs = entry.revenue_active_devices.size;
      const rate = totalPaired > 0 ? Math.round((revenueDevs / totalPaired) * 1000) / 1000 : 0;
      summaries.push({
        facility_id: entry.facility_id,
        facility_name: entry.facility_name,
        period_type: 'monthly',
        period_key: entry.period_key,
        total_paired_devices: totalPaired,
        total_registered_devices: entry.all_registered_devices.size,
        monthly_revenue_active_devices: revenueDevs,
        monthly_revenue_activity_rate: rate,
        total_monitoring_hours: entry.total_monitoring_hours,
        total_vital_count: entry.total_vital_count
      });
    }
  }

  return summaries.sort((a, b) => a.facility_name.localeCompare(b.facility_name));
}

/**
 * Step 6: Calculate Global Level Metrics across all Facilities
 */
export function calculateGlobalMetrics(
  facilitySummaries: FacilityMetricsSummary[],
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): GlobalMetricsSummary {
  let totalFacilities = facilitySummaries.length;
  let totalPairedDevices = 0;
  let totalActiveDevices = 0;
  let revenueActiveDevices = 0;
  let totalMonitoringHours = 0;
  let totalVitalCount = 0;
  let periodKey = facilitySummaries[0]?.period_key || 'ALL';
  let periodType = facilitySummaries[0]?.period_type || 'monthly';

  for (const f of facilitySummaries) {
    totalPairedDevices += f.total_paired_devices;
    totalActiveDevices += (f.daily_active_devices || f.weekly_active_devices || 0);
    revenueActiveDevices += (f.monthly_revenue_active_devices || 0);
    totalMonitoringHours += f.total_monitoring_hours;
    totalVitalCount += f.total_vital_count;
  }

  const overallActivityRate = totalPairedDevices > 0
    ? Math.round((totalActiveDevices / totalPairedDevices) * 1000) / 1000
    : 0;

  const overallRevenueActivityRate = totalPairedDevices > 0
    ? Math.round((revenueActiveDevices / totalPairedDevices) * 1000) / 1000
    : 0;

  return {
    period_type: periodType,
    period_key: periodKey,
    config_version_used: config.rulesVersion,
    total_facilities: totalFacilities,
    total_paired_devices: totalPairedDevices,
    total_active_devices: totalActiveDevices,
    revenue_active_devices: revenueActiveDevices,
    overall_activity_rate: overallActivityRate,
    overall_revenue_activity_rate: overallRevenueActivityRate,
    total_monitoring_hours: totalMonitoringHours,
    total_vital_count: totalVitalCount
  };
}

/**
 * Main Pipeline Execution Method
 * Takes raw hourly device records and computes the full analytics engine output.
 */
export function runRevenueAnalyticsEngine(
  hourlyRecords: HourlyDeviceRecord[],
  config: RevenueBillingConfig = DEFAULT_REVENUE_BILLING_CONFIG
): RevenueAnalyticsEngineResult {
  const dailyMetrics = calculateDeviceDailyMetrics(hourlyRecords, config);
  const weeklyMetrics = calculateDeviceWeeklyMetrics(dailyMetrics, config);
  const monthlyMetrics = calculateDeviceMonthlyMetrics(dailyMetrics, config);

  const facilitySummaries = calculateFacilitySummaries(dailyMetrics, weeklyMetrics, monthlyMetrics, 'monthly');
  const globalSummary = calculateGlobalMetrics(facilitySummaries, config);

  return {
    config,
    calculatedAt: new Date().toISOString(),
    hourlyRecordsProcessed: hourlyRecords.length,
    deviceDailyMetrics: dailyMetrics,
    deviceWeeklyMetrics: weeklyMetrics,
    deviceMonthlyMetrics: monthlyMetrics,
    facilitySummaries,
    globalSummary
  };
}
