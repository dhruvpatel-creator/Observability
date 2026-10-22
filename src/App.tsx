import React, { useState, useEffect } from 'react';
import Dashboard from './components/Dashboard';
import AiDashboard from './components/AiDashboard';
import MasterInventory from './components/MasterInventory';
import ActiveDashboard from './components/ActiveDashboard';
import OrgsDashboard from './components/OrgsDashboard';
import AckDashboard from './components/AckDashboard';
import AnalyticsDashboard from './components/AnalyticsDashboard';
import DARDashboard from './components/DARDashboard';
import DARv2Dashboard from './components/DARv2Dashboard';
import ExecutiveDashboard from './components/ExecutiveDashboard';
import AdminDashboard from './components/AdminDashboard';
import NotificationAnalytics from './components/NotificationAnalytics';
import EmailAlertsDashboard from './components/EmailAlertsDashboard';
import Login from './components/Login';
import OccupancyCalibrationDashboard from './components/OccupancyCalibrationDashboard';
import LogsConsole from './components/LogsConsole';
import OpenObserveDownloader from './components/OpenObserveDownloader';
import { Database, LogOut, Building2, Terminal, BarChart3, Activity, Sliders, FileText, ShieldCheck } from 'lucide-react';
import { auth, logActivity } from './lib/firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'inventory'>('dashboard');
  const [preloadedDevices, setPreloadedDevices] = useState<string[]>([]);
  const isUrlActive = window.location.pathname === '/active';
  const isOrgsActive = window.location.pathname === '/orgs';
  const isAckActive = window.location.pathname === '/ack';
  const isAnalyticsActive = window.location.pathname === '/analytics';
  const isDarActive = window.location.pathname === '/dar' || window.location.pathname === '/darhourly' || window.location.pathname === '/dar-hourly';
  const isExecutiveActive = window.location.pathname === '/executive' || window.location.pathname === '/revenue';
  const isDarV1Active = window.location.pathname === '/darv1';
  const isAdminActive = window.location.pathname === '/admin';
  const isNotificationActive = window.location.pathname === '/notifications';
  const isEmailAlertsActive = window.location.pathname === '/email-alerts';
  const isOccupancyActive = window.location.pathname === '/occupancy';
  const isLogsActive = window.location.pathname === '/logs';
  const isDownloaderActive = window.location.pathname === '/downloader';
  const isAiActive = window.location.pathname === '/ai';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
      if (currentUser && !isUrlActive && !isOrgsActive && !isAckActive && !isAnalyticsActive && !isDarActive && !isNotificationActive && !isEmailAlertsActive && !isOccupancyActive && !isLogsActive) {
        logActivity('PAGE_VIEW', `User landed on ${view}`);
      } else if (currentUser && isAnalyticsActive) {
        logActivity('PAGE_VIEW', 'User landed on analytics dashboard');
      } else if (currentUser && isNotificationActive) {
        logActivity('PAGE_VIEW', 'User landed on notification analytics dashboard');
      } else if (currentUser && isEmailAlertsActive) {
        logActivity('PAGE_VIEW', 'User landed on email alerts manager');
      } else if (currentUser && isOccupancyActive) {
        logActivity('PAGE_VIEW', 'User landed on occupancy calibration dashboard');
      } else if (currentUser && isLogsActive) {
        logActivity('PAGE_VIEW', 'User landed on system & firebase logs console');
      }
    });

    return () => unsubscribe();
  }, [isUrlActive, isOrgsActive, isAckActive, isAnalyticsActive, isDarActive, isNotificationActive, isEmailAlertsActive, isOccupancyActive, isLogsActive]);

  useEffect(() => {
    if (user) {
      logActivity('PAGE_VIEW', `User switched to ${view}`);
    }
  }, [view, user]);

  React.useEffect(() => {
    const handleNavigate = () => setView('inventory');
    window.addEventListener('NAVIGATE_TO_INVENTORY', handleNavigate);
    return () => window.removeEventListener('NAVIGATE_TO_INVENTORY', handleNavigate);
  }, []);

  const handleLogout = async () => {
    try {
      localStorage.removeItem('google_access_token');
      await signOut(auth);
    } catch (err) {
      console.error('Failed to sign out', err);
    }
  };

  const handleAnalyzeFromInventory = (devices: string[]) => {
    setPreloadedDevices(devices);
    setView('dashboard');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (isUrlActive) {
    return <ActiveDashboard />;
  }

  if (isOrgsActive) {
    return <OrgsDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isAckActive) {
    return <AckDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isAnalyticsActive) {
    return <AnalyticsDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isAdminActive) {
    return <AdminDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isExecutiveActive) {
    return <ExecutiveDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isDarActive) {
    return <DARv2Dashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isDarV1Active) {
    return <DARDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isNotificationActive) {
    return <NotificationAnalytics onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isEmailAlertsActive) {
    return <EmailAlertsDashboard onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isOccupancyActive) {
    return (
      <div className="relative">
        <OccupancyCalibrationDashboard />
        <div className="fixed bottom-6 right-6 z-[100]">
          <button 
            onClick={() => { window.location.pathname = '/'; }}
            className="bg-slate-800 hover:bg-slate-900 text-white py-3 px-5 rounded-full shadow-2xl transition-all hover:scale-105 font-bold text-sm border border-slate-700 flex items-center gap-2 cursor-pointer"
          >
            ← Back to Hub
          </button>
        </div>
      </div>
    );
  }

  if (isLogsActive) {
    return <LogsConsole onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isDownloaderActive) {
    return <OpenObserveDownloader onBack={() => { window.location.pathname = '/'; }} />;
  }

  if (isAiActive) {
    return <AiDashboard />;
  }

  if (view === 'inventory') {
    return (
      <MasterInventory 
        onBack={() => setView('dashboard')} 
        onAnalyze={handleAnalyzeFromInventory}
      />
    );
  }

  return (
    <div className="relative">
      <Dashboard 
        initialDevices={preloadedDevices}
      />
      
      <div className="fixed bottom-6 right-6 flex flex-col gap-3 items-end z-[100]">
        <button 
          id="dock_logout_btn"
          onClick={handleLogout}
          className="bg-zinc-100 hover:bg-zinc-200 text-zinc-600 p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2 border border-zinc-200"
          title="Sign Out"
        >
          <LogOut size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Sign Out
          </span>
        </button>

        <button 
          id="dock_admin_btn"
          onClick={() => { window.location.pathname = '/admin'; }}
          className="bg-slate-800 hover:bg-slate-700 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2 border border-slate-600"
          title="Admin Manager (/admin)"
        >
          <ShieldCheck size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Admin Console (/admin)
          </span>
        </button>

        <button 
          id="dock_dar_btn"
          onClick={() => { window.location.pathname = '/darhourly'; }}
          className="bg-cyan-600 hover:bg-cyan-700 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2 border border-cyan-500"
          title="DAR Hourly Dashboard (/darhourly)"
        >
          <Activity size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            DAR Hourly (/darhourly)
          </span>
        </button>

        <button 
          id="dock_orgs_btn"
          onClick={() => { window.location.pathname = '/orgs'; }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2 border border-emerald-500"
          title="Organizations Directory"
        >
          <Building2 size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Organizations
          </span>
        </button>

        <button 
          id="dock_ack_btn"
          onClick={() => { window.location.pathname = '/ack'; }}
          className="bg-purple-600 hover:bg-purple-700 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2 border border-purple-500"
          title="SQL ACK Tracker Console"
        >
          <Terminal size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            ACK Tracker
          </span>
        </button>

        <button 
          id="dock_inventory_btn"
          onClick={() => setView('inventory')}
          className="bg-zinc-900 hover:bg-zinc-800 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2"
          title="Master Inventory"
        >
          <Database size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Master Inventory
          </span>
        </button>
      </div>
    </div>
  );
}
