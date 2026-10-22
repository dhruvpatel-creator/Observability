import React, { useState, useEffect } from "react";
import {
  Activity,
  Database,
  Search,
  RefreshCw,
  Code,
  Download,
  Sliders,
  X,
  Layers,
  Building,
  HardDrive,
  User,
  Clock,
  ChevronDown,
  ChevronUp,
  FileText
} from "lucide-react";
import { FACILITY_LIST } from "../constants";

interface FSRRecord {
  Timestamp: string;
  DeviceId: string;
  Device: string;
  UserId: string;
  Label: string;
  Summary: string;
  OrgId: string;
}

interface NewOccupancyLogicDashboardProps {
  initialOrgId?: string;
  initialDeviceId?: string;
}

export const NewOccupancyLogicDashboard: React.FC<NewOccupancyLogicDashboardProps> = ({
  initialOrgId = "",
  initialDeviceId = ""
}) => {
  const [deviceFilter, setDeviceFilter] = useState(initialDeviceId);
  const [orgFilter, setOrgFilter] = useState(initialOrgId);
  const [records, setRecords] = useState<FSRRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [generatedSql, setGeneratedSql] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<FSRRecord | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;

  const fetchFSRLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (deviceFilter) params.append("Device", deviceFilter);
      if (orgFilter) params.append("OrganizationId", orgFilter);

      const res = await fetch(`/api/occupancy/new-logic?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Server returned HTTP status ${res.status}`);
      }
      const data = await res.json();
      setRecords(data.records || []);
      setGeneratedSql(data.query || "");
    } catch (err: any) {
      console.error("Failed to fetch FSR calibration logs:", err);
      setError(err.message || "Failed to load occupancy FSR logs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFSRLogs();
  }, [deviceFilter, orgFilter]);

  // Filter records locally by search term
  const filteredRecords = records.filter((r) => {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return (
      (r.Device && r.Device.toLowerCase().includes(term)) ||
      (r.DeviceId && r.DeviceId.toLowerCase().includes(term)) ||
      (r.OrgId && r.OrgId.toLowerCase().includes(term)) ||
      (r.UserId && r.UserId.toLowerCase().includes(term)) ||
      (r.Summary && r.Summary.toLowerCase().includes(term)) ||
      (r.Label && r.Label.toLowerCase().includes(term))
    );
  });

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = filteredRecords.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const exportToCsv = () => {
    if (records.length === 0) return;
    const headers = ["Timestamp", "OrgId", "Device", "DeviceId", "UserId", "Label", "Summary"];
    const rows = records.map((r) => [
      `"${r.Timestamp}"`,
      `"${r.OrgId}"`,
      `"${r.Device}"`,
      `"${r.DeviceId}"`,
      `"${r.UserId}"`,
      `"${r.Label}"`,
      `"${r.Summary ? r.Summary.replace(/"/g, '""') : ""}"`
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `occupancy_fsr_logs_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getFacilityName = (id: string) => {
    const fac = FACILITY_LIST.find((f) => f.id === id);
    return fac ? fac.name : id;
  };

  return (
    <div className="space-y-6">
      {/* HEADER & ACTIONS BAR */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg border border-blue-100">
              <Layers size={20} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">New Occupancy Logic</h2>
                <span className="text-[11px] font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-bold">
                  Dashboard ID: 7480490352902676480
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Occupancy FSR calibration telemetries & algorithm execution logs
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <button
            onClick={() => setShowSqlModal(true)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
          >
            <Code size={14} />
            <span>View SQL Query</span>
          </button>

          <button
            onClick={exportToCsv}
            disabled={records.length === 0}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-250 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            onClick={fetchFSRLogs}
            disabled={loading}
            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Refresh Data</span>
          </button>
        </div>
      </div>

      {/* STATS OVERVIEW CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total FSR Logs</span>
            <FileText size={16} className="text-blue-500" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 tracking-tight">
            {loading ? "..." : records.length}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 font-medium">Occupancy Calibration events</div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Monitored Devices</span>
            <HardDrive size={16} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 tracking-tight">
            {loading ? "..." : new Set(records.map((r) => r.Device || r.DeviceId).filter(Boolean)).size}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 font-medium">Unique device IDs</div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Facilities / Orgs</span>
            <Building size={16} className="text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-slate-900 tracking-tight">
            {loading ? "..." : new Set(records.map((r) => r.OrgId).filter(Boolean)).size}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 font-medium">Reporting organizations</div>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between text-slate-400 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Latest Log</span>
            <Clock size={16} className="text-indigo-500" />
          </div>
          <div className="text-sm font-bold font-mono text-slate-900 truncate mt-1">
            {records.length > 0 ? new Date(records[0].Timestamp).toLocaleTimeString(undefined, { timeZone: 'UTC' }) + ' UTC' : "N/A"}
          </div>
          <div className="text-[10px] text-slate-500 mt-1 font-medium truncate">
            {records.length > 0 ? new Date(records[0].Timestamp).toLocaleDateString(undefined, { timeZone: 'UTC' }) + ' UTC' : "Insufficient data"}
          </div>
        </div>
      </div>

      {/* FILTER VARIABLES BAR */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-slate-500 tracking-wider">
            <Sliders size={14} className="text-blue-600" />
            <span>Dashboard Variables & Filters</span>
          </div>
          {(deviceFilter || orgFilter) && (
            <button
              onClick={() => {
                setDeviceFilter("");
                setOrgFilter("");
              }}
              className="text-xs text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {/* Variable: $OrganizationId */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              $OrganizationId
            </label>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-250 text-slate-800 text-xs py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer font-mono"
            >
              <option value="">All Organizations (Empty = All)</option>
              {FACILITY_LIST.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.id})
                </option>
              ))}
            </select>
          </div>

          {/* Variable: $Device */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              $Device
            </label>
            <input
              type="text"
              placeholder="Filter by Device (e.g. DOZ-1002)..."
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
              className="w-full bg-slate-50 border border-slate-250 text-slate-800 text-xs py-2 px-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
            />
          </div>

          {/* Quick Search */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Search Results
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search summaries, user IDs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-slate-50 border border-slate-250 text-slate-800 text-xs py-2 pl-8 pr-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* PANEL: Occupancy FSR Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            <h3 className="text-base font-bold text-slate-900">Occupancy FSR</h3>
            <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-mono font-bold">
              {filteredRecords.length} records
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-rose-50 border-b border-rose-100 text-rose-700 text-xs font-medium">
            Error loading logs: {error}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-blue-600" />
            <p className="text-xs font-semibold">Executing OpenObserve SQL Query...</p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-2">
            <Database size={32} className="mx-auto text-slate-300 mb-2" />
            <p className="text-sm font-bold text-slate-700">Insufficient data</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              No 'Occupancy Calibration' logs found matching the selected filters ($Device="{deviceFilter}", $OrganizationId="{orgFilter}").
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase font-bold tracking-wider text-[11px]">
                  <th className="py-3 px-4 font-mono">Timestamp</th>
                  <th className="py-3 px-4">Org ID</th>
                  <th className="py-3 px-4 font-mono">Device</th>
                  <th className="py-3 px-4 font-mono">Device ID</th>
                  <th className="py-3 px-4">User ID</th>
                  <th className="py-3 px-4">Label</th>
                  <th className="py-3 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedRecords.map((r, idx) => (
                  <tr
                    key={idx}
                    onClick={() => setSelectedRecord(r)}
                    className="hover:bg-blue-50/40 transition-colors cursor-pointer group"
                  >
                    <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                      {new Date(r.Timestamp).toLocaleString(undefined, { timeZone: 'UTC' })} UTC
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      <span className="font-medium">{getFacilityName(r.OrgId)}</span>
                      {r.OrgId && (
                        <div className="text-[10px] text-slate-400 font-mono">{r.OrgId}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                      {r.Device || "N/A"}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {r.DeviceId || "N/A"}
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-mono whitespace-nowrap">
                      {r.UserId || "system"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full font-mono">
                        {r.Label || "Occupancy Calibration"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md truncate">
                      {r.Summary || "Occupancy FSR Calibration Log"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINATION */}
        {totalPages > 1 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-medium">
              Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filteredRecords.length)} of {filteredRecords.length} records
            </span>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
              >
                Previous
              </button>
              <span className="px-3 text-slate-600 font-mono font-bold">
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="px-2.5 py-1 bg-white border border-slate-200 rounded text-slate-600 hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* SQL QUERY INSPECTOR MODAL */}
      {showSqlModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 text-slate-100 rounded-xl max-w-2xl w-full p-6 shadow-2xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-blue-400 font-mono text-sm font-bold">
                <Code size={18} />
                <span>Dashboard SQL Query Execution</span>
              </div>
              <button
                onClick={() => setShowSqlModal(false)}
                className="text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                This table panel executes the following SQL query against OpenObserve log store with dynamic variables:
              </p>

              <pre className="p-4 bg-slate-950 rounded-lg text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
                {generatedSql || `SELECT
  CASE
    WHEN body_log_data_logtimestamp IS NOT NULL
         AND body_log_data_logtimestamp != ''
      THEN body_log_data_logtimestamp
    WHEN body_timestamp IS NOT NULL
      THEN to_timestamp(body_timestamp)
    ELSE _timestamp
  END AS "Timestamp",
  body_device_id   AS "DeviceId",
  body_log_data_devicename AS "Device",
  body_user_id     AS "UserId",
  body_log_label   AS "Label",
  body_log_summary AS "Summary",
  body_organization_id AS "OrgId"
FROM "default"
WHERE body_log_data_description = 'Occupancy Calibration'
AND (
    '$Device' = '' OR body_log_data_devicename = '$Device'
)
AND (
    '$OrganizationId' = '' OR body_organization_id = '$OrganizationId'
)
ORDER BY _timestamp DESC`}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowSqlModal(false)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer transition-colors"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RECORD DETAIL MODAL */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Occupancy Calibration Record Details</h3>
              <button
                onClick={() => setSelectedRecord(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200/80">
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Timestamp</span>
                  <span className="font-mono font-bold text-slate-800">{new Date(selectedRecord.Timestamp).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Device Name</span>
                  <span className="font-mono font-bold text-blue-700">{selectedRecord.Device || "N/A"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Device ID</span>
                  <span className="font-mono text-slate-700">{selectedRecord.DeviceId || "N/A"}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">User ID</span>
                  <span className="font-mono text-slate-700">{selectedRecord.UserId || "system"}</span>
                </div>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block uppercase text-[10px] mb-1">Organization ID</span>
                <span className="font-medium text-slate-800 block">{getFacilityName(selectedRecord.OrgId)}</span>
                <span className="font-mono text-[11px] text-slate-500 block">{selectedRecord.OrgId}</span>
              </div>

              <div>
                <span className="text-slate-400 font-semibold block uppercase text-[10px] mb-1">Summary</span>
                <p className="p-3 bg-slate-50 rounded-lg text-slate-800 font-mono text-[11px] border border-slate-200 whitespace-pre-wrap leading-relaxed">
                  {selectedRecord.Summary || "No summary provided"}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
