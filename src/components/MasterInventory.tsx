import React, { useState, useEffect } from 'react';
import { 
  Database, 
  LogIn, 
  LogOut, 
  Search, 
  ShieldCheck, 
  AlertCircle, 
  RefreshCw,
  Filter,
  ArrowLeft,
  Monitor,
  Hash,
  Activity
} from 'lucide-react';
import { cn } from '../lib/utils';
import { auth, googleProvider, logActivity } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';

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
  roomNo: string;
  ward: string;
  demoCommercial: string;
  installationDate: string;
  progress: string;
}

export default function MasterInventory({ onBack, onAnalyze }: MasterInventoryProps) {
  const [token, setToken] = useState<string | null>(localStorage.getItem('google_access_token'));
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
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const SPREADSHEET_ID = '1iEHR6m8aib20Eb5-ENWUNcSagwwRFKF0wzNcKuDAPsc';
  const SHEET_NAME = 'Master List';

  useEffect(() => {
    const accessToken = localStorage.getItem('google_access_token');
    if (accessToken) {
      setToken(accessToken);
      fetchSheetData(accessToken);
    }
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

  const handleReauth = async () => {
    setIsAuthenticating(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
        setToken(credential.accessToken);
        fetchSheetData(credential.accessToken);
      } else {
        throw new Error("Failed to obtain access token for Google Sheets. Please try again.");
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to authenticate');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const fetchSheetData = async (accessToken: string, force: boolean = false) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/master-devices?refresh=${force}`, {
        headers: {
          'Authorization': `Bearer ${accessToken}`
        }
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        if (response.status === 401) {
          localStorage.removeItem('google_access_token');
          setToken(null);
          setData([]);
          throw new Error("Authentication failed or token expired. Please click 'Connect Google Sheets' below to re-authenticate.");
        }
        if (response.status === 403) {
          throw new Error("Access Denied: You don't have permission to view this spreadsheet. Please ensure it is shared with your account.");
        }
        throw new Error(errData.error || "Failed to fetch master devices list from Google Sheet and Dozee Org APIs.");
      }

      const result = await response.json();
      const rows = Array.isArray(result) ? result : [];
      setData(rows.filter((d: any) => d.deviceNumber));
    } catch (err: any) {
      setError(err.message);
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

  // Analytics
  const stats = {
    total: filteredData.length,
    done: filteredData.filter(d => d.progress?.toLowerCase().includes('done')).length,
    vs: filteredData.filter(d => d.dozeeDevice?.includes('VS')).length,
    se: filteredData.filter(d => d.dozeeDevice?.includes('SE')).length,
  };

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

  return (
    <div className="min-h-screen bg-[#fafafa] p-6 lg:p-10 font-sans text-zinc-900">
      <div className="max-w-7xl mx-auto">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
          <div className="space-y-1">
            <button 
              onClick={onBack}
              className="group flex items-center gap-2 text-zinc-400 hover:text-emerald-600 transition-colors mb-4"
            >
              <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
              <span className="text-xs font-bold uppercase tracking-widest">Back to Dashboard</span>
            </button>
            <h1 className="text-4xl font-black tracking-tight flex items-center gap-4">
              <div className="w-12 h-12 bg-zinc-900 text-white rounded-2xl flex items-center justify-center">
                <Database size={24} />
              </div>
              Master Inventory
            </h1>
            <p className="text-zinc-500 font-medium">Real-time device distribution across all organizations.</p>
          </div>

          <div className="flex items-center gap-3">
            {token && (
              <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100 text-xs font-bold">
                <ShieldCheck size={14} />
                Authenticated
              </div>
            )}
          </div>
        </header>

        {error && (
          <div className="mb-8 p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-3 text-rose-600 text-sm font-medium animate-in fade-in slide-in-from-top-4">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {token ? (
          <div className="space-y-8">
            {/* Analysis Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-2">Total Devices</div>
                <div className="text-3xl font-black text-zinc-900">{stats.total}</div>
                <div className="mt-2 text-[10px] font-bold text-zinc-300">Base on active filters</div>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-widest text-emerald-400 mb-2">Deployed (Done)</div>
                <div className="text-3xl font-black text-emerald-600">
                  {stats.done}
                  <span className="text-sm font-bold text-zinc-300 ml-2">({stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0}%)</span>
                </div>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-widest text-indigo-400 mb-2">Dozee VS</div>
                <div className="text-3xl font-black text-indigo-600">{stats.vs}</div>
                <div className="mt-2 text-[10px] font-bold text-zinc-300">Contactless Vitals</div>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-zinc-100 shadow-sm">
                <div className="text-[10px] font-black uppercase tracking-widest text-rose-400 mb-2">Dozee SE</div>
                <div className="text-3xl font-black text-rose-600">{stats.se}</div>
                <div className="mt-2 text-[10px] font-bold text-zinc-300">Special Edition</div>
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
                      "px-6 py-4 rounded-2xl font-bold flex items-center gap-2 transition-all shadow-sm",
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
                
                <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest font-bold text-zinc-400">
                  <span className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-100 rounded-full">
                    <Hash size={10} /> {filteredData.length} Shown
                  </span>
                  {filteredData.length > 0 && onAnalyze && (
                    <button 
                      onClick={() => onAnalyze(filteredData.map(d => d.deviceNumber))}
                      className="flex items-center gap-2 px-4 py-1.5 bg-emerald-600 text-white rounded-full hover:bg-emerald-700 transition-all font-black"
                    >
                      <Activity size={10} /> Analyze Selection
                    </button>
                  )}
                  <button 
                    onClick={() => token && fetchSheetData(token, true)}
                    className="p-2 hover:bg-zinc-100 rounded-xl transition-colors"
                  >
                    <RefreshCw size={16} className={cn(isLoading && "animate-spin text-emerald-500")} />
                  </button>
                </div>
              </div>

              {/* Advanced Filters Panel */}
              {isFilterOpen && (
                <div className="p-8 bg-zinc-900 rounded-[2.5rem] border border-zinc-800 animate-in fade-in zoom-in-95 duration-200 text-white">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div>
                      <h4 className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-6 flex items-center gap-2">
                        Organization Groups
                        <button 
                          onClick={() => setSelectedGroups([])}
                          className="ml-auto text-emerald-400 hover:text-emerald-300 transition-colors lowercase font-normal"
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
                              "px-4 py-2 rounded-xl text-xs font-bold transition-all border",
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
                        Device Models
                        <button 
                          onClick={() => setSelectedDeviceTypes([])}
                          className="ml-auto text-emerald-400 hover:text-emerald-300 transition-colors lowercase font-normal"
                        >
                          Clear all
                        </button>
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {deviceTypes.map((type: any) => (
                          <button
                            key={String(type)}
                            onClick={() => toggleDeviceType(String(type))}
                            className={cn(
                              "px-4 py-2 rounded-xl text-xs font-bold transition-all border",
                              selectedDeviceTypes.includes(String(type))
                                ? "bg-indigo-600 border-indigo-500 text-white"
                                : "bg-zinc-800 border-zinc-700 text-zinc-400 hover:bg-zinc-700"
                            )}
                          >
                            {String(type)}
                          </button>
                        ))}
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
                        <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Device</th>
                        <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Facility / Group</th>
                        <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Location</th>
                        <th className="px-8 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-50">
                      {isLoading ? (
                        Array.from({ length: 5 }).map((_, i) => (
                          <tr key={i} className="animate-pulse">
                            <td colSpan={4} className="px-8 py-6">
                              <div className="h-4 bg-zinc-100 rounded-full w-full" />
                            </td>
                          </tr>
                        ))
                      ) : filteredData.length > 0 ? (
                        filteredData.map((row, idx) => (
                          <tr key={idx} className="hover:bg-zinc-50/50 transition-colors group">
                            <td className="px-8 py-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-zinc-50 rounded-xl flex items-center justify-center text-zinc-400 group-hover:scale-110 transition-transform">
                                  <Monitor size={18} />
                                </div>
                                <div>
                                  <div className="font-bold text-zinc-900">{row.deviceNumber}</div>
                                  <div className="text-[10px] font-medium text-zinc-400">{row.dozeeDevice}</div>
                                </div>
                              </div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="font-bold text-zinc-800">{row.facilityName}</div>
                              <div className="text-[10px] text-zinc-400 font-bold uppercase tracking-widest">{row.group}</div>
                            </td>
                            <td className="px-8 py-6">
                              <div className="text-sm font-medium text-zinc-600">Room {row.roomNo}</div>
                              <div className="text-[10px] text-zinc-400">{row.ward}</div>
                            </td>
                            <td className="px-8 py-6">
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
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-8 py-20 text-center">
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
          </div>
        ) : (
          <div className="py-24 flex flex-col items-center justify-center text-center">
            <div className="w-24 h-24 bg-white rounded-[2rem] shadow-2xl shadow-zinc-200 flex items-center justify-center mb-8">
              <ShieldCheck size={48} className="text-emerald-500" />
            </div>
            <h2 className="text-3xl font-black mb-4">{isAuthenticating ? 'Authenticating...' : 'Action Required'}</h2>
            <p className="text-zinc-500 max-w-sm mb-10 font-medium leading-relaxed">
              To view the Master Inventory, we need your permission to access Google Sheets.
            </p>
            <button
              onClick={handleReauth}
              disabled={isAuthenticating}
              className="flex items-center gap-3 px-8 py-4 bg-zinc-900 text-white rounded-[1.5rem] font-bold hover:bg-zinc-800 transition-all hover:scale-105 shadow-2xl shadow-zinc-300 disabled:opacity-50"
            >
              <LogIn size={20} />
              {isAuthenticating ? 'Connecting...' : 'Connect Google Sheets'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
