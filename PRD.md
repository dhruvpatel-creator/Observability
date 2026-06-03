# Product Requirements Document (PRD): Device Debugging & FSR Analysis Dashboard

## 1. Overview
The Device Debugging & FSR Analysis Dashboard is a specialized tool designed for the engineering and support teams to diagnose hardware and software issues on Dozee devices. It aggregates log data, sensor values (FSR), and device configuration to provide a unified timeline of events and trends.

## 2. Core Problem Statement
Debugging field issues currently requires manual correlation between raw logs and sensor data across multiple internal tools. This dashboard automates that correlation, specifically focusing on:
- Identifying connectivity issues (Sheet Disconnects).
- Detecting data processing bottlenecks (File Stuck on POD).
- Analyzing sensor performance against configured thresholds (Low FSR).

## 3. Data Sources & Integration

### 3.1 Log Database (SQL)
- **Source**: Internal log database (e.g., PostgreSQL).
- **Key Fields**:
    - `body_log_data_devicename`: Primary identifier.
    - `body_app_name`: Identifies the source component (`pod`, `computeworker`, `postcompute`).
    - `body_log_data_tag`, `body_log_data_description`, `body_log_data_value`: Used for event classification.
    - `body_log_summary`: Contains detailed metrics like `HRConf` and `BRConf`.

### 3.2 Recorder Info API
- **Endpoint**: `https://devices-us.dozee.cloud/api/recorders/get`
- **Auth**: `x-api-key`
- **Purpose**: Maps a `devicename` (e.g., `POD-1234`) to a `recorderId`, `Ward`, and `Bed`.

### 3.3 FSR Values API
- **Endpoint**: `https://devices-us.dozee.cloud/api/fsrvalues/get`
- **Auth**: `x-api-key`
- **Purpose**: Retrieves raw Force Sensing Resistor (FSR) values for a specific `recorderId` over a time range.

### 3.4 DAQ Configuration API (Thresholds)
- **Endpoint**: `https://daq-us.dozee.cloud/api/daq/getrecorderconfig`
- **Auth**: `x-api-key`
- **Purpose**: Retrieves device-specific thresholds:
    - `FsrBaseline` & `FsrThreshold`: Used to calculate the "Low FSR" limit.
    - `OccupancyFsrBaseline`: The base level for occupancy detection.
    - `OccupancyFsrDelta`: The sensitivity delta for occupancy.

## 4. Functional Requirements

### 4.1 Log Analysis & Event Timeline
The system must parse logs to identify specific "Alert" events:
- **Sheet Disconnected**: Triggered when `body_log_data_description = 'SHEET_DISCONNECTED'` OR `body_log_data_value = 'DISCONNECTED'`.
- **File Stuck on POD**: Triggered when `body_log_data_eventname = 'UPLOAD_QUEUE'` and `value > 1`.
- **Low Confidence**: Triggered when `postcompute` logs contain `HRConf=-1` or `BRConf=-1`.
- **Generic Alerts**: Any log with `body_log_data_tag = 'alert'`.

### 4.2 FSR Trend Visualization
- Display a line chart of `FsrValue` over time.
- **X-Axis**: Time (Unix Timestamp).
- **Y-Axis**: Raw FSR value.
- **Performance**: Fetch data in parallel with other metadata.

### 4.3 Threshold Overlays
The FSR chart must overlay the following reference lines:
1. **Low FSR Limit** (Red Solid): `FsrBaseline - FsrThreshold`.
2. **Occupancy Baseline** (Black Solid): `OccupancyFsrBaseline`.
3. **Occupancy Delta** (Black Dotted): `OccupancyFsrDelta`.

### 4.4 Device Metadata Mapping
- Automatically fetch Ward/Bed info using the Recorder API.
- Display the `recorderId` prominently for cross-referencing with other tools.

## 5. Technical Decisions & Architecture

### 5.1 Unified Authentication
- **Decision**: Use `x-api-key` as the primary header for all external API calls.
- **Reasoning**: Simplifies credential management and matches the security pattern of the internal DAQ and Device APIs.

### 5.2 Resilient State Management
- **Decision**: Implement "Non-Destructive" state updates.
- **Reasoning**: If a metadata fetch (like thresholds) fails or is slow, the dashboard must not wipe out existing FSR data. State is merged rather than replaced.

### 5.3 Parallel Fetching
- **Decision**: Use `Promise.all` for fetching FSR data and Thresholds.
- **Reasoning**: Reduces total loading time by ~50% compared to sequential fetching.

### 5.4 SQL Event Logic
- **Decision**: Use a complex `CASE` statement within `string_agg` to build the timeline.
- **Reasoning**: Offloads the heavy lifting of event classification to the database, reducing frontend processing overhead.

## 6. UI/UX Requirements
- **Atmospheric/Technical Aesthetic**: Use a dark-themed or high-contrast technical UI (e.g., Recipe 3: Hardware Tool).
- **Interactive Tooltips**: Hovering over FSR points or Timeline events must show precise timestamps and raw log descriptions.
- **Loading States**: Provide granular loading indicators (e.g., "Fetching FSR...", "Loading Thresholds...") to keep the user informed of background tasks.

## 7. Future Considerations
- **Real-time Streaming**: Integration with WebSockets for live log tailing.
- **Automated Root Cause Analysis**: Using LLMs to analyze the timeline and suggest the most likely cause of failure (e.g., "Hardware failure suspected due to persistent Low FSR below threshold").
