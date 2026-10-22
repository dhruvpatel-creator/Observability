# Functions & Architecture Documentation

This document provides a complete catalog of all backend endpoints, server functions, database utilities, and key frontend logic across the **Device Debugging & FSR Analysis Dashboard**.

---

## System Architecture Summary
- **Backend Stack**: Express.js server (`server.ts`) running on port 3000, interfacing with SQLite databases (`alerts_database.sqlite`, `alerts_cache.db`) and external APIs (OpenObserve, Dozee Devices API, DAQ API, FSR API).
- **Frontend Stack**: React + TypeScript + Vite + Tailwind CSS.
- **Data Integrations**: Real-time OpenObserve SQL query engine, SQLite local log store, and FSR sensor threshold calculation engines.

---

## 1. Backend Server Functions & API Endpoints (`server.ts`)

### 1.1 `/api/org-devices` (GET)
- **Summary**: Retrieves the list of active devices for selected organization(s), enriched with ward and bed details from the Dozee Recorders API.
- **Trigger**: Called by `OccupancyCalibrationDashboard`, `NewOccupancyLogicDashboard`, and `MasterInventory` when a user selects a facility or "All Enabled Facilities".
- **Flow**:
  1. Parses query parameter `orgIds` (e.g. `ALL_ENABLED`, `ALL`, or comma-separated UUIDs).
  2. Resolves selected organization IDs against `ENABLED_OCCUPANCY_FACILITIES` or `FACILITY_LIST`.
  3. Filters out blacklisted organizations defined in `EXCLUDED_OCCUPANCY_ORGS`.
  4. Calls external Dozee Device API (`https://devices-us.dozee.cloud/api/recorders/get`) using `FSR_API_TOKEN`.
  5. Maps `devicename` to `recorderId`, `ward`, and `bed`.
- **Inputs**: Query parameter `orgIds` (string).
- **Outputs**: JSON array of device objects:
  ```json
  [
    {
      "devicename": "POD-1234",
      "recorderId": "REC-5678",
      "ward": "Ward 3",
      "bed": "Bed 12",
      "facilityName": "Monroe Manor",
      "orgId": "3d727b66-6353-4b4c-bad5-aca14142d5b9"
    }
  ]
  ```
- **Outcome**: Returns clean, deduplicated device list for target organization(s).

---

### 1.2 `/api/occupancy/logs` (GET)
- **Summary**: Queries Force Sensing Resistor (FSR) occupancy calibration telemetry logs from both local SQLite database and OpenObserve real-time log engine with full multi-page pagination.
- **Trigger**: Called on load or manual refresh in `OccupancyCalibrationDashboard.tsx`.
- **Flow**:
  1. Evaluates query parameters `orgId`, `deviceId`, `startTime`, and `endTime`.
  2. Converts time bounds into microseconds ($10^6$) for OpenObserve indexing.
  3. Executes local SQLite SELECT from `occupancy_estimator_logs` excluding `EXCLUDED_OCCUPANCY_ORGS`.
  4. Invokes helper `fetchAllOpenObserveLogsPaginated` which executes a chunked pagination loop (`from`, `size: 10000`, `OFFSET`, `LIMIT`) to fetch all matching logs up to 50,000 records without hitting OpenObserve's default 1,000 row truncation limit.
  5. Merges and deduplicates SQLite logs and OpenObserve records by device ID, label, and timestamp.
  6. Returns unified telemetry array sorted chronologically ascending.
- **Inputs**: Query parameters `orgId` (string, optional), `deviceId` (string, optional), `startTime` (number, optional), `endTime` (number, optional).
- **Outputs**: JSON array of unified log objects sorted chronologically:
  ```json
  [
    {
      "id": "oo-1786449607-0",
      "body_device_id": "POD-1234",
      "body_log_label": "Occupancy Calibration",
      "body_created_at": "2026-08-05T03:30:00Z",
      "body_log_data_devicename": "POD-1234",
      "body_user_id": "USR-99",
      "body_organization_id": "3d727b66-6353-4b4c-bad5-aca14142d5b9",
      "body_log_summary": "Occupancy Calibration started for device POD-1234"
    }
  ]
  ```
- **Outcome**: Fully paginated, unified telemetry stream combining historical SQLite cache and real-time OpenObserve logs without payload truncation.

---

### 1.3 `/api/occupancy/logs` (POST)
- **Summary**: Appends a new occupancy calibration event log to the local SQLite database.
- **Trigger**: Triggered when a calibration action (start, pass, fail, threshold application) is executed via the dashboard UI.
- **Flow**:
  1. Validates request body fields (`body_device_id`, `body_log_label`, `body_created_at`, `body_log_data_devicename`, `body_user_id`, `body_organization_id`, `body_log_summary`).
  2. Prepares and executes SQL INSERT into `occupancy_estimator_logs`.
- **Inputs**: JSON payload in HTTP request body.
- **Outputs**: JSON object `{"status": "success", "id": <inserted_row_id>}`.
- **Outcome**: Persists telemetry event for auditability and session timeline reconstruction.

---

### 1.4 `/api/occupancy/new-logic` (GET)
- **Summary**: Executes paginated OpenObserve SQL queries to fetch raw FSR telemetry and log records for the New Occupancy Logic analytics view.
- **Trigger**: Invoked by `NewOccupancyLogicDashboard.tsx` during data loading or device/facility filtering.
- **Flow**:
  1. Reads `Device`, `OrganizationId`, `startTime`, `endTime`, and `limit` query parameters (defaulting `limit` to 50,000).
  2. Constructs base OpenObserve SQL query filtering on `body_log_data_description = 'Occupancy Calibration'`, excluding `EXCLUDED_OCCUPANCY_ORGS`.
  3. Uses `fetchAllOpenObserveLogsPaginated` to loop through OpenObserve query pages via `from` offset and `size` parameters.
  4. If OpenObserve returns no records, falls back to SQLite `occupancy_estimator_logs`.
- **Inputs**: Query parameters `Device` (string), `OrganizationId` (string), `limit` (number), `startTime` (number), `endTime` (number).
- **Outputs**: JSON object containing log records array, generated SQL text, variables, and total count.
- **Outcome**: Complete real-time log data feed for deep FSR analysis with multi-page retrieval.

---

### 1.5 `/api/occupancy/feature-enablement` (GET / POST)
- **Summary**: Retrieves or updates facility-level occupancy feature enablement states in SQLite.
- **Trigger**: Triggered when viewing facility status or toggling occupancy calibration features in `OccupancyCalibrationDashboard.tsx` or `AdminDashboard.tsx`.
- **Flow**:
  - GET: Queries `occupancy_facility_settings` table in SQLite for state.
  - POST: Updates `enabled` boolean flag and timestamp for specified `organizationId`.
- **Inputs**: `organizationId` (string), `enabled` (boolean).
- **Outputs**: Current feature enablement configuration.
- **Outcome**: Dynamic control over active calibration features per facility.

---

### 1.6 `/api/occupancy/thresholds` (GET / POST)
- **Summary**: Manages custom occupancy and FSR baseline calibration thresholds.
- **Trigger**: Invoked when loading or updating device/facility threshold parameters in `OccupancyCalibrationDashboard.tsx`.
- **Flow**:
  - GET: Fetches thresholds from SQLite `occupancy_thresholds` table.
  - POST: Saves or overwrites custom `FsrBaseline`, `FsrThreshold`, `OccupancyFsrBaseline`, and `OccupancyFsrDelta`.
- **Inputs**: `orgId` (string), threshold numeric values.
- **Outputs**: Saved threshold settings object.
- **Outcome**: Centralized storage for calibrated FSR sensitivity limits.

---

### 1.7 `/api/fsr-analysis` (GET)
- **Summary**: Fetches raw Force Sensing Resistor (FSR) time-series samples and computes "Low FSR Limit" and "Occupancy Threshold" overlays.
- **Trigger**: FSR chart rendering in `DeviceDetail.tsx` and `DeeperDeepDive.tsx`.
- **Flow**:
  1. Accepts `deviceName`, `startTime`, and `endTime`.
  2. Fetches `recorderId` from Dozee Recorder API.
  3. Queries FSR raw values from `https://devices-us.dozee.cloud/api/fsrvalues/get`.
  4. Queries DAQ configuration from `https://daq-us.dozee.cloud/api/daq/getrecorderconfig`.
  5. Calculates `Low FSR Limit = FsrBaseline - FsrThreshold`.
  6. Returns array of timestamped FSR data points alongside threshold limit lines.
- **Inputs**: Query parameters `deviceName`, `startTime`, `endTime`.
- **Outputs**: FSR chart dataset with reference thresholds.
- **Outcome**: High-precision visual correlation between patient bed presence and raw sensor voltage/resistance curves.

---

### 1.8 `/api/dar/scan` & `/api/email-alerts/send` (POST)
- **Summary**: Runs automated background Device Anomaly Recognition (DAR) scans and dispatches automated/manual email notifications.
- **Trigger**: Periodic background timer or manual "Trigger Scan" / "Test Email" buttons in `DARDashboard.tsx` and `EmailAlertsDashboard.tsx`.
- **Flow**:
  1. Audits current device telemetry for abnormal disconnects or persistent Low FSR.
  2. Compiles anomaly summary report.
  3. Dispatches HTML email report via SMTP or Google OAuth credentials.
  4. Records event into `email_audit_logs` SQLite table.
- **Outcome**: Automated proactive alerting for hardware/firmware failures in field deployments.

---

### 1.10 DAR v2 Engine & Endpoints (`/api/dar-v2/*`)

#### Overview
The **Device Activity & Anomaly Recognition (DAR v2)** engine computes 6-hour device health, occupancy, connectivity, and vitals completeness metrics, diagnosing root causes for operational issues across field-deployed devices.

---

#### Data Fetching Sources & Flow (`computeDarV2HourlyForDevice`)
When computing metrics for a device for a given target date (`YYYY-MM-DD`), the engine executes 4 isolated sub-retrievals:

1. **Recorder Properties & Baseline**:
   - Queries Dozee Device API (`https://devices-us.dozee.cloud/api/recorders/get`) or DAQ configuration.
   - Resolves `targetRecorderId` and the calibrated `occupancyBaseline` (default: 150 mV/mV).
2. **Device Pairing History**:
   - Queries device pairing logs (`/api/pairlogs/get` or `/api/devices/pairlogs`) to determine if the device was assigned/paired to a patient during each block.
3. **Raw FSR Occupancy Telemetry**:
   - Queries OpenObserve via SQL for `body_app_name = 'postcompute'` and `body_log_label = 'FSR Value Records'` for the device across the 24-hour UTC window.
   - Buckets raw FSR values into hourly arrays (`0`..`23`).
4. **Vitals Telemetry Records**:
   - Queries OpenObserve via SQL for `body_app_name = 'postcompute'` and `body_log_label = 'HrBr Records'`.
   - Buckets Heart Rate (HR), HR Confidence, Respiratory Rate (BR), and BR Confidence into hourly arrays.

---

#### 6-Hour Block Aggregation & Metric Computation Logic
For each 6-hour interval block starting at hour $h \in [0, 6, 12, 18]$ in the target day:

- **`upload_minutes`**: $\text{count}(\text{FSR samples in block [h..h+5]}) \times 0.5\text{ mins}$ *(each raw sample is emitted every 30 seconds, capped at 360 minutes)*.
- **`occupied_minutes`**: $\text{count}(\text{FSR samples in block } \ge \text{occupancyBaseline}) \times 0.5\text{ mins}$ *(capped at 360 minutes)*.
- **`vital_count`**: Count of vitals records in block where $\text{HR} > 0, \text{HRConf} > 0, \text{BR} > 0, \text{BRConf} > 0$.
- **`online`**: `1` if $\text{upload\_minutes} > 0$ or $\text{vital\_count} > 0$, else `0`.
- **`paired`**: `1` if the most recent pairing log before block end indicates `PAIRED`, else `0`.
- **`rca` (Root Cause Analysis)**: Evaluated using decision tree:
  - `UNPAIRED`: Device not paired to patient in system.
  - `DEVICE_OFFLINE`: `upload_minutes == 0` and `vital_count == 0`.
  - `INTERMITTENT_CONNECTIVITY`: `upload_minutes < 15` while occupied.
  - `BED_UNOCCUPIED`: Occupancy minutes is `0`.
  - `LOW_CONFIDENCE_VITALS`: Occupancy exists, but physiological records are rejected as low confidence.
  - `NO_VITALS_COMPUTED`: Occupancy exists, but $0$ vitals computed.
  - `SPARSE_VITALS`: Occupancy exists $> 30$ mins, but $< 10$ vitals computed.
  - `NO_ISSUE`: Normal operational state.

---

#### Secure Webhook Cron Ingestion & Endpoints

##### 1. `/api/dar-v2/cron-trigger` (POST)
- **Summary**: Triggers a safe, batched, daily bulk DAR v2 computation for all active devices.
- **Authentication**: Requires a secret key passed in the `X-DAR-Trigger-Key` header or the `triggerKey` parameter.
- **Safety Features**:
  - **Concurrency Lock**: Only one execution can be active at a time (returns `409 Conflict` if running).
  - **Rate Limiting**: Restricts triggers within a 5-minute rolling window after a successful run.
  - **Manual Termination**: Listens to the existing cancellation system (`isSyncCancelled`), allowing engineers to stop the bulk sync instantly from the dashboard.
  - **Batched Execution**: Processes devices in controlled parallel batches of 10 with sleep yields to prevent CPU starvation and network socket exhausting.
- **Inputs**: 
  - Optional query parameter `date` (YYYY-MM-DD), defaults to yesterday.
  - Optional parameter `fetchOperationalIssue` (boolean, default: `true`): If set to `false`, skips OpenObserve FSR and Vitals queries entirely, marking RCA as `TELEMETRY_SKIPPED` or `UNPAIRED`.
  - Optional parameter `onlyOperationalIssues` (boolean, default: `false`): If set to `true`, queries pairing first. If the device was never paired during the day, skips all telemetry logs retrieval completely (auto-marking RCA as `UNPAIRED`), reducing OpenObserve API volume by up to 80-90%.

##### 2. `/api/dar-v2/cron-status` (GET)
- **Summary**: Returns current bulk cron trigger status, timestamps, and progress counts.

---

#### Database Storage Architecture & Data Format

DAR v2 utilizes a **Dual-Tier Storage Architecture** combining local SQLite with persistent Google Cloud Firestore.

##### 1. Primary Local SQLite Database (`alerts_cache.db`)
- **Table Name**: `dar_v2_hourly`
- **Primary Key**: `(device_id, date, hour)` (where hour represents starting hour of 6-hour block: `0, 6, 12, 18`)
- **Schema & Data Types**:
  ```sql
  CREATE TABLE dar_v2_hourly (
    device_id          TEXT NOT NULL,        -- Device Serial ID (e.g. "POD-1234")
    date               TEXT NOT NULL,        -- Date in "YYYY-MM-DD" format
    hour               INTEGER NOT NULL,     -- Hour of day (0..23)
    vital_count        INTEGER DEFAULT 0,    -- Count of confident HR/BR vital records
    occupied_minutes   REAL DEFAULT 0,       -- Minutes bed was occupied (FSR >= baseline)
    upload_minutes     REAL DEFAULT 0,       -- Minutes of raw data uploaded
    online             INTEGER DEFAULT 0,    -- 1 if online, 0 if offline
    paired             INTEGER DEFAULT 0,    -- 1 if paired to patient, 0 if unpaired
    occupancy_baseline REAL DEFAULT 150,     -- FSR baseline threshold used
    rca                TEXT DEFAULT 'NO_ISSUE', -- Root cause issue string
    updated_at         TEXT,                 -- ISO 8601 update timestamp
    PRIMARY KEY (device_id, date, hour)
  );
  ```

##### 2. Secondary Persistent Firestore Database
- **Collection**: `dar_v2_hourly`
- **Document ID Format**: `${device_id}_${date}_${hour}` (e.g. `POD-1234_2026-08-11_14`)
- **JSON Document Format**:
  ```json
  {
    "device_id": "POD-1234",
    "date": "2026-08-11",
    "hour": 14,
    "vital_count": 42,
    "occupied_minutes": 52.5,
    "upload_minutes": 58.0,
    "online": true,
    "paired": true,
    "occupancy_baseline": 150,
    "rca": "NO_ISSUE",
    "updated_at": "2026-08-11T02:30:00.000Z"
  }
  ```

##### 3. Automatic Synchronization & Resilience Flow
- **On Compute**: Writes to SQLite with `ON CONFLICT DO UPDATE`, then asynchronously batch-syncs to Firestore using `bulkWriter` or chunked `WriteBatch` (500 items per batch).
- **On Query (`/api/dar-v2/hourly`)**:
  1. Queries local SQLite `dar_v2_hourly`.
  2. If 0 records are found, calls `syncFirestoreToSqliteDarV2` to restore missing documents from Firestore.
  3. If still 0 records, automatically triggers `computeDarV2HourlyForDevice` from OpenObserve real-time telemetry and caches the resulting hourly records in both databases.

---

### 1.9 Revenue Analytics Engine (`src/lib/revenueAnalyticsEngine.ts`)
- **Summary**: Pure computational function calculating billing tiers, active device-hours, and revenue metrics.
- **Trigger**: Executive dashboard rendering in `ExecutiveDashboard.tsx` or `AnalyticsDashboard.tsx`.
- **Flow**:
  1. Receives array of hourly device log records and billing config (`DEFAULT_REVENUE_BILLING_CONFIG`).
  2. Aggregates active hours per device and facility.
  3. Multiplies active hours by configured tariff tiers.
- **Inputs**: `records: HourlyDeviceRecord[]`, `config: RevenueBillingConfig`.
- **Outputs**: Breakdown of billable device hours, revenue totals, and device utilization rates.
- **Outcome**: Financial and operational visibility into device usage.

---

## 2. Frontend Components & Utility Functions (`src/`)

### 2.1 `OccupancyCalibrationDashboard.tsx`

#### `calculateCalibrationKPIs(attempts: Attempt[])`
- **Summary**: Computes key performance indicators across calibration sessions.
- **Trigger**: Re-computed whenever session logs or facility filters change.
- **Logic / Flow**:
  1. Counts total calibration attempts, passes, and failures.
  2. Calculates Pass Rate percentage (`(passes / total) * 100`).
  3. Calculates Consecutive Failures count for active devices.
  4. **Average Calibration Duration Logic**: Calculates average duration (in minutes) for manual calibration attempts starting after the most recent consecutive failure (or the first attempt if consecutive failures occurred).
- **Inputs**: Array of reconstructed calibration attempt objects.
- **Outputs**: Object containing `{ totalAttempts, passRate, consecutiveFailures, avgDurationMinutes }`.
- **Outcome**: Renders top-level summary KPI cards in the Calibration Dashboard.

#### `calculateThresholdDriftPairs(history: ThresholdVersion[])`
- **Summary**: Computes threshold drift metrics between consecutive valid threshold versions for a device.
- **Trigger**: Executed during `analyzedDevices` memoization whenever device calibration histories are processed.
- **Logic / Flow**:
  1. Iterates chronologically through valid threshold versions $(L_1, U_1)$ and $(L_2, U_2)$ where $L < U$.
  2. Calculates **Drift Score (%)**:
     $$\text{Overlap} = \max(0, \min(U_1, U_2) - \max(L_1, L_2))$$
     $$\text{Union} = \max(U_1, U_2) - \min(L_1, L_2)$$
     $$\text{Drift Score} = 100 \times \left(1 - \frac{\text{Overlap}}{\text{Union}}\right)$$
  3. Calculates **Normalized Shift (%)**:
     $$\text{Center}_1 = \frac{L_1 + U_1}{2}, \quad \text{Center}_2 = \frac{L_2 + U_2}{2}$$
     $$\text{Average Width} = \frac{(U_1 - L_1) + (U_2 - L_2)}{2}$$
     $$\text{Normalized Shift} = 100 \times \frac{|\text{Center}_2 - \text{Center}_1|}{\text{Average Width}}$$
- **Inputs**: Array of chronologically sorted `ThresholdVersion` objects.
- **Outputs**: Array of `ThresholdDriftPair` objects containing band parameters, drift score, and normalized shift percentage.
- **Outcome**: Provides exact mathematical quantification of threshold stability across consecutive calibrations.

#### `computePercentiles(values: number[])`
- **Summary**: Computes statistical percentiles (P50/Median, P75, P90, P95, and Max) for a given numeric dataset.
- **Trigger**: Called by `thresholdDistributionStats` memoization in `OccupancyCalibrationDashboard.tsx`.
- **Logic / Flow**:
  1. Sorts numeric array in ascending order.
  2. Computes index offsets for P50, P75, P90, and P95.
  3. Returns formatted object with counts and 1-decimal rounded values.
- **Inputs**: Array of numbers.
- **Outputs**: `{ count, median, p75, p90, p95, max }`.
- **Outcome**: Powers fleet-wide threshold drift and shift percentile distribution cards.

#### `DeviceThresholdTrendDrawer`
- **Summary**: Interactive dropdown drawer component displaying a Recharts line chart of Upper (UT) and Lower (LT) thresholds over time and a consecutive version pair drift table.
- **Trigger**: Rendered when a user clicks "Trend Line" on a device row in Tab 5 or "Threshold Trend" on a device card in Tab 2.
- **Inputs**: `deviceNumber`, `ward`, `roomNo`, `thresholdHistory`, `thresholdPairs`.
- **Outcome**: Offers rich visual breakdown of threshold drift and history per device.

#### `isStartedLog(log)`, `isAppliedLog(log)`, `isSuccessLog(log)`, `isFailedLog(log)`, `isPairingLog(log)`, `isUnpairingLog(log)`
- **Summary**: Helper predicate functions classifying raw log records based on summary text, log labels, and description fields.
- **Trigger**: Used during timeline reconstruction, pairing state detection, and attempt grouping.
- **Flow**: Checks string patterns (e.g. `"calibration started"`, `"THRESHOLDS APPLIED"`, `"SUCCESS"`, `"FAILED"`, `"DEVICE LEARNING"`, `"NEW RESIDENT PAIRED"`, `"DEVICE UNPAIRED"`, `"RESIDENT REMOVED"`).
- **Outcome**: Accurate state machine classification and pairing boundary detection for every log entry.

#### `handleExportAllRawLogs(exportFilteredOnly?: boolean)`
- **Summary**: Generates and downloads a CSV export containing all raw OpenObserve telemetry logs loaded for the selected organization and time range.
- **Trigger**: Clicked via **"Export All Logs"** in top header controls or **"Export All Raw Logs" / "Export Filtered Logs"** in Tab 10 ("Raw Logs Stream").
- **Flow**: Formats log fields (`Log ID`, `Timestamp (UTC)`, `Device Name`, `Device ID`, `User ID`, `Organization ID`, `Log Label`, `Log Summary`) into a CSV file and triggers an automatic browser download.
- **Outputs**: Formatted `.csv` file download (`occupancy_all_raw_logs_<orgName>_<timeRange>_<date>.csv`).

#### `handleExportAllAttempts()`
- **Summary**: Generates and downloads a CSV export containing all reconstructed session calibration attempts across all analyzed devices.
- **Trigger**: Clicked via **"Export Attempts CSV"** in Tab 2 ("Attempt & Retry History").
- **Flow**: Iterates over all device attempt arrays, formatting `Device Name`, `User ID`, `Ward`, `Room`, `Attempt Number`, `Start Time`, `End Time`, `Duration (Mins)`, `Status`, `Failure Reason`, `Lower Threshold`, `Upper Threshold`, `Retry Count`, and `Normalized Pickle` into a CSV file.
- **Outputs**: Formatted `.csv` file download (`occupancy_calibration_attempts_<orgName>_<date>.csv`).

#### Pairing Status, User ID Grouping & Post-Pairing Windowing (`analyzedDevices`)
- **Summary**: Grouping pipeline in `OccupancyCalibrationDashboard.tsx` that evaluates telemetry per `(userId, deviceNumber)` pair, determines current pairing status, and restricts calibration attempt analysis strictly to logs generated after the most recent pairing event.
- **Trigger**: Executed within the `analyzedDevices` memoized pipeline in `OccupancyCalibrationDashboard.tsx`.
- **Flow**:
  1. Identifies all pairing (`isPairingLog`) and unpairing (`isUnpairingLog`) logs for each physical device.
  2. Extracts distinct `userId`s associated with the device across logs (`body_user_id`), pairing summary tags, or device records (`dev.pairedUser`).
  3. Groups the device into separate records for each `userId` session using `idKey = ${deviceNumber}__${userId}`.
  4. Evaluates the most recent lifecycle event for the user session: if the last event is unpairing, sets `isCurrentlyPaired = false`; if pairing, sets `isCurrentlyPaired = true` and records `lastPairingTime`.
  5. Filters raw logs (`validDevLogs`) to include ONLY logs created at or after `lastPairingTime` for that specific user session.
  6. Constructs attempt sessions, calibration status, threshold histories, drift scores, and recovery KPIs using exclusively `validDevLogs`.
  7. Filters out unpaired devices when `showPairedOnly` is enabled (default `true`).
  8. Decouples `kpis.totalDevices` calculation from `analyzedDevices` to report the absolute total count of physical hardware devices (`devices.length`), irrespective of the "Paired Only" toggle setting.
- **Outcome**: Prevents calibration metrics and threshold analytics from being contaminated by historical logs from previous resident pairing sessions, while supporting accurate User ID tracking and unfiltered hardware counts.

---

### 2.2 `constants.ts`

#### `EXCLUDED_OCCUPANCY_ORGS`
- **Definition**: Constant array containing blacklisted organization IDs:
  ```ts
  export const EXCLUDED_OCCUPANCY_ORGS: string[] = [
    "3b90c885-7311-4587-afe7-7a9f64de7204",
    "38bbab89-7072-4d08-b475-b68639ee8cda",
  ];
  ```

#### `ENABLED_OCCUPANCY_FACILITIES`
- **Definition**: Array of facilities with active occupancy features, dynamically filtered to omit any entry present in `EXCLUDED_OCCUPANCY_ORGS`.

---

### 2.3 `NewOccupancyLogicDashboard.tsx`

#### `fetchLogicData()`
- **Summary**: Fetches real-time log records from `/api/occupancy/new-logic` (authenticating with updated OpenObserve credentials `Dozee@101`) and constructs interactive data tables.
- **Trigger**: Component mount or change in device/facility selection dropdowns.
- **Outcome**: Renders detailed calibration logic diagnostics and threshold evaluation metrics.

---

### 2.4 `AckMultiOrg.tsx` & `AckSingleOrg.tsx`

#### `filterFacilities()` / `calculateAckStats()`
- **Summary**: Aggregates clinical alert acknowledgment metrics across single or multiple healthcare facilities.
- **Trigger**: User interaction on the Multi-Org Acknowledgment view.
- **Outcome**: Tracks clinical response times, unacknowledged alert counts, and manually hidden facility overrides.

---

### 2.5 `OpenObserveDownloader.tsx` (`/downloader`)

#### `handleStartFetch()`
- **Summary**: Orchestrates client-side multi-page paginated log fetching across arbitrary SQL queries and microsecond timestamp ranges.
- **Trigger**: Clicked via "Start Stream & Download" in the `/downloader` view.
- **Flow**: Loops through pages of configurable batch size (`pageSize` = 2,500 - 10,000) using `/api/openobserve/query-chunk` until reaching `maxRecords` or stream exhaustion. Updates live speed (logs/s), elapsed timer, memory usage estimator, and live table preview. Triggers auto-download upon completion if enabled.
- **Outcome**: Seamlessly downloads datasets with tens or hundreds of thousands of logs.

#### `handleDirectServerStream()`
- **Summary**: Initiates direct HTTP chunked streaming download from OpenObserve via `/api/openobserve/stream-download` to the browser file saver.
- **Trigger**: Clicked via "Direct Server Stream" button.
- **Outcome**: Streams large data files directly to disk, bypassing browser memory entirely.

#### `handleExportFile()`
- **Summary**: Exports in-memory fetched logs to standard JSON, CSV, NDJSON, or TSV formats.
- **Trigger**: Automatic on completion or manual via "Save Logs to File" button.
- **Outcome**: Instant client-side file generation and browser download.

#### `handleTestConnection()`
- **Summary**: Tests latency and connectivity to OpenObserve cluster with default or custom credentials.
- **Trigger**: Clicked inside Cluster Connection Settings modal.
- **Outcome**: Displays ping latency (ms) and connection status.

---

## 1. Backend Server Endpoints (`server.ts`) - Continued

### 1.13 `POST /api/openobserve/query-chunk`
- **Summary**: Queries OpenObserve cluster for a single paginated chunk of telemetry logs using resilient SQL execution with dynamic `OFFSET` and `LIMIT`.
- **Inputs**: `{ sql: string, startTime?: number|string, endTime?: number|string, offset?: number, size?: number, customConfig?: object }`
- **Outputs**: `{ success: boolean, hits: LogRecord[], count: number, offset: number, size: number, hasMore: boolean, totalReported?: number, tookMs: number, fromUs: number, toUs: number }`

### 1.14 `POST /api/openobserve/test-connection`
- **Summary**: Validates connectivity and Basic Auth authentication against the OpenObserve cluster.
- **Inputs**: `{ customConfig?: { baseUrl, org, username, password } }`
- **Outputs**: `{ success: boolean, message: string, baseUrl: string, org: string, latencyMs: number, sampleHit?: object }`

### 1.15 `POST /api/openobserve/stream-download`
- **Summary**: Direct server-side streaming endpoint that pages through OpenObserve logs using resilient query retry logic and writes chunked responses directly to the client as an attached file download (`.json`, `.csv`, `.ndjson`, `.tsv`).
- **Inputs**: `{ sql: string, startTime?: number|string, endTime?: number|string, maxRecords?: number, pageSize?: number, format?: string, filename?: string, customConfig?: object }`
- **Outputs**: Direct binary file stream with `Content-Disposition: attachment; filename="..."`.

### 1.16 `GET /api/openobserve/streams`
- **Summary**: Fetches all available telemetry streams present in the target OpenObserve organization.
- **Inputs**: None (or optional query params `baseUrl`, `org`, `username`, `password`).
- **Outputs**: `{ success: boolean, streams: string[] }`

### 1.17 `resilientOpenObserveQuery(sql, startUs, endUs, offset, size, customConfig, maxRetries)`
- **Summary**: Robust server-side execution wrapper that handles transient HTTP 502/503/504 errors, 429 rate limits, and network resets with exponential backoff and adaptive batch size reduction (halving). If the time window exceeds 24 hours, it transparently utilizes the 24-hour time-chunking loop to fetch and stitch the complete log stream.
- **Trigger**: Called by `/api/openobserve/query-chunk` and `/api/openobserve/stream-download`.
- **Inputs**: SQL query string, start epoch microsecond, end epoch microsecond, offset, requested size, optional custom configuration, and maximum retry limit (default 3).
- **Outputs**: Resolved OpenObserve payload `{ hits: LogRecord[], totalReported?: number, tookMs: number, actualFetched: number }`.

### 1.17a `executeOpenObserveQueryWithTimeChunking(baseUrl, org, auth, sql, startTimeUs, endTimeUs)`
- **Summary**: High-performance, timezone-aware query execution utility that detects whether a requested search window is greater than 24 hours. If yes, it breaks down the query into standard 24-hour chunks, fetches them concurrently, and merges the retrieved data. For aggregated SQL (e.g. `GROUP BY`), it performs dynamic server-side re-aggregation across count, timestamp, unique arrays, and timeline string fields.
- **Trigger**: Primary query engine for Mode 1, Mode 2, and Mode 3 CSV batch fetches inside `/api/fetch-data`, `/api/analyze-active-devices`, and the triple diagnostic log fetch promises in `fetchDeviceRCALogs`.
- **Inputs**: OpenObserve credentials and base parameters, SQL, and start/end timestamps in microseconds.
- **Outputs**: `{ hits: any[], total?: number, tookMs: number }`.

### 1.17b `fetchAllOpenObserveLogsPaginated(baseUrl, org, auth, baseSql, startTimeUs, endTimeUs, maxRecords, pageSize)`
- **Summary**: Helper function to fetch all matching logs up to `maxRecords` (default 50,000) from OpenObserve with automatic multi-page offset pagination. It transparently splits requested windows > 24 hours into 24-hour segments to bypass platform limits, fetches and stitches results concurrently, and deduplicates the merged set chronologically descending.
- **Trigger**: Invoked by `/api/occupancy/logs` and `/api/occupancy/new-logic`.
- **Inputs**: SQL query, start/end microseconds, max records limit, and page size (default 10,000).
- **Outputs**: Stitched, deduplicated, sorted array of LogRecords.

### 1.18 `GET /api/occupancy/enabled-facilities`
- **Summary**: Retrieves the active list of facilities where Auto Bed Calibration / Occupancy is enabled.
- **Trigger**: Called by `OccupancyCalibrationDashboard.tsx` on mount.
- **Flow**: Reads `occupancy_facilities_cache.json` on disk, returning active facilities and total count.
- **Outputs**: `{ success: boolean, count: number, facilities: FacilityDetails[] }`

### 1.19 `POST /api/occupancy/set-enabled-facilities`
- **Summary**: Updates and persists the enabled auto bed calibration facility list from an array of organization IDs.
- **Trigger**: Called by `handleSaveInteractiveSelection` or `handleParseAndApplyPastedList`.
- **Inputs**: `{ orgIds: string[] }`
- **Outputs**: `{ success: boolean, count: number, facilities: FacilityDetails[] }`

### 1.20 `POST /api/occupancy/sync-sheet-facilities`
- **Summary**: Connects to the Google Sheets API v4 using the user's OAuth access token, reads the spreadsheet columns, detects enabled rows (Auto Bed Calibration / Occupancy marked with ✅, TRUE, or active), matches them against the `FACILITY_LIST` registry, updates `occupancy_facilities_cache.json`, and returns the synchronized list.
- **Trigger**: Called by `handleSyncGoogleSheets` in `OccupancyCalibrationDashboard.tsx`.
- **Inputs**: `{ accessToken: string, sheetId?: string, sheetName?: string }`
- **Outputs**: `{ success: boolean, count: number, facilities: FacilityDetails[], message: string }`

### 1.21 `GET / POST /api/export-device-excel`
- **Summary**: Fetches all raw and timeline telemetry logs for a target device name within a specified time range, and generates/returns an identical multi-tab analytical Excel spreadsheet workbook (`.xlsx`) to the client as an attached file download.
- **Trigger**: Direct HTTP/REST client call.
- **Inputs**: `{ deviceName: string, startTime?: string|number, endTime?: string|number, windowHours?: number }` (passed either as query parameters in GET or JSON body in POST).
- **Outputs**: Binary file stream of content-type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` containing 7 worksheets: `Device Inventory & Health`, `Pipeline Health & Events`, `Vitals Telemetry (HR & BR)`, `WiFi Telemetry`, `FSR Telemetry & Occupancy`, `Pairing Event History`, and `Executive Overview`.

---

## 2. Key Frontend Functions (`OccupancyCalibrationDashboard.tsx`) - Continued

#### `handleSyncGoogleSheets()`
- **Summary**: Triggers Google OAuth sign-in via Firebase popup if token is expired, then invokes `/api/occupancy/sync-sheet-facilities` to update the facility list and reloads dashboard analytics.

#### `handleSaveInteractiveSelection()`
- **Summary**: Saves user-selected facility checkboxes from the modal checklist to `/api/occupancy/set-enabled-facilities`.

#### `handleParseAndApplyPastedList()`
- **Summary**: Parses pasted text of facility names or organization UUIDs and saves the matched facility list to the backend cache.

---

## 3. Main Dashboard & Batch Fetch Engine (`Dashboard.tsx`)

#### `handleFetchData()` (Sequential Device-by-Device Execution)
- **Summary**: Initiates log analysis across specified device names, user IDs, or interactive batch table rows.
- **Trigger**: Clicked via "Analyze & Identify Issues" button on the setup screen.
- **Flow**:
  1. Instantly populates skeleton device cards into state for zero-latency UI transition.
  2. For `sourceTab === 'csv'`: Iterates sequentially through each `CsvBatchRow` one-by-one (`one device in each loop`).
  3. Sends targeted payload to `/api/fetch-data` containing only that device's specific microsecond start/end timestamps and device/user identifier.
  4. Updates live progress indicator (`batchFetchProgress`) with current device index and name.
  5. Passes `batchMap` into `processDeviceData` to align metric computation, vital counts, and event classifications with each device's specific time window.
- **Outputs**: Fully populated `DeviceRecord[]` with categorized events and connection telemetry.

#### `handleAddBatchRow(count: number)`
- **Summary**: Adds one or more empty editable rows into `csvBatch` state with pre-filled default UTC start and end times from the top date range picker.
- **Trigger**: User clicks "+ Add Row" or "+5 Rows" in batch toolbar.

#### `handleUpdateBatchRow(id, field, value)`
- **Summary**: Updates a specific field (`deviceName`, `userId`, `startTimeStr`, `endTimeStr`) in the batch table, dynamically recomputing and syncing microsecond timestamp values (`startTime`, `endTime`) with validation.

#### `handleDuplicateBatchRow(row)`
- **Summary**: Creates a cloned copy of the specified row with a new unique ID and appends it to the table.

#### `handleRemoveBatchRow(id)`
- **Summary**: Deletes a row from the `csvBatch` table.

#### `handlePasteData(text, mode)`
- **Summary**: Parses raw pasted text (TSV, CSV, or semicolon-delimited) with multi-format date recognition (ISO, standard datetime, epochs) and appends to or replaces the table.

#### `handleApplyGlobalDatesToAllRows()`
- **Summary**: Copies the default start and end timestamps from the top card to every row currently in the batch table.

#### `handleFileUpload(e)`
- **Summary**: Parses uploaded `.csv` file via PapaParse into structured `CsvBatchRow` entries with automatic column header detection (`devicename`, `start_time`, `end_time`, `userid`).

#### `handleLoadSampleBatch()`
- **Summary**: Seeds the batch table with 3 realistic sample devices (`DOZ-10078`, `DOZ-10110`, `DOZ-10188`) configured with distinct 24h/48h/72h UTC time windows for immediate demonstration.

---

## 4. FSR Calibration & Hardware Threshold Management (`DeviceDetail.tsx`)

#### `FSRConfigForm`
- **Summary**: Interactive configuration component allowing engineers and support users to calibrate piezo-sensor parameters (`FsrBaseline`, `FsrThreshold`, `OccupancyFsrBaseline`, `OccupancyFsrDelta`).
- **Inputs**:
  - `initialProps`: Current device `FsrProperties` loaded from server.
  - `device`: Selected `DeviceRecord` containing `recorderId`, `devicename`, and telemetry.
  - `onPropsChange`: Debounced callback updating local visualization layers during input editing.
  - `onSavedProps`: Callback executed after server persistence to synchronize parent dashboard state.
- **Computed Indicators**:
  - `Calculated Low FSR Cutoff`: `FsrBaseline - FsrThreshold` (readings below this value flag out-of-bed / not occupied state).
  - `Occupancy Active Trigger`: `OccupancyFsrBaseline + OccupancyFsrDelta` (upper hysteresis limit).

#### `handleUpdateProps()`
- **Summary**: Submits updated calibration values to `/api/update-fsr-properties`.
- **Trigger**: Clicked via "Save Config" (with two-step confirmation dialog) in `FSRConfigForm`.
- **Flow**:
  1. Validates `device.recorderId` and parses safe integer values for all 4 threshold fields.
  2. Sends payload to backend `/api/update-fsr-properties`.
  3. Updates Firestore audit trail collection and appends to Google Sheets if OAuth is authorized.
  4. Invalidates backend server caches (`fsr_props_*`).
  5. Refreshes device state, recomputes `isLowFsr` telemetry tags, and triggers audit log history reload.

#### `Device Category FSR Thresholds in Dashboard Settings`
- **Summary**: Category-level FSR settings configured in the main dashboard "Device Types" tab (`deviceThresholds[category].fsrBaseline`, `deviceThresholds[category].fsrThreshold`).
- **Inputs**: Direct numeric inputs or range sliders for `VS`, `SE`, and `Others` categories.
- **Outcome**: Persisted to `localStorage` under `DOZEE_DEVICE_TYPE_THRESHOLDS` and consumed directly by the inventory sparkline renderer as default baseline/threshold coordinates.

---

## 5. Global Timezone & Formatting Standardization

#### `Timezone Display Formatting Standard`
- **Summary**: All timestamps across tables, event timelines, modal headers, calibration histories, and log consoles now strictly use `{ timeZone: 'UTC' }` and append the explicit `' UTC'` designation.
- **Outcome**: Eliminates browser local timezone translation creep, ensuring that engineering and support teams worldwide see identical, reproducible UTC time coordinates directly aligned with OpenObserve and backend database records.

---

## 6. Smart Issue RCA Engine (`server.ts`, `SmartIssueRCAModal.tsx`)

### 6.1 `determineSmartIssueRCA(deviceName, recorderId, startTimeMs, endTimeMs)`
- **Summary**: A standalone 3-tier heuristic root cause analysis function that analyzes device health, vital frequency, piezo-sensor FSR levels, occupancy state changes, and precompute pipelines.
- **Trigger**: Called by `/api/smart-issue-rca` (and aliases `/api/issue-rca-smart`, `/api/smart-rca`) or triggered manually from the UI modal.
- **3-Tier Decision Logic Flow**:
  1. **Rule 1 (Vitals Continuity Check)**:
     - Splits the selected time window into 1-hour buckets.
     - Calculates the number of vital records (`userRecords`) per hour.
     - If **every hour in the window contains > 5 vitals** (`minVitalsPerHour > 5`), the device is classified as `HEALTHY` with status `NOT_AN_ISSUE` and explanation: *"Continuous vitals throughput detected (> 5 vitals/hour in all hours). Hardware and data processing are healthy."*
  2. **Rule 2 (Zero Vitals + Low FSR + Off-Bed Check)**:
     - If there are zero (or sparse) vitals AND average FSR is low (`< lowFsrLimit = FsrBaseline - FsrThreshold`), queries the most recent occupancy-related log via `fetchDeviceOccupancyLogs`.
     - Inspects log summary/text for off-bed events (e.g., `OFF_BED`, `OUT_OF_BED`, `OFF BED`, `PATIENT_EXIT`, `NOT OCCUPIED`, `BED_EXIT`).
     - If the latest occupancy log indicates an off-bed event, it is classified as `PATIENT_NOT_ON_BED` with status `PATIENT_NOT_ON_BED` (NOT treated as an issue): *"Zero/sparse vitals detected with low FSR. The latest occupancy log confirms an OFF-BED event. This is expected behavior when a patient is not in bed, not a device defect."*
  3. **Rule 3 (General Fallback & Precompute Verification)**:
     - For all other cases, checks if precompute logs exist (`totalPrecomputeLogs > 0` or `totalFsrRecords > 0`).
     - If **NO precompute logs** exist: flags as an active issue (`HAS_ISSUE`) and determines root cause using baseline checks:
       - Unpaired resident (`NOT_PAIRED`)
       - Sensor unplugged / Sheet disconnected (`SHEET_DISCONNECTED`)
       - WiFi dropout / Connection loss (`WIFI_DISCONNECTED`)
     - If **precompute logs DO exist**: evaluates postcompute vitals generation pipeline:
       - If vitals exist with low confidence -> `LOW_CONFIDENCE_VITALS`
       - If vitals are completely missing -> `FILE_STUCK`
       - If vitals are sparse -> `SPARSE_VITALS`
       - If telemetry is normal -> `HEALTHY`
- **Inputs**:
  - `deviceName` (string, required)
  - `recorderId` (string, optional)
  - `startTimeMs` (number, epoch ms, defaults to `now - 24h`)
  - `endTimeMs` (number, epoch ms, defaults to `now`)
- **Outputs**: `SmartRcaOutcome` JSON payload:
  ```json
  {
    "deviceName": "POD-1234",
    "recorderId": "REC-5678",
    "windowStart": 1786440000000,
    "windowEnd": 1786526400000,
    "totalHours": 24,
    "status": "NOT_AN_ISSUE",
    "ruleTriggered": "RULE_1_CONTINUOUS_VITALS",
    "confidence": 98,
    "issueSummary": "Device is healthy: all 24 hours have > 5 vitals per hour.",
    "rootCauseExplanation": "Continuous vitals throughput detected (> 5 vitals/hour in all hours). Hardware and data processing are healthy.",
    "recommendations": [
      "No corrective action needed.",
      "Continuous vital monitoring is actively functioning."
    ],
    "metrics": {
      "totalVitals": 1420,
      "totalFsrRecords": 86400,
      "totalPrecomputeLogs": 350,
      "totalPostcomputeLogs": 1420,
      "totalOccupancyLogs": 12,
      "avgVitalsPerHour": 59.1,
      "minVitalsPerHour": 52,
      "maxVitalsPerHour": 60,
      "hoursWithOverFiveVitals": 24,
      "isLowFsrAverage": false,
      "latestOccupancyState": "OCCUPIED"
    },
    "hourlyBreakdown": [
      {
        "hourIndex": 0,
        "hourStartIso": "2026-09-01T00:00:00.000Z",
        "hourEndIso": "2026-09-01T01:00:00.000Z",
        "vitalsCount": 58,
        "hasOverFiveVitals": true,
        "avgFsr": 920.4,
        "precomputeCount": 15
      }
    ]
  }
  ```

### 6.2 `fetchDeviceOccupancyLogs(deviceName, recorderId, startTimeUs, endTimeUs)`
- **Summary**: Queries both OpenObserve SQL logs and local SQLite `occupancy_estimator_logs` table for occupancy and bed-state events specifically for the target device.
- **Outcome**: Returns merged and deduplicated occupancy event records sorted by timestamp descending.

### 6.3 `/api/smart-issue-rca` (GET & POST)
- **Summary**: HTTP API route triggering `determineSmartIssueRCA`.
- **Query / Body Params**: `deviceName` (or `deviceId`), `recorderId`, `startTime`, `endTime`.

### 6.4 `SmartIssueRCAModal.tsx`
- **Summary**: Full-featured React diagnostic modal for launching and exploring Smart RCA outcomes.
- **Key Features**:
  - Interactive search bar supporting device name or recorder ID input.
  - Quick-select time window presets (Last 6h, 12h, 24h, 48h, 72h, 7 days) and custom datetime pickers.
  - Visual **3-Tier Decision Pipeline Tracker** showing which rule was evaluated and matched.
  - High-level Outcome Card with severity badge, confidence percentage score, and quick metric pills.
  - Actionable engineering recommendations.
  - Interactive **Hourly Vitals Throughput Matrix** showing pass/fail status for the `>5 vitals/hr` threshold across every hour in the window.
  - Raw JSON export and copy-to-clipboard functionality.
- **Triggers**: Opened via the **"Smart Issue RCA"** button in `DeviceDetail.tsx` or the main `Dashboard.tsx` navigation bar.

---

## 7. Device Firmware Versioning Engine (`GIT_TAG`)

### 7.1 Database Table: `device_firmware`
- **Engine**: SQLite in `server.ts`
- **Schema**:
  ```sql
  CREATE TABLE IF NOT EXISTS device_firmware (
    devicename TEXT PRIMARY KEY,
    fw_version TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ```
- **Purpose**: Persistently preserves detected firmware versions across server restarts and query executions.

### 7.2 `saveDeviceFirmware(devicename: string, fwVersion: string)`
- **Summary**: Writes or updates the firmware version for a specific device in both the in-memory cache `DEVICE_FW_CACHE` and the `device_firmware` SQLite table.
- **Trigger**: Called automatically when processing OpenObserve query hits containing `fw_version` / `GIT_TAG` or `ESP_VERSION`.
- **Inputs**: `devicename` (e.g. `"DOZ-17364"`), `fwVersion` (e.g. `"v2.4.1"`).
- **Outcome**: Synchronizes in-memory Map and persists record with current UTC ISO timestamp.

### 7.3 `fetchDeviceFirmwareVersion(devicename: string)`
- **Summary**: Resolves the firmware version for a given device with fallback resolution.
- **Flow**:
  1. Checks in-memory cache `DEVICE_FW_CACHE`.
  2. If absent, queries local SQLite `device_firmware` table.
  3. If absent, issues targeted SQL query to OpenObserve over a 14-day window:
     ```sql
     SELECT body_log_data_value
     FROM "default"
     WHERE body_log_data_devicename = '${devicename}'
       AND body_log_data_eventname IN ('GIT_TAG', 'ESP_VERSION')
     ORDER BY body_timestamp DESC
     LIMIT 1
     ```
  4. Saves detected value using `saveDeviceFirmware`.
- **Inputs**: `devicename: string`.
- **Outputs**: Promise resolving to `{ devicename: string, fwVersion: string | null }`.

### 7.4 `/api/device-fw-version` (GET)
- **Summary**: Retrieves the firmware version for a single device.
- **Query Params**: `devicename` or `deviceName`.
- **Response**: `{ devicename: string, fwVersion: string | null, cached: boolean }`.

### 7.5 `/api/device-fw-versions` (POST)
- **Summary**: Batch retrieves firmware versions for an array of device names.
- **Body**: `{ devicenames: string[] }`.
- **Response**: `{ versions: Record<string, string>, count: number }`.
- **Flow**: Checks cache/database first, queries OpenObserve for missing devices with batch `IN (...)` clause, updates cache, and returns dictionary of resolved versions.

---

## 8. WiFi RSSI & Speed Telemetry Subsystem (`src/utils.ts`, `server.ts`, `src/components/DeviceDetail.tsx`)

### 8.1 `parseWifiRssiAndSpeed(val: string)` (`src/utils.ts` & `server.ts`)
- **Summary**: Parses raw OpenObserve `body_log_data_value` strings emitted for `body_log_data_eventname = 'WIFI_RSSI'`, extracting signal RSSI and network connection speed.
- **Format Handled**: `"-RSSI,Speed"` strings (e.g. `"-51,32500 Kbps"`, `"-64,54 Mbps"`, `"-75,12000"`).
- **Flow**:
  1. Trims and splits input by comma (`,`).
  2. Parses the first part as a signed numeric RSSI (e.g. `-51` dBm).
  3. Formats RSSI with `" dBm"` suffix.
  4. Parses the second part as network speed string (e.g. `"32500 Kbps"`).
  5. Extracts raw numeric speed value in Kbps:
     - If formatted with `"Mbps"`, multiplies by 1,000 to normalize to Kbps.
     - If formatted with `"Kbps"`, strips text and parses integer.
- **Inputs**: `val: string`.
- **Outputs**:
  ```typescript
  {
    rawRssiNum: number | null,   // e.g. -51
    rssi: string,               // e.g. "-51 dBm"
    speed: string,              // e.g. "32500 Kbps"
    speedKbps: number | null    // e.g. 32500
  }
  ```

### 8.2 OpenObserve SQL WiFi Aggregation (`server.ts`)
- **Summary**: Captures and parses WiFi events across Mode 1 (specific devices), Mode 2 (batch query), and Mode 3 (suspect devices) SQL pipelines.
- **Query Pattern**:
  ```sql
  SELECT 
    body_log_data_value,
    body_timestamp,
    ...
  FROM "default"
  WHERE body_log_data_devicename = 'DOZ-17364' 
    AND body_log_data_eventname = 'WIFI_RSSI'
  ```
- **Payload Enrichment**:
  - `latest_wifi_raw`: Original raw value string.
  - `latest_wifi_rssi`: Formatted RSSI (e.g. `"-51 dBm"`).
  - `latest_wifi_speed`: Formatted speed (e.g. `"32500 Kbps"`).
  - `latest_wifi_speed_kbps`: Normalized numeric throughput in Kbps.
  - `weak_wifi_count`: Tally of samples where RSSI $\le -80$ dBm.

### 8.3 WiFi Telemetry Visualizer (`src/components/DeviceDetail.tsx`)
- **Summary**: Dual-metric time-series visualization and KPI metrics in device inspection view.
- **UI Components**:
  1. **Technical Health Summary**:
     - `WiFi RSSI`: Current signal strength with weak sample counter badge (`e.g. 2 weak`).
     - `WiFi Speed`: Current network throughput in Kbps with Mbps conversion sub-badge (`Gauge` icon).
  2. **WiFi Telemetry LineChart**:
     - Left Axis (Y1): Signal RSSI from -100 dBm to -20 dBm (Orange).
     - Right Axis (Y2): Network Speed in Kbps/Mbps (Cyan).
     - Reference Threshold: Dotted red indicator line at -80 dBm denoting weak WiFi border.
     - Custom Tooltip: Displays UTC timestamp, signal rating (`Good` vs. `Weak`), speed, and raw event string.

---

## 9. Observability Timeline Generation & Noise Filtration (`server.ts` & `src/utils.ts`)

### 9.1 Backend SQL Aggregation (`server.ts`)
- **Summary**: Aggregates heterogeneous device events into a chronological, pipe-delimited `observability_timeline` string via `STRING_AGG(...)`.
- **Query Modes**:
  - **Mode 1**: Single or targeted list of devices (`WHERE conditions.join(" OR ")`).
  - **Mode 2**: Multi-device bulk batch query (`WHERE body_log_data_devicename IN (...)`).
  - **Mode 3**: Auto-discovered devices (`WHERE body_log_data_devicename IN (SELECT ... HAVING discoveryFilter)`).
- **Noise Filtration Rules for Compute Pipelines**:
  - For `body_app_name IN ('computeworker', 'postcompute', 'precompute')`:
    - Requires non-empty `body_log_summary` (`TRIM(COALESCE(body_log_summary, '')) != ''`).
    - Excludes routine lifecycle transitions by checking `LOWER(body_log_summary)` and `LOWER(body_log_data_description)` are NOT like `%start%`, `%end%`, `%finish%`, or `%complet%`.
  - Preserves critical diagnostic events like `Low Confidence` (`postcompute` with `HRConf=-1` or `BRConf=-1`) and `Low FSR`.

### 9.2 Frontend Timeline Event Parser (`src/utils.ts` - `parseTimelineEvents`)
- **Summary**: Splits `observability_timeline` strings into structured `TimelineEvent[]` objects for visualization in the `DeviceDetail` scatter plot and `Dashboard` timeline.
- **Inputs**: `timelineStr` (string | undefined), `info` (optional filtering bounds).
- **Outputs**: `TimelineEvent[]` array where each item contains `{ timestamp, displayTime, text, type, category, y, summary, details }`.
- **Noise Suppression**:
  - Automatically identifies compute category events.
  - Skips routine lifecycle entries containing `started`, `ended`, `start`, `end`, `finished`, or `completed` in both text and summary attributes.
  - Retains critical diagnostic events (`Low Confidence`, `Low FSR`).

---

## 10. Multi-Tab Excel Analysis Export Engine (`src/utils/exportAnalysis.ts`)

### 10.1 `exportAllDevicesToExcel(devices: DeviceRecord[], context?: ExportContext, customFilename?: string)`
- **Summary**: Generates and downloads a comprehensive multi-tab Excel (.xlsx) workbook capturing all analyzed devices and their associated telemetry pipelines.
- **Triggers**:
  - Clicking "Export All (N) .xlsx" in the Device Inventory header of `Dashboard.tsx`.
  - Selecting "All Devices" from the "Export Analysis (.xlsx)" dropdown in `DeviceDetail.tsx`.
- **Inputs**:
  - `devices: DeviceRecord[]`: Collection of device records with full telemetry, events, and calibration metadata.
  - `context?: ExportContext`: Metadata object containing `{ analysisStart?, analysisEnd?, durationStr?, facilityName?, sourceTab? }`.
  - `customFilename?: string`: Optional custom file name for the downloaded workbook.
- **Outputs / Worksheets**:
  1. `Device Inventory & Health`: Device metadata, current firmware (`fwVersion`), bed/ward assignments, physical counters, and active FSR baseline/threshold calibration parameters (Health status is explicitly excluded).
  2. `Pipeline Health & Events`: Full diagnostic timeline log rows with ISO UTC timestamps, event categories (`ALERT`, `MONITORING`, `COMPUTE`, `STORAGE`, `NETWORK`, `SENSOR`), event types, and descriptions.
  3. `Vitals Telemetry`: Heart Rate, Breath Rate, and HR/BR confidence metrics with ISO UTC timestamps.
  4. `WiFi Telemetry`: RSSI values, WiFi speeds (in Kbps and Mbps), connection states, and raw metrics.
  5. `FSR Telemetry`: Raw sensor readings, baseline delta offsets, and occupancy state indicators.
  6. `Pairing History`: Lifetime chronological pairing and unpairing logs with resident User IDs and Recorder IDs.
  7. `Executive Overview`: Statistical summary of devices analyzed, operational states (Active, Inactive, Unpaired), and total exported telemetry records. Status-based counts are excluded.
- **Formatting**: Applies automatic column width sizing across all sheets to prevent text truncation in Microsoft Excel, LibreOffice, and Google Sheets.

### 10.2 `exportSingleDeviceToExcel(device: DeviceRecord, context?: ExportContext)`
- **Summary**: Generates and downloads a dedicated multi-tab Excel (.xlsx) workbook for a single selected device.
- **Triggers**:
  - Clicking "Export Analysis (.xlsx)" or selecting "This Device Only" from the "Export Analysis" dropdown in `DeviceDetail.tsx`.
- **Inputs**:
  - `device: DeviceRecord`: The focused device record.
  - `context?: ExportContext`: Analysis time-window and facility context.
- **Outcome**: Triggers a browser download formatted as `Dozee_DeviceAnalysis_<DeviceName>_<Date>.xlsx`.

### 10.3 `exportAllDevicesToCsv(devices: DeviceRecord[], context?: ExportContext, customFilename?: string)`
- **Summary**: Generates and downloads a unified CSV (.csv) summary spreadsheet of the device inventory and core health metrics across all selected devices.
- **Triggers**:
  - Selecting "CSV Document (.csv)" from the "Export All" dropdown menus on `Dashboard.tsx`.
  - Selecting "All Devices" from the "Export Analysis" CSV options in `DeviceDetail.tsx`.
- **Inputs**:
  - `devices: DeviceRecord[]`: Collection of device records with full telemetry, events, and calibration metadata.
  - `context?: ExportContext`: Metadata object containing analysis time boundaries and scope.
- **Outcome**: Triggers a browser download formatted as `Dozee_Fleet_Analysis_Export_<Date>.csv` containing the fully parsed device-level metrics (device name, ward, bed, online duration, sheet disconnects, vitals counts, wifi stats, FSR range, baseline configs).

### 10.4 `exportSingleDeviceToCsv(device: DeviceRecord, context?: ExportContext)`
- **Summary**: Generates and downloads a unified CSV (.csv) summary spreadsheet of the device inventory and health metrics for a single focused device.
- **Triggers**:
  - Selecting "This Device Only" (.csv) from the "Export Analysis" dropdown in `DeviceDetail.tsx`.
- **Inputs**:
  - `device: DeviceRecord`: The focused device record.
  - `context?: ExportContext`: Analysis time boundaries.
- **Outcome**: Triggers a browser download formatted as `Dozee_DeviceAnalysis_<DeviceName>_<Date>.csv`.

### 10.5 `exportAllDevicesToJson(devices: DeviceRecord[], context?: ExportContext, customFilename?: string)`
- **Summary**: Generates and downloads a structured JSON (.json) document containing the fully resolved device inventory and metrics for all devices.
- **Triggers**:
  - Selecting "JSON Document (.json)" from the "Export All" dropdown menus on `Dashboard.tsx`.
  - Selecting "All Devices" (.json) from the "Export Analysis" dropdown in `DeviceDetail.tsx`.
- **Inputs**:
  - `devices: DeviceRecord[]`: Collection of device records with full telemetry and metadata.
  - `context?: ExportContext`: Metadata object containing analysis boundaries.
- **Outcome**: Triggers a browser download formatted as `Dozee_Fleet_Analysis_Export_<Date>.json`.

### 10.6 `exportSingleDeviceToJson(device: DeviceRecord, context?: ExportContext)`
- **Summary**: Generates and downloads a dedicated JSON (.json) document containing metrics for a single focused device.
- **Triggers**:
  - Selecting "This Device Only" (.json) from the "Export Analysis" dropdown in `DeviceDetail.tsx`.
- **Inputs**:
  - `device: DeviceRecord`: The focused device record.
  - `context?: ExportContext`: Analysis time boundaries.
- **Outcome**: Triggers a browser download formatted as `Dozee_DeviceAnalysis_<DeviceName>_<Date>.json`.

### 10.7 `handleExportAll(format: 'excel' | 'csv' | 'json')` in `Dashboard.tsx`
- **Summary**: Central dashboard export handler. It identifies all active/filtered devices in the workspace and exports them in the selected file format (Excel, CSV, or JSON).
- **Triggers**:
  - Selecting an option from the top navigation bar "Export All" dropdown.
  - Selecting an option from the device inventory table toolbar "Export All" dropdown.
- **Inputs**:
  - `format`: Target export format ('excel', 'csv', or 'json').
  - Reads `filteredData` / `data`, `startDateTime`, `endDateTime`, and `sourceTab` from component state.
- **Outcome**: Invokes either `exportAllDevicesToExcel()`, `exportAllDevicesToCsv()`, or `exportAllDevicesToJson()` to generate `Dozee_Fleet_Analysis_Export_<Date>.<ext>`.



## 11. Firmware Pipeline Events Registry & Diagnostic Catalog (`src/utils/fwEventsCatalog.ts`)

### 11.1 `FW_EVENTS_CATALOG` Registry
- **Summary**: A complete, type-safe registry containing all 94 firmware-level pipeline events mapped exactly from physical specifications.
- **Structure**: Each catalog entry is typed as a `FwCatalogEvent` holding:
  - `index`: Unique identifier index (1 to 94).
  - `pipeline`: Target pipeline layer (`Sensor`, `Storage`, `Network`, `Upload`, or `FW Diagnostics`).
  - `eventId`: Official string identifier (e.g., `EVN_SCB_IMU_ID`, `EVN_SDCARD_DIS_ID`, `EVN_SE_GIT_TAG_ID`).
  - `eventType`: Descriptive category type of the hardware signal.
  - `eventName`: Internal descriptive variable name.
  - `dataType`: Core data format (`INT`, `STR`, `CONST`, etc.).
  - `value`: Default state or trigger value.
  - `category`: Functional operational category (e.g., `OPS`, `LOG`).
  - `priority`: Logical execution and alert priority value.
  - `level`: Diagnostic severity level (`DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`).
  - `logSummary`: Canonical description of the firmware event log.

### 11.2 `getFwEventByEventId(eventId: string)`
- **Summary**: Looks up any incoming string Event ID against the type-safe firmware event catalog.
- **Inputs**: `eventId` (string).
  - Handles case-insensitivity to ensure robust matching across database strings.
- **Outputs**: Complete `FwCatalogEvent` record or `undefined` if unmatched.
- **Usage**:
  - **Recharts ScatterChart Rendering (`DeviceDetail.tsx`)**: Resolves telemetry logs to determine precise YAxis coordinate coordinates (Levels 1 to 10) and custom color codes dynamically.
  - **Comprehensive Multi-Tab Excel Export (`src/utils/exportAnalysis.ts`)**: Resolves flat log strings into rich, fully structured multi-column records (`EVENT_ID`, `Event Type`, `Event Name`, `Data Type`, `Value/State`, `Category/Tag`, `Priority`, `Level/Severity`).

### 11.3 `getFwEventByMetadata(eventName?: string, eventType?: string)`
- **Summary**: Performs a multi-tiered lookup against the official 94-event registry using eventName and eventType fields as fallback when an eventId is absent.
- **Inputs**: `eventName` (string, optional), `eventType` (string, optional).
- **Outputs**: Complete `FwCatalogEvent` record or `undefined` if unmatched.
- **Tiers of Resolution**:
  1. **Exact Composite Match**: Searches the official registry for entries with matching `eventName` and `eventType`.
  2. **Exact Single Match**: Searches the official registry for entries with matching `eventName`.
  3. **Fuzzy Single Match**: Checks if the parameter name matches or is a subset of any official `eventName` values to provide resilient matching.
- **Usage**:
  - **Activity Log Display (`DeviceDetail.tsx`)**: Displays descriptive, human-readable summaries for all telemetry logs directly in the Recent Activity list.
  - **Excel Generation (`src/utils/exportAnalysis.ts`)**: Resolves unmapped diagnostic logs to populate Excel columns with detailed Event Names, Event Types, and log descriptions dynamically.


## 12. End-to-End Event Name & Event Type Telemetry Query Integration

### 12.1 Backend Database SQL Pipelines (`server.ts`)
- **SQL Select Aggregations (`observability_timeline`)**:
  - Automatically queries logs where `body_log_data_eventname` or `body_log_data_eventtype` are present.
  - Generates a fallback CASE condition within the SQL query that aggregates unmatched event logs as `[FW_DIAGNOSTICS]`, formatting the text output cleanly with an encoded separator (`body_log_data_eventname | body_log_data_eventtype`).
- **SQL Where Filter Adjustments**:
  - Integrates `COALESCE(body_log_data_eventname, '') != '' OR COALESCE(body_log_data_eventtype, '') != ''` to prevent these logs from being filtered out.

### 12.2 Telemetry Parsing Engine (`src/utils.ts`)
- **`processDeviceData` Expansion**:
  - Decodes `[FW_DIAGNOSTICS]` events that contain the ` | ` character.
  - Separates the text back into distinct `eventName` and `eventType` strings.
  - Populates the structured `TimelineEvent` with distinct properties (`eventName`, `eventType`).

### 12.3 Activity Logging and custom SQL UI (`src/components/DeviceDetail.tsx`)
- **Recent Activity Table & Tabs**:
  - Displays dynamic filter buttons/tabs for `Sensor`, `Storage`, `Network`, `Upload`, and `FW Diagnostics` to filter telemetry logs based on their firmware subsystem pipeline.
  - Showcases calculated real-time log counts in the tabs.
  - Visually displays `eventName`, `eventType`, and `eventId` tags alongside timeline descriptions using highly visible, styled badges.
  - Automatically color-codes Level (`DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`) and Value parameters (e.g. green for `CONNECTED`/`SUCCESS`, orange for `DISCONNECTED`/`PAUSED`, red for `FAIL`/`FAILED`) using WCAG-compliant high-contrast styles.
  - **Bed Occupancy Category Exception**: Maps `EVN_ON_BED_ID` and `EVN_OFF_BED_ID` occupancy events to the `MONITORING` category on the timeline scatter chart to correctly place them on the `Monitoring` row with active yellow color indicators.
- **Custom SQL Editor Default State**:
  - Replaced the hardcoded select values with `SELECT body_timestamp, body_app_name, body_log_data_eventname, body_log_data_eventtype, body_log_summary` to promote full query flexibility of telemetry.

### 12.4 Timezone-Agnostic CSV Parser (`src/components/Dashboard.tsx`)
- **`parseDateTimeToMicroseconds`**:
  - Direct, regex-based digit extractor that extracts absolute numbers (Year, Month, Day, Hour, Minute, Second) from raw string inputs.
  - Converts strings directly into Unix Epoch Microseconds in strict UTC using `Date.UTC(...)` to completely prevent browsers from parsing strings using the local system timezone.
  - Dynamically detects European/Indian (`DD-MM-YYYY` / `DD/MM/YYYY`) and American (`MM/DD/YYYY`) formats based on value limits (greater than 12) to parse Day vs Month correctly.


## 13. Deterministic Multi-Tier Modular Device Analysis Engine (`src/utils/analyzeDevice.ts`)

### 13.1 Configuration & Investigation Rules
- **`INVESTIGATION_RULES`**:
  - Centralizes all limits, parameters, and thresholds for the diagnostic engine, including `WIFI_DISCONNECT_LIMIT` (3), `WEAK_WIFI_LIMIT` (10), `OFFLINE_THRESHOLD_MIN` (15), `FILE_BACKLOG_LIMIT` (5), `SAMPLE_DROP_LIMIT` (1000), `SHEET_DISCONNECT_LIMIT` (10), and sequential layer order.

### 13.2 Master Controller Orchestration
- **`analyzeDevice(deviceData, events, wifiData, config, currentTime, window)`**:
  - Acts as the master orchestrator, coordinating the 12-step diagnostic pipeline:
    1. **Context Extraction**: Pulls device models, firmware, and user IDs.
    2. **Time Window Normalization**: Determines bounds of the analysis.
    3. **Device-Side Check**: Audits Physical Sheet, FSR sensor, occupancy patterns, Local Disk Storage, and System Health.
    4. **Connectivity Check**: Analyzes WiFi RSSI strength, signal loss counts, and upload success rates.
    5. **Pipeline Check**: Audits ingestion integrity across DAQ, Precompute, ComputeWorker, and Postcompute.
    6. **Outputs Check**: Analyzes generated clinical vitals, telemetry alerts, and UI outcomes.
    7. **Earliest Failure Identification**: Runs the sequential state machine to pinpoint the root source.
    8. **Issue Classification**: Populates precise issue arrays with descriptive, qualitative evidence logs.
    9. **Primary Status Determination**: Evaluates results to return standard high-level state.
    10. **Evidence & Report Generation**: Builds diagnostic reports showing the exact investigation summary.

### 13.3 Key Investigation Helper Functions
- **`checkSheet(deviceData, events)`**: Determines if consecutive sensor disconnects or elevated event counts indicate physically detached sheets.
- **`checkFSR(deviceData, events)`**: Tracks FSR pressure values, low-pressure trends, and calibration drift.
- **`checkStorage(deviceData, events)`**: Audits disk alerts, full storage logs, and SD card failures.
- **`checkWiFiDisconnects(deviceData, events)`**: Tracks WiFi disconnect frequencies and merges overlapping events.
- **`identifyEarliestFailure(deviceContext, deviceSide, connectivity, pipeline, outputs)`**: Maps consecutive failures across 12 sequential pipeline layers (Sensor Sheet $\rightarrow$ Pod Disk $\rightarrow$ Storage File $\rightarrow$ WiFi Network $\rightarrow$ Upload Stack $\rightarrow$ DAQ Ingest $\rightarrow$ ComputeWorker $\rightarrow$ Postcompute $\rightarrow$ Vitals $\rightarrow$ Dashboard) to highlight the original source of failure.

### 13.4 Integration Wrapper
- **`processDeviceData` (`src/utils.ts`)**:
  - Splits the aggregated `observability_timeline` / `timeline_events` string using a robust lookahead regex (`/\s*\|\s*(?=\d+\s+(?:\[|→|[A-Za-z]))/`) to split events while preserving the internal `' | '` delimiters inside event payloads.
  - Invokes `analyzeDevice` during client-side record mapping.
  - Enriches UI records with `analysisResult`, `report`, `primaryStatus`, and `earliestFailure` objects.
  - Generates highly descriptive issue titles and lists by combining structured issues and physical evidence logs cleanly.

---

### 1.22 `/api/export-device-json` (GET / POST)
- **Summary**: Fetches all raw, timeline, vitals, WiFi, FSR, and pairing event logs for one or more target devices within a specified time range.
  - **Single Device**: Responds with a standard, self-contained JSON object containing full nested details.
  - **Multi-Device / Batch (Streaming)**: Activates when multiple devices are specified via a `deviceNames` parameter (query array/comma-separated, or POST body array). Automatically sets chunked transfer headers (`Transfer-Encoding: chunked` and `Content-Type: application/x-ndjson`), processes devices concurrently in batches of 10, and streams each batch immediately as a single-line Newline-Delimited JSON (NDJSON) string.
- **Trigger**: Direct HTTP/REST client call.
- **Inputs**: `{ deviceName?: string, deviceNames?: string[], startTime?: string|number, endTime?: string|number, windowHours?: number, stream?: boolean }` (passed either as query parameters in GET or JSON body in POST).
- **Outputs**:
  - **Single Device (Standard)**: JSON object containing properties `executiveOverview`, `deviceInventoryAndHealth`, `pipelineHealthAndEvents`, `vitalsTelemetry`, `wifiTelemetry`, `fsrTelemetryAndOccupancy`, and `pairingEventHistory`.
  - **Multi-Device (Streamed NDJSON)**: Multi-line chunked stream where each line is a JSON block representing a finished batch:
    `{"batchIndex": number, "totalBatches": number, "batchSize": number, "results": [ { success: boolean, deviceName: string, ... }, ... ]}\n`
- **Outcome**: Seamless, timeout-free high-throughput programmatic telemetry feed capable of progressive incremental data loads for larger device fleets.

---

### 1.23 `/api/master-devices` (GET)
- **Summary**: Fetches the master organization list from Google Sheets, resolves their active Dozee collectors and recorders via Dozee hardware APIs in parallel, compiles them into unified `MasterRow` format, saves/indexes them in the local SQLite `master_inventory` cache, and returns the full dataset.
- **Trigger**: Invoked when loading the Master Inventory view or forcing a sync.
- **Inputs**: Query parameter `refresh` (boolean, optional, defaults to false) to force-refresh cache from Google Sheets + Dozee Collectors API. Requires user's Google access token in `Authorization` header.
- **Outputs**: JSON array of matching master device records.
- **Outcome**: Centralized compilation of physical devices, pairing, and location mappings.

---

### 1.24 `/api/master-inventory` (GET)
- **Summary**: Performs blazing-fast SQL-indexed, parameterized searching and dynamic multi-field filtering over the master device inventory database. It supports automatic seeding/syncing from Google Sheets + Collectors API when the cache is empty or `refresh=true` is requested.
- **Trigger**: Programmatic REST calls or advanced search requests.
- **Inputs**: 
  - `search`: String (optional) - Multi-field global substring search.
  - `org` / `group`: String (optional) - Filter by organization or group name.
  - `room` / `roomNo`: String (optional) - Filter by Bed/Room number.
  - `ward`: String (optional) - Filter by Ward.
  - `deviceType` / `dozeeDevice` / `category`: String (optional) - Filter by device type (e.g. `'Dozee VS'`, `'Dozee SE'`).
  - `progress`: String (optional) - Filter by status (e.g. `'Done'`, `'Pending'`).
  - `limit`: Number (optional, default 1000) - Limit for pagination.
  - `offset`: Number (optional, default 0) - Offset for pagination.
  - `refresh`: Boolean (optional, default false) - Triggers force-refresh and sync.
- **Outputs**: JSON array of matching master device records in standard `MasterRow` camelCase schema, along with pagination metadata headers (`X-Total-Count`, `X-Limit`, `X-Offset`).
- **Outcome**: Instant, high-performance structured search/filter of the entire device inventory fleet.

---

### 1.25 `/api/fetch-data` (POST)
- **Summary**: Primary high-performance query engine that retrieves and compiles full telemetry diagnostics and events from OpenObserve. Executes unified single-window OpenObserve queries (`executeOpenObserveQueryWithTimeChunking` directly invoking `fetchChunk(startTimeUs, endTimeUs)`) to prevent multi-chunk rate limiting and guarantee 100% complete log retrieval across multi-device searches. Aggregates all events, health indicators, low FSR, clinical/hardware alerts (including `smartalertsworker` and `xalerts`), and custom formatted `'pod'` application logs into the `observability_timeline` aggregate.
- **Trigger**: Clicked via "Analyze & Identify Issues" button in the main setup panel.
- **Inputs**: `{ deviceNames?: string[], userIds?: string[], startTime: number, endTime: number, mode: string, batch?: any[] }`
- **Outputs**: `{ hits: any[] }` where each hit contains device metadata, firmware, last seen logs, computed metrics, and the aggregated `observability_timeline` string.
- **Outcome**: Returns comprehensive diagnostic records for specified devices with reliable single-query execution.

---

### 1.26 Client-Side Event Color-Coding & Pipeline Mapping (`src/components/DeviceDetail.tsx`)
- **Summary**: Transforms raw `TimelineEvent` records into coordinates and colors for the visual Recharts ScatterChart, and provides appropriate CSS badge styles for individual events.
- **Trigger**: Rendering the detailed device view modal on the main dashboard.
- **Inputs**: Array of `TimelineEvent` objects.
- **Outputs**: Mapped data points containing `timestamp`, `y` (Y-axis row index 1 to 10), and `color` (hex string), and formatted CSS styles.
- **Outcome**:
  - **Sensor Disconnections (Y=1)**: If a `SHEET1`, `SHEET2`, or `ONLINE_STATUS` event is `DISCONNECTED`, its Y-coordinate is set to `1` (Sensor) and its color is set to `#ef4444` (Red).
  - **Monitoring Bed States (Y=9)**: If an event represents `ON_BED` (On Bed), its Y-coordinate is set to `9` (Monitoring) and colored `#38bdf8` (Light Blue). If an event represents `OFF_BED` (Off Bed), its Y-coordinate is set to `9` (Monitoring) and colored `#f97316` (Orange).
  - **Dynamic Badge Value Styling (`getValueBadgeStyle`)**: Enriches status badges under individual logs, returning red styling for Sheet/Online status disconnections, sky blue styling for `'ON_BED'` values, and orange styling for `'OFF_BED'` values.

---

### 1.27 Client-Side Consolidated Health Summary KPI Cards (`src/components/DeviceDetail.tsx`)
- **Summary**: Computes and formats 8 specific device health telemetry metrics in a compact, space-optimized grid.
- **Trigger**: Instantiated via a memoized React `useMemo` hook when device records or telemetry arrays update inside the detailed modal component.
- **Calculations & Formulas**:
  - **Sheet Disconnections**: Extracts `sheet_disconnect_count` directly from the database schema, with a fallback filter over timeline events for robustness.
  - **WiFi Speed**: Formats `latest_wifi_speed` or parses `latest_wifi_speed_kbps` to generate standard K/M-bps representations.
  - **WiFi RSSI**: Returns the signal strength directly from the latest dBm telemetry logs.
  - **Online Status**: Counts offline events from `device.events` and computes online duration assuming 2 minutes per online event.
  - **File Stuck / Backlog**: Displays the direct `file_stuck_count` as the main value, combined with the number of backlog events and the parsed queue range (extracted from `queue=(\d+)` regex matches on log lines).
  - **Files Received (Precompute)**: Filters timeline events for `precompute` logs, computes cumulative processing time assuming **2 minutes per file**, and formats the total duration dynamically into `X min (Yh Zm)`.
  - **FSR Range**: Evaluates the minimum and maximum averages directly from the active `fsrData` trend array.
  - **Vital Counts**: Computes total valid heart rate or breath rate records, calculates active clinical telemetry duration assuming **30 seconds per event**, and formats the output into minutes and hours.
- **Outcome**: A space-saving, highly informative, sequence-aligned dashboard panel computed dynamically without any simulation logic.

---

### 1.28 Client-Side Sticky Quick Navigation Sidebar & Simplified Pairing Status Timeline (`src/components/DeviceDetail.tsx`)
- **Summary**: Implements a highly optimized, compact sticky sidebar-style vertical quick-jump menu on desktop viewports, consolidates FSR thresholds, and condenses the default presentation state of the Pairing Status Timeline.
- **Trigger**: Rendered continuously in the layout structure of the detailed modal.
- **Features & Implementation Details**:
  - **Main Flex Column Structure**: Re-ordered all diagnostic sections sequentially, placing the sections in this exact order:
    1. `id="pairing-timeline"` (Pairing Status Timeline)
    2. `id="pipeline-health"` (Pipeline Health Logs)
    3. `id="fsr-signal"` / `id="fsr-config"` (FSR Signal Trend and Consolidated FSR Threshold Config component)
    4. `id="vitals-trends"` (Vitals trends)
    5. `id="wifi-telemetry"` (WiFi Telemetry Performance)
    6. `id="diagnostic-pipeline"` (Systematic Diagnostic Pipeline Audit)
    7. `id="ai-copilot"` (AI Diagnostics Co-pilot)
    8. `id="activity-logs"` (Event Log & Activity History)
  - **Consolidated FSR Threshold Configuration**: Directly embedded the `FSRConfigForm` under the FSR Signal section. Removed all extraneous charts, external links, and calculated indicators from it, showing only the 4 core input fields, Save and Reset triggers, and a toggleable change logs button (hidden by default).
  - **Sleek Right Panel Optimization**: Designed the right-side Quick Jump column with a narrower width profile (`w-36 shrink-0`), snugger padding (`p-2.5`), and refined button sizes (`text-[11px]`), ensuring it serves as a lightweight, non-obtrusive navigator.
  - **Enlarged Modal Design**: Boosted the device detail modal overlay width in both `Dashboard.tsx` and `FacilityHealth.tsx` from standard sizing to a cinema-grade `max-w-[1440px]`, creating ample room for side-by-side data exploration on larger displays.
- **Outcome**: Drastically optimizes horizontal space usage and operational layout flow, presenting hardware calibration controls alongside visual graphs while allowing smooth, responsive vertical scroll tracking across all diagnostic panels.

---

### 1.29 Client-Side Log Fidelity Resolution Selector (`src/components/DeviceDetail.tsx`)
- **Summary**: Controls whether telemetry charts (`downsampledFsrDataForChart`, `downsampledVitalsDataForChart`, `downsampledEventDataForChart`) render using peak/event-preserving downsampling (`scale_downed`) or full un-downsampled raw streams (`raw`).
- **Trigger**: Toggling between "Scale downed" and "Raw Stream" buttons in the Pipeline Health header of `DeviceDetail.tsx`.
- **Inputs**: `logFidelityMode` state (`'scale_downed' | 'high_detail' | 'raw'`, defaulting to `'scale_downed'`).
- **Outputs**: Memoized chart data arrays (`downsampledFsrDataForChart`, `downsampledVitalsDataForChart`, `downsampledEventDataForChart`).
- **Outcome**: When `'scale_downed'` is selected, applies `peakPreservingDownsample` / `eventPreservingDownsample` for 60 FPS rendering while preserving peaks and alerts. When `'raw'` is selected, bypasses downsampling and returns 100% of the raw `fsrData`, `vitalsData`, and `eventData` arrays.

---

### 1.30 Master Inventory Granular Device Selection, Session Auth & 'Incorrectly mapped (NX)' Classification (`src/components/MasterInventory.tsx`, `server.ts`)
- **Summary**: Provides automatic session-authenticated Master Inventory loading (using main page Firebase auth without requiring a separate Google Sheets OAuth login), granular tick/untick device selection, and classification of 'Incorrectly mapped (NX)' devices alongside Dozee VS and Dozee SE.
- **Trigger**: Opening Master Inventory view from the hub, interacting with individual row/header checkboxes, filtering by device types, or triggering targeted analysis.
- **Flow**:
  1. Master Inventory fetches `/api/master-devices` automatically on mount using the current session's Firebase token (`auth.currentUser?.getIdToken()`).
  2. Backend endpoint `/api/master-devices` compiles organization collectors using server-side `FSR_API_TOKEN` and falls back gracefully to public CSV export, eliminating any need for client-side Google Sheets OAuth credentials.
  3. Raw device records are normalized so devices containing `nx` or `incorrect` in their model/metadata are classified as `'Incorrectly mapped (NX)'`.
  4. Operators can filter across organizations, groups, and device models (including Dozee VS, Dozee SE, and Incorrectly mapped (NX)).
  5. 5 distinct KPI metric cards display real-time counts for Total, Deployed (Done), Dozee VS, Dozee SE, and Incorrectly mapped (NX).
  6. Granular selection via row checkboxes, header master checkbox, and quick selection toolbar lets operators cherry-fish specific devices before clicking "Analyze Selected".
- **Inputs**: Firebase session auth token, search query, organization groups, and device type filters.
- **Outputs**: Authenticated device inventory list and filtered device selection arrays.
- **Outcome**: Seamless login experience without Google Sheets reauth prompts, combined with precise classification and targeted selection of incorrectly mapped (NX) hardware.




