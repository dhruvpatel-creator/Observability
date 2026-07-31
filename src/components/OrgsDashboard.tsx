/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Building2, 
  Search, 
  Copy, 
  Check, 
  Database, 
  Activity, 
  Layers, 
  ArrowLeft,
  RefreshCw,
  Clock,
  ExternalLink
} from 'lucide-react';
import { ORG_MAPPING } from '../constants';
import { auth } from '../lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';

interface OrgsDashboardProps {
  onBack?: () => void;
}

interface OrgStats {
  id: string;
  name: string;
  deviceCount: number;
  activeCount: number;
  pendingCount: number;
}

export default function OrgsDashboard({ onBack }: OrgsDashboardProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [devices, setDevices] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  const fetchDevices = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const accessToken = localStorage.getItem('google_access_token') || "";
      const response = await fetch(`/api/master-devices?refresh=false`, {
        headers: accessToken ? { 'Authorization': `Bearer ${accessToken}` } : {}
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch master devices directory`);
      }

      const rows = await response.json();
      setDevices(Array.isArray(rows) ? rows : []);
    } catch (err: any) {
      console.warn("Could not load direct devices list: ", err.message);
      setError("Note: Loading localized offline device definitions. Connect Google Sheets for full real-time database sync.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, []);

  // Compute stats for each organization
  const orgStatsList = useMemo(() => {
    const statsMap: Record<string, { deviceCount: number, activeCount: number, pendingCount: number }> = {};
    
    // Initialize map
    Object.keys(ORG_MAPPING).forEach(id => {
      statsMap[id] = { deviceCount: 0, activeCount: 0, pendingCount: 0 };
    });

    // Count from devices fetched
    devices.forEach(dev => {
      // Find matching org ID or Name
      const orgId = Object.keys(ORG_MAPPING).find(id => {
        const name = ORG_MAPPING[id].toLowerCase();
        const devGroup = (dev.group || dev.facilityName || '').toLowerCase();
        return devGroup.includes(name) || name.includes(devGroup);
      });

      if (orgId) {
        statsMap[orgId].deviceCount++;
        if (dev.progress === 'Done' || dev.progress === 'ACTIVE') {
          statsMap[orgId].activeCount++;
        } else {
          statsMap[orgId].pendingCount++;
        }
      }
    });

    return Object.keys(ORG_MAPPING).map(id => ({
      id,
      name: ORG_MAPPING[id],
      deviceCount: statsMap[id].deviceCount,
      activeCount: statsMap[id].activeCount,
      pendingCount: statsMap[id].pendingCount
    })).sort((a, b) => b.deviceCount - a.deviceCount || a.name.localeCompare(b.name));
  }, [devices]);

  const filteredOrgs = useMemo(() => {
    return orgStatsList.filter(org => 
      org.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
      org.id.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [orgStatsList, searchQuery]);

  const handleCopy = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const totalDevicesRegistered = useMemo(() => {
    return orgStatsList.reduce((acc, curr) => acc + curr.deviceCount, 0);
  }, [orgStatsList]);

  const orgsWithDevicesCount = useMemo(() => {
    return orgStatsList.filter(o => o.deviceCount > 0).length;
  }, [orgStatsList]);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 font-sans pb-16">
      {/* Upper Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Building2 className="text-emerald-600 w-6 h-6" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-zinc-900">Organization Directory</h1>
              <p className="text-[11px] text-zinc-500">MAPPED SYSTEM IDENTIFICATION REGISTRY</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
              onClick={() => fetchDevices()}
              disabled={isLoading}
              className="p-2 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg transition-colors border border-zinc-200 bg-white"
              title="Refresh device distribution counts"
            >
              <RefreshCw size={16} className={isLoading ? "animate-spin" : ""} />
            </button>
            {onBack && (
              <button
                onClick={onBack}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-all"
              >
                <ArrowLeft size={14} />
                Back to App
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        
        {/* Banner section */}
        <div className="bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 text-white rounded-2xl p-6 sm:p-8 shadow-xl border border-zinc-800 mb-8 relative overflow-hidden">
          <div className="absolute right-0 bottom-0 opacity-10 pointer-events-none transform translate-y-1/4 translate-x-1/10">
            <Building2 size={320} />
          </div>
          <div className="relative z-10">
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-1 rounded-full font-bold tracking-widest uppercase mb-4 inline-block">
              System Console
            </span>
            <h2 className="text-3xl font-bold tracking-tight mb-2">Connected Dozee Organizations</h2>
            <p className="text-sm text-zinc-400 max-w-2xl mb-6">
              Full directory mapping containing all active partner facilities and clinical trial locations. 
              Organization IDs are matched automatically inside telemetry ingestion pipelines.
            </p>

            {/* Quick stats metric cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 backdrop-blur-sm">
                <span className="text-xs text-zinc-400 block mb-1">Total Mapped Facilities</span>
                <span className="text-2xl font-bold font-mono text-emerald-400">{orgStatsList.length}</span>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 backdrop-blur-sm">
                <span className="text-xs text-zinc-400 block mb-1">Orgs with Active Devices</span>
                <span className="text-2xl font-bold font-mono text-indigo-400">{orgsWithDevicesCount}</span>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-4 backdrop-blur-sm">
                <span className="text-xs text-zinc-400 block mb-1">Synced Master Devices</span>
                <span className="text-2xl font-bold font-mono text-sky-400">{totalDevicesRegistered}</span>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs font-medium flex items-center gap-2">
            <span className="px-1.5 py-0.5 bg-amber-200 rounded text-[10px] font-bold">INFO</span>
            {error}
          </div>
        )}

        {/* Search controls */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-4 shadow-sm mb-6 flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-2.5 text-zinc-400 w-4 h-4" />
            <input 
              type="text" 
              placeholder="Search by facility name or organization UUID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-50 border border-zinc-200 rounded-xl py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-zinc-800 placeholder:text-zinc-400"
            />
          </div>
          <div className="text-xs text-zinc-500 font-medium whitespace-nowrap">
            Showing <strong className="text-zinc-900">{filteredOrgs.length}</strong> of <strong className="text-zinc-900">{orgStatsList.length}</strong> entries
          </div>
        </div>

        {/* Directory List View (Table Layout) */}
        <div className="bg-white border border-zinc-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200">
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Organization / Facility Name
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Organization ID
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-zinc-500 text-center">
                    Total Devices
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-zinc-500">
                    Status Breakdown
                  </th>
                  <th className="px-6 py-4 text-xs font-bold uppercase tracking-wider text-zinc-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-150">
                {filteredOrgs.map((org) => {
                  const hasDevices = org.deviceCount > 0;
                  return (
                    <tr 
                      key={org.id} 
                      className="hover:bg-zinc-50/80 transition-colors group"
                    >
                      {/* Name Col */}
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 bg-zinc-100 border border-zinc-200 rounded-lg group-hover:bg-emerald-50 group-hover:border-emerald-200 transition-colors flex-shrink-0">
                            <Building2 className="text-zinc-500 group-hover:text-emerald-600 transition-colors" size={16} />
                          </div>
                          <div>
                            <span className="font-bold text-zinc-900 group-hover:text-emerald-700 transition-colors text-sm line-clamp-1">
                              {org.name}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* ID Col */}
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-2 max-w-[280px]">
                          <span className="font-mono text-[11px] text-zinc-500 truncate" title={org.id}>
                            {org.id}
                          </span>
                          <button 
                            onClick={(e) => handleCopy(org.id, e)}
                            className="text-zinc-400 hover:text-zinc-800 p-1 rounded hover:bg-zinc-200/60 transition-all flex-shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100"
                            title="Copy Organization ID to clipboard"
                          >
                            {copiedId === org.id ? (
                              <Check size={11} className="text-emerald-600" />
                            ) : (
                              <Copy size={11} />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Total Devices Col */}
                      <td className="px-6 py-3.5 text-center">
                        {hasDevices ? (
                          <span className="bg-emerald-100/90 text-emerald-800 border border-emerald-200/50 px-2.5 py-0.5 rounded-full text-xs font-bold font-mono inline-block">
                            {org.deviceCount}
                          </span>
                        ) : (
                          <span className="bg-zinc-100 text-zinc-500 border border-zinc-200/50 px-2.5 py-0.5 rounded-full text-xs font-medium font-mono inline-block">
                            0
                          </span>
                        )}
                      </td>

                      {/* Status Breakdown Col */}
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-3 text-zinc-500 font-mono text-[11px]">
                          {hasDevices ? (
                            <>
                              <span className="flex items-center gap-1 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
                                {org.activeCount} Active
                              </span>
                              <span className="flex items-center gap-1 font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block"></span>
                                {org.pendingCount} Pending
                              </span>
                            </>
                          ) : (
                            <span className="text-zinc-400 italic font-sans text-xs">No devices registered</span>
                          )}
                        </div>
                      </td>

                      {/* Action Col */}
                      <td className="px-6 py-3.5 text-right">
                        {hasDevices ? (
                          <button
                            onClick={() => {
                              window.dispatchEvent(new CustomEvent('FILTER_BY_ORG', { detail: org.name }));
                              window.dispatchEvent(new Event('NAVIGATE_TO_INVENTORY'));
                            }}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-600 hover:text-emerald-700 font-semibold px-3 py-1 rounded-lg border border-emerald-200/40 hover:border-emerald-200 text-xs inline-flex items-center gap-1.5 transition-all"
                          >
                            View Items
                            <ExternalLink size={11} />
                          </button>
                        ) : (
                          <span className="text-zinc-300 text-xs italic">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {filteredOrgs.length === 0 && (
          <div className="bg-white border border-zinc-200 rounded-2xl p-12 text-center">
            <Building2 size={48} className="mx-auto text-zinc-300 mb-3" />
            <p className="text-zinc-500 font-medium">No organizations found matching &ldquo;{searchQuery}&rdquo;</p>
            <p className="text-xs text-zinc-400 mt-1">Check for spelling mistakes or verify the organization UUID is correct.</p>
          </div>
        )}

      </main>
    </div>
  );
}
