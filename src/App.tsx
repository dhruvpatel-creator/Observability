import React, { useState, useEffect } from 'react';
import Dashboard from './components/Dashboard';
import FacilityHealth from './components/FacilityHealth';
import MasterInventory from './components/MasterInventory';
import Login from './components/Login';
import { FileText, Database, LogOut } from 'lucide-react';
import { auth, logActivity } from './lib/firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'facility' | 'inventory'>('dashboard');
  const [preloadedDevices, setPreloadedDevices] = useState<string[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
      if (currentUser) {
        logActivity('PAGE_VIEW', `User landed on ${view}`);
      }
    });

    return () => unsubscribe();
  }, []);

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

  if (view === 'facility') {
    return <FacilityHealth onBack={() => setView('dashboard')} />;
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
        onNavigateToFacility={() => setView('facility')} 
        initialDevices={preloadedDevices}
      />
      
      <div className="fixed bottom-6 right-6 flex flex-col gap-3 items-end z-[100]">
        <button 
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
          onClick={() => setView('inventory')}
          className="bg-zinc-900 hover:bg-zinc-800 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2"
          title="Master Inventory"
        >
          <Database size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Master Inventory
          </span>
        </button>

        <button 
          onClick={() => setView('facility')}
          className="bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 group flex items-center gap-2"
          title="Facility Health Reports"
        >
          <FileText size={24} />
          <span className="max-w-0 overflow-hidden group-hover:max-w-xs transition-all duration-300 font-bold whitespace-nowrap text-sm">
            Facility Reports
          </span>
        </button>
      </div>
    </div>
  );
}
