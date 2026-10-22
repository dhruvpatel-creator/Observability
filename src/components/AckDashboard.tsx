/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  ArrowLeft, 
  Building2, 
  TrendingUp,
  LayoutDashboard,
  Database
} from 'lucide-react';
import AckSingleOrg from './AckSingleOrg';
import AckMultiOrg from './AckMultiOrg';
import AckAnalyticsDashboardView from './AckAnalyticsDashboardView';
import BulkSyncModal from './BulkSyncModal';

interface AckDashboardProps {
  onBack: () => void;
}

export default function AckDashboard({ onBack }: AckDashboardProps) {
  const [activeTab, setActiveTab] = useState<"dashboard" | "multi" | "single">("dashboard");
  const [themeMode] = useState<"classicDark" | "excelLight">("excelLight");
  const [timezone, setTimezone] = useState<string>("America/Chicago");
  const [showBulkSyncModal, setShowBulkSyncModal] = useState<boolean>(false);

  return (
    <div id="ack-dashboard-root" className={`min-h-screen flex flex-col font-sans transition-colors duration-300 ${
      themeMode === "excelLight" ? "bg-zinc-50 text-zinc-900" : "bg-zinc-950 text-zinc-100"
    }`}>
      {/* Header */}
      <header className={`border-b sticky top-0 z-40 px-6 py-4 backdrop-blur-md transition-colors duration-300 ${
        themeMode === "excelLight" ? "border-zinc-200 bg-white/80 text-zinc-900" : "border-zinc-800 bg-zinc-900/60 text-zinc-100"
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className={`p-2.5 rounded-xl border transition-all flex items-center justify-center shadow-md ${
                themeMode === "excelLight" 
                  ? "bg-white hover:bg-zinc-100 border-zinc-200 text-zinc-600 hover:text-[#0055D2]" 
                  : "bg-zinc-850 hover:bg-zinc-800 border-zinc-800 text-zinc-400 hover:text-[#35EFC1]"
              }`}
              title="Go back to Dashboard"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className={`text-xl md:text-2xl font-bold tracking-tight mt-1 ${
                themeMode === "excelLight" ? "text-zinc-900" : "text-white"
              }`}>Notification Acknowledgement Analytics</h1>
            </div>
          </div>

          <button
            onClick={() => setShowBulkSyncModal(true)}
            className="px-4 py-2 bg-[#0055D2] hover:bg-[#0041a8] text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer"
          >
            <Database size={14} />
            <span>Bulk Data Sync</span>
          </button>
        </div>
      </header>

      {/* Tab Switcher */}
      <div className={`border-b sticky top-[73px] z-30 shadow-sm backdrop-blur-md transition-colors duration-300 ${
        themeMode === "excelLight" ? "border-zinc-200 bg-white/70" : "border-zinc-800 bg-zinc-900/40"
      }`}>
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between px-6 gap-2">
          <div className="flex">
            <button
              onClick={() => setActiveTab("dashboard")}
              className={`px-5 py-3.5 text-xs font-bold tracking-wider uppercase border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "dashboard"
                  ? (themeMode === "excelLight" ? "border-[#0055D2] text-[#0055D2] bg-zinc-100/50" : "border-[#0055D2] text-[#35EFC1] bg-zinc-900/30")
                  : (themeMode === "excelLight" ? "border-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100/30" : "border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/10")
              }`}
            >
              <LayoutDashboard size={13} />
              Ack Dashboard
            </button>
            <button
              onClick={() => setActiveTab("multi")}
              className={`px-5 py-3.5 text-xs font-bold tracking-wider uppercase border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "multi"
                  ? (themeMode === "excelLight" ? "border-[#0055D2] text-[#0055D2] bg-zinc-100/50" : "border-[#0055D2] text-[#35EFC1] bg-zinc-900/30")
                  : (themeMode === "excelLight" ? "border-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100/30" : "border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/10")
              }`}
            >
              <TrendingUp size={13} />
              Cohort Heatmap (Weekly / Monthly)
            </button>
            <button
              onClick={() => setActiveTab("single")}
              className={`px-5 py-3.5 text-xs font-bold tracking-wider uppercase border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === "single"
                  ? (themeMode === "excelLight" ? "border-[#0055D2] text-[#0055D2] bg-zinc-100/50" : "border-[#0055D2] text-[#35EFC1] bg-zinc-900/30")
                  : (themeMode === "excelLight" ? "border-transparent text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100/30" : "border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/10")
              }`}
            >
              <Building2 size={13} />
              Single Facility Telemetry
            </button>
          </div>
        </div>
      </div>

      {/* Render selected component */}
      {activeTab === "dashboard" ? (
        <AckAnalyticsDashboardView themeMode={themeMode} timezone={timezone} />
      ) : activeTab === "multi" ? (
        <AckMultiOrg themeMode={themeMode} timezone={timezone} />
      ) : (
        <AckSingleOrg themeMode={themeMode} timezone={timezone} setTimezone={setTimezone} />
      )}

      {/* Bulk Sync Data Modal */}
      <BulkSyncModal
        isOpen={showBulkSyncModal}
        onClose={() => setShowBulkSyncModal(false)}
      />
    </div>
  );
}
