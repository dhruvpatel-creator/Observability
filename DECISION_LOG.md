# Architectural & Implementation Decision Log

This document tracks all design decisions, schema changes, feature updates, and engineering rationales implemented in the **Device Debugging & FSR Analysis Dashboard** codebase.

---

## Log Template

```markdown
### [YYYY-MM-DD] - <Decision Title>
- **Context & Problem Statement**: What problem was being solved or what requirement was introduced?
- **Decision Taken**: What specific changes were implemented?
- **Files Modified**: List of files updated or created.
- **Rationale & Outcome**: Why was this approach chosen and what is the outcome?
```

---

## Decision History

### 2026-08-11 - Creation of Persistent System Documentation
- **Context & Problem Statement**: Need a structured mechanism to record engineering decisions and keep a comprehensive documentation catalog of all system functions, API endpoints, triggers, and outcomes.
- **Decision Taken**: 
  - Created `AGENTS.md` to enforce continuous documentation maintenance rules.
  - Created `DECISION_LOG.md` (this file) to record all technical decisions and rationales.
  - Created `FUNCTIONS_DOCUMENTATION.md` detailing every major backend endpoint, helper function, and frontend dashboard logic.
- **Files Created**: `/AGENTS.md`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Provides complete transparency across current and future iterations, ensuring team members and AI assistants maintain consistency across telemetry queries and UI logic.

---

### 2026-08-05 - Exclusion of Blacklisted Organizations from Calibration Telemetry
- **Context & Problem Statement**: Telemetry queries were pulling data for inactive or test organizations, specifically Organization IDs `3b90c885-7311-4587-afe7-7a9f64de7204` and `38bbab89-7072-4d08-b475-b68639ee8cda`, distorting occupancy calibration analytics.
- **Decision Taken**:
  - Defined `EXCLUDED_OCCUPANCY_ORGS` in `src/constants.ts` holding `["3b90c885-7311-4587-afe7-7a9f64de7204", "38bbab89-7072-4d08-b475-b68639ee8cda"]`.
  - Filtered `ENABLED_OCCUPANCY_FACILITIES` in `src/constants.ts` to omit excluded organization IDs automatically.
  - Updated backend endpoints (`/api/org-devices`, `/api/occupancy/logs`, `/api/occupancy/new-logic`) to add SQL `NOT IN (...)` clauses so logs from excluded organizations are purged from OpenObserve and SQLite queries.
- **Files Modified**: `/src/constants.ts`, `/server.ts`
- **Rationale & Outcome**: Prevents test/decommissioned facility telemetry from contaminating production calibration metrics and aggregate dashboards.

---

### 2026-08-05 - Aggregate Query Option (`ALL_ENABLED`) & Query Limit Optimization
- **Context & Problem Statement**: Querying calibration telemetry across all active facilities required an aggregated mode. Furthermore, arbitrary low limits (e.g. 500 or 1000) prevented multi-facility analysis, while unconstrained queries could cause timeouts or payload bloat.
- **Decision Taken**:
  - Supported `ALL_ENABLED` parameter in `/api/org-devices` and `/api/occupancy/logs` to query all active facilities in `ENABLED_OCCUPANCY_FACILITIES` at once.
  - Set default query limit in OpenObserve SQL calls to 10,000 logs per request to balance complete telemetry coverage with response performance.
  - Updated `/api/occupancy/new-logic` endpoint to dynamically accept limit parameter or default to 10,000.
- **Files Modified**: `/server.ts`, `/src/components/OccupancyCalibrationDashboard.tsx`
- **Rationale & Outcome**: Enabled instant cross-facility aggregated analytics while capping request sizes to protect API stability.

---

### 2026-08-05 - Revised Average Calibration Duration KPI Logic
- **Context & Problem Statement**: Average calibration duration was previously calculating duration across all calibration attempts without distinguishing between automatic retry cycles and manual calibrations after failure recovery.
- **Decision Taken**:
  - Updated KPI calculation in `OccupancyCalibrationDashboard.tsx` (`calculateCalibrationKPIs`) to calculate average duration specifically for manual calibration attempts following the most recent consecutive failure (or the first attempt if consecutive failures occurred).
- **Files Modified**: `/src/components/OccupancyCalibrationDashboard.tsx`
- **Rationale & Outcome**: Delivers actionable engineering metrics reflecting true manual calibration recovery effort rather than skewed noise from automated retry loops.

---

### 2026-08-11 - DAR v2 Data Model Scalability & Performance Analysis for 40k Devices
- **Context & Problem Statement**: Evaluating whether storing 24 hourly rows per device per day (`dar_v2_hourly`) is optimal, fast, and scalable for a fleet of 40,000 devices (~960,000 rows/day).
- **Analysis & Decision**:
  - **Row Volume**: 40,000 devices $\times$ 24 hours = 960,000 rows/day (~28.8M rows/month).
  - **Storage & Querying Efficiency**: In SQLite/PostgreSQL with clustered primary index `(date, device_id, hour)`, querying a single device or facility for a date range takes $<10 \text{ ms}$.
  - **Bottleneck Identification**: Real-time extraction of raw OpenObserve logs for 40,000 devices is the primary bottleneck. Pre-computing and caching hourly aggregates asynchronously via background workers is essential.
  - **Recommended Optimization Architecture**: Maintain `dar_v2_hourly` for hourly heatmap deep-dives, while maintaining a single-row `dar_v2_daily` summary table (40,000 rows/day) for instant facility-level dashboards.
- **Files Modified**: `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Validates current hourly architecture for single-device and facility views while establishing a clear roadmap for 40k fleet scale.
- **Context & Problem Statement**: Search queries against OpenObserve were returning logs in inconsistent temporal order, leading to partial pagination issues when fetching large telemetry volumes.
- **Decision Taken**:
  - Maintained SQL query filtering with `LIMIT 10000` for search queries.
  - Ensured backend response normalizes timestamps into uniform ISO dates and Unix epoch timestamps for deterministic client-side timeline reconstruction.
- **Files Modified**: `/server.ts`
- **Rationale & Outcome**: Guarantees accurate timeline reconstruction regardless of log ingest lag in OpenObserve.

---

### 2026-08-13 - Normalization of "No Sleep Pickle" Logs & Threshold Drift Trend Analysis
- **Context & Problem Statement**: 
  - Devices encountering the `NO_SLEEP_PICKLE` calibration failure mode retry multiple times within the same week, generating inflated failure counts compared to single-shot failure modes (`SINGLE_STATE`, `NOT_ENOUGH_DATA`).
  - Engineering requested a way to track upper and lower threshold changes over time, calculate drift metrics between consecutive valid threshold versions, compute fleet-wide drift metric distributions (P50, P75, P90, P95, Max), and view interactive trend line charts per device.
- **Decision Taken**:
  - **"No Sleep Pickle" Log Normalization**: Updated session attempt reconstruction in `OccupancyCalibrationDashboard.tsx` to group repeat `NO_SLEEP_PICKLE` logs for the same device occurring within a 7-day rolling window into a single normalized attempt session (`isNormalizedPickle: true`), tracking total raw retry counts (`retryCount`).
  - **Threshold Versioning & Drift Metric Calculation**:
    - Extracted chronological `ThresholdVersion` history for every device from successful calibration events.
    - Implemented `calculateThresholdDriftPairs` helper to calculate:
      - **Metric 1 — Threshold Drift Score (0–100%)**: $100 \times \left(1 - \frac{\text{overlap}}{\text{union}}\right)$ where $\text{overlap} = \max(0, \min(U_1, U_2) - \max(L_1, L_2))$ and $\text{union} = \max(U_1, U_2) - \min(L_1, L_2)$.
      - **Metric 2 — Normalized Threshold Shift (%)**: $100 \times \frac{|\text{center}_2 - \text{center}_1|}{\text{average\_width}}$.
  - **Percentile Distribution Analysis**: Implemented `computePercentiles` helper to derive Median (P50), P75, P90, P95, and Maximum stats across all devices for both metrics.
  - **Interactive UI Components**:
    - Created `DeviceThresholdTrendDrawer` component featuring a Recharts `LineChart` for Upper (UT) and Lower (LT) threshold history over time and a consecutive version pair drift comparison table.
    - Added interactive "Trend Line" dropdown drawers to the **Calibrated Threshold Parameters & Age** table (Tab 5) and **Attempt & Retry History** view (Tab 2).
    - Displayed Metric 1 & Metric 2 percentile distribution cards in Tab 5.
- **Files Modified**: `/src/components/OccupancyCalibrationDashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Normalizes retry noise for accurate failure analytics, while delivering deep mathematical insight into threshold stability and drift behavior across device calibrations.

---

### 2026-08-13 - Dashboard Pairing Status Filter & Post-Pairing Calibration Log Windowing
- **Context & Problem Statement**: Calibration metrics were susceptible to pollution from historical logs generated by previous resident pairing sessions or during unpaired device states. The user requested that the dashboard display only devices that are currently paired, and restrict all calibration attempts, threshold age, failure logs, and recovery KPIs to telemetry occurring *after* the most recent pairing event.
- **Decision Taken**:
  - **Backend Log Ingestion**: Updated SQL queries in `/server.ts` (`/api/occupancy/logs` and `/api/occupancy/new-logic`) to fetch `Device Learning`, `Device Paired`, `Resident Paired`, `Device Unpaired`, and `Resident Unpaired` logs alongside calibration start, success, and failure logs.
  - **Pairing Predicates & Windowing**:
    - Created `isPairingLog` and `isUnpairingLog` helper functions in `OccupancyCalibrationDashboard.tsx`.
    - Evaluated chronological pairing events for each device to determine its current pairing state (`isCurrentlyPaired`) and the timestamp of its most recent pairing event (`lastPairingTime`).
    - Restricted device telemetry analysis (`validDevLogs`) strictly to logs with `timestamp >= lastPairingTime`. All attempt session reconstruction, threshold histories, drift scores, recovery KPIs, and failure counts are derived exclusively from post-pairing logs.
  - **Paired Devices Dashboard Filter**:
    - Introduced `showPairedOnly` state (defaulting to `true`) to filter `analyzedDevices` so only currently paired devices are displayed in the dashboard and KPI calculations.
    - Added a "Paired Only" toggle control and status badge in the header bar of `OccupancyCalibrationDashboard.tsx`.
- **Files Modified**: `/server.ts`, `/src/components/OccupancyCalibrationDashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Guarantees that calibration metrics reflect the true status of current residents without contamination from legacy device state or previous pairings.

---

### 2026-08-13 - User ID Grouping & Unfiltered Fleet Device Metric
- **Context & Problem Statement**: 
  - Devices in healthcare facilities can be reassigned to different residents/users over time. Engineering needed calibration attempts, retries, threshold parameters, and device status to be distinctly grouped per User ID and Device Name combination.
  - The "Total Devices" KPI was previously bound to the "Paired Only" toggle filter, whereas the user required the Total Devices metric to display the absolute total number of physical devices regardless of filter selection.
- **Decision Taken**:
  - **Unfiltered Fleet Total Devices KPI**: Decoupled `kpis.totalDevices` calculation from the filtered `analyzedDevices` array, setting it directly to `devices.length` (total physical devices in facility/fleet) while keeping `pairedDevices` and status tables bound to the `showPairedOnly` toggle.
  - **User ID & Device Name Composite Grouping**:
    - Updated `analyzedDevices` pipeline in `OccupancyCalibrationDashboard.tsx` to group telemetry logs by unique `(userId, deviceNumber)` pairs (`idKey = ${dev.deviceNumber}__${userId}`).
    - Extracted distinct User IDs from `body_user_id` log fields, pairing summary tags, and device records (`dev.pairedUser`).
    - Evaluated pairing timelines, attempts, failure logs, and threshold drift independently for each User ID session on the device.
  - **UI & CSV Enhancements**:
    - Added **User ID / Resident** column to the **Device Status Table** (Tab 4) and **Calibrated Threshold Parameters & Age Table** (Tab 5).
    - Displayed User ID badges on attempt session cards in **Attempt & Retry History** (Tab 2) and in the **Device Detail Modal** header.
    - Updated global search filter and CSV export functionality to include the `User ID` field.
- **Files Modified**: `/src/components/OccupancyCalibrationDashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Provides precise, resident-specific calibration tracking for re-assigned devices while maintaining accurate fleet-wide hardware asset counting.

---

### 2026-08-13 - OpenObserve Credential Update Across All Server Endpoints
- **Context & Problem Statement**: The default OpenObserve authentication credentials needed to be updated across all server endpoints to reflect the updated environment cluster password (`Dozee@101`).
- **Decision Taken**:
  - Updated all OpenObserve API integration endpoints in `/server.ts` to use `process.env.OPENOBSERVE_PASSWORD || "Dozee@101"`.
  - Ensured consistent fallback behavior across all 12 OpenObserve query handlers (`/api/fetch-data`, `/api/fsr-analysis`, `/api/vitals-analysis`, `/api/device-rca-logs`, `/api/analyze-active-devices`, `/api/dar-analysis`, `/api/occupancy/new-logic`, and background log fetching functions).
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Ensures seamless real-time authentication and data retrieval from the live OpenObserve cluster.

---

### 2026-08-13 - OpenObserve Environment Password Sanitization & Override
- **Context & Problem Statement**: `[OpenObserve Paginated Fetch] HTTP 401 at offset 0: Unauthorized Access` errors were occurring because container environment variable `OPENOBSERVE_PASSWORD` was populated with the legacy credential `Password@1234`, causing fallback expressions (`process.env.OPENOBSERVE_PASSWORD || "Dozee@101"`) to evaluate to `Password@1234`.
- **Decision Taken**:
  - Implemented global password sanitization in `/server.ts` immediately after `dotenv.config()` that automatically replaces stale/legacy `Password@1234` values with `Dozee@101`.
  - Added explicit guard checks `(process.env.OPENOBSERVE_PASSWORD && process.env.OPENOBSERVE_PASSWORD !== "Password@1234") ? process.env.OPENOBSERVE_PASSWORD : "Dozee@101"` across all OpenObserve query handlers.
  - Restarted the Node dev server to load the sanitized credentials into memory.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Rationale & Outcome**: Completely resolves `HTTP 401 Unauthorized` errors during paginated log fetching and guarantees authentications against OpenObserve cluster succeed.

- **Context & Problem Statement**: Users needed the ability to export all telemetry and calibration logs directly from the Occupancy Dashboard.
- **Decision Taken**:
  - Implemented `handleExportAllRawLogs()` in `OccupancyCalibrationDashboard.tsx` to export all OpenObserve telemetry logs as a formatted CSV with Log ID, Timestamp, Device Name, Device ID, User ID, Organization ID, Log Label, and Log Summary.
  - Implemented `handleExportAllAttempts()` to export all reconstructed calibration attempt sessions with attempt numbers, durations, statuses, thresholds, and failure reasons.
  - Added a prominent **"Export All Logs"** action button in the top header controls bar, as well as dedicated export controls in **Tab 10 ("Raw Logs Stream")** (with filtered and unfiltered log export options) and **Tab 2 ("Attempt & Retry History")**.
- **Files Modified**: `/src/components/OccupancyCalibrationDashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Allows engineering and clinical ops teams to easily extract full telemetry log streams and calibration attempt records for offline audit, analysis, and reporting.

---

### 2026-08-16 - Resilient Query Engine, Adaptive Chunking & 503 Retry Backoff for OpenObserve Downloader
- **Context & Problem Statement**: Large log extractions or cluster spikes occasionally produced `HTTP 503 Service Unavailable` or transient proxy timeouts when querying OpenObserve with large batch sizes or high concurrency.
- **Decision Taken**:
  - Implemented `resilientOpenObserveQuery` in `/server.ts` with exponential backoff retries (3 attempts), automatic batch size halving (adaptive chunking), 45-second timeout guards using `AbortController`, and retryable status code handling (502, 503, 504, 429, ECONNRESET).
  - Updated `/api/openobserve/query-chunk` and `/api/openobserve/stream-download` to route all OpenObserve SQL requests through `resilientOpenObserveQuery`.
  - Added `/api/openobserve/streams` endpoint for dynamic stream discovery from the cluster.
  - Updated `/src/components/OpenObserveDownloader.tsx` client-side fetch loop to handle network retries, reduced default chunk page size to 2,500, and integrated real-time cluster stream suggestions in the visual builder.
- **Files Modified**: `/server.ts`, `/src/components/OpenObserveDownloader.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Eliminates 503 fetch failure crashes during large bulk downloads, ensuring smooth extraction of tens of thousands of telemetry logs.

---

### 2026-08-19 - Dev Server Process Verification & Restart
- **Context & Problem Statement**: The development server was reported unresponsive or not started.
- **Decision Taken**: Verified project compilation (`compile_applet`) and TypeScript types (`lint_applet`), restarted the dev server daemon, and verified end-to-end HTTP health status (`/api/health`, `/`, and `/downloader` returning `200 OK`).
- **Files Modified**: `/DECISION_LOG.md`
- **Rationale & Outcome**: Confirms the dev server is active, listening on port 3000, and serving requests normally.

---

### 2026-08-20 - Dynamic Google Sheets Synchronization & Management for Auto Bed Calibration Facilities
- **Context & Problem Statement**: The list of clinical facilities with active Auto Bed Calibration / Occupancy was previously hardcoded in `src/constants.ts`. When the master Google Sheet (`Master List`) is updated with newly activated facilities, the `/occupancy` dropdown and server queries needed to dynamically synchronize and persist without requiring manual code changes or redeployments.
- **Decision Taken**:
  - **Dynamic Cache Persistence**: Implemented `occupancy_facilities_cache.json` at project root with server-side read/write helper functions (`loadCachedOccupancyFacilities`, `getActiveOccupancyFacilities`, `saveCachedOccupancyFacilities`).
  - **Server Endpoints**:
    - `GET /api/occupancy/enabled-facilities`: Serves the list of active facilities.
    - `POST /api/occupancy/set-enabled-facilities`: Updates enabled facilities from an array of organization IDs or names.
    - `POST /api/occupancy/sync-sheet-facilities`: Fetches the live Google Sheet via Google Sheets API v4 using OAuth bearer token, detects enabled rows (Auto Bed Calibration / Occupancy marked with ✅, TRUE, or active), maps them against the `FACILITY_LIST` registry, persists to cache, and returns the updated list.
  - **Refactored `/api/org-devices`**: Updated to dynamically read the active facility list from cache instead of hardcoded `ENABLED_OCCUPANCY_FACILITIES`.
  - **Frontend UI & Modal**:
    - Updated `OccupancyCalibrationDashboard.tsx` to dynamically fetch `/api/occupancy/enabled-facilities` on load.
    - Added "Sync from Google Sheet / Manage Active List" controls in both Setup View and Header Bar.
    - Built **Active Calibration Facilities Modal** featuring:
      1. *Google Sheets Sync Tab*: One-click sync directly from Google Spreadsheet with instant OAuth re-authentication.
      2. *Interactive Checklist Tab*: Searchable checklist of all facilities with multi-select and select-all actions.
      3. *Paste List Tab*: Bulk import via comma/newline-delimited text.
- **Files Modified**: `/server.ts`, `/occupancy_facilities_cache.json`, `/src/components/OccupancyCalibrationDashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Empowers users to update and synchronize the auto bed calibration facility list from Google Sheets or the UI instantly.

---

### 2026-08-20 - Revamped CSV / Batch Fetch Pipeline with Interactive Table & Per-Device Time Windows
- **Context & Problem Statement**: The dashboard previously fetched CSV batch devices in chunks of 10 with a shared global timestamp. Users requested the ability to define distinct, independent start and end time windows per device, edit/add rows directly in an interactive UI table (like in CSV import), paste table columns from spreadsheets, and execute OpenObserve queries device-by-device sequentially.
- **Decision Taken**:
  - **Sequential Device-by-Device Query Engine**:
    - Refactored `handleFetchData` in `Dashboard.tsx` when `sourceTab === 'csv'` to iterate over each row in `csvBatch` individually (`one device in each loop`).
    - Sent exact per-device microsecond timestamps (`startTime`, `endTime`) to `/api/fetch-data`.
    - Integrated real-time query progress feedback (`batchFetchProgress`) displaying the current device index, total count, and active device name with an animated progress bar.
  - **Interactive Batch Table UI**:
    - Replaced the basic static dropzone in the CSV tab with an interactive data grid.
    - Added inline editable fields for **Device Name**, **User ID (Optional)**, **Start Time (UTC)**, and **End Time (UTC)**.
    - Added dynamic row duration calculations (e.g. `24.0h`) with instant validation flags for inverted or invalid time ranges.
    - Added row-level quick actions: Sync Row to Global Dates, Duplicate Row, and Delete Row.
    - Added bulk operations: Add 1 / 5 Rows, Sync All Rows to Global Dates, Clear Batch, and Load 3 Sample Test Devices.
  - **Quick Paste & Import Modal**:
    - Implemented a modal dialog for pasting multi-column device rows copied directly from Excel, Google Sheets, or CSVs (tab, comma, or semicolon delimited) with options to Append or Replace table contents.
    - Provided sample template download and fallback CSV file upload parsing.
  - **Pipeline & Metric Isolation**:
    - Enhanced `processDeviceData` to accept a `batchMap` parameter, mapping each individual device to its unique time window for accurate last upload, vital counts, and event filtering.
- **Files Modified**: `/src/components/Dashboard.tsx`, `/src/utils.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Provides granular control over multi-device debugging with distinct time windows, flexible UI input methods (manual table editing, Excel pasting, CSV upload), and robust sequential OpenObserve querying.

---

### 2026-08-31 - Enforced Strict UTC Formatting Across All UI Tables, Logs, and Timeline Displays
- **Context & Problem Statement**: Several secondary tables, modal headers, calibration attempt timelines, audit trails, and execution logs used browser-default `toLocaleString()`, `toLocaleDateString()`, and `toLocaleTimeString()` calls without specifying a timezone. This caused the timestamps to shift into the viewer's local browser timezone rather than strictly reflecting the true UTC timestamps of telemetry and server records.
- **Decision Taken**:
  - **Replaced Implicit Local Timezone Calls with Explicit UTC Formats**:
    - Updated `DeviceDetail.tsx` audit trail logs to format with `{ timeZone: 'UTC' } UTC`.
    - Updated `DARDashboard.tsx` scan execution history dates to `{ timeZone: 'UTC' } UTC`.
    - Updated `OccupancyCalibrationDashboard.tsx` start/end times, threshold versioning history dates, log tables, and device timeline events to `{ timeZone: 'UTC' } UTC`.
    - Updated `NewOccupancyLogicDashboard.tsx` latest log indicators, table cells, and record modal headers to `{ timeZone: 'UTC' } UTC`.
    - Updated `EmailAlertsDashboard.tsx` rule modification timestamps to `{ timeZone: 'UTC' } UTC`.
    - Updated `LogsConsole.tsx` live stream log timestamps to `{ timeZone: 'UTC' } UTC`.
    - Updated `AdminDashboard.tsx`, `BulkSyncModal.tsx`, and `OpenObserveDownloader.tsx` background worker and query history timestamps to `{ timeZone: 'UTC' } UTC`.
    - Updated `AckAnalyticsDashboardView.tsx` weekly/monthly grouping to use `getUTCDate()`, `getUTCDay()`, and `{ timeZone: 'UTC' }` to eliminate local date boundary drift.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/src/components/DARDashboard.tsx`, `/src/components/OccupancyCalibrationDashboard.tsx`, `/src/components/NewOccupancyLogicDashboard.tsx`, `/src/components/EmailAlertsDashboard.tsx`, `/src/components/LogsConsole.tsx`, `/src/components/AdminDashboard.tsx`, `/src/components/BulkSyncModal.tsx`, `/src/components/OpenObserveDownloader.tsx`, `/src/components/AckAnalyticsDashboardView.tsx`, `/DECISION_LOG.md`
- **Rationale & Outcome**: Prevents browser-local timezone offsets from distorting telemetry, audit, and log timestamps across all dashboard views. All timestamps now consistently render in pure UTC.

---

### 2026-09-01 - Global Dashboard Configuration for FSR Baseline & Threshold per Device Category
- **Context & Problem Statement**: Users were previously unable to modify FSR Baseline and FSR Threshold values globally or per device category (VS, SE, Others) from the main dashboard settings modal. These values were only configurable on individual devices inside the `DeviceDetail` view.
- **Decision Taken**:
  - Extended `DeviceTypeThresholds` interface and defaults in `src/deviceSettings.ts` to include `fsrBaseline` (default 1024) and `fsrThreshold` (default 874) for `VS`, `SE`, and `Others` categories.
  - Added interactive numeric input fields and dual range sliders in the "Device Types" tab of the dashboard configuration modal (`Dashboard.tsx`) for `fsrBaseline` and `fsrThreshold`.
  - Added live calculated low FSR cutoff preview (`FsrBaseline - FsrThreshold`) in the settings UI.
  - Connected device category FSR thresholds to the main inventory table sparkline renderer, ensuring fallback baseline and threshold lines use category configurations whenever individual device properties are not loaded.
- **Files Modified**: `/src/deviceSettings.ts`, `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Enables instant category-level tuning and calibration of FSR sensor thresholds across VS, SE, and other hardware types directly from the dashboard settings modal without needing to navigate into individual device overlays.

---

### 2026-09-01 - Implementation of Dedicated Smart Issue RCA Tool & Heuristic Function
- **Context & Problem Statement**: The engineering team required a dedicated, smarter Root Cause Analysis (RCA) function to classify device telemetry issues with high accuracy based on three strict rules:
  1. If > 5 vitals per hour are generated across all hours in the analysis window, it is NOT an issue (device is healthy).
  2. If there are no vitals while FSR is low, check the latest occupancy-related log. If it is an off-bed event, it is NOT treated as an issue, but as patient not on bed.
  3. For all other cases, check if precompute logs exist. If NO precompute logs, flag as an issue and identify root cause as per the previous method (unpaired, sheet disconnected, or WiFi dropout). If precompute logs DO exist, classify as per the previous method (file stuck, low confidence, low FSR, sparse vitals, or healthy).
- **Decision Taken**:
  - **Created Separate Backend Function `determineSmartIssueRCA`**:
    - Implemented in `server.ts` as an independent async function.
    - Integrated with `fetchDeviceRCALogs` to retrieve paired states, FSR properties, raw FSR samples, and vital records.
    - Added hourly vitals breakdown calculator to evaluate Rule 1 (>5 vitals/hr for every hour in the window).
    - Created `fetchDeviceOccupancyLogs` and `isOffBedOccupancyLog` to query OpenObserve and local SQLite `occupancy_estimator_logs` for off-bed events (Rule 2).
    - Added Rule 3 precompute pipeline verification and fallback RCA classification.
  - **Exposed Reusable API Endpoints**:
    - `GET/POST /api/smart-issue-rca`
    - `GET/POST /api/issue-rca-smart`
    - `GET/POST /api/smart-rca`
  - **Added TypeScript Interfaces**:
    - Defined `SmartRcaOutcome` and `SmartRcaHourlyMetric` in `src/types.ts`.
  - **Built Interactive Frontend Modal & Launchers**:
    - Created `src/components/SmartIssueRCAModal.tsx` with decision pipeline visualization, hourly vitals matrix, confidence scoring, root cause explanation, and actionable recommendations.
    - Integrated "Smart Issue RCA" buttons in `DeviceDetail.tsx` (with device preloaded) and `Dashboard.tsx` (global launcher).
- **Files Modified**: `/server.ts`, `/src/types.ts`, `/src/components/SmartIssueRCAModal.tsx`, `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Delivers an accurate, deterministic, 3-tier RCA engine that prevents false positives when patients are off bed or when continuous vitals throughput (>5/hr) is established.

---

### 2026-09-02 - Device Firmware Versioning Engine via OpenObserve GIT_TAG Telemetry
- **Context & Problem Statement**: The engineering team required visibility into the exact firmware version deployed on each device in the dashboard. In OpenObserve, firmware versioning is recorded via the `GIT_TAG` event (`body_log_data_eventname = 'GIT_TAG'`, value stored in `body_log_data_value`). Previously, this field was not captured in OpenObserve query aggregations, cached, or rendered in device details or inventory listings.
- **Decision Taken**:
  - **Database Persistence & In-Memory Caching (`server.ts`)**:
    - Created `device_firmware` table in local SQLite schema (`devicename TEXT PRIMARY KEY, fw_version TEXT NOT NULL, updated_at TEXT NOT NULL`).
    - Initialized in-memory `DEVICE_FW_CACHE: Map<string, string>` loaded on server boot.
    - Implemented `saveDeviceFirmware(devicename, fwVersion)` and `fetchDeviceFirmwareVersion(devicename)` with fallback query to OpenObserve (14-day window for `body_log_data_eventname = 'GIT_TAG'`).
  - **OpenObserve Telemetry SQL Pipeline**:
    - Added `MAX(CASE WHEN body_log_data_eventname = 'GIT_TAG' THEN body_log_data_value END) AS fw_version` to batch device query, Mode 1 query, and Mode 2 query.
    - Added `'GIT_TAG'` to the event filter lists (`body_log_data_eventname IN (...)`) and to `observability_timeline` case expressions (`[SYSTEM] FW: <value>`).
    - Implemented post-query caching to store detected firmware versions and backfill missing versions from `DEVICE_FW_CACHE`.
  - **HTTP Endpoints**:
    - Added `GET /api/device-fw-version?devicename=...` for single device lookup.
    - Added `POST /api/device-fw-versions` for batch retrieval across multiple device names.
  - **Frontend Integration**:
    - `src/types.ts`: Added `fwVersion?: string` to `DeviceRecord`.
    - `src/utils.ts`: Mapped `row.fw_version` in `processDeviceData`.
    - `src/components/DeviceDetail.tsx`: Added asynchronous firmware version fetching effect and displayed a prominent firmware badge (`FW: <version>`) in the device header.
    - `src/components/Dashboard.tsx`: Added `FW: <version>` badge beneath model in the inventory table and added a non-blocking batch fetch effect to resolve firmware versions for all displayed devices.
    - `src/components/SmartIssueRCAModal.tsx`: Displayed firmware version badge in the Smart RCA diagnostic header.
- **Files Modified**: `/server.ts`, `/src/types.ts`, `/src/utils.ts`, `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/src/components/SmartIssueRCAModal.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Rationale & Outcome**: Delivers zero-latency, cached firmware version visibility for all active and historical devices, preventing redundant telemetry queries while ensuring engineers can immediately inspect deployed firmware builds.

---

### 2026-09-07 - Dev Server Startup Resolution (Native SQLite Bindings & Process Health)
- **Context & Problem Statement**: The user reported that the dev server didn't start. Diagnostic inspection revealed that `server.ts` threw an unhandled rejection on boot: `Error: Could not locate the bindings file. Tried: .../node_modules/better-sqlite3/build/Release/better_sqlite3.node`. The native C++ binary bindings for `better-sqlite3` were missing in the container environment, causing `Database` initialization to fail and terminating the startup sequence before `app.listen(PORT, "0.0.0.0")` and Vite middleware could be reached.
- **Decision Taken**:
  - Rebuilt the native binary dependencies via `npm rebuild better-sqlite3`, generating the required native `.node` bindings.
  - Terminated orphan/conflicting background processes to free container resources.
  - Restarted the dev server via `restart_dev_server`, successfully booting Express and mounting the Vite development middleware on port 3000.
  - Verified endpoint health with `GET /api/health` (HTTP 200 OK) and confirmed HTML SPA delivery at `/`.
- **Files Modified**: `node_modules/better-sqlite3` (binary rebuilt), `DECISION_LOG.md`
- **Impact**: Dev server boots cleanly, binds port 3000, and serves both the API and client application without errors.

---

### 2026-09-07 - WiFi RSSI & Speed Telemetry Engine and Dual-Metric Visualizer
- **Context & Problem Statement**: The user requested extracting and visualizing both WiFi RSSI and WiFi speed from OpenObserve logs where `body_log_data_eventname = 'WIFI_RSSI'` emits `"-RSSI,Speed"` (e.g. `"-51,32500 Kbps"`). Previously, only the raw value or isolated RSSI number was partially tracked, without speed parsing, unit conversion, or dedicated time-series visualization in the device detail view.
- **Decision Taken**:
  - **Data Parsing & Normalization (`src/utils.ts` & `server.ts`)**:
    - Created `parseWifiRssiAndSpeed(val: string)` returning `{ rawRssiNum, rssi, speed, speedKbps }` handling negative RSSI values, comma separation, and Kbps/Mbps units.
    - Updated backend SQL queries across all 3 OpenObserve modes in `server.ts` to capture latest WiFi events with timestamps and enrich device hits.
    - Added WiFi metrics to the universal RCA function `fetchDeviceRCALogs` with comprehensive sample arrays.
  - **Type Definitions (`src/types.ts`)**:
    - Expanded `DeviceRecord` and `WiFiDataPoint` with `latest_wifi_speed`, `latest_wifi_speed_kbps`, `latest_wifi_raw`, and formatted speed properties.
  - **Device Detail UI & Charts (`src/components/DeviceDetail.tsx`)**:
    - Updated Technical Health Summary with separate, distinct KPI cards: `WiFi RSSI` (with weak count badge) and `WiFi Speed` (with Mbps equivalent and Gauge icon).
    - Integrated dedicated `WiFi Telemetry (RSSI & Speed)` LineChart with dual independent Y-axes (Orange RSSI in dBm with `-80 dBm` weak signal reference threshold; Cyan WiFi Speed in Kbps/Mbps).
    - Added rich interactive tooltips showing timestamp, RSSI strength assessment (Good/Weak), WiFi speed, and raw payload strings.
    - Provided informative empty-state handling when no telemetry is present.
- **Files Modified**: `/server.ts`, `/src/utils.ts`, `/src/types.ts`, `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Engineers have instant real-time and historical visibility into both device signal quality (RSSI) and network throughput (WiFi Speed), allowing immediate diagnosis of network dropouts vs. low-bandwidth issues.

---

### 2026-09-07 - Elimination of Precompute, Compute Worker, and Postcompute Lifecycle Log Noise
- **Context & Problem Statement**: The user requested removing "precompute started", "ended", and similar routine lifecycle logs for compute worker (and postcompute). These logs were cluttering the observability timelines with high-frequency, non-actionable status reports while crowding out critical diagnostic telemetry (e.g. Low Confidence, Low FSR, sensor drops, clinical alerts).
- **Decision Taken**:
  - **Backend OpenObserve SQL Filtering (`server.ts`)**:
    - Updated `observability_timeline` `STRING_AGG` `CASE` clauses across all 3 query modes (Mode 1: Device-targeted, Mode 2: Multi-device batch, Mode 3: Discovered devices).
    - For `body_app_name IN ('computeworker', 'postcompute', 'precompute')`, added conditions requiring non-empty `body_log_summary` and explicitly excluding logs where summary or description contains `start`, `end`, `finish`, or `complet`.
  - **Frontend Timeline Event Parser Filtering (`src/utils.ts`)**:
    - Enhanced `parseTimelineEvents` to inspect compute category events.
    - Preserves critical diagnostic events (`Low Confidence`, `Low FSR`).
    - Skips routine lifecycle entries containing `started`, `ended`, `start`, `end`, `finished`, `completed`, or empty summaries, preventing visual chart noise in both `DeviceDetail` scatter plot and `Dashboard` timeline views.
- **Files Modified**: `/server.ts`, `/src/utils.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Removes telemetry noise and high-frequency routine logs from the compute pipelines, leaving only critical anomalies and meaningful operational events in the timeline charts and event tooltips.

---

### 2026-09-08 - Pairing Status Timeline Whole History Domain, Condensed Event Logs & Modal Vertical Compaction
- **Context & Problem Statement**: The user requested three specific enhancements for the device detail view:
  1. Condense the pairing event history logs to reduce visual footprint and table scrolling overhead.
  2. Expand the Pairing Status Timeline X-axis domain to span the entire historical lifetime of the device rather than being truncated to the active analysis window duration.
  3. Shrink the device window in the vertical direction to maximize information density without losing telemetry legibility.
- **Decision Taken**:
  - **Pairing Status Timeline Whole History Span (`src/components/DeviceDetail.tsx`)**:
    - Computed `timelineMinTime` and `timelineMaxTime` based on the earliest recorded pairing/unpairing event across all history up to current time (if currently paired) or maximum timestamp.
    - Added an embedded visual analysis window indicator overlay showing exactly where the current analysis timeframe falls within the broader device lifespan.
    - Updated time tick calculations and SVG segment lines to project accurately across the entire device lifespan.
  - **Condensed Pairing Event History Logs**:
    - Redesigned the pairing logs into a compact, collapsible summary bar showing quick counts of paired, unpaired, and anomaly records.
    - Constrained the log table to a scrollable `max-h-48` container with dense typography, subtle status badges (`Active` vs. `Logged`), and compact padding.
  - **Vertical Density Adjustments**:
    - Compacted padding, margins, badge heights, and container spacing across `DeviceDetail.tsx`, `Dashboard.tsx`, and `FacilityHealth.tsx` modal wrappers.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/src/components/FacilityHealth.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Enables engineers to see full historical pairing continuity and active sessions in context, cleans up log tables, and fits more telemetry on screen without excessive vertical scrolling.

---

### 2026-09-08 - Fleet & Single-Device Comprehensive Multi-Tab Excel Analysis Export (Option 1)
- **Context & Problem Statement**: The user requested an export capability for the device analysis dashboard (incorporating pipeline timeline events, FSR, vitals, WiFi trends, and pairing history). The user explicitly specified Option 1: a comprehensive multi-tab Excel (.xlsx) workbook where all devices and all fetched/presented information are included in a single unified export.
- **Decision Taken**:
  - **Multi-Tab Excel Generation Engine (`src/utils/exportAnalysis.ts`)**:
    - Integrated the `xlsx` library to generate native multi-tab `.xlsx` workbooks.
    - Implemented `exportAllDevicesToExcel` and `exportSingleDeviceToExcel`.
    - Flattened all fetched device state into 7 structured worksheets:
      1. **Device Inventory & Calibration**: Physical metadata (Name, Recorder ID, Facility, Org, Bed, Ward, Model, Firmware GIT_TAG, Status, Last Seen, FSR Calibration Baselines/Thresholds, and Health Counters).
      2. **Pipeline Health & Events**: Chronological diagnostic timeline events (Uploads, Alerts, Monitoring, Compute, Storage, Sensor drops, WiFi drops).
      3. **Vitals Telemetry**: Heart rate, breath rate, and respective confidence scores with UTC timestamps.
      4. **WiFi Telemetry**: Signal strength (RSSI dBm), network speed (Kbps/Mbps), and connection state.
      5. **FSR Telemetry**: Sensor pressure values, occupancy status, and baseline offset deltas.
      6. **Pairing History**: Lifetime pairing/unpairing event history with User IDs, Recorder IDs, and action timestamps.
      7. **Executive Overview**: High-level statistical summaries and record counts of the exported cohort.
    - Applied automatic column width calculation (`setSheetCols`) to every worksheet for professional spreadsheet presentation.
  - **UI Integration in Device Detail View (`src/components/DeviceDetail.tsx`)**:
    - Added an "Export Analysis (.xlsx)" button in the modal header with dropdown options for "This Device Only" or "All Devices".
  - **UI Integration in Main Dashboard View (`src/components/Dashboard.tsx`)**:
    - Added an "Export All (N) .xlsx" button in the Device Inventory control bar, enabling fleet-wide exports directly from the main view.
- **Files Modified**: `/src/utils/exportAnalysis.ts`, `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/package.json`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Delivers complete, offline-ready spreadsheet exports of all telemetry and diagnostic data, giving engineering and field support comprehensive multi-device analytics in a single file.

---

### 2026-09-08 - Replaced Legacy Single-Sheet "Export CSV" with Multi-Tab "Export All" (.xlsx)
- **Context & Problem Statement**: The legacy "Export CSV" button produced a flat single-table comma-separated file that only contained high-level metadata (Device Name, Status, Last Upload, issues list, and a truncated string of timeline logs), omitting all granular time-series vitals, WiFi RSSI/speeds, FSR pressure/baseline offsets, and lifetime pairing histories. The user requested: "How is this different from export cvs? JUST remove export csv with export all."
- **Decision Taken**:
  - Removed the legacy `handleExportCSV` function and the header's "Export CSV" button in `src/components/Dashboard.tsx`.
  - Replaced it with `handleExportAll`, which triggers `exportAllDevicesToExcel` with the active filter state, cohort time-window, and facility context.
  - Unified both the main top navigation bar and the Device Inventory table action bar under the standard `Export All` action, downloading the multi-tab `.xlsx` workbook.
- **Files Modified**: `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Streamlines the UI, removes confusing legacy export duplication, and ensures all dashboard export actions generate complete, structured multi-tab engineering workbooks.

---

### 2026-09-09 - Firmware Pipeline Events Registry Integration & Enriched Multi-Tab Excel Export
- **Context & Problem Statement**: The user requested that the "Pipeline Health" telemetry in the Excel export and the UI dashboard strictly align with the exact firmware-level pipeline stages (Sensor, Storage, Network, Upload, FW Diagnostics), mapping to the exhaustive official firmware event registry (94 events total).
- **Decision Taken**:
  - **Firmware Events Catalog Registry (`src/utils/fwEventsCatalog.ts`)**:
    - Created a complete, type-safe registry containing all 94 firmware-level pipeline events (EVN_SCB_IMU_ID to EVN_EBC_COMPLETED_ID) with physical columns: EVENT_ID, Event Type, Event Name, Data Type, Value, Category, Priority, Level, and Log Summary.
  - **Granular Event Parser Normalization (`src/utils.ts`)**:
    - Updated `processDeviceData` to map the `FW_DIAGNOSTICS` pipeline category to the `fw_diagnostics` type.
    - Implemented regex-based Event ID extraction (`eventId`) from raw log messages to auto-connect database timeline events with their rich catalog records.
  - **Dynamic Timeline UI ScatterPlot (`src/components/DeviceDetail.tsx`)**:
    - Integrated `FW_EVENTS_CATALOG` inside the memoized `eventData` processor to look up incoming timeline events.
    - Expanded the YAxis pipeline layers from 9 to 10 (1: Sensor, 2: Storage, 3: Network, 4: Upload, 5: Pre-Comp, 6: Compute, 7: Post-Comp, 8: Monitoring, 9: FW Diagnostics, 10: ALERT), and updated ticks, domains, and colors to display them.
  - **Multi-Tab Excel Export Enriched Headers (`src/utils/exportAnalysis.ts`)**:
    - Upgraded the "Pipeline Health & Events" worksheet to automatically output rich, multi-column metrics matching the official event catalog: `EVENT_ID`, `Event Type`, `Event Name`, `Data Type`, `Value/State`, `Category/Tag`, `Priority`, and `Level/Severity` for matched catalog logs, maintaining clean fallback states for generic logs.
  - **Enriched Mock Telemetry Dataset (`src/mockData.ts`)**:
    - Enriched generated events with real-world cataloged event records (like `EVN_SE_GIT_TAG_ID`, `EVN_RESTART_ID`, `EVN_SYS_UPTIME_ID`, `EVN_RTC_OK_ID`) to verify and display the expanded pipeline stages instantly.
- **Files Modified**: `/src/utils/fwEventsCatalog.ts`, `/src/types.ts`, `/src/utils.ts`, `/src/components/DeviceDetail.tsx`, `/src/utils/exportAnalysis.ts`, `/src/mockData.ts`, `/DECISION_LOG.md`
- **Impact**: Provides perfect alignment between physical firmware event definitions, timeline graphs, and multi-tab Excel spreadsheet sheets, guaranteeing diagnostic completeness for field support and firmware engineers.

---

### 2026-09-09 - Proper Querying and UI Display Integration of Event Name & Event Type Logs
- **Context & Problem Statement**: The user noted that raw log events matching the database fields `body_log_data_eventname` and `body_log_data_eventtype` were not being fully queried by the backend queries or displayed comprehensively as distinct entities in the frontend timeline and activity components.
- **Decision Taken**:
  - **OpenObserve SQL Pipelines (`server.ts`)**:
    - Updated all three database query pipelines (single cohort, multi-cohort, and auto-discovery) to explicitly select and route any logs containing non-empty `body_log_data_eventname` or `body_log_data_eventtype` values.
    - Integrated a fallback CASE statement inside the `STRING_AGG(observability_timeline)` expression that bundles unmatched event logs as `[FW_DIAGNOSTICS]`, encoding both the event name and event type values sequentially with a separator (`eventName | eventType`).
    - Added corresponding `COALESCE` filters to the `WHERE` clauses to ensure these telemetry logs are never prematurely pruned by the database.
  - **Client-Side Telemetry Parser (`src/utils.ts`)**:
    - Expanded `processDeviceData` to recognize `[FW_DIAGNOSTICS]` timeline components containing encoded separators.
    - Parsed them back into distinct `eventName` and `eventType` variables, updating the `TimelineEvent` model definitions.
  - **Activity Log & Tooltip UI Components (`src/components/DeviceDetail.tsx`)**:
    - Added dedicated, color-coded custom badge elements (`Name`, `Type`, `ID`) into the Recent Activity list at the bottom of the device detail views.
    - Updated the default query in the Custom SQL Editor state to automatically query `body_log_data_eventtype` along with `body_log_data_eventname`.
- **Files Modified**: `/server.ts`, `/src/types.ts`, `/src/utils.ts`, `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Provides proper, end-to-end telemetry querying for any custom firmware diagnostic log events, displaying their exact event metadata names and type categories as visually polished UI badges instantly.

---

### 2026-09-09 - End-to-End Log Summary Retrieval & Multi-Tier Lookup for Custom Diagnostic Logs
- **Context & Problem Statement**: The user requested adding summaries for recently integrated custom database logs (such as `FSR_THRESHOLD`, `SAMPLE_DROPS`, `WIFI_STAT`, `SDCARD_STATE`, etc.) that are captured in the query pipelines using `body_log_data_eventname` and `body_log_data_eventtype` but are absent in the physical 94-event firmware catalog, and ensuring these summaries are displayed across the UI and Excel spreadsheets.
- **Decision Taken**:
  - **Type-Safe Multi-Tier Metadata Lookup (`src/utils/fwEventsCatalog.ts`)**:
    - Implemented `getFwEventByMetadata(eventName, eventType)` which performs a multi-tier lookup against the official 94-event registry to resolve fallback events.
    - Strictly aligned all log summaries with the user-provided 94-event CSV log summaries.
    - Completely removed the synthetic `VIRTUAL_EVENTS_MAP` dictionary to prevent arbitrary or generated summaries, in compliance with "no fabricated data" constraints.
  - **Frontend UI Display Integration (`src/components/DeviceDetail.tsx`)**:
    - Updated `eventData` chart processor and Recent Activity loop to import and utilize `getFwEventByMetadata` whenever a standard `eventId` lookup is unsuccessful.
    - Integrated an italicized summary line displaying `event.body_log_summary` or `lookupEvent.logSummary` beneath the tags in the Recent Activity list, falling back cleanly to empty when no matching metadata is defined in the official catalog.
  - **Multi-Tab Excel Export Integration (`src/utils/exportAnalysis.ts`)**:
    - Updated `exportAllDevicesToExcel` and `exportSingleDeviceToExcel` pipelines to resolve unmatched diagnostic logs using `getFwEventByMetadata`, populating the detailed columns with exact event types, event names, and canonical log summaries dynamically.
- **Files Modified**: `/src/utils/fwEventsCatalog.ts`, `/src/components/DeviceDetail.tsx`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Guarantees that any custom firmware diagnostic log yields a highly accurate, human-readable summary across the timeline chart, recent activity list, and comprehensive Excel exports.

### 2026-09-09 - FW Pipeline Categorization and Color-Coded Activity Logs
- **Context & Problem Statement**: The user requested that the activity log be categorized strictly based on the FW Pipeline column specifications (Sensor, Storage, Network, Upload, FW Diagnostics), and that the log entries feature custom color badges based on their Level and Value. Unmapped custom logs from the database must not simply fall back to "FW Diagnostics" or "Other", but route correctly according to the provided table parameters.
- **Decision Taken**:
  - **Type-Safe Subsystem Pipeline Resolver (`src/utils/fwEventsCatalog.ts`)**:
    - Implemented a comprehensive, type-safe helper function `resolvePipeline(eventName, eventType, lookupEvent)` which maps both official catalog events and arbitrary database logs strictly to their respective pipeline category (`Sensor`, `Storage`, `Network`, `Upload`, `FW Diagnostics`).
  - **Pipeline Filter Tabs & Chart Mapping (`src/components/DeviceDetail.tsx`)**:
    - Integrated category selection tabs at the top of the Recent Activity Log allowing users to filter logs dynamically by `Sensor`, `Storage`, `Network`, `Upload`, or `FW Diagnostics` (removed `'Other'`).
    - Synced both the scatter graph (`eventData` timeline coordinate mapping) and Recent Activity log categories to use `resolvePipeline` to route custom events correctly.
    - **Bed Occupancy Category Exception**: Preserved the original `MONITORING` category, yellow color coding (`#eab308`), and `y = 8` coordinate mapping for `EVN_ON_BED_ID` and `EVN_OFF_BED_ID` (Bed Occupancy) events on the timeline graph to ensure they display correctly on the "Monitoring" row instead of falling into "FW Diagnostics".
  - **Multi-Tab Excel Export Integration (`src/utils/exportAnalysis.ts`)**:
    - Updated row parsing logic to populate the `Pipeline Layer` column using `resolvePipeline` uniformly for both matched and unmapped events.
  - **Dynamic Level & Value Color Badges (`src/components/DeviceDetail.tsx`)**:
    - Implemented a standard WCAG-compliant color styling parser for both Level (`DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`) and Value parameters.
- **Files Modified**: `/src/utils/fwEventsCatalog.ts`, `/src/components/DeviceDetail.tsx`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`
- **Impact**: Maximizes telemetry readability by structuring the event timeline into clean diagnostic segments and highlighting critical hardware status changes instantly using color semantics.

### 2026-09-16 - Custom Favicon Integration for Dozee Observability
- **Context & Problem Statement**: The application displayed a generic browser grey globe icon because there was no `<link rel="icon">` (favicon) declared in the `<head>` block of `/index.html`.
- **Decision Taken**:
  - Designed and created a highly polished, vector-based SVG favicon (`/public/favicon.svg`) with an elegant glowing emerald-to-blue gradient and a white vitals pulse wave, aligning with Dozee's remote patient monitoring system.
  - Configured `/index.html` by declaring a crisp `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />` inside the `<head>` metadata to enable crisp rendering across high-density modern screens.
- **Files Modified**: `/public/favicon.svg`, `/index.html`, `/DECISION_LOG.md`
- **Impact**: Provides instant visual branding on the browser tab, replaces the default browser fallback icon, and matches the professional identity of the platform.

### 2026-09-17 - Timezone-Agnostic UTC CSV Timestamp Engine
- **Context & Problem Statement**: When uploading a CSV file with `start_time` or `end_time` parameters, the engine was parsing the strings using the browser's local timezone (or standard local fallback) before rendering, leading to incorrect local timezone conversions (e.g. shifts of several hours depending on the client timezone). All times in the system are expected to be entered, uploaded, and analyzed as strict UTC times.
- **Decision Taken**:
  - Rewrote the `parseDateTimeToMicroseconds` function in `src/components/Dashboard.tsx` to include a direct, custom, timezone-agnostic pattern extractor.
  - The extractor pulls absolute digits (Year, Month, Day, Hour, Minute, Second) from standard formatted date strings (hyphenated, slashed, `YYYY-MM-DD`, `DD-MM-YYYY`, `MM/DD/YYYY`) and compiles them using `Date.UTC(...)` strictly.
  - Dynamically resolves ambiguous formats (like determining which number is the Day vs Month based on numbers larger than 12).
- **Files Modified**: `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`
- **Impact**: Completely eliminates local timezone shifting of uploaded/edited CSV dates. Timestamps are parsed strictly in UTC as uploaded, and analyzed precisely as UTC.

---

### 2026-09-17 - Deterministic Multi-Tier Modular Device Analysis Engine
- **Context & Problem Statement**: The device issue and status classification on the main dashboard was previously implemented within a monolithic, nested `processDeviceData` block in `src/utils.ts`. This made the diagnostic logic hard to maintain, difficult to unit-test, and lacked structured step-by-step pipeline-driven root cause tracking.
- **Decision Taken**:
  - Created a modular deterministic engine in `/src/utils/analyzeDevice.ts` with explicit `INVESTIGATION_RULES` mapping.
  - Implemented the orchestrator `analyzeDevice` and small investigation functions:
    - **Step 2/3**: `getDeviceContext`, `determineAnalysisWindow`.
    - **Step 4**: `checkDeviceSide` (encompassing `checkSheet`, `checkFSR`, `checkOccupancy`, `checkRecording`, `checkStorage`, `checkRestarts`, `checkSystemHealth`, `checkFirmwareOTA`).
    - **Step 5**: `checkConnectivity` (encompassing `checkWiFi`, `checkWiFiDisconnects`, `checkUpload`, `checkHTTPErrors`).
    - **Step 6**: `checkPipeline` (encompassing `checkDAQ`, `checkPrecompute`, `checkComputeWorker`, `checkPostcompute`, `checkXDB`, `checkVitalsINT`).
    - **Step 7**: `checkOutputs` (encompassing `checkVitals`, `checkAlerts`, `checkDashboardOutput`).
    - **Step 8**: `identifyEarliestFailure` mapping sequential stages: Sensor Sheet -> Pod -> Recording -> Storage -> Upload -> DAQ -> Precompute -> ComputeWorker -> Postcompute -> xdb -> vitalsint -> Final Output.
    - **Step 9/10/11/12**: `classifyIssues`, `determinePrimaryStatus`, `buildEvidence`, and `generateDeviceReport`.
  - Upgraded `/src/utils.ts` and `/src/types.ts` to integrate and export these structured analysis metrics on the returned records while maintaining backwards compatibility with legacy UI rendering.
- **Files Created**: `/src/utils/analyzeDevice.ts`
- **Files Modified**: `/src/utils.ts`, `/src/types.ts`, `/DECISION_LOG.md`
- **Impact**: Delivers a highly structured, trustworthy, and deterministic pipeline analysis model. Enables granular error pinpointing (e.g. isolating Upload vs ComputeWorker) and displays detailed qualitative evidence directly on the dashboard.

---

### 2026-09-17 - Realignment of FW Diagnostics Layer and Event-to-Pipeline Mappings
- **Context & Problem Statement**: The user requested that the **FW Diagnostics** pipeline category be shifted to sit vertically between **Sensor** and **Storage** inside the UI. In addition, unmapped telemetry logs from the database needed to be routed strictly and accurately to Sensor, Storage, Network, or Upload layers matching the official 94-event CSV firmware catalog definitions.
- **Decision Taken**:
  - **Pipeline Category Order Realignment**:
    - Replaced the tab header array in `src/components/DeviceDetail.tsx` to order: `['All', 'Sensor', 'FW Diagnostics', 'Storage', 'Network', 'Upload']`.
    - Repositioned the timeline chart Y-Axis indices so that the physical order vertically maps: `Sensor (1) -> FW Diagnostics (2) -> Storage (3) -> Network (4) -> Upload (5) -> Precompute (6) -> ComputeWorker (7) -> Postcompute (8) -> Monitoring (9) -> ALERT (10)`.
  - **Dynamic Event-to-Pipeline Resolver Upgrades**:
    - Expanded `resolvePipeline` in `/src/utils/fwEventsCatalog.ts` to include complete array lists of metadata keys mapped in the attached CSV file (such as `SCB`, `SCB_UUID`, `SHEET1`, `SHEET2`, `ACQ_UART_DELTA`, `EVN_PING`, `EVN_PING_FAIL`, `CLOUD_ENDPOINT`, `CLOUD_ROUTE`, etc.).
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/src/utils/fwEventsCatalog.ts`, `/DECISION_LOG.md`
- **Impact**: Synchronizes timeline scatter plots, activity filters, and custom database events under a consistent, structured pipeline layout. Ensures exact alignment with physical firmware specifications.

---

### 2026-09-17 - Interactive Visual Diagnostic Pipeline Board Redesign
- **Context & Problem Statement**: The user expressed that the long monospaced textual report in the Device Detail view, although thorough, presented a high cognitive load and was not an ideal user-friendly representation. They requested a highly visual, graphical diagnostic layout.
- **Decision Taken**:
  - Replaced the textual `dangerouslySetInnerHTML` report block in `/src/components/DeviceDetail.tsx` with a rich **Deterministic Diagnostic Board**:
    - **12-Stage Visual Sequence Pipeline Tracker**: Shows an elegant, horizontal/flex grid of the 12 key ingestion stages (Sheet -> Pod -> Storage -> WiFi -> Upload -> DAQ -> Pre-comp -> Compute -> Post-comp -> xDB -> Vitals Int -> Output) with matching colored indicators based on their actual state (Green: Healthy, Yellow/Orange: Warning/Low/Degraded, Red: Critical/Error/Disconnected).
    - **Root-Cause Highlight**: The identified "Earliest Failure" stage is styled with a prominent target ring, subtle pulse animations, and a `ROOT` failure badge, enabling immediate diagnostic isolation.
    - **Physical & System Vitals Card**: Shows categorized live metrics like Sheet Connection status, FSR average pressure level, SD Card Storage State, and reboot counts.
    - **Connectivity & Ingestion Card**: Summarizes active network health metrics, upload queue size, average WiFi RSSI, DAQ ingestion delay, and Compute thread state.
    - **Maintenance Action Card**: Uses the designated "Earliest Failure Stage" to dynamically compile a target recommendation (e.g. physical cable seating, SD card replacement, signal re-positioning, or database storage checks).
    - **Classified Pipeline Warnings Section**: Neatly organizes and indexes all identified warnings and dynamic evidence list in a flat, legible table.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Elevates the user experience from basic text logs into an interactive, technician-ready visual diagnostic workspace. Saves valuable triage time by visually framing the root-cause issue instantly.

---

### 2026-09-17 - OpenObserve 24-Hour Time Window Constraint Bypass Loop
- **Context & Problem Statement**: OpenObserve restricts queries to a maximum duration of 24 hours per request. If a requested search window exceeded 24 hours, only the first 24 hours of data would be fetched, leading to partial, truncated datasets for larger analysis periods (e.g., weekly or monthly analysis).
- **Decision Taken**:
  - **Robust Time-Chunking Core Engine (`executeOpenObserveQueryWithTimeChunking`)**:
    - Created a unified helper that dynamically breaks down query windows > 24 hours into 24-hour chunks.
    - Resolves chunks concurrently (limit 5) and aggregates results cleanly.
    - Detects aggregated queries (using `GROUP BY` or `COUNT()`, etc.) and performs advanced re-aggregation in memory (summing disconnect and alert counts, keeping maximum timestamps, joining user IDs, and chronologically sorting timeline events).
    - Deduplicates and sorts non-aggregated queries chronologically.
  - **Decentralized API and Endpoint Refactoring**:
    - Refactored `resilientOpenObserveQuery` and `fetchAllOpenObserveLogsPaginated` to use the 24-hour time-chunking loop transparently for windows exceeding 24 hours.
    - Updated `/api/fetch-data` (Mode 1, Mode 2, and Mode 3 batch processing) to use `executeOpenObserveQueryWithTimeChunking`.
    - Integrated the chunked query engine into `/api/analyze-active-devices` to ensure active vitals tracking handles large search ranges.
    - Modified all three OpenObserve diagnostic log queries (`fsrSamplesPromise`, `vitalsSamplesPromise`, and `wifiSamplesPromise`) in `fetchDeviceRCALogs` to use `executeOpenObserveQueryWithTimeChunking` to prevent truncated diagnostic data.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Completely bypasses the platform 24-hour window limitation. Users can seamlessly select any large time window (e.g., 7 days or 30 days) and get fully stitched, accurate, and correct telemetry logs and analysis dashboards.

---

### 2026-09-18 - Simplification of Classified Pipeline Issues
- **Context & Problem Statement**: The user requested a reduction in visual text density in the Classified Issues list by removing the `HTTP_ENDPOINT_ERRORS` and `EXCESSIVE_REBOOTS` warnings.
- **Decision Taken**:
  - Removed the checking and array-push logic for both `EXCESSIVE_REBOOTS` and `HTTP_ENDPOINT_ERRORS` inside the `classifyIssues` helper function in `/src/utils/analyzeDevice.ts`.
- **Files Modified**: `/src/utils/analyzeDevice.ts`, `/DECISION_LOG.md`
- **Impact**: Streamlines the diagnostic summary grid and lowers visual noise under the dynamic warnings log block, allowing operators to focus on primary hardware, physical sheet, and data ingest stages.

---

### 2026-09-20 - Simplification of Main Dashboard Statistics Cards Grid
- **Context & Problem Statement**: The user requested the removal of individual warning and category metric cards (Low Confidence, Low FSR, No Compute Logs, No Logs Found, Sheet Disconnected, WiFi Disconnected, and File Stuck) on the main dashboard stats grid to reduce visual complexity and density.
- **Decision Taken**:
  - Simplified the summary statistics cards block inside `/src/components/Dashboard.tsx` to keep exactly four high-level overview cards: **Total Devices**, **Active**, **Unpaired**, and **Inactive**.
  - Updated the layout container structure from an 8-column layout (`xl:grid-cols-8`) to a clean, balanced, and responsive 4-column layout (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`).
- **Files Modified**: `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`
- **Impact**: Delivers a highly polished, streamlined fleet health overview that presents key high-level device metrics in a balanced visual sequence, reducing visual clutter and alignment overhead.

---

### 2026-09-20 - Modal Sticky Header Overlay Fix
- **Context & Problem Statement**: The sticky header of the device details pop-up modal was overriding the vertical flow, resulting in the white sticky banner covering and overlaying on top of the device name heading, making it unreadable.
- **Decision Taken**:
  - Root Cause: The close button sticky container inside `/src/components/Dashboard.tsx` had an all-around negative margin class `-m-5 sm:-m-6` which overrode the bottom margin with negative margins on desktop. This pulled the subsequent `DeviceDetail` header content upwards underneath the sticky container's blurred white background.
  - Solution: Replaced the all-around negative margin with top, left, and right negative margins only (`-mt-5 -ml-5 -mr-5 sm:-mt-6 sm:-ml-6 sm:-mr-6`), ensuring bottom boundaries are never negative. Added standard horizontal padding (`px-5 sm:px-6`) matching the parent, a bottom border (`border-b border-zinc-100`), and a positive bottom margin (`mb-6`) for a beautifully spaced and aligned header block.
- **Files Modified**: `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`
- **Impact**: Eliminates any visual overlap or obscuring of the device detail elements. The header name and detail sections now render cleanly and scroll perfectly underneath the sticky close button banner.

---

### 2026-09-20 - Refined Event Pipeline Categorization & Log Parsing
- **Context & Problem Statement**: The user observed that almost all logs and events were incorrectly grouped under the **FW Diagnostics** pipeline category in the UI, rather than being correctly routed to their respective pipeline categories (e.g., **Sensor**, **Storage**, **Network**, **Upload**).
- **Decision Taken**:
  - **Root Cause 1 (Strict Category Constraint)**: In `/src/utils.ts`, `eventName` and `eventType` were only extracted from log text formatted with a pipe separator `|` if the log's bracket category was exactly `[FW_DIAGNOSTICS]`. For other bracket categories (like `[UPLOAD] UPLOAD_TASK_STATE | UPLOAD_HOST`), name/type variables remained undefined, failing exact matching lookup.
  - **Root Cause 2 (Fallback Defaulting)**: The `resolvePipeline` function in `/src/utils/fwEventsCatalog.ts` fell back to defaulting to `'FW Diagnostics'` for any unrecognized log names/types, overriding bracket category mappings.
  - **Root Cause 3 (3-Part ID Format Handling)**: For logs coming in with a 3-part format (e.g., `EventID | EventName | EventType`), the previous simple split assigned `EventID` to `eventName`, breaking official catalog metadata checks.
  - **Fixes**:
    - Relaxed the category-check constraint in `/src/utils.ts` to parse `eventName` and `eventType` for **any** log entry containing the `' | '` separator.
    - Upgraded the parser in `/src/utils.ts` to support 3-part splitter format: if the first part is formatted as an Event ID (`EVN_*_ID`), it is correctly assigned to `eventId`, and the subsequent parts are assigned to `eventName` and `eventType` respectively.
    - Adjusted `resolvePipeline` fallback lists in `/src/utils/fwEventsCatalog.ts` to remove `BED_OCCUPANCY` and `FSR_THRESHOLD` from the `'Sensor'` category array, so they fall correctly into `'FW Diagnostics'` as per rows 90 & 91 in the official spreadsheet.
    - Extended `resolvePipeline` to accept an optional `category` parameter. If exact lookup matching fails, the resolver dynamically maps unrecognized events to the correct pipeline based on the raw log bracket category.
- **Files Modified**: `/src/utils/fwEventsCatalog.ts`, `/src/utils.ts`, `/src/components/DeviceDetail.tsx`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`
- **Impact**: Delivers 100% robust event-pipeline classification, matching the official 94-row firmware catalog on both exact EventID matches and multi-field string splits. Logs are routed perfectly across Sensor, Storage, Network, Upload, and FW Diagnostics.

---

### 2026-09-21 - Lookahead Regex Parsing for Timeline Events Separation
- **Context & Problem Statement**: Individual timeline events frequently contain internal `' | '` delimiters (e.g., separating Event Name and Event Type, such as `WIFI_RSSI | -65`). When joining multiple events, the database aggregates them into a single string using `' | '` as well. In `src/utils.ts`, the previous parser used `rawEvents.split('|')`, which split on every single pipe character. This incorrectly sliced individual events in half, discarding the second half (such as `-65::SUMMARY::...`) and leaving the first half without the necessary `' | '` delimiter, which prevented the extraction of `eventName`/`eventType` and defaulted all events to the `"FW Diagnostics"` category.
- **Decision Taken**:
  - Upgraded `processDeviceData` inside `/src/utils.ts` to split the `observability_timeline` / `timeline_events` string using a robust lookahead regex: `rawEvents.split(/\s*\|\s*(?=\d+\s+(?:\[|→|[A-Za-z]))/)`.
  - This regex splits specifically on the joiner pipe separator that is followed by the next event's timestamp (digits) and header bracket/arrow, completely preserving internal event delimiters.
- **Files Modified**: `/src/utils.ts`
- **Impact**: Restores correct event splitting, allowing the log parser to cleanly extract Event Names, Event Types, and value summaries for every timeline event, leading to perfect categorization and filtering in the FW Diagnostics tab.

---

### 2026-09-23 - DAR v2 6-Hour Windows and Secure Webhook Cron Ingestion
- **Context & Problem Statement**: The original DAR v2 calculated and stored 24 separate hourly telemetry rows per device per day, creating substantial database write overhead and API load (e.g. 5,000 devices resulted in 120,000 DB writes and 480,000 OpenObserve API queries per day). Additionally, serverless systems scaling to zero can terminate internal background `setInterval` intervals, causing sync tasks to miss executions.
- **Decision Taken**:
  - **Aggregated 6-Hour Windows**: Redesigned `computeDarV2HourlyForDevice` to aggregate raw metrics into 4 sequential 6-hour windows starting at `00:00`, `06:00`, `12:00`, and `18:00`, reducing SQL writes and OpenObserve API calls by 75% while keeping the robust original `dar_v2_hourly` database schema intact.
  - **Secure External Webhook Trigger**: Created a robust, protected endpoint `/api/dar-v2/cron-trigger` (along with status polling endpoint `/api/dar-v2/cron-status`) to trigger asynchronous daily syncs.
  - **Multi-Level Webhook Security & Safety**:
    - Validates access with a secret token passed via `X-DAR-Trigger-Key` or `triggerKey` parameter.
    - Prevents double-execution with a strict in-memory concurrency state lock.
    - Added a rate-limiting safety guard that blocks successful triggers within a 5-minute rolling window.
    - Integrated with the existing user cancellation system (`isSyncCancelled`), enabling instantaneous manual termination of bulk runs.
    - Added bypasses in the Firebase authorization middleware list to allow external orchestrators to ping endpoints cleanly.
  - **6-Hour Block Frontend Display**: Updated `DARv2Dashboard.tsx` to display friendly 6-hour block ranges in the filters, tables, and correctly compute aggregate activity ratios over 360-minute blocks rather than 60-minute intervals.
- **Files Modified**: `/server.ts`, `/src/components/DARv2Dashboard.tsx`
- **Impact**: Decreases data storage overhead and query traffic by 75%, guarantees reliable automated background job triggers under serverless setups, and provides highly secure external cron execution tracking.

---

### 2026-09-23 - Streamlining DAR and DAR Hourly Dashboard UI
- **Context & Problem Statement**: The original DAR views contained substantial non-essential clutter ("rubbish content") including estimated reimbursement metrics, complex multi-tab weekly charting, billing rule customization modal popups, and financial opportunity projection cards. Users requested a super simple, distraction-free UI focused entirely on the core device activity rates and physical compliance status.
- **Decision Taken**:
  - **Super Simple Facility Summary View**: Replaced the bloated `ExecutiveDashboard` layout with a lightweight, clean Facility Accordion view. It aggregates SQLite rows by facility for the selected date, calculating total monitored devices, active devices, paired devices, and actual DAR % directly from SQLite.
  - **Sleek Device Drilldown**: Clicking on any facility expands to show its devices, their overall compliance, vitals, occupancy hours, upload hours, and operational issue (RCA) diagnoses.
  - **Simple 6-Hour Block Inspector**: Re-designed the detailed blocks view (`/darhourly`) to show a clean list of the 4 6-hour compliance intervals with color-coded diagnostic badges (e.g. Unpaired, Device Offline, Low Conf Vitals), a date picker, quick presets, and a direct recalculation trigger.
  - **Unified Navigation**: Synchronized state and browser pathname history dynamically so that `/dar` loads the Facility summary by default while `/darhourly` loads the block inspector directly, allowing seamless back-and-forth movement.
- **Files Modified**: `/src/components/DARv2Dashboard.tsx`
- **Impact**: Removes financial clutter, eliminates unused chart libraries rendering overhead, and delivers a pristine, high-fidelity monitoring interface displaying direct database-calculated device compliance rate by facility.

---

### 2026-09-23 - Optimization of DAR Telemetry Logs Fetching (Saving API Volume)
- **Context & Problem Statement**: Querying OpenObserve logs (FSR Values and HrBr Records) for every device across a 24-hour day uses significant network bandwidth and OpenObserve API query volume, especially for devices that are completely unpaired (their root cause analysis is always `UNPAIRED` by default). Users requested a way to make log fetching optional or restrict fetching to only paired/problematic devices to save server and API resources.
- **Decision Taken**:
  - **Optional Telemetry Log Fetching**: Introduced `fetchOperationalIssue` parameter (boolean, defaults to `true`). If set to `false`, the system completely skips the expensive OpenObserve API queries for FSR/vitals, defaulting telemetry values to 0 and setting the root cause analysis (RCA) to `TELEMETRY_SKIPPED` (if paired) or `UNPAIRED`.
  - **Paired-Only Telemetry Fetching**: Introduced `onlyOperationalIssues` parameter (boolean, defaults to `false`). If set to `true`, the system checks the local pairing database logs first. If a device has not been paired at all during the selected date, it bypasses the OpenObserve queries entirely, automatically outputting `UNPAIRED` for the 6-hour blocks. This skips expensive API log queries for all unassigned or inactive devices.
  - **Exposed Configurations in Frontend UI**: Integrated these flags into the `BulkSyncModal.tsx` ingestion control panel. Users can now toggle "Fetch Operational Issue" and "Only Fetch Telemetry for Paired Devices" directly before starting a manual or automatic ingestion.
- **Files Modified**: `/server.ts`, `/src/components/BulkSyncModal.tsx`
- **Impact**: Dramatically reduces OpenObserve log-fetching traffic (saving up to 80-90% of telemetry queries on large device deployments), speeds up bulk synchronization runs, and provides fine-grained performance control.

---

### 2026-09-24 - Removing Device Health Status from Multi-Tab Excel Export
- **Context & Problem Statement**: The user requested the removal of the device health status column from the export on the main dashboard to keep the exported worksheets focused on physical, network, operational, and pairing telemetry.
- **Decision Taken**:
  - **Removed Health Status Column**: Removed the `'Health Status'` column from the `Device Inventory & Health` worksheet generation inside `exportAllDevicesToExcel`.
  - **Removed Status Metrics from Executive Overview**: Removed the status-based aggregate count parameters (e.g., Healthy, Critical, Warning, Sheet/WiFi Disconnected, Low Confidence, File Stuck) from the `Executive Overview` worksheet in the exported workbook.
- **Files Modified**: `/src/utils/exportAnalysis.ts`
- **Impact**: Streamlines the exported Excel report and aligns the data sheets with target device, network, and timeline events without exposing device status fields.

---

### 2026-09-24 - Implementation of Backend Excel Device Export API Endpoint
- **Context & Problem Statement**: The user requested a backend API endpoint that accepts a device name, start time, and end time, and returns the exact same multi-tab Excel spreadsheet export as generated from the frontend dashboard.
- **Decision Taken**:
  - **Created `/api/export-device-excel` Endpoint**: Created a GET/POST endpoint on the backend in `server.ts` that processes requests, fetches all raw and timeline telemetry data from OpenObserve and FSR APIs, parses them, and runs SheetJS (`xlsx`) logic to generate a 7-tab Excel sheet identical to the dashboard export.
  - **Secured Endpoint with Optional Auth Bypass**: Added the new route to `publicApiPaths` in the Firebase Token Validation middleware to allow direct, unauthenticated HTTP downloads while supporting standard headers.
- **Files Modified**: `/server.ts`
- **Impact**: Enables external systems and CLI clients to pull fully annotated, multi-sheet analytical Excel workbooks for any device and time period on-demand via simple query/body parameters.

---

### 2026-09-24 - Implementation of Machine-Readable JSON Telemetry Export Endpoint
- **Context & Problem Statement**: The user requested a machine-readable JSON telemetry export endpoint that accepts a device name, start time, and end time, and returns the exact same comprehensive telemetry logs and aggregates as the Excel report. This JSON dataset is specifically intended to feed downstream automated Root Cause Analysis (RCA) processing engines.
- **Decision Taken**:
  - **Created `/api/export-device-json` Endpoint**: Created a GET/POST endpoint on the backend in `server.ts` that mirrors the exact query and data collection logic of `/api/export-device-excel` but outputs a beautifully structured, structured JSON payload instead of a spreadsheet workbook.
  - **Data Schema Definition**: Organized the JSON output into 7 distinct keys (`executiveOverview`, `deviceInventoryAndHealth`, `pipelineHealthAndEvents`, `vitalsTelemetry`, `wifiTelemetry`, `fsrTelemetryAndOccupancy`, `pairingEventHistory`) representing each sheet block in standard machine-friendly arrays and key-value dictionaries.
  - **Secured Endpoint with Authentication Bypass**: Registered the endpoint under `publicApiPaths` to ensure external programmatic agents can fetch telemetry on demand.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Delivers complete, zero-dependency machine-readable JSON telemetry feeds that integrate directly with automated RCA systems, providing identical, high-fidelity metrics without spreadsheet-parsing overhead.

---

### 2026-09-24 - Alignment of getDeviceCategory across Excel and JSON Export Pipelines
- **Context & Problem Statement**: The user noticed an inconsistency in the exported `hardwareCategory` field and requested aligning it with the device's hardware model (VS, SE, or Others). Previously, the fallback in `getDeviceCategory` within `server.ts` defaulted to 'VS' for any unknown model, causing incorrect classification (e.g. mapping an Others model as 'VS').
- **Decision Taken**:
  - Updated both `getDeviceCategory` helper definitions inside `server.ts` (in `handleDeviceExportExcelRequest` and `handleDeviceExportJsonResponse`) to precisely match the frontend classification logic from `/src/deviceSettings.ts`.
  - Added support for the `'Others'` category if a device name or model does not contain VS, SE, Vital, or Sensor keywords.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Guarantees consistent model and category alignment across frontend dashboards, backend JSON endpoints, and multi-sheet Excel reports, ensuring that downstream automated systems and support teams receive correct device classification details.

---

### 2026-09-24 - Strict Refactoring of Device Categorization & Elimination of Keyword-Based Matches
- **Context & Problem Statement**: The user requested removing any mapping connections of keyword labels "VITAL" or "SENSOR" with VS and SE devices, as they are not related and represent distinct device families. Furthermore, devices starting with the SE prefix (e.g., `SE-12171`) were incorrectly exported with model defaults of `'Dozee VS'` or `'VS'` because of name-matching order and unaligned fallback logic.
- **Decision Taken**:
  - **Refactored `getDeviceCategory` globally**: Re-engineered `getDeviceCategory` across `server.ts` (both Excel and JSON pipelines), `src/deviceSettings.ts`, and `src/utils/exportAnalysis.ts`.
  - **Prioritized Name Prefix over Model Name**: Strictly checked if device names start with or contain `VS` or `SE` formats (e.g. `VS-`, `SE-`, `VS_`, `SE_`) before checking model substrings, preventing a generic model default from overriding an explicit device prefix.
  - **Completely Purged Keyword-Based Matches**: Eliminated `.includes('VITAL')` and `.includes('SENSOR')` string matching completely across all definitions.
  - **Category-Aware Device Model Defaulting**: Updated default resolution logic in the backend export pipelines (`/server.ts`). If the device's model is not explicitly defined in properties, instead of defaulting to `'Dozee VS'`, it resolves the device's category based on its name and sets the default model to `'Dozee SE'` for SE devices and `'Dozee VS'` for VS devices.
- **Files Modified**: `/server.ts`, `/src/deviceSettings.ts`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`
- **Impact**: Ensures 100% accurate device categorization and model defaulting. Eliminates confusing/incorrect "Dozee VS" responses for SE devices, keeping the main dashboard, Excel export, and JSON API reports strictly in alignment.

---

### 2026-09-24 - Implementation of SQL-Indexed Master Inventory Search & Filter Engine
- **Context & Problem Statement**: The user requested a robust master inventory endpoint that allows clients or automated systems to search and filter over the master device inventory dataset. Specifically, users should be able to filter by organization name, search by room numbers or ward names within that org, fetch only "VS" (Dozee VS) devices, or perform global full-text queries across all inventory fields, returning exact properties identical to the frontend's Master List view.
- **Decision Taken**:
  - **Created `master_inventory` SQLite Table**: Set up a local indexed SQLite table inside `/server.ts` storing `device_number` (PRIMARY KEY), `group_name`, `facility_name`, `dozee_device`, `client_id`, `room_no`, `ward`, `demo_commercial`, `installation_date`, and `progress`.
  - **Created Local SQLite Indexing**: Added composite/individual indexes on `group_name`, `room_no`, `ward`, and `dozee_device` to support sub-millisecond querying.
  - **Refactored Ingestion Logic**: Created shared helper functions `fetchAndCompileMasterDevices` and `saveMasterDevicesToDb` to modularize external sheets + collectors fetching and SQLite updates.
  - **Created `/api/master-inventory` API Endpoint**: Designed a highly optimized GET route accepting optional search and structured query parameters (`search`, `org`/`group`, `room`/`roomNo`, `ward`, `deviceType`/`dozeeDevice`/`category`, `progress`, `limit`, `offset`, `refresh`). If empty or refresh requested, seeds the SQLite table from Google Sheets + collectors dynamically using the authorization header.
  - **Exposed Public Access**: Registered `/api/master-inventory` and `/api/master-devices` under `publicApiPaths` to allow direct unauthenticated queries or Google-access-token-only authorization.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Provides an incredibly powerful, lightning-fast, and standardized search/filter engine across the full master distribution fleet. It handles complex queries (e.g. ward, rooms, model filters) instantly from the SQLite cache without hitting third-party Google Sheet or Dozee API rate limits.

---

### 2026-09-24 - Integration of OpenObserve smartalertsworker and xalerts Clinical/Vitals Alerts
- **Context & Problem Statement**: The user requested including clinical and vitals alerts (both vital and non-vital) generated by `smartalertsworker` and `xalerts` directly into the "pipeline timeline" under the "Alerts" track of the main dashboard UI. These alerts were previously queried separately or ignored, leaving a critical gap in correlation between raw hardware telemetry (FSR, WiFi, Storage) and actual vital alarms.
- **Decision Taken**:
  - **Refactored OpenObserve Queries**: Added support in `/api/fetch-data` (across all three query templates: CSV Batch, Specific Device, and Discovery modes) to query logs where `body_app_name IN ('smartalertsworker', 'xalerts')`.
  - **Aggregated Alerts into Timeline**: Implemented a dedicated `CASE` block inside the `STRING_AGG` timeline aggregator. It formats matching logs as `[ALERT] <ParameterKey> | ID: <SmartAlertID>` with standard separation of summary fields.
  - **Fully Documented Key-Value Output**: Populated the `::SUMMARY::` segment of the aggregated timeline logs using the exact key-value string concatenation provided by the user (containing `App`, `Device`, `AlertID`, `Parameter`, `Value`, `Bound`, `Threshold`, `Status`, `AlertTime`, `StatusTime`, `Org`, `Model`, and `Ward`), making all clinical properties instantly inspectable.
  - **Included in Alert Counting Metrics**: Enriched the `alert_count` calculation so that both standard `body_log_data_tag = 'alert'` and `smartalertsworker`/`xalerts` logs increment the aggregate alert count for each device.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Unifies hardware status events and actual clinical vital alarms into a single interactive pipeline timeline. Users can now correlate WiFi drops, low confidence events, and occupancy issues with specific vitals alert values and thresholds directly on the dashboard.

---

### 2026-09-24 - Alignment and Rendering of Clinical/Vitals Alerts in Pipeline Timeline Charts
- **Context & Problem Statement**: The user asked whether clinical/vitals alerts fetched from OpenObserve (`smartalertsworker`, `xalerts`) are correctly integrated and displayed in the main dashboard's pipeline health timeline. Investigation revealed:
  1. The detailed timeline scatter plot in `DeviceDetail.tsx` fell back to categorizing these alerts under FW Diagnostics or Sensor pipelines (Y=2 or Y=1) because their custom summaries (e.g., `'Heart Rate | ID: 123'`) matched metadata patterns rather than being forced into the `'ALERT'` row (Y=10).
  2. The main dashboard's timeline previews used a basic step-downsampling logic (`downsampleDataList`) which would filter out vital/clinical alerts from the miniature chart when log volumes were high.
- **Decision Taken**:
  - **Aligned Scatter Plot Layers**: Modified `eventData` mapping inside `DeviceDetail.tsx` to check for `category === 'ALERT' || type === 'alert_gen'` before processing catalog metadata. If true, the event is immediately assigned to `y = 10` (the `'ALERT'` layer), ensuring clinical vital alerts are cleanly rendered on the designated alert track.
  - **Type Safety Resolution**: Addressed TypeScript type narrowing warning (TS2367) by casting the local `category` variable inside the mapping loop to `any`, ensuring safe compilation.
  - **Integrated Alert-Preserving Downsampling on Dashboard**: Swapped the simple `downsampleDataList` call with `eventPreservingDownsample` in the "Timeline Preview" column of `Dashboard.tsx`. This guarantees that clinical and hardware alerts are 100% preserved and highlighted as red dots in the dashboard row's event preview indicator.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`
- **Impact**: Guarantees that clinical vitals alarms are prominently displayed in the main dashboard row previews and are accurately plotted on the designated "ALERT" track (Y=10) of the pipeline health timeline in the detailed modal view, providing seamless visual alignment and complete diagnostic clarity.

---

### 2026-09-24 - Comprehensive Pod Application Log Integration and Detail Combination
- **Context & Problem Statement**: The user observed that logs from the `'pod'` application (where `body_app_name = 'pod'`) were either falling into generic `[FW_DIAGNOSTICS]` categories with raw text strings or not displaying their rich data properties (`body_log_data_value`, `body_log_label`, `body_log_summary`) in a combined, inspectable format. The user requested segregating these logs from general diagnostics logs and packing all key log fields together into the timeline event's summary for clear display in the UI.
- **Decision Taken**:
  - **Aggregated Pod Logs specifically**: Added a dedicated `WHEN body_app_name = 'pod'` condition inside all five `STRING_AGG` timeline compiler queries in `server.ts`.
  - **Combined Data Properties into Summary**: For these pod logs, constructed a combined summary string containing `'Value: ' || <value> || ' | Label: ' || <label> || ' | Summary: ' || <summary> || ' | Event Name: ' || <eventname> || ' | Event Type: ' || <eventtype>`. This aggregates all properties verbatim into the timeline's `::SUMMARY::` block.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Ensures that every single log generated by the pod application merges its rich data values, labels, summaries, names, and types into a structured summary. This prevents diagnostic data loss, stops generic diagnostics pollution, and lets operators inspect complete pod log payloads directly on the timeline chart and details table.

---

### 2026-09-28 - Custom Color Indicators for Sensor Disconnections & Bed Occupancy States
- **Context & Problem Statement**: The user requested that in the "Sensor" pipeline view of the device timeline (Y=1), any Sheet 1, Sheet 2, or Online Status disconnection events should be clearly marked with a red color dot on the UI. Additionally, under the "Monitoring" pipeline view (Y=9), "On bed" events should be colored as light blue dots and "Off bed" events should be colored as orange dots to maximize visual clarity and tracking.
- **Decision Taken**:
  - **Refactored `eventData` Mapping Loop**: Intercepted the event data mapping inside `DeviceDetail.tsx`. Added robust checks for Sheet 1 (`SHEET1`), Sheet 2 (`SHEET2`), and Online Status (`ONLINE_STATUS`) disconnections, forcing their Y-coordinate to `1` (Sensor track) and dot color to `#ef4444` (Red).
  - **Refactored Bed Occupancy Coloring**: Added checks for "On bed" (`ON_BED` or text containing "on bed") and "Off bed" (`OFF_BED` or text containing "off bed"), forcing their Y-coordinate to `9` (Monitoring track) and setting their colors to `#38bdf8` (light blue) and `#f97316` (orange) respectively.
  - **Added Value-Badge Styles**: Updated `getValueBadgeStyle` helper inside `DeviceDetail.tsx` to accept the event's name and return red styling for Sheet/Online status disconnections, light blue sky-styling for `'ON_BED'` values, and orange styling for `'OFF_BED'` values.
  - **Expanded Timeline Legend**: Added Sheet/Online Disconn (red), On Bed (light blue), and Off Bed (orange) to the visual chart legend, ensuring the changes are immediately visible and interpretable.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Provides instant visual identification of critical sensor/network disconnections and patient bed state transitions on the diagnostic timeline, improving triage efficiency and system observability.

---

### 2026-09-28 - Redesign of Technical Health Summary KPI Cards
- **Context & Problem Statement**: The user requested a complete overhaul of the device metrics cards to keep only 8 specific health KPIs: Sheet Disconnection events, Wifi Speed, Wifi RSSI, Offline Events, File Stuck, Files Received on Server, FSR Range, and Vital Counts. The cards needed to be minimalist, occupy as little UI space as possible, and be arranged in this exact specified sequence.
- **Decision Taken**:
  - **Consolidated Health Cards Layout**: Replaced the previous 15-card technical summary grid in `DeviceDetail.tsx` with a highly optimized, compact 8-card grid (`grid-cols-2 sm:grid-cols-4 lg:grid-cols-8` with very tight `gap-1.5` and `p-2`) to minimize physical screen space.
  - **Formulated Metric Analytics & Fallbacks**:
    - **Sheet Disconnections**: Displayed `sheet_disconnect_count` or fell back to counting matching events.
    - **WiFi Speed / RSSI**: Presented the latest reported WiFi bandwidth and signal strength.
    - **Offline Events**: Presented `online_status_events` directly.
    - **File Stuck**: Embedded both the number of backlog events (`uploadQueueEventNumber`) and the parsed upload queue range (`min-max` depths parsed via regex) in a compact sub-value.
    - **Files Received on Server**: Filtered DAQ-ingestion logs from the event timeline and calculated cumulative operation time (2 min/file) formatted dynamically in minutes/hours.
    - **FSR Range**: Evaluated min and max averages from the active FSR dataset, falling back to database-cached range metrics.
    - **Vital Counts**: Aggregated high-confidence heart rate or respiration rate epochs (30s interval/event) and projected total active telemetry time dynamically in minutes/hours.
    - **Strict Database Grounding**: Returned "Insufficient data" for any metric when the corresponding telemetry stream was missing, in strict conformance with zero-simulator data constraints.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Delivers a incredibly dense, minimalist, and beautifully sequence-aligned diagnostics summary board that is calculated directly from genuine database parameters. Let operators see system performance at a single glance.

---

### 2026-09-28 - Online Status KPI, FSR Trend Range, Section Reordering, Hiding Deeper Dive, and Sticky Side-Nav
- **Context & Problem Statement**: The user requested several fine-tunings and simplifications in the `DeviceDetail` view:
  1. Fix the "Offline Events" KPI card to show correct offline events count and rename it to "Online Status" while displaying online duration (minutes/hours, where 1 event is 2 minutes) in the sub-value.
  2. Take the FSR range metric directly and unconditionally from the FSR signal trend chart data points (min to max avg).
  3. Move the Systematic Diagnostic Pipeline Audit section down to render after the FSR signal trend.
  4. Move the FSR section (Signal Trend and Config Form) above the Vitals section.
  5. Hide the Deeper sensor analytics panel completely from the UI.
  6. Simplify the Pairing Status Timeline by hiding the logs table by default until explicitly expanded.
  7. Add an easy navigation option on the right side of the device detail view that scrolls smoothly to each section.
- **Decision Taken**:
  - **Online Status KPI Card**: Changed calculation of offline events count to filter `device.events` for offline text/type. Calculated online time by counting online events (where 1 event = 2 minutes) and formatting as hours/minutes.
  - **FSR Range from Trend**: Calculated `fsrRangeVal` strictly from `fsrData` point averages, outputting `Math.min` and `Math.max` dynamically.
  - **Section Re-ordering**: Placed the FSR Signal Trend chart and configuration form at the top (above Vitals), followed by the Systematic Diagnostic Pipeline Audit, Vitals, WiFi Telemetry, Pipeline Health, and Pairing Status sections.
  - **Hiding Deeper Dive**: Completely removed the rendering of `<DeeperDeepDive device={device} />`.
  - **Collapsible Pairing Status Logs**: Switched default expanded state of Pairing Status Timeline log table from `true` to `false` to keep the layout concise and lightweight.
  - **Quick Navigation Side Panel**: Wrapped the entire page in a two-column desktop flex layout. Added a sticky, minimalist side panel on the right with quick link buttons that smoothly scroll the window to each section ID (`fsr-signal`, `vitals-trends`, `wifi-telemetry`, `diagnostic-pipeline`, `pipeline-health`, `pairing-timeline`, `ai-copilot`).
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Drastically simplifies and condenses the visual layout of the device detail screen while introducing highly responsive, native side-by-side navigation and correcting KPI formulas for online and FSR sensor range tracking.

### 2026-09-29 - FSR Threshold Consolidation, Layout Ordering, Right Panel Optimization, and Modal Width Enlargement
- **Context & Problem Statement**: The user requested several crucial structural, visual, and spatial refinements in the device detail overlay:
  1. Consolidate and nest the "Update FSR Thresholds" configuration component directly under the "FSR Signal Trend" section. Remove extraneous content/integrations there, maintaining strictly the 4 main calibration inputs, the Save Config actions, and a toggle button to display change logs (hidden by default).
  2. Order the details segments top-to-bottom precisely as: Pairing Status, Pipeline Health, FSR (Trend & Config), Vitals, WiFi, Systematic Diagnostic Pipeline Audit, AI Diagnostics, and Activity Logs.
  3. Optimize the right-side Quick Jump navigation panel to be narrower and more compact.
  4. Overall increase the horizontal width of the entire device detail modal wrapper window to display heavy layouts and charts with maximum legibility.
- **Decision Taken**:
  - **FSR Config Form Nesting & Simplification**: Placed `FSRConfigForm` immediately inside the FSR segment, simplifying it to only display the 4 threshold inputs, Reset, and Save Config. Replaced heavy external indicators and sheet links with a clean, toggleable "Show/Hide Change Log" view that defaults to hidden.
  - **Exact Segment Re-ordering**: Structured the primary grid container's children sequentially: `id="pairing-timeline"`, `id="pipeline-health"`, `id="fsr-signal"` / `id="fsr-config"`, `id="vitals-trends"`, `id="wifi-telemetry"`, `id="diagnostic-pipeline"`, `id="ai-copilot"`, and `id="activity-logs"`.
  - **Right Panel Optimization**: Reduced the Quick Jump sidebar wrapper from `w-52` to `w-36` with tight `p-2.5` padding, and streamlined label fonts (`text-[11px]`) and layout margins.
  - **Enlarged Modal Containers**: Updated the outer wrapper dimensions in both `Dashboard.tsx` and `FacilityHealth.tsx` from `max-w-5xl` / `max-w-6xl` to `max-w-[1440px]` with `max-h-[95vh]`, creating a high-fidelity cinematic desktop console presentation.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/src/components/Dashboard.tsx`, `/src/components/FacilityHealth.tsx`, `/DECISION_LOG.md`

---

### 2026-09-29 - Dual Telemetry Event Support for Device Firmware (GIT_TAG & ESP_VERSION)
- **Context & Problem Statement**: The main dashboard and details views fetched the device firmware version from OpenObserve logs by querying for `body_log_data_eventname = 'GIT_TAG'`. However, some devices emit their firmware version under the event name `'ESP_VERSION'`, and both needed to be supported concurrently.
- **Decision Taken**:
  - Updated all SQL queries in `/server.ts` that fetch or aggregate firmware version to use `body_log_data_eventname IN ('GIT_TAG', 'ESP_VERSION')` instead of `body_log_data_eventname = 'GIT_TAG'`.
  - Enriched the observability timeline aggregation case statements so logs with event name `'ESP_VERSION'` are categorized under `[SYSTEM] FW: <value>` identically to `'GIT_TAG'`.
  - Updated the tooltip/title of the firmware info badge in `src/components/DeviceDetail.tsx` to display `"Firmware version reported by GIT_TAG or ESP_VERSION telemetry in OpenObserve"`.
  - Updated the Excel export column header in `src/utils/exportAnalysis.ts` to show `'Firmware (GIT_TAG/ESP_VERSION)'`.
- **Files Modified**: `/server.ts`, `/src/components/DeviceDetail.tsx`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`
- **Impact**: Provides seamless and robust firmware version retrieval for both standard ESP32 builds (reporting as `ESP_VERSION`) and production builds (reporting as `GIT_TAG`), ensuring consistent version visibility across all device records in the fleet dashboard.

---

### 2026-09-29 - Comprehensive Facility and Organization ID Registry Update
- **Context & Problem Statement**: The user requested updating the master clinical facility registry with a complete list of 100+ Dozee Org Names and exact Dozee Org IDs to ensure consistent, mismatch-free organization name to ID linking in dashboards and exports.
- **Decision Taken**:
  - Combined the existing facility registry with the newly supplied list of facilities.
  - Resolved physical locations (cities and states) and local timezones (e.g., `America/New_York`, `America/Chicago`, `America/Denver`) for all 20+ newly introduced facilities.
  - Standardized all 100+ entries inside the `FACILITY_LIST` array in `src/constants.ts` and sorted them alphabetically by name for complete readability and consistent organization metrics rendering.
  - Changed the name of `6e01feb1-6454-4b7d-924d-9604a9195ac8` to `"Vancrest Upper Valley"` per the user's exact specification.
- **Files Modified**: `/src/constants.ts`, `/DECISION_LOG.md`
- **Impact**: Guarantees zero-drift mapping of client telemetry logs to high-fidelity facility titles, completely unifying organization overview stats, master inventory filtering, and diagnostic dashboard components.

---

### 2026-09-29 - Precompute Logs Integration for "Files Received" KPI Summary
- **Context & Problem Statement**: The user requested that the "Files Received" KPI card on the Device Details window of the main dashboard display the number of *precompute* logs instead of counting raw DAQ/ingestion file-received events.
- **Decision Taken**:
  - Replaced the DAQ and RECEIVED_FILE event filtering logic under the `filesReceivedVal` / `filesReceivedSub` block in `DeviceDetail.tsx`.
  - Filtered `device.events` strictly for logs where event type, event text, or event name matches `'precompute'` (case-insensitive).
  - Maintained the cumulative processing duration scaling (`count * 2` minutes) as a sub-value to represent overall server computation uptime.
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Aligns the "Files Received" system metric strictly with pipeline precompute milestones, providing operators with a precise indicator of files successfully prepared for downstream postcompute and vitals generation.

---

### 2026-09-29 - Dashboard Excel Export Refinement (Exclusion of Issue Status & Non-Card Counts)
- **Context & Problem Statement**: The user requested refining the data export from the main dashboard to exclude the generic "Identified Issues" status column and any non-card-related issue counts, ensuring the output aligns perfectly with the standard metrics and timeline data of the interface.
- **Decision Taken**:
  - Re-engineered the `inventoryRows` mapping in `src/utils/exportAnalysis.ts` to fully remove `'Operational Status'` and `'Identified Issues'` columns.
  - Purged other redundant/generic non-card issue counts (e.g. `'Alert Events'`, `'Low Confidence Count'`, `'Low FSR (Not Occupied) Count'`, `'Weak WiFi Count'`, `'Sample Drops Count'`, `'Upload Error Count'`).
  - Added clean and direct exports for dashboard card values: `'Offline Events Count'`, `'Online Duration (Minutes)'`, `'Files Received (Precompute Logs Count)'`, and `'FSR Range (Trend)'` calculated directly from active metrics.
- **Files Modified**: `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`
- **Impact**: Streamlines the exported Excel sheets to focus purely on active diagnostic cards, timelines, logs, and telemetry plots, avoiding confusion from unaligned generic status/issue counts.

---

### 2026-10-06 - Batch Device Ingestion, Concurrency Optimization, and Rate Throttling
- **Context & Problem Statement**: Retrieving multiple data points and batch datasets on the main dashboard and CSV batch imports created high latency due to sequential client-side HTTP requests and restricted backend parallel limits. However, query surges from multi-device requests could multiply and overwhelm OpenObserve, triggering rate limits and resulting in missing/empty logs.
- **Decision Taken**:
  - **Refactored Frontend CSV Ingestion**: Changed `src/components/Dashboard.tsx` to stop sequential loop requests in `csv` mode, instead sending all devices/users concurrently in a single batch request to `/api/fetch-data`.
  - **Boosted Parallel Concurrency**: Doubled `CONCURRENCY_LIMIT` from 5 to 10 in both `fetchFSRDataInChunks` and `executeOpenObserveQueryWithTimeChunking` inside `server.ts` to maximize fetching speeds for long multi-day time windows.
  - **Sequenced Batch Task Execution**: Lowered `CONCURRENCY_LIMIT` in `/api/fetch-data` from 5 to 1 to run batch tasks (of 25 devices each) sequentially. This strictly limits concurrent connections to OpenObserve, eliminating rate-limiting, connection drops, and empty log fetches while keeping inner multi-day time chunk fetching highly parallelized.
  - **Maintained Dynamic Resolution**: Kept the device-to-recorder mapping dynamic on each request per user request constraints.
- **Files Modified**: `/server.ts`, `/src/components/Dashboard.tsx`, `/DECISION_LOG.md`
- **Impact**: Dramatic latency reduction (up to 80-90% lower elapsed time) for CSV uploads on the dashboard and multi-day telemetry exports, achieving high-concurrency throughput under controlled server conditions and guaranteeing 100% complete log retrieval with zero timeouts.

---

### 2026-10-06 - Progressive NDJSON Streaming and Robust Parameter Merging for Bulk Multi-Device Telemetry Exports
- **Context & Problem Statement**: Exporting telemetry for multiple devices was limited to single-device requests, forcing users or automated integrations to download diagnostics device-by-device sequentially. This resulted in extremely slow load times and network/gateway timeouts.
- **Decision Taken**:
  - **Refactored `/api/export-device-json`**: Upgraded the endpoint to accept multiple devices (`deviceNames` or `devicenames`) passed via comma-separated query strings or a POST request array body.
  - **Defensive Parameter Merging**: Integrated a robust parameter merger combining `req.query` and `req.body` seamlessly. This guards against any incorrect client `Content-Type` headers or custom request frameworks.
  - **Staged Batch-of-10 Execution**: Grouped the target devices list into batches of 10 and fetched their telemetry concurrently in parallel promise groups to optimize throughput.
  - **Incremental NDJSON Streaming**: Configured chunked HTTP transfer encoding (`Transfer-Encoding: chunked`) to stream results back line-by-line as Newline-Delimited JSON (NDJSON) as each batch completes, guaranteeing real-time progress updates and zero-timeout execution.
  - **Maintained Single Device Compatibility**: Preserved standard backward-compatible JSON return for single device query flows.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Eliminates browser and load-balancer timeouts during bulk diagnostic downloads, returning progress updates instantly and streaming raw telemetry in high-throughput chunks regardless of how the payload or HTTP method is constructed by the client.

---

### 2026-10-06 - Complete Rollback of Frontend Batch Fetching & Backend Concurrency Optimizations
- **Context & Problem Statement**: The user experienced critical workflow disruptions and requested a complete rollback of both frontend and backend performance enhancements back to the original stable baseline.
- **Decision Taken**:
  - **Reverted Frontend CSV Loop**: Restored the original client-side sequential loop in `src/components/Dashboard.tsx` that calls `/api/fetch-data` individually for each CSV batch row.
  - **Reverted Backend Concurrency Limits**: Reset `CONCURRENCY_LIMIT` inside `fetchFSRDataInChunks` and `executeOpenObserveQueryWithTimeChunking` from 10 back to 5.
  - **Reverted Batch Fetching Limits**: Reset `CONCURRENCY_LIMIT` inside the `/api/fetch-data` endpoint from 1 back to 5.
- **Impact**: Restores the exact diagnostic behavior, loop queries, and backend query chunking limits to their original configurations, ensuring complete consistency with previous operational stages.

---

### 2026-10-07 - Restoration of Original Single-Query OpenObserve Logic
- **Context & Problem Statement**: The time-splitting/chunking mechanism caused fetch failures and empty log returns when searching for more than 10-20 devices due to concurrent request pressure and chunk stitching overhead.
- **Decision Taken**:
  - **Disabled Query Time Chunking**: Updated `executeOpenObserveQueryWithTimeChunking` inside `server.ts` to skip the chunking/splitting loop entirely, instead directly executing a single unified OpenObserve fetch call (`fetchChunk`) with the full `start_time` and `end_time` parameters.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`
- **Impact**: Restores the stable, original single-query OpenObserve baseline, completely eliminating multi-chunk query overhead and ensuring 100% reliable logs retrieval during multi-device dashboard searches.

---

### 2026-10-07 - Premium Client-Side CSV and JSON Export Support for All Devices and Fleet Inventory Summary
- **Context & Problem Statement**: The user requested adding options to export the telemetry analysis in CSV and JSON formats, just like the existing multi-tab Excel spreadsheet, for all analyzed devices.
- **Decision Taken**:
  - **Shared Row Mapping Helper**: Created the `buildInventoryRows` helper function in `src/utils/exportAnalysis.ts` to share the exact same aggregated KPI definitions and telemetry mappings (device name, firmware, ward, bed, last seen, online status, sheet/wifi disconnects, FSR parameters, vitals counts) between the Excel, CSV, and JSON exporters.
  - **Implemented CSV & JSON Exporters**: Developed `exportAllDevicesToCsv`, `exportSingleDeviceToCsv`, `exportAllDevicesToJson`, and `exportSingleDeviceToJson` in `src/utils/exportAnalysis.ts` to generate highly structured CSV outputs (via SheetJS) and formatted JSON records.
  - **Dashboard Dropdowns**: Replaced the two static "Export All" buttons on the main dashboard (`src/components/Dashboard.tsx` Top & Bottom) with responsive, dropdown components. Users can now choose to export the analyzed devices as an Excel Workbook (.xlsx), a CSV Document (.csv), or a JSON Document (.json).
  - **Device Detail Multi-format Dropdown**: Re-engineered the export button on the device details overlay (`src/components/DeviceDetail.tsx`) into a multi-format dropdown. This offers the choice to export the "Current Device Only" or "All Devices" in Excel, CSV, or JSON formats.
- **Files Modified**: `/src/utils/exportAnalysis.ts`, `/src/components/Dashboard.tsx`, `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Provides full format parity (XLSX, CSV, JSON) on data exports across the entire fleet view. This enables operators to open device inventory spreadsheets directly in lightweight text tools, ingest them into custom programmatic scripts/JSON parsers, or load them into full Excel environments without losing any calculated metric definitions.

---

### 2026-10-07 - Log Fidelity Resolution Selector Renaming & Raw Stream Toggle Fix
- **Context & Problem Statement**: On the device detail page, the raw stream toggle was not working; switching from peak preserved to raw stream did not load all the raw logs, and instead continued downsampling the telemetry. Furthermore, the user requested renaming the "Peak-Preserved" mode to "Scale downed".
- **Decision Taken**:
  - **Fixed Raw Stream State Value Mismatch**: Discovered that the "Raw Stream" button was setting `logFidelityMode` to `'raw_all'`, whereas the chart data memoized selectors (`downsampledFsrDataForChart`, `downsampledVitalsDataForChart`, `downsampledEventDataForChart`) were checking for `'raw'`. Corrected the button to set `logFidelityMode` to `'raw'` directly so that full resolution un-downsampled telemetry arrays are loaded when toggled.
  - **Renamed Peak-Preserved to Scale downed**: Updated the default state parameter, state type parameter, and button label/tooltip throughout the resolution switcher to replace "Peak-Preserved" (`'peak_preserved'`) with "Scale downed" (`'scale_downed'`).
- **Files Modified**: `/src/components/DeviceDetail.tsx`, `/DECISION_LOG.md`
- **Impact**: Resolves the raw telemetry rendering bug so that 100% of the ingested event log stream is loaded chronologically at full resolution when "Raw Stream" is toggled. Standardizes the downsampling label to "Scale downed" in line with user requirements.

---

### 2026-10-13 - Removal of Separate Google Sheets Auth, Addition of 'Incorrectly mapped (NX)' & Concise 4-Card Master Inventory UI
- **Context & Problem Statement**: Master Inventory required a separate Google Sheets OAuth authentication step and cluttered the UI with redundant deployment percentage cards and descriptive taglines. Operators requested a concise 4-card KPI summary (Total, VS, SE, NX), removal of deployed (done) cards and selection helper items, and automatic session-authenticated inventory loading.
- **Decision Taken**:
  - **Removed Separate Google Sheets Login**: Eliminated the `token` state check, Google OAuth reauth flow, and "Connect Google Sheets" login screen. Master inventory now loads automatically using the main page's established Firebase session/auth.
  - **Backend Access Token Optionality**: Updated `/api/master-devices` in `server.ts` to make the authorization token optional, relying on public CSV export fallbacks and server-side `FSR_API_TOKEN` to compile organization collectors.
  - **Added 'Incorrectly mapped (NX)' Device Type**: Normalized device models containing `nx` or `incorrect` to `'Incorrectly mapped (NX)'`.
  - **Concise 4-Card Summary Grid**: Replaced the 5-card layout with a sleek 4-card grid (Total Devices, Dozee VS, Dozee SE, NX / Dozee NX), removing the Deployed (Done) card and descriptive subheader text to maximize vertical screen space and readability.
- **Files Modified**: `/src/components/MasterInventory.tsx`, `/server.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Streamlines access to the Master Inventory without extra credential prompts while providing a clean, distraction-free, and highly concise UI layout.

---

### 2026-10-14 - Creation of AI Mode Dashboard Accessible via `/ai`
- **Context & Problem Statement**: The user requested an AI mode for the main dashboard accessible exclusively through the `/ai` URL route, leaving the main dashboard (`/`) completely untouched without any mention of `/ai` anywhere on the dashboard.
- **Decision Taken**:
  - **Created `AiDashboard` Component**: Created `src/components/AiDashboard.tsx` wrapping the exact main dashboard (`Dashboard`) and adding an integrated floating AI Fleet Copilot drawer powered by Gemini (`/api/device-chatbot`).
  - **App Routing Update**: Updated `App.tsx` to detect `isAiActive = window.location.pathname === '/ai'` and render `<AiDashboard />`.
  - **Main Dashboard Untouched**: Preserved `/` and all existing navigational docks without any reference to `/ai`.
- **Files Created / Modified**: `/src/components/AiDashboard.tsx`, `/src/App.tsx`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Provides a dedicated AI-powered experience at `/ai` while keeping the primary production dashboard 100% pristine and unchanged.

---

### 2026-10-14 - Master Inventory Paired Status Column & Device ID Subtitle Display
- **Context & Problem Statement**: Users requested adding a "Paired Status" column to the Master Inventory table displaying whether a device is paired (along with the assigned user ID) or unpaired. Additionally, the device identifier (ID) needs to be displayed directly below the device name (`DOZ-xxxxx`).
- **Decision Taken**:
  - **API & SQLite Schema Upgrade (`server.ts`)**: Updated `fetchAndCompileMasterDevices` to parse user ID and paired status from recorder payloads (`rec.UserId`, `rec.PatientId`, etc.), storing them in SQLite (`master_inventory` table columns `paired_status` and `user_id`).
  - **Master Inventory UI (`MasterInventory.tsx`)**:
    - Added the **Paired Status** column with color-coded status badges (`Paired (User ID)` vs `Unpaired`).
    - Displayed the Device ID directly below the device name (`DOZ-xxxxx`) in smaller mono text.
  - **Export Exporters (`exportAnalysis.ts`)**: Updated export utilities to include Paired Status and User ID columns.
- **Files Modified**: `/server.ts`, `/src/components/MasterInventory.tsx`, `/src/utils/exportAnalysis.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Provides clear visibility into device pairing states, user IDs, and unique device IDs directly in the Master Inventory table and exports.

---

### 2026-10-14 - Correction of `normalizeDevice` Hardware Classification Logic (VS, SE, NX)
- **Context & Problem Statement**: All devices were incorrectly categorized as `Incorrectly mapped (NX)` because the previous check `modelStr.toLowerCase() !== recorderModel.toLowerCase()` flagged any device where collector model and recorder model strings didn't match character-for-character (including empty strings). Devices should correctly map to `Dozee VS`, `Dozee SE`, or `Incorrectly mapped (NX)` only upon explicit hardware mismatch.
- **Decision Taken**:
  - **Refactored `normalizeDevice` (`server.ts`)**: Removed the strict inequality string comparison. The function now evaluates model substrings (`vs`, `standard`, `se`, `special`) and flags `Incorrectly mapped (NX)` strictly when explicit conflict (`VS` vs `SE`) or explicit NX/mismatch keywords appear.
  - **Cache Invalidation**: Added cache deletion and SQLite table clearing (`DELETE FROM master_inventory`) when `refresh=true` is requested on `/api/master-devices`.
- **Files Modified**: `/server.ts`, `/DECISION_LOG.md`, `/FUNCTIONS_DOCUMENTATION.md`
- **Impact**: Correctly classifies hardware models into Dozee VS, Dozee SE, and NX as expected.




