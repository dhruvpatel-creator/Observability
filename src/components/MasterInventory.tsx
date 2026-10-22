import React, { useState, useEffect, useRef } from 'react';
import { 
  Database, 
  Search, 
  ShieldCheck, 
  AlertCircle, 
  RefreshCw,
  Filter,
  ArrowLeft,
  Monitor,
  Hash,
  Activity,
  CheckSquare,
  Square,
  CheckCheck,
  Check,
  X,
  AlertTriangle
} from 'lucide-react';
import { cn } from '../lib/utils';
import { auth } from '../lib/firebase';

interface MasterInventoryProps {
  onBack: () => void;
  onAnalyze?: (devices: string[]) => void;
}

interface MasterRow {
  group: string;
  facilityName: string;
  dozeeDevice: string;
  deviceNumber: string;
  clientId: string;
  recorderId?: string;
  roomNo: string;
  ward: string;
  demoCommercial: string;
  installationDate: string;
  progress: string;
  pairedStatus?: string;
  userId?: string;
}

export default function MasterInventory({ onBack, onAnalyze }: MasterInventoryProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [data, setData] = useState<MasterRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [localSearchQuery, setLocalSearchQuery] = useState('');

  // Debounce search to prevent UI freezing on large datasets
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(localSearchQuery);
    }, 400);
    return () => clearTimeout(timer);
  }, [localSearchQuery]);

  const [error, setError] = useState<string | null>(null);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedDeviceTypes, setSelectedDeviceTypes] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [selectedDevices, setSelectedDevices] = useState<Set<string>>(new Set());
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchSheetData();
  }, []);

  useEffect(() => {
    const handleFilter = (e: Event) => {
      const orgName = (e as CustomEvent).detail;
      if (orgName) {
        setLocalSearchQuery(orgName);
      }
    };
    window.addEventListener('FILTER_BY_ORG', handleFilter);
    return () => window.removeEventListener('FILTER_BY_ORG', handleFilter);
  }, []);

  const fetchSheetData = async (force: boolean = false) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/master-devices?refresh=${force}`);

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (response.status === 403) {
          throw new Error("Access Denied: You don't have permission to view this master inventory.");
        }
        throw new Error(errData.error || "Failed to fetch master devices list from Dozee Org APIs.");
      }

      const result = await response.json();
      const rows = Array.isArray(result) ? result : [];
      
      setData(rows.filter((d: any) => d.deviceNumber));
    } catch (err: any) {
      setError(err.message || 'Failed to load master inventory');
    } finally {
      setIsLoading(false);
    }
  };

  // Extract unique groups and device types for filters
  const groups = Array.from(new Set(data.map(d => d.group))).filter(Boolean).sort();
  const deviceTypes = Array.from(new Set(data.map(d => d.dozeeDevice))).filter(Boolean).sort();

  const filteredData = data.filter(row => {
    const matchesSearch = Object.values(row).some(val => 
      String(val || '').toLowerCase().includes(searchQuery.toLowerCase())
    );
    const matchesGroup = selectedGroups.length === 0 || selectedGroups.includes(row.group);
    const matchesDevice = selectedDeviceTypes.length === 0 || selectedDeviceTypes.includes(row.dozeeDevice);
    
    return matchesSearch && matchesGroup && matchesDevice;
  });

  // Analytics stats
  const stats = {
    total: filteredData.length,
    vs: filteredData.filter(d => (d.dozeeDevice || '').toLowerCase().includes('vs')).length,
    se: filteredData.filter(d => (d.dozeeDevice || '').toLowerCase().includes('se')).length,
    nx: filteredData.filter(d => {
      const dev = (d.dozeeDevice || '').toLowerCase();
      return dev.includes('nx') || dev.includes('incorrect');
    }).length,
  };

  const visibleDevices = filteredData.filter(d => Boolean(d.deviceNumber));
  const visibleDeviceNumbers = visibleDevices.map(d => d.deviceNumber);
  const visibleSelectedCount = visibleDeviceNumbers.filter(id => selectedDevices.has(id)).length;
  const isAllFilteredSelected = visibleDeviceNumbers.length > 0 && visibleSelectedCount === visibleDeviceNumbers.length;
  const isSomeFilteredSelected = visibleSelectedCount > 0 && visibleSelectedCount < visibleDeviceNumbers.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = isSomeFilteredSelected;
    }
  }, [isSomeFilteredSelected]);

  const toggleGroup = (group: string) => {
    setSelectedGroups(prev => 
      prev.includes(group) ? prev.filter(g => g !== group) : [...prev, group]
    );
  };

  const toggleDeviceType = (type: string) => {
    setSelectedDeviceTypes(prev => 
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  const toggleDevice = (deviceNumber: string) => {
    if (!deviceNumber) return;
    setSelectedDevices(prev => {
      const next = new Set(prev);
      if (next.has(deviceNumber)) {
        next.delete(deviceNumber);
      } else {
        next.add(deviceNumber);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedDevices(prev => {
      const next = new Set(prev);
      visibleDeviceNumbers.forEach(id => next.add(id));
      return next;
    });
  };

  const deselectAllFiltered = () => {
    setSelectedDevices(prev => {
      const next = new Set(prev);
      visibleDeviceNumbers.forEach(id => next.delete(id));
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (isAllFilteredSelected) {
      deselectAllFiltered();
    } else {
      selectAllFiltered();
    }
  };

  const clearAllSelection = () => {
    setSelectedDevices(new Set());
  };

  const handleAnalyze = () => {
    if (!onAnalyze || selectedDevices.size === 0) return;
    const ordered = data
      .filter(d => selectedDevices.has(d.deviceNumber))
      .map(d => d.deviceNumber);
    const extra = Array.from(selectedDevices).filter(id => !ordered.includes(id));
    onAnalyze([...ordered, ...extra]);
  };

  return (
    <div className="min-h-screen bg-[#fafafa] p-6 lg:p-8 font-sans text-zinc-900 pb-28">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <button 
              onClick={onBack}
              className="group flex items-center gap-2 text-zinc-400 hover:text-emerald-600 transition-colors mb-2 cursor-pointer"
            >
              <ArrowLeft size={15} className="group-hover:-translate-x-1 transition-transform" />
              <span className="text-xs font-bold uppercase tracking-widest">Back to Dashboard</span>
            </button>
            <h1 className="text-3xl font-black tracking-tight flex items-center gap-3">
              <div className="w-10 h-10 bg-zinc-900 text-white rounded-xl flex items-center justify-center">
                <Database size={20} />
              </div>
              Master Inventory
            </h1>
          </div>
        </header>

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-3 text-rose-600 text-sm font-medium animate-in fade-in">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        <div className="space-y-6">
          {/* Analysis Stats (4 concise cards) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
              <div className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-1">Total Devices</div>
              <div className="text-2xl font-black text-zinc-900">{stats.total}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
              <div className="text-[10px] font-black uppercase tracking-widest text-indigo-500 mb-1">Dozee VS</div>
              <div className="text-2xl font-black text-indigo-600">{stats.vs}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
              <div className="text-[10px] font-black uppercase tracking-widest text-rose-500 mb-1">Dozee SE</div>
              <div className="text-2xl font-black text-rose-600">{stats.se}</div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-500 mb-1">NX / Dozee NX</div>
              <div className="text-2xl font-black text-amber-600">{stats.nx}</div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                <div className="relative flex-1 lg:w-96">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" size={18} />
                  <input
                    type="text"
                    placeholder="Search device ID, room, client..."
                    value={localSearchQuery}
                    onChange={(e) => setLocalSearchQuery(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-white border border-zinc-200 rounded-2xl focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all shadow-sm font-medium"
                  />
                </div>
                
                <button 
                  onClick={() => setIsFilterOpen(!isFilterOpen)}
                  className={cn(
                    "px-6 py-4 rounded-2xl font-bold flex items-center gap-2 transition-all shadow-sm cursor-pointer",
                    isFilterOpen || selectedGroups.length > 0 || selectedDeviceTypes.length > 0
                      ? "bg-emerald-600 text-white shadow-emerald-200"
                      : "bg-white text-zinc-600 border border-zinc-200"
                  )}
                >
                  <Filter size={18} />
                  Filters
                  {(selectedGroups.length + selectedDeviceTypes.length) > 0 && (
                    <span className="w-5 h-5 bg-white/20 rounded-full flex items-center justify-center text-[10px]">
                      {selectedGroups.length + selectedDeviceTypes.length}
                    </span>
                  )}
                </button>
              </div>
              
              <div className="flex flex-wrap items-center gap-2.5 text-[10px] uppercase tracking-widest font-bold text-zinc-400">
                <span className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 text-zinc-600 rounded-full font-bold">
                  <Hash size={10} /> {filteredData.length} Shown
                </span>

                {selectedDevices.size > 0 && (
                  <span className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-full font-black animate-in fade-in">
                    <CheckSquare size={11} className="text-emerald-700" /> {selectedDevices.size} Selected
                  </span>
                )}

                {onAnalyze && (
                  <button 
                    onClick={handleAnalyze}
                    disabled={selectedDevices.size === 0}
                    title={selectedDevices.size === 0 ? "Tick specific devices below to analyze" : `Analyze ${selectedDevices.size} selected devices`}
                    className={cn(
                      "flex items-center gap-2 px-4 py-2 rounded-full transition-all font-black text-xs cursor-pointer shadow-sm",
                      selectedDevices.size > 0
                        ? "bg-emerald-600 text-white hover:bg-emerald-700 hover:scale-105 shadow-emerald-600/30"
                        : "bg-zinc-200 text-zinc-400 cursor-not-allowed"
                    )}
                  >
                    <Activity size={12} />
                    {selectedDevices.size > 0 ? `Analyze Selected (${selectedDevices.size})` : 'Select Devices to Analyze'}
                  </button>
                )}

                <button 
                  onClick={() => fetchSheetData(true)}
                  className="p-2 hover:bg-zinc-100 rounded-xl transition-colors cursor-pointer"
                  title="Refresh data"
                >
                  <RefreshCw size={16} className={cn(isLoading && "animate-spin text-emerald-500")} />
                </button>
              </div>
            </div>

            {/* Selection helper bar */}
            {filteredData.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-zinc-100/80 rounded-2xl border border-zinc-200/70 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-zinc-500 font-semibold text-[11px] uppercase tracking-wider mr-1">
                    Quick Selection:
                  </span>
                  <button
                    onClick={toggleSelectAllFiltered}
                    className="px-3 py-1 bg-white hover:bg-zinc-50 border border-zinc-200 rounded-lg font-bold text-zinc-700 transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
                  >
                    {isAllFilteredSelected ? (
                      <>
                        <Square size={13} className="text-zinc-400" />
                        Deselect All Filtered ({visibleDeviceNumbers.length})
                      </>
                    ) : (
                      <>
                        <CheckSquare size={13} className="text-emerald-600" />
                        Select All Filtered ({visibleDeviceNumbers.length})
                      </>
                    )}
                  </button>



                  {selectedDevices.size > 0 && (
                    <button
                      onClick={clearAllSelection}
                      className="px-3 py-1 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 rounded-lg font-bold transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
                    >
                      <X size={13} />
                      Clear All ({selectedDevices.size})
                    </button>
                  )}
                </div>

                <div className="text-zinc-500 text-[11px] font-medium flex items-center gap-2">
                  <span>
                    <strong className="text-zinc-800">{visibleSelectedCount}</strong> of <strong className="text-zinc-800">{visibleDeviceNumbers.length}</strong> visible devices ticked
                  </span>
                  {selectedDevices.size > visibleSelectedCount && (
                    <span className="text-zinc-400">
                      (+{selectedDevices.size - visibleSelectedCount} in other filters)
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Advanced Filters Panel */}
            {isFilterOpen && (
              <div className="p-8 bg-zinc-900 rounded-[2.5rem] border border-zinc-800 animate-in fade-in zoom-in-95 duration-200 text-white">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-6 flex items-center gap-2">
                      Organization Groups
                      <button 
                        onClick={() => setSelectedGroups([])}
                        className="ml-auto text-emerald-400 hover:text-emerald-300 transition-colors lowercase font-normal cursor-pointer"
                      >
                        Clear all
                      </button>
                    </h4>
                    <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                      {groups.map((group: any) => (
                        <button
                          key={String(group)}
                          onClick={() => toggleGroup(String(group))}
                          className={cn(
                            "px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer",
                            selectedGroups.includes(String(group))
                              ? "bg-emerald-600 border-emerald-500 text-white"
                              : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700"
                          )}
                        >
                          {String(group)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-6 flex items-center gap-2">
                      Device Models / Types
                      <button 
                        onClick={() => setSelectedDeviceTypes([])}
                        className="ml-auto text-emerald-400 hover:text-emerald-300 transition-colors lowercase font-normal cursor-pointer"
                      >
                        Clear all
                      </button>
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {deviceTypes.map((type: any) => {
                        const isTypeNX = String(type).toLowerCase().includes('nx');
                        return (
                          <button
                            key={String(type)}
                            onClick={() => toggleDeviceType(String(type))}
                            className={cn(
                              "px-4 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer",
                              selectedDeviceTypes.includes(String(type))
                                ? isTypeNX ? "bg-amber-600 border-amber-500 text-white" : "bg-indigo-600 border-indigo-500 text-white"
                                : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700"
                            )}
                          >
                            {String(type)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-white border border-zinc-200 rounded-[2.5rem] overflow-hidden shadow-sm">
              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-zinc-50/50 border-b border-zinc-100">
                      <th className="px-6 py-6 text-center w-14">
                        <div className="flex items-center justify-center">
                          <input 
                            type="checkbox"
                            ref={selectAllCheckboxRef}
                            checked={isAllFilteredSelected}
                            onChange={toggleSelectAllFiltered}
                            title={isAllFilteredSelected ? "Deselect all visible devices" : "Select all visible devices"}
                            className="w-4 h-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                          />
                        </div>
                      </th>
                      <th className="px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Device</th>
                      <th className="px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Paired Status</th>
                      <th className="px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Facility / Group</th>
                      <th className="px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Location</th>
                      <th className="px-6 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-50">
                    {isLoading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <tr key={i} className="animate-pulse">
                          <td colSpan={6} className="px-8 py-6">
                            <div className="h-4 bg-zinc-100 rounded-full w-full" />
                          </td>
                        </tr>
                      ))
                    ) : filteredData.length > 0 ? (
                      filteredData.map((row, idx) => {
                        const isSelected = selectedDevices.has(row.deviceNumber);
                        const devName = (row.dozeeDevice || '').toLowerCase();
                        const isNX = devName.includes('nx') || devName.includes('incorrect');
                        return (
                          <tr 
                            key={idx} 
                            onClick={() => toggleDevice(row.deviceNumber)}
                            className={cn(
                              "hover:bg-zinc-50/70 transition-colors group cursor-pointer select-none",
                              isSelected && "bg-emerald-50/40 hover:bg-emerald-50/60"
                            )}
                          >
                            <td 
                              className="px-6 py-6 text-center w-14"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center justify-center">
                                <input 
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleDevice(row.deviceNumber)}
                                  className="w-4 h-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
                                  aria-label={`Select device ${row.deviceNumber}`}
                                />
                              </div>
                            </td>
                            <td className="px-6 py-6">
                              <div className="flex items-center gap-3">
                                <div className={cn(
                                  "w-10 h-10 rounded-xl flex items-center justify-center transition-all group-hover:scale-105",
                                  isSelected ? "bg-emerald-100 text-emerald-700" : isNX ? "bg-amber-100 text-amber-700" : "bg-zinc-50 text-zinc-400"
                                )}>
                                  {isNX ? <AlertTriangle size={18} /> : <Monitor size={18} />}
                                </div>
                                <div>
                                  <div className="font-bold text-zinc-900 flex items-center gap-2">
                                    {row.deviceNumber}
                                    {isSelected && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    )}
                                  </div>
                                  <div className="text-[10px] font-mono text-zinc-500 font-medium">
                                    ID: {row.clientId}
                                  </div>
                                  <div className={cn(
                                    "text-[10px] font-bold uppercase tracking-wider mt-0.5",
                                    isNX ? "text-amber-600" : "text-zinc-400"
                                  )}>
                                    {row.dozeeDevice}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-6">
                              <div className="flex flex-col gap-1">
                                <span className={cn(
                                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider w-fit flex items-center gap-1.5",
                                  (row.pairedStatus || '').toLowerCase().includes('paired (')
                                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                    : "bg-zinc-100 text-zinc-600 border border-zinc-200"
                                )}>
                                  <span className={cn(
                                    "w-1.5 h-1.5 rounded-full",
                                    (row.pairedStatus || '').toLowerCase().includes('paired (') ? "bg-emerald-500" : "bg-zinc-400"
                                  )} />
                                  {row.pairedStatus || 'Unpaired'}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-6">
                              <div className="font-bold text-zinc-800">{row.facilityName}</div>
                              <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">{row.group}</div>
                            </td>
                            <td className="px-6 py-6">
                              <div className="text-sm font-medium text-zinc-600">Room {row.roomNo}</div>
                              <div className="text-[10px] text-zinc-400">{row.ward}</div>
                            </td>
                            <td className="px-6 py-6">
                              <div className="flex flex-col gap-1.5">
                                <span className={cn(
                                  "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider w-fit",
                                  row.progress?.toLowerCase().includes('done') 
                                    ? "bg-emerald-50 text-emerald-600 border border-emerald-100" 
                                    : "bg-amber-50 text-amber-600 border border-amber-100"
                                )}>
                                  {row.progress || 'Pending'}
                                </span>
                                <div className="text-[10px] text-zinc-300 font-medium">Installed: {row.installationDate}</div>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-8 py-20 text-center">
                          <div className="flex flex-col items-center gap-4 text-zinc-400">
                            <Database size={48} className="opacity-10" />
                            <p className="text-sm font-medium italic">No matching records found in the master list.</p>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Floating Quick Action Bar when devices are selected */}
          {selectedDevices.size > 0 && (
            <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-zinc-900/95 backdrop-blur-md text-white px-5 py-3.5 rounded-2xl shadow-2xl border border-zinc-800 flex flex-wrap items-center gap-3.5 animate-in fade-in slide-in-from-bottom-4 duration-200 max-w-[95vw]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-black">
                  <CheckSquare size={16} />
                </div>
                <div>
                  <span className="font-bold text-sm text-white">
                    {selectedDevices.size} device{selectedDevices.size !== 1 ? 's' : ''} selected
                  </span>
                  <span className="text-[10px] text-zinc-400 ml-1.5 hidden md:inline">
                    ({visibleSelectedCount} in current view)
                  </span>
                </div>
              </div>

              <div className="h-4 w-px bg-zinc-700 hidden sm:block" />

              <div className="flex items-center gap-1.5">
                {visibleSelectedCount < visibleDeviceNumbers.length && (
                  <button 
                    onClick={selectAllFiltered}
                    className="text-xs text-zinc-300 hover:text-white px-2.5 py-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Select all visible ({visibleDeviceNumbers.length})
                  </button>
                )}
                {visibleSelectedCount > 0 && (
                  <button 
                    onClick={deselectAllFiltered}
                    className="text-xs text-zinc-400 hover:text-zinc-200 px-2.5 py-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    Deselect visible
                  </button>
                )}
                <button 
                  onClick={clearAllSelection}
                  className="text-xs text-rose-400 hover:text-rose-300 px-2.5 py-1 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  Clear all
                </button>
              </div>

              {onAnalyze && (
                <button 
                  onClick={handleAnalyze}
                  className="ml-auto px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-lg shadow-emerald-950/40 hover:scale-105 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Activity size={14} />
                  Analyze {selectedDevices.size} Selected →
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
