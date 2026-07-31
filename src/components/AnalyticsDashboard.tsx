import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  BarChart3, 
  TrendingUp, 
  Users, 
  Activity, 
  Key, 
  FileText, 
  RefreshCw, 
  Search, 
  Filter, 
  Clock, 
  Globe, 
  ShieldAlert,
  ChevronRight,
  ExternalLink,
  Sliders,
  Sparkles
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Cell, 
  PieChart, 
  Pie, 
  Legend, 
  AreaChart, 
  Area, 
  CartesianGrid 
} from 'recharts';
import { formatInTimeZone } from 'date-fns-tz';

interface AnalyticsDashboardProps {
  onBack: () => void;
}

interface LogEntry {
  id: string;
  userId: string;
  email: string;
  activityType: 'LOGIN' | 'PAGE_VIEW' | 'ANALYSIS_RUN';
  details: string;
  timestamp: number;
}

interface UserStat {
  email: string;
  totalHits: number;
  logins: number;
  pageViews: number;
  analysisRuns: number;
  lastActive: number;
}

interface PageStat {
  page: string;
  count: number;
}

interface AnalyticsData {
  totalLogsCount: number;
  stats: {
    PAGE_VIEW: number;
    LOGIN: number;
    ANALYSIS_RUN: number;
  };
  userStats: UserStat[];
  pageStats: PageStat[];
  logs: LogEntry[];
}

export default function AnalyticsDashboard({ onBack }: AnalyticsDashboardProps) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'telemetry'>('overview');
  
  // Filtering & Search states for the Telemetry list
  const [searchEmail, setSearchEmail] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchDetail, setSearchDetail] = useState('');

  // Fetch usage analytics
  const fetchAnalytics = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/usage-analytics');
      if (!response.ok) {
        throw new Error(`Failed to fetch analytics: ${response.statusText}`);
      }
      const json = await response.json();
      setData(json);
    } catch (err: any) {
      console.error('Error fetching analytics data:', err);
      setError(err.message || 'Unknown error occurred while loading analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, []);

  // Format activity badges
  const getActivityBadge = (type: string) => {
    switch (type) {
      case 'LOGIN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">
            <Key size={12} />
            LOGIN
          </span>
        );
      case 'ANALYSIS_RUN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-100">
            <Activity size={12} />
            DIAGNOSTICS
          </span>
        );
      case 'PAGE_VIEW':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100">
            <FileText size={12} />
            PAGE_VIEW
          </span>
        );
    }
  };

  // Extract a nice avatar text or icon for user email
  const getUserAvatar = (email: string) => {
    if (!email || email === 'unknown@dozee.io') {
      return (
        <div className="w-8 h-8 rounded-full bg-zinc-100 text-zinc-600 flex items-center justify-center font-bold text-xs uppercase border border-zinc-200">
          U
        </div>
      );
    }
    const parts = email.split('@');
    const name = parts[0] || 'U';
    const init = name.substring(0, 2).toUpperCase();
    
    // Choose dynamic color based on email name length
    const bgColors = [
      'bg-blue-50 text-blue-700 border-blue-100',
      'bg-emerald-50 text-emerald-700 border-emerald-100',
      'bg-purple-50 text-purple-700 border-purple-100',
      'bg-amber-50 text-amber-700 border-amber-100',
      'bg-rose-50 text-rose-700 border-rose-100',
      'bg-indigo-50 text-indigo-700 border-indigo-100',
    ];
    const colorIndex = name.length % bgColors.length;
    
    return (
      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase border ${bgColors[colorIndex]}`} title={email}>
        {init}
      </div>
    );
  };

  // Filter logs list based on search filters
  const filteredLogs = useMemo(() => {
    if (!data || !data.logs) return [];
    return data.logs.filter(log => {
      const matchEmail = !searchEmail || log.email.toLowerCase().includes(searchEmail.toLowerCase());
      const matchType = filterType === 'ALL' || log.activityType === filterType;
      const matchDetail = !searchDetail || log.details.toLowerCase().includes(searchDetail.toLowerCase());
      return matchEmail && matchType && matchDetail;
    });
  }, [data, searchEmail, filterType, searchDetail]);

  // Aggregate stats by hour of day for the trend chart
  const hourlyTrendData = useMemo(() => {
    if (!data || !data.logs) return [];
    const hourlyCounts: Record<number, number> = {};
    // Initialize all 24 hours
    for (let i = 0; i < 24; i++) {
      hourlyCounts[i] = 0;
    }
    
    data.logs.forEach(log => {
      // Local hour representation
      const date = new Date(log.timestamp);
      const hour = date.getHours();
      hourlyCounts[hour] = (hourlyCounts[hour] || 0) + 1;
    });

    return Object.entries(hourlyCounts).map(([hour, count]) => ({
      hourLabel: `${hour.padStart(2, '0')}:00`,
      'Event Frequency': count
    }));
  }, [data]);

  // Colors for charts
  const ACTIVITY_COLORS = {
    PAGE_VIEW: '#3b82f6',    // blue-500
    LOGIN: '#10b981',        // emerald-500
    ANALYSIS_RUN: '#8b5cf6', // purple-500
  };

  const activityPieData = useMemo(() => {
    if (!data) return [];
    return [
      { name: 'Page Views', value: data.stats.PAGE_VIEW || 0, color: ACTIVITY_COLORS.PAGE_VIEW },
      { name: 'Logins', value: data.stats.LOGIN || 0, color: ACTIVITY_COLORS.LOGIN },
      { name: 'Diagnostics Runs', value: data.stats.ANALYSIS_RUN || 0, color: ACTIVITY_COLORS.ANALYSIS_RUN },
    ].filter(item => item.value > 0);
  }, [data]);

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col font-sans text-zinc-900 selection:bg-emerald-100 selection:text-emerald-900">
      {/* Upper Navigation Bar */}
      <header className="sticky top-0 bg-white border-b border-zinc-200 z-50 shadow-sm px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 hover:bg-zinc-100 rounded-full text-zinc-600 hover:text-zinc-900 transition-colors border border-zinc-200 bg-white shadow-xs flex items-center justify-center"
            title="Go back to Home"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md text-[10px] font-bold border border-emerald-100">ADMIN UTILITY</span>
              <h1 className="text-xl font-bold tracking-tight text-zinc-850">Website Usage & Analytics Console</h1>
            </div>
            <p className="text-xs text-zinc-500 font-medium">Real-time auditing, user performance, and activity profiling from Firestore telemetry logs</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchAnalytics}
            disabled={loading}
            className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-850 text-white px-4 py-2.5 rounded-lg text-xs font-semibold shadow-md transition-all hover:shadow-lg hover:-translate-y-0.5 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Refreshing...' : 'Refresh Data'}
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl flex items-start gap-3">
            <ShieldAlert className="text-red-500 mt-0.5 flex-shrink-0" size={18} />
            <div>
              <p className="text-sm font-bold">Analytics Engine Alert</p>
              <p className="text-xs mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {loading && !data ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600"></div>
            <p className="text-sm text-zinc-500 font-medium animate-pulse">Aggregating Firestore usage statistics...</p>
          </div>
        ) : (
          <>
            {/* KPI Overview Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs relative overflow-hidden group hover:shadow-md transition-all">
                <div className="absolute right-4 top-4 text-blue-100 group-hover:text-blue-200 group-hover:scale-110 transition-all">
                  <FileText size={48} className="stroke-[1.5]" />
                </div>
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Total Page Views</p>
                <p className="text-3xl font-black text-zinc-900 mt-2 font-mono">{data?.stats.PAGE_VIEW || 0}</p>
                <div className="flex items-center gap-1.5 mt-2.5 text-[10px] font-bold text-blue-600 bg-blue-50/50 px-2.5 py-1 rounded-md border border-blue-100/50 w-fit">
                  <Globe size={11} />
                  Site navigation & landing hits
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs relative overflow-hidden group hover:shadow-md transition-all">
                <div className="absolute right-4 top-4 text-emerald-100 group-hover:text-emerald-200 group-hover:scale-110 transition-all">
                  <Key size={48} className="stroke-[1.5]" />
                </div>
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">User Logins</p>
                <p className="text-3xl font-black text-zinc-900 mt-2 font-mono">{data?.stats.LOGIN || 0}</p>
                <div className="flex items-center gap-1.5 mt-2.5 text-[10px] font-bold text-emerald-600 bg-emerald-50/50 px-2.5 py-1 rounded-md border border-emerald-100/50 w-fit">
                  <Sparkles size={11} />
                  Google Authentication flows
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs relative overflow-hidden group hover:shadow-md transition-all">
                <div className="absolute right-4 top-4 text-purple-100 group-hover:text-purple-200 group-hover:scale-110 transition-all">
                  <Activity size={48} className="stroke-[1.5]" />
                </div>
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Diagnostics Runs</p>
                <p className="text-3xl font-black text-zinc-900 mt-2 font-mono">{data?.stats.ANALYSIS_RUN || 0}</p>
                <div className="flex items-center gap-1.5 mt-2.5 text-[10px] font-bold text-purple-600 bg-purple-50/50 px-2.5 py-1 rounded-md border border-purple-100/50 w-fit">
                  <TrendingUp size={11} />
                  FSR & Vitals Telemetry
                </div>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-zinc-200 shadow-xs relative overflow-hidden group hover:shadow-md transition-all">
                <div className="absolute right-4 top-4 text-indigo-100 group-hover:text-indigo-200 group-hover:scale-110 transition-all">
                  <Users size={48} className="stroke-[1.5]" />
                </div>
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Unique Users</p>
                <p className="text-3xl font-black text-zinc-900 mt-2 font-mono">{data?.userStats.length || 0}</p>
                <div className="flex items-center gap-1.5 mt-2.5 text-[10px] font-bold text-indigo-600 bg-indigo-50/50 px-2.5 py-1 rounded-md border border-indigo-100/50 w-fit">
                  <Users size={11} />
                  Distinct technician profiles
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex border-b border-zinc-200">
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-5 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
                  activeTab === 'overview'
                    ? 'border-emerald-600 text-emerald-700 font-bold bg-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <BarChart3 size={16} />
                Who & What (Overview Breakdown)
              </button>
              <button
                onClick={() => setActiveTab('telemetry')}
                className={`px-5 py-3 text-sm font-bold border-b-2 transition-all flex items-center gap-2 ${
                  activeTab === 'telemetry'
                    ? 'border-emerald-600 text-emerald-700 font-bold bg-white'
                    : 'border-transparent text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <Clock size={16} />
                Telemetry Event Stream
                <span className="ml-1 bg-zinc-100 text-zinc-600 text-[10px] px-2 py-0.5 rounded-full border border-zinc-250 font-bold">
                  {data?.logs.length || 0}
                </span>
              </button>
            </div>

            {/* Content Tabs */}
            {activeTab === 'overview' ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                
                {/* Column 1: Charts & Page stats (7/12) */}
                <div className="lg:col-span-7 flex flex-col gap-6">
                  
                  {/* Event Mix Charts Card */}
                  <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm flex flex-col">
                    <h2 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5 border-b border-zinc-150 pb-3 mb-4">
                      <BarChart3 className="text-emerald-600" size={16} />
                      Activity Composition & Distribution
                    </h2>
                    
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                      {/* Recharts Pie Chart (5/12) */}
                      <div className="md:col-span-5 h-48 flex justify-center items-center">
                        {activityPieData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={activityPieData}
                                cx="50%"
                                cy="50%"
                                innerRadius={45}
                                outerRadius={65}
                                paddingAngle={3}
                                dataKey="value"
                              >
                                {activityPieData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip 
                                contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '10px' }}
                                itemStyle={{ color: '#fff' }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        ) : (
                          <div className="text-xs text-zinc-400">No events found</div>
                        )}
                      </div>

                      {/* Legends/Detailed breakdown (7/12) */}
                      <div className="md:col-span-7 flex flex-col gap-3.5">
                        <p className="text-xs font-semibold text-zinc-500 leading-normal">
                          The current database session registers <span className="text-zinc-800 font-bold">{data?.totalLogsCount || 0} transactions</span>. 
                          Here is the balance profile of interactions:
                        </p>
                        <div className="space-y-2.5">
                          {activityPieData.map((item, idx) => {
                            const percent = data?.totalLogsCount ? ((item.value / data.totalLogsCount) * 100).toFixed(1) : '0';
                            return (
                              <div key={idx} className="flex items-center justify-between bg-zinc-50 border border-zinc-150 rounded-lg p-2 hover:bg-zinc-100 transition-colors">
                                <div className="flex items-center gap-2">
                                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                  <span className="text-xs font-bold text-zinc-700">{item.name}</span>
                                </div>
                                <div className="text-right font-mono text-xs font-semibold">
                                  <span className="text-zinc-900 font-black">{item.value}</span>
                                  <span className="text-zinc-400 ml-1.5 font-normal">({percent}%)</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Most Visited Pages Card */}
                  <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm">
                    <h2 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5 border-b border-zinc-150 pb-3 mb-4">
                      <Globe className="text-blue-600" size={16} />
                      Application Screen Navigation Hits (What is being used?)
                    </h2>

                    {data && data.pageStats.length > 0 ? (
                      <div className="space-y-3">
                        <div className="h-52 w-full mt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.pageStats} layout="vertical" margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f4f4f5" />
                              <XAxis type="number" fontSize={10} fontFamily="JetBrains Mono" stroke="#a1a1aa" />
                              <YAxis dataKey="page" type="category" width={110} fontSize={9} fontWeight="bold" stroke="#71717a" />
                              <Tooltip 
                                contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '10px' }}
                              />
                              <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]}>
                                {data.pageStats.map((entry, index) => (
                                  <Cell 
                                    key={`cell-${index}`} 
                                    fill={index === 0 ? '#2563eb' : index === 1 ? '#3b82f6' : index === 2 ? '#60a5fa' : '#93c5fd'} 
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-3 border-t border-zinc-100">
                          {data.pageStats.slice(0, 6).map((stat, idx) => (
                            <div key={idx} className="bg-zinc-50 border border-zinc-100 px-3 py-2 rounded-lg text-center">
                              <p className="text-[10px] font-bold text-zinc-400 uppercase truncate">{stat.page}</p>
                              <p className="text-base font-black text-zinc-800 font-mono mt-0.5">{stat.count} <span className="text-[10px] font-medium text-zinc-500 font-sans">hits</span></p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="py-8 text-center text-xs text-zinc-400">No screen navigation logs captured.</div>
                    )}
                  </div>

                  {/* Hourly activity load profile */}
                  <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm">
                    <h2 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5 border-b border-zinc-150 pb-3 mb-4">
                      <Clock className="text-purple-600" size={16} />
                      Hourly System Load Distribution (When is it used?)
                    </h2>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={hourlyTrendData}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f4f4f5" />
                          <XAxis dataKey="hourLabel" fontSize={9} fontFamily="JetBrains Mono" stroke="#a1a1aa" />
                          <YAxis fontSize={10} fontFamily="JetBrains Mono" stroke="#a1a1aa" />
                          <Tooltip contentStyle={{ backgroundColor: '#18181b', borderRadius: '8px', border: 'none', color: '#fff', fontSize: '10px' }} />
                          <Area type="monotone" dataKey="Event Frequency" stroke="#a855f7" strokeWidth={2} fillOpacity={0.1} fill="url(#colorFreq)" />
                          <defs>
                            <linearGradient id="colorFreq" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#a855f7" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                </div>

                {/* Column 2: User Stats Leaderboard (5/12) */}
                <div className="lg:col-span-5 flex flex-col gap-6">
                  
                  {/* Who is using it leaderboard card */}
                  <div className="bg-white rounded-2xl border border-zinc-200 p-5 shadow-sm flex flex-col flex-1">
                    <div className="border-b border-zinc-150 pb-3 mb-4">
                      <h2 className="text-sm font-bold text-zinc-800 flex items-center gap-1.5">
                        <Users className="text-indigo-600" size={16} />
                        Active User Leaderboard (Who is using how much?)
                      </h2>
                      <p className="text-[11px] text-zinc-400 font-medium mt-0.5">Ranking technicians and engineers by transaction intensity</p>
                    </div>

                    <div className="space-y-2.5 overflow-y-auto max-h-[750px] pr-1 scrollbar-thin">
                      {data && data.userStats.length > 0 ? (
                        data.userStats.map((user, idx) => {
                          const isCurrentUser = user.email === 'dhruvpatel@dozee.io';
                          return (
                            <div 
                              key={idx} 
                              className={`p-3.5 rounded-xl border transition-all flex flex-col gap-3 ${
                                isCurrentUser 
                                  ? 'bg-emerald-50/40 border-emerald-200 shadow-xs' 
                                  : 'bg-white hover:bg-zinc-50 border-zinc-200 hover:border-zinc-300'
                              }`}
                            >
                              {/* User Info Header */}
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                  {getUserAvatar(user.email)}
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs font-bold text-zinc-800 truncate max-w-[150px] sm:max-w-[180px]">{user.email.split('@')[0]}</p>
                                      {isCurrentUser && (
                                        <span className="bg-emerald-100 text-emerald-800 font-bold text-[8px] px-1.5 py-0.5 rounded border border-emerald-200">
                                          YOU
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[10px] font-medium text-zinc-400 truncate max-w-[180px]">{user.email}</p>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <span className="bg-zinc-900 text-white font-mono text-xs font-black px-2.5 py-1 rounded-lg">
                                    {user.totalHits}
                                  </span>
                                  <p className="text-[9px] font-bold text-zinc-400 uppercase mt-1">Total Hits</p>
                                </div>
                              </div>

                              {/* Action Split-bars */}
                              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-dashed border-zinc-200/80">
                                <div className="text-center">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase block">Logins</span>
                                  <span className="text-xs font-bold text-emerald-600 font-mono block mt-0.5">{user.logins}</span>
                                </div>
                                <div className="text-center border-x border-zinc-100">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase block">Page Views</span>
                                  <span className="text-xs font-bold text-blue-600 font-mono block mt-0.5">{user.pageViews}</span>
                                </div>
                                <div className="text-center">
                                  <span className="text-[9px] font-bold text-zinc-400 uppercase block">Diagnostics</span>
                                  <span className="text-xs font-bold text-purple-600 font-mono block mt-0.5">{user.analysisRuns}</span>
                                </div>
                              </div>

                              {/* Last Active Timestamp */}
                              <div className="flex items-center gap-1.5 text-[9px] text-zinc-400 font-medium bg-zinc-50 px-2 py-1 rounded border border-zinc-100 w-fit">
                                <Clock size={11} className="text-zinc-400" />
                                Last active: {formatInTimeZone(user.lastActive, 'UTC', 'MMM d, HH:mm')} UTC
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="text-center py-12 text-xs text-zinc-400 font-medium">No user stats available.</div>
                      )}
                    </div>
                  </div>

                </div>

              </div>
            ) : (
              /* Telemetry Event Stream Tab */
              <div className="bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden flex flex-col">
                
                {/* Advanced Search Filter Header */}
                <div className="p-4 bg-zinc-50 border-b border-zinc-200 flex flex-col md:flex-row items-stretch md:items-center gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                    <input
                      type="text"
                      placeholder="Search by user email..."
                      value={searchEmail}
                      onChange={e => setSearchEmail(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-white border border-zinc-250 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-500 transition-colors placeholder:text-zinc-400"
                    />
                  </div>

                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                    <input
                      type="text"
                      placeholder="Search details (e.g. 'inventory', 'mode')..."
                      value={searchDetail}
                      onChange={e => setSearchDetail(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-white border border-zinc-250 rounded-lg text-xs font-medium focus:outline-none focus:border-emerald-500 transition-colors placeholder:text-zinc-400"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold text-zinc-400 uppercase flex items-center gap-1">
                      <Filter size={11} />
                      Activity:
                    </span>
                    <select
                      value={filterType}
                      onChange={e => setFilterType(e.target.value)}
                      className="px-3 py-2 bg-white border border-zinc-250 rounded-lg text-xs font-bold text-zinc-700 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="ALL">ALL TYPES</option>
                      <option value="LOGIN">LOGIN ONLY</option>
                      <option value="PAGE_VIEW">PAGE VIEWS</option>
                      <option value="ANALYSIS_RUN">DIAGNOSTICS</option>
                    </select>
                  </div>
                </div>

                {/* Event Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-50/50 border-b border-zinc-200 text-[10px] font-bold uppercase text-zinc-400 tracking-wider">
                        <th className="px-5 py-3">Timestamp (UTC)</th>
                        <th className="px-5 py-3">User</th>
                        <th className="px-5 py-3">Activity Type</th>
                        <th className="px-5 py-3">Interaction Detail</th>
                        <th className="px-5 py-3 text-right">Event ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-150 text-xs">
                      {filteredLogs.length > 0 ? (
                        filteredLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-zinc-50/80 transition-colors group">
                            <td className="px-5 py-3.5 font-mono text-zinc-500 whitespace-nowrap">
                              {formatInTimeZone(log.timestamp, 'UTC', 'yyyy-MM-dd HH:mm:ss')}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2">
                                {getUserAvatar(log.email)}
                                <span className="font-bold text-zinc-700 truncate max-w-[160px]" title={log.email}>
                                  {log.email}
                                </span>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 whitespace-nowrap">
                              {getActivityBadge(log.activityType)}
                            </td>
                            <td className="px-5 py-3.5 text-zinc-600 font-medium">
                              <div className="max-w-[450px] truncate group-hover:text-zinc-900 transition-colors" title={log.details}>
                                {log.details}
                              </div>
                            </td>
                            <td className="px-5 py-3.5 font-mono text-[9px] text-zinc-400 text-right">
                              {log.id.slice(0, 8)}...
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="py-16 text-center text-zinc-400 font-medium">
                            No logs match the selected search filters.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Footer Count */}
                <div className="bg-zinc-50 p-3 border-t border-zinc-200 text-right text-[10px] font-bold text-zinc-400 uppercase">
                  Showing {filteredLogs.length} of {data?.logs.length || 0} loaded telemetry records
                </div>

              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
