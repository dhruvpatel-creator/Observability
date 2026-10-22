/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileText, 
  Download, 
  ChevronRight, 
  Activity, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  Search,
  Filter,
  ArrowLeft,
  Loader2,
  PieChart as PieChartIcon,
  LayoutDashboard,
  Building2,
  Smartphone,
  User,
  Calendar,
  ExternalLink,
  Wrench
} from 'lucide-react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Legend, 
  Tooltip as RechartsTooltip 
} from 'recharts';
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';
import { FacilityDevice, FacilityReport, DeviceRecord, Config, ConsentPendingPatient, NonDozeeBed } from '../types';
import { fetchFacilityData, processDeviceData, fetchConsentPendingData, fetchNonDozeeBedData } from '../utils';
import FieldIntelligence from './FieldIntelligence/FieldIntelligence';
import DeviceDetail from './DeviceDetail';

// --- UI Components ---

const Card = ({ children, className, id, ...props }: { children: React.ReactNode; className?: string; id?: string; [key: string]: any }) => (
  <div id={id} className={`bg-white border border-zinc-200 rounded-xl shadow-sm ${className}`} {...props}>
    {children}
  </div>
);

const Badge = ({ children, variant = 'default' }: { children: React.ReactNode; variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'orange' | 'zinc' }) => {
  const variants = {
    default: "bg-zinc-100 text-zinc-800",
    success: "bg-emerald-100 text-emerald-800",
    warning: "bg-amber-100 text-amber-800",
    error: "bg-rose-100 text-rose-800",
    info: "bg-blue-100 text-blue-800",
    orange: "bg-orange-100 text-orange-800",
    zinc: "bg-zinc-100 text-zinc-800",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${variants[variant]}`}>
      {children}
    </span>
  );
};

interface FacilityHealthProps {
  onBack: () => void;
}

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#6366f1', '#8b5cf6'];

const STATUS_COLORS: Record<string, string> = {
  'Healthy': '#10b981',
  'Offline': '#ef4444',
  'Critical': '#991b1b',
  'Warning': '#f59e0b',
  'Sheet Disconnected': '#f97316',
  'WiFi Disconnected': '#3b82f6',
  'Weak WiFi': '#60a5fa',
  'Low FSR (Not Occupied)': '#8b5cf6',
  'Low Confidence': '#a855f7',
  'No Compute Logs': '#71717a',
  'No Logs Found': '#a1a1aa',
  'Fetch Error': '#dc2626',
  'File Stuck': '#4f46e5',
  'No Analysis': '#e4e4e7'
};

export default function FacilityHealth({ onBack }: FacilityHealthProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<FacilityDevice[]>([]);
  const [reports, setReports] = useState<FacilityReport[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'active' | 'inactive' | 'unpaired' | 'consent' | 'non-dozee'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(30);

  useEffect(() => {
    setVisibleCount(30);
  }, [selectedOrg, activeTab, searchQuery]);

  const [analyzingIssues, setAnalyzingIssues] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showFieldVisit, setShowFieldVisit] = useState(false);
  const [analysisData, setAnalysisData] = useState<DeviceRecord[]>([]);
  const [selectedDeepDive, setSelectedDeepDive] = useState<DeviceRecord | null>(null);

  const mainSheetId = '1enTYcMYGB-7r-lfRtNwC07VdxeBE_ZyEhTa_W2RIlVI';
  const mainGid = '1082625142'; 
  
  const additionalSheetId = '1xphvonDEoDBlV4wNHCmOaNShUyCdsfrMxo85BLdaxq4';

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Fetch Main Data
        const mainDevices = await fetchFacilityData(mainSheetId, mainGid);
        
        // Fetch Additional Data
        let allConsentPending: ConsentPendingPatient[] = [];
        let allNonDozeeBeds: NonDozeeBed[] = [];
        
        try {
          allConsentPending = await fetchConsentPendingData(additionalSheetId, 'Consent Pending');
          allNonDozeeBeds = await fetchNonDozeeBedData(additionalSheetId, 'Non Dozee Bed');
        } catch (e) {
          console.warn("Failed to fetch additional patient lists", e);
        }

        setDevices(mainDevices);

        // Group by Org
        const orgs = Array.from(new Set(mainDevices.map(d => d.orgName))).filter(Boolean);
        const generatedReports: FacilityReport[] = orgs.map(org => {
          const orgDevices = mainDevices.filter(d => d.orgName === org);
          
          // Filter additional lists by facility name if possible
          const matchingConsent = allConsentPending.filter(p => 
            p.facilityName.toLowerCase().includes(org.toLowerCase()) || 
            org.toLowerCase().includes(p.facilityName.toLowerCase())
          );
          
          const matchingNonDozee = allNonDozeeBeds.filter(b => 
            b.orgNamePcc.toLowerCase().includes(org.toLowerCase()) || 
            org.toLowerCase().includes(b.orgNamePcc.toLowerCase())
          );

          return {
            orgName: org,
            totalInstalled: orgDevices.length,
            pairedCount: orgDevices.filter(d => d.activeStatus !== 'Not Paired').length,
            activeCount: orgDevices.filter(d => d.activeStatus === 'Active').length,
            devices: orgDevices,
            consentPending: matchingConsent,
            nonDozeeBeds: matchingNonDozee
          };
        });
        setReports(generatedReports);
        if (generatedReports.length > 0) {
          const firstOrg = generatedReports[0].orgName;
          setSelectedOrg(firstOrg);
          // Trigger analysis for the first org
          setTimeout(() => {
            runIssueAnalysisForOrg(firstOrg, generatedReports);
          }, 500);
        }
      } catch (err: any) {
        console.error("Failed to load facility data", err);
        setError(err.message || "Failed to load facility data. Please ensure the Google Sheet is shared correctly.");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const runIssueAnalysisForOrg = async (orgName: string, currentReports: FacilityReport[]) => {
    const report = currentReports.find(r => r.orgName === orgName);
    if (!report) return;
    
    setAnalyzingIssues(true);
    try {
      const inactiveDevices = report.devices.filter(d => d.activeStatus === 'Inactive');
      if (inactiveDevices.length === 0) {
        setAnalyzingIssues(false);
        return;
      }

      const deviceNames = inactiveDevices.map(d => d.deviceId);
      
      // Fetch data from server
      const response = await fetch('/api/fetch-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceNames,
          mode: 'batch',
          startTime: Math.floor((Date.now() - 86400000) * 1000),
          endTime: Math.floor(Date.now() * 1000)
        })
      });

      if (!response.ok) throw new Error("Failed to fetch issue data");
      
      const result = await response.json();
      const hits = result.hits || [];
      
      const config: Config = {
        duplicateMergeWindow: 300,
        offlineThreshold: 30,
        disconnectDurationThreshold: 10,
        alertFrequencyThreshold: 5
      };

      const processed = processDeviceData(hits, config, Date.now() / 1000, {
        start: Math.floor((Date.now() - 86400000) * 1000),
        end: Math.floor(Date.now() * 1000)
      }, undefined, deviceNames);
      
      setAnalysisData(prev => {
        const filtered = prev.filter(p => !deviceNames.includes(p.devicename));
        return [...filtered, ...processed];
      });

      // Map back to devices
      const updatedDevices = report.devices.map(d => {
        const analysis = processed.find(p => p.devicename === d.deviceId);
        if (analysis) {
          return {
            ...d,
            issueStatus: analysis.status,
            issues: analysis.issues
          };
        }
        return d;
      });

      setReports(prev => prev.map(r => r.orgName === orgName ? { ...r, devices: updatedDevices } : r));
    } catch (error) {
      console.error("Issue analysis failed", error);
    } finally {
      setAnalyzingIssues(false);
    }
  };

  const currentReport = useMemo(() => {
    return reports.find(r => r.orgName === selectedOrg) || null;
  }, [reports, selectedOrg]);

  // Handle org change
  const handleOrgChange = (orgName: string) => {
    setSelectedOrg(orgName);
    runIssueAnalysisForOrg(orgName, reports);
  };

  const filteredDevices = useMemo(() => {
    if (!currentReport) return [];
    let list = currentReport.devices;
    
    if (activeTab === 'active') list = list.filter(d => d.activeStatus === 'Active');
    if (activeTab === 'inactive') list = list.filter(d => d.activeStatus === 'Inactive');
    if (activeTab === 'unpaired') list = list.filter(d => d.activeStatus === 'Not Paired');

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(d => 
        d.deviceName.toLowerCase().includes(q) || 
        d.deviceId.toLowerCase().includes(q) ||
        d.userId.toLowerCase().includes(q)
      );
    }
    return list;
  }, [currentReport, activeTab, searchQuery]);

  const issueDistribution = useMemo(() => {
    if (!currentReport) return [];
    const inactiveDevices = currentReport.devices.filter(d => d.activeStatus === 'Inactive');
    const counts: Record<string, number> = {};
    
    inactiveDevices.forEach(d => {
      const status = d.issueStatus || 'No Analysis';
      counts[status] = (counts[status] || 0) + 1;
    });

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [currentReport]);

  const runIssueAnalysis = async () => {
    if (!currentReport) return;
    
    setAnalyzingIssues(true);
    try {
      const inactiveDevices = currentReport.devices.filter(d => d.activeStatus === 'Inactive');
      if (inactiveDevices.length === 0) {
        setAnalyzingIssues(false);
        return;
      }

      const deviceNames = inactiveDevices.map(d => d.deviceId);
      
      // Fetch data from server
      const response = await fetch('/api/fetch-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceNames,
          mode: 'batch',
          startTime: Math.floor((Date.now() - 86400000) * 1000),
          endTime: Math.floor(Date.now() * 1000)
        })
      });

      if (!response.ok) throw new Error("Failed to fetch issue data");
      
      const result = await response.json();
      const hits = result.hits || [];
      
      const config: Config = {
        duplicateMergeWindow: 300,
        offlineThreshold: 30,
        disconnectDurationThreshold: 10,
        alertFrequencyThreshold: 5
      };

      const processed = processDeviceData(hits, config, Date.now() / 1000, {
        start: Math.floor((Date.now() - 86400000) * 1000),
        end: Math.floor(Date.now() * 1000)
      }, undefined, deviceNames);
      
      setAnalysisData(prev => {
        const filtered = prev.filter(p => !deviceNames.includes(p.devicename));
        return [...filtered, ...processed];
      });

      // Map back to devices
      const updatedDevices = currentReport.devices.map(d => {
        const analysis = processed.find(p => p.devicename === d.deviceId);
        if (analysis) {
          return {
            ...d,
            issueStatus: analysis.status,
            issues: analysis.issues
          };
        }
        return d;
      });

      setReports(prev => prev.map(r => r.orgName === selectedOrg ? { ...r, devices: updatedDevices } : r));
    } catch (error) {
      console.error("Issue analysis failed", error);
    } finally {
      setAnalyzingIssues(false);
    }
  };

  const downloadPDF = async () => {
    try {
      setDownloading(true);
      
      // Target the hidden export content instead of the main UI
      const element = document.getElementById('pdf-export-content');
      if (!element) return;

      // Temporarily show it for capture
      element.style.display = 'block';
      element.style.position = 'absolute';
      element.style.left = '0';
      element.style.top = '0';
      element.style.width = '1200px'; // Fixed width for consistent PDF layout
      element.style.zIndex = '-1';

      // Use html-to-image for better CSS support and reliability
      const dataUrl = await toPng(element, {
        quality: 0.95,
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        cacheBust: true,
      });

      // Hide it back
      element.style.display = 'none';

      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(dataUrl);
      const imgWidth = pdfWidth;
      const imgHeight = (imgProps.height * imgWidth) / imgProps.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      // Add first page
      pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pdfHeight;

      // Add subsequent pages if content is longer than one page
      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;
      }

      pdf.save(`Facility_Report_${selectedOrg?.replace(/\s+/g, '_') || 'Export'}.pdf`);
    } catch (err) {
      console.error('PDF Generation failed:', err);
      // Fallback to simple alert if it fails
      alert('Failed to generate PDF. The report might be too large or contains restricted elements.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDeepDive = async (device: DeviceRecord) => {
    setSelectedDeepDive(device);
    
    try {
      const fromP = Math.floor((Date.now() - 86400000) * 1000);
      const toP = Math.floor(Date.now() * 1000);

      // Fetch all logs, properties, and user records in parallel
      const fsrPromise = fetch(`/api/fsr-data?recorderId=${device.devicename}&from=${fromP}&to=${toP}`)
        .then(res => res.ok ? res.json() : null)
        .catch(() => null);

      const propsPromise = fetch(`/api/fsr-properties?deviceId=${device.devicename}`)
        .then(res => res.ok ? res.json() : null)
        .catch(() => null);

      const userId = device.allUserIds?.split('|')[0]?.trim();
      const userRecordsPromise = userId 
        ? fetch(`/api/user-records?userId=${userId}&from=${fromP}&to=${toP}`)
            .then(res => res.ok ? res.json() : [])
            .catch(() => [])
        : Promise.resolve([]);

      const [fsrData, fsrProperties, userRecords] = await Promise.all([
        fsrPromise,
        propsPromise,
        userRecordsPromise
      ]);

      setSelectedDeepDive(prev => {
        if (!prev) return null;
        return {
          ...prev,
          fsrData: fsrData || prev.fsrData,
          fsrProperties: fsrProperties || prev.fsrProperties,
          deepDive: {
            ...(prev.deepDive || { lastPairLog: null, isLoading: false, error: null, userRecords: [] }),
            userRecords: userRecords || []
          }
        };
      });
    } catch (err) {
      console.error("Deep dive fetch failed", err);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-zinc-50">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mb-4" />
        <p className="text-zinc-500 font-medium">Loading Facility Data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-zinc-50 p-6">
        <div className="max-w-md w-full bg-white p-8 rounded-2xl border border-zinc-200 shadow-xl text-center">
          <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="text-rose-500" size={32} />
          </div>
          <h2 className="text-xl font-bold text-zinc-900 mb-2">Connection Error</h2>
          <p className="text-sm text-zinc-500 mb-8 leading-relaxed">
            {error}
          </p>
          <div className="space-y-3">
            <button 
              onClick={() => window.location.reload()}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-emerald-500/20"
            >
              Try Again
            </button>
            <button 
              onClick={onBack}
              className="w-full bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold py-3 rounded-xl transition-all"
            >
              Go Back
            </button>
          </div>
          <div className="mt-8 pt-6 border-t border-zinc-100">
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest mb-2">Troubleshooting</p>
            <ul className="text-[10px] text-zinc-500 text-left space-y-1 list-disc pl-4">
              <li>Ensure the Google Sheet is "Published to the web"</li>
              <li>Verify the Sheet ID is correct</li>
              <li>Check if the sheet has public read access</li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button 
              onClick={onBack}
              className="p-2 hover:bg-zinc-100 rounded-lg transition-colors text-zinc-500"
            >
              <ArrowLeft size={20} />
            </button>
            <div>
              <h1 className="text-lg font-bold text-zinc-900">Facility Health Reports</h1>
              <p className="text-xs text-zinc-500">Field Team Operations Dashboard</p>
            </div>
          </div>
          
          <div className="flex items-center gap-3">
            <select 
              value={selectedOrg || ''} 
              onChange={(e) => handleOrgChange(e.target.value)}
              className="bg-zinc-100 border-none rounded-lg px-3 py-2 text-sm font-medium focus:ring-2 focus:ring-emerald-500"
            >
              {reports.map(r => (
                <option key={r.orgName} value={r.orgName}>{r.orgName}</option>
              ))}
            </select>
            <button 
              onClick={() => setShowFieldVisit(true)}
              className="flex items-center gap-2 bg-zinc-900 hover:bg-zinc-800 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm"
            >
              <Wrench size={16} className="text-emerald-400" />
              Start Field Visit
            </button>
            <button 
              onClick={downloadPDF}
              disabled={downloading}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white px-4 py-2 rounded-lg text-sm font-bold transition-all shadow-sm"
            >
              {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {downloading ? 'Exporting...' : 'Export PDF'}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        {currentReport ? (
          <div id="report-content" className="space-y-8">
            {showFieldVisit && (
              <FieldIntelligence 
                report={currentReport} 
                onClose={() => setShowFieldVisit(false)} 
              />
            )}

            {selectedDeepDive && (
              <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 md:p-8">
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="bg-zinc-50 w-full max-w-[1440px] max-h-full overflow-y-auto rounded-3xl shadow-2xl relative"
                >
                  <div className="sticky top-0 z-10 bg-zinc-50/80 backdrop-blur-md px-8 py-4 border-b border-zinc-200 flex justify-between items-center">
                    <div>
                      <h2 className="text-xl font-black text-zinc-900">Device Details & Telemetry</h2>
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">{selectedDeepDive.devicename}</p>
                    </div>
                    <button 
                      onClick={() => setSelectedDeepDive(null)}
                      className="p-1.5 hover:bg-zinc-200 rounded-full transition-colors"
                    >
                      <XCircle size={20} className="text-zinc-400" />
                    </button>
                  </div>
                  <div className="p-5 sm:p-6">
                    <DeviceDetail 
                      device={selectedDeepDive} 
                      onUpdateDevice={(updated) => setSelectedDeepDive(updated)}
                    />
                  </div>
                </motion.div>
              </div>
            )}
            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="p-6 flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center mb-4">
                  <Smartphone className="text-zinc-600" size={24} />
                </div>
                <div className="text-3xl font-black text-zinc-900">{currentReport.totalInstalled}</div>
                <div className="text-xs font-bold uppercase tracking-widest text-zinc-400 mt-1">Total Installed</div>
              </Card>
              
              <Card className="p-6 flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center mb-4">
                  <Activity className="text-emerald-600" size={24} />
                </div>
                <div className="text-3xl font-black text-emerald-600">{currentReport.activeCount}</div>
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-500 mt-1">Active Devices</div>
                <div className="text-[10px] font-bold text-emerald-400 mt-1">
                  {((currentReport.activeCount / currentReport.totalInstalled) * 100).toFixed(1)}% of Total
                </div>
              </Card>

              <Card className="p-6 flex flex-col items-center justify-center">
                <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center mb-4">
                  <User className="text-blue-600" size={24} />
                </div>
                <div className="text-3xl font-black text-blue-600">{currentReport.pairedCount}</div>
                <div className="text-xs font-bold uppercase tracking-widest text-blue-500 mt-1">Paired Devices</div>
                <div className="text-[10px] font-bold text-blue-400 mt-1">
                  {((currentReport.pairedCount / currentReport.totalInstalled) * 100).toFixed(1)}% of Total
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Issue Analysis Pie Chart (Only if analysis has run) */}
              {currentReport.devices.some(d => d.issueStatus) && (
                <Card className="p-6">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-6 flex items-center gap-2">
                    <AlertTriangle size={16} className="text-amber-500" />
                    Issue Analysis (Inactive Devices)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={issueDistribution}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {issueDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name] || '#cbd5e1'} />
                          ))}
                        </Pie>
                        <RechartsTooltip 
                          contentStyle={{ backgroundColor: '#fff', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          itemStyle={{ fontSize: '12px', fontWeight: 'bold' }}
                        />
                        <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
              )}

              {/* Device Status Distribution Pie Chart */}
              <Card className="p-6">
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-6 flex items-center gap-2">
                  <PieChartIcon size={16} className="text-emerald-500" />
                  Device Status Distribution
                </h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Active', value: currentReport.activeCount },
                          { name: 'Inactive', value: currentReport.pairedCount - currentReport.activeCount },
                          { name: 'Not Paired', value: currentReport.totalInstalled - currentReport.pairedCount }
                        ].filter(d => d.value > 0)}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        <Cell fill="#10b981" />
                        <Cell fill="#f59e0b" />
                        <Cell fill="#ef4444" />
                      </Pie>
                      <RechartsTooltip />
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            {/* Device List Section */}
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex bg-zinc-100 p-1 rounded-xl w-fit overflow-x-auto max-w-full">
                  {(['all', 'active', 'inactive', 'unpaired', 'consent', 'non-dozee'] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={`px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
                        activeTab === tab 
                          ? 'bg-white text-emerald-600 shadow-sm' 
                          : 'text-zinc-500 hover:text-zinc-700'
                      }`}
                    >
                      {tab.replace('-', ' ')}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" size={16} />
                  <input 
                    type="text"
                    placeholder="Search devices, IDs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-white border border-zinc-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>

              {activeTab === 'inactive' && (
                <div className="space-y-4">
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                        <AlertTriangle className="text-amber-600" size={20} />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-amber-900">Inactive Device Analysis</h4>
                        <p className="text-xs text-amber-700">Run issue analysis to identify why these devices are inactive.</p>
                      </div>
                    </div>
                    <button 
                      onClick={runIssueAnalysis}
                      disabled={analyzingIssues}
                      className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all"
                    >
                      {analyzingIssues ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                      {analyzingIssues ? 'Analyzing...' : 'Run Analysis'}
                    </button>
                  </div>

                  {/* Issue Summary for Inactive */}
                  {currentReport.devices.some(d => d.issueStatus) && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {['Offline', 'Warning', 'Healthy'].map(status => {
                        const count = currentReport.devices.filter(d => d.activeStatus === 'Inactive' && d.issueStatus === status).length;
                        if (count === 0) return null;
                        return (
                          <Card key={status} className="p-3 border-zinc-100">
                            <div className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">{status}</div>
                            <div className="text-xl font-black text-zinc-800">{count}</div>
                          </Card>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
                {activeTab === 'consent' ? (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200">
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Patient info</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">PCC room</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Status</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Insurance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {currentReport.consentPending && currentReport.consentPending.length > 0 ? (
                        currentReport.consentPending.map((p, idx) => (
                          <tr key={idx} className="hover:bg-zinc-50 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-bold text-zinc-900">{p.patientName}</div>
                              <div className="text-[10px] text-zinc-400 font-mono mt-0.5">MRN: {p.mrnId} | PID: {p.pccPatientId}</div>
                            </td>
                            <td className="px-6 py-4 text-sm font-medium text-zinc-600">{p.pccRoomNumber}</td>
                            <td className="px-6 py-4">
                              <Badge variant="warning">{p.consentStatus}</Badge>
                              <div className="text-[10px] text-zinc-400 mt-1 uppercase tracking-tighter">Stage: {p.stage}</div>
                            </td>
                            <td className="px-6 py-4 text-xs text-zinc-500">{p.insuranceStatus}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center text-zinc-400 italic text-sm">No consent pending patients found for this facility</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                ) : activeTab === 'non-dozee' ? (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200">
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Bed info</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Patient</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Org PCC</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {currentReport.nonDozeeBeds && currentReport.nonDozeeBeds.length > 0 ? (
                        currentReport.nonDozeeBeds.map((b, idx) => (
                          <tr key={idx} className="hover:bg-zinc-50 transition-colors">
                            <td className="px-6 py-4">
                              <div className="font-bold text-zinc-900">Room: {b.pccRoomNumber}</div>
                              <div className="text-[10px] text-zinc-400 font-mono mt-0.5">Patient ID: {b.patientId}</div>
                            </td>
                            <td className="px-6 py-4 text-sm font-medium text-zinc-700">{b.firstName} {b.lastName}</td>
                            <td className="px-6 py-4 text-xs text-zinc-500">{b.orgNamePcc}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={3} className="px-6 py-12 text-center text-zinc-400 italic text-sm">No non-Dozee beds found for this facility</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200">
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Device Info</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Status</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">User ID</th>
                        <th className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-zinc-400">Issue Analysis</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {filteredDevices.slice(0, visibleCount).map((device, idx) => (
                        <tr key={idx} className="hover:bg-zinc-50 transition-colors group cursor-pointer" onClick={() => handleDeepDive(device as any)}>
                          <td className="px-6 py-4">
                            <div className="font-bold text-zinc-900 group-hover:text-emerald-600 transition-colors flex items-center gap-2">
                              {device.deviceName}
                              <ExternalLink size={10} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <div className="text-[10px] text-zinc-400 font-mono mt-0.5">{device.deviceId}</div>
                            <div className="text-[10px] text-zinc-300 mt-1 flex items-center gap-1">
                              <Calendar size={10} /> {device.date}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <Badge variant={
                              device.activeStatus === 'Active' ? 'success' : 
                              device.activeStatus === 'Inactive' ? 'warning' : 'zinc'
                            }>
                              {device.activeStatus}
                            </Badge>
                          </td>
                          <td className="px-6 py-4">
                            {device.userId ? (
                              <div className="text-xs font-mono text-zinc-600 truncate max-w-[120px]" title={device.userId}>
                                {device.userId}
                              </div>
                            ) : (
                              <span className="text-zinc-300 text-[10px] italic">Not Paired</span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            {device.issueStatus ? (
                              <div className="space-y-1">
                                <Badge variant={
                                  device.issueStatus === 'Healthy' ? 'success' : 
                                  device.issueStatus === 'Warning' ? 'warning' : 'error'
                                }>
                                  {device.issueStatus}
                                </Badge>
                                {device.issues && device.issues.length > 0 && (
                                  <div className="text-[10px] text-zinc-500 leading-tight">
                                    {device.issues[0]}
                                    {device.issues.length > 1 && ` (+${device.issues.length - 1} more)`}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-zinc-300 text-[10px]">No analysis run</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredDevices.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-6 py-12 text-center text-zinc-400 italic text-sm">
                            <div className="flex flex-col items-center justify-center text-zinc-400">
                              <Search size={32} className="mb-2 opacity-20" />
                              <p className="text-sm font-medium">No devices found matching your criteria</p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
                {filteredDevices.length > visibleCount && activeTab !== 'consent' && activeTab !== 'non-dozee' && (
                  <div className="p-4 border-t border-zinc-100 flex justify-center bg-zinc-50/50">
                    <button 
                      onClick={() => setVisibleCount(prev => prev + 50)}
                      className="px-4 py-2 bg-white hover:bg-zinc-50 border border-zinc-200 text-zinc-700 rounded-xl text-xs font-bold transition-all shadow-sm"
                    >
                      Load More Devices (Showing {Math.min(visibleCount, filteredDevices.length)} of {filteredDevices.length})
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 bg-white border border-zinc-200 rounded-2xl">
            <Building2 size={48} className="text-zinc-200 mb-4" />
            <h3 className="text-lg font-bold text-zinc-900">No Organization Selected</h3>
            <p className="text-sm text-zinc-500">Please select an organization from the dropdown above.</p>
          </div>
        )}
        {/* Hidden PDF Export Content */}
        {currentReport && (
          <div id="pdf-export-content" style={{ display: 'none' }} className="p-12 bg-white">
            <div className="mb-12 border-b-4 border-emerald-600 pb-8">
              <h1 className="text-4xl font-black text-zinc-900 mb-2">Facility Health Report</h1>
              <div className="flex justify-between items-end">
                <div>
                  <p className="text-xl font-bold text-emerald-600">{currentReport.orgName}</p>
                  <p className="text-sm text-zinc-500">Generated on {new Date().toLocaleDateString(undefined, { timeZone: 'UTC' })} (UTC) at {new Date().toLocaleTimeString(undefined, { timeZone: 'UTC' })} (UTC)</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">Field Operations Dashboard</p>
                </div>
              </div>
            </div>

            {/* Stats Summary */}
            <div className="grid grid-cols-3 gap-8 mb-12">
              <div className="p-6 bg-zinc-50 rounded-2xl border border-zinc-100">
                <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Total Installed</p>
                <p className="text-4xl font-black text-zinc-900">{currentReport.totalInstalled}</p>
              </div>
              <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-100">
                <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-1">Active Devices</p>
                <p className="text-4xl font-black text-emerald-600">{currentReport.activeCount}</p>
                <p className="text-xs font-bold text-emerald-400 mt-1">{((currentReport.activeCount / currentReport.totalInstalled) * 100).toFixed(1)}% of Total</p>
              </div>
              <div className="p-6 bg-blue-50 rounded-2xl border border-blue-100">
                <p className="text-xs font-bold text-blue-600 uppercase tracking-widest mb-1">Paired Devices</p>
                <p className="text-4xl font-black text-blue-600">{currentReport.pairedCount}</p>
                <p className="text-xs font-bold text-blue-400 mt-1">{((currentReport.pairedCount / currentReport.totalInstalled) * 100).toFixed(1)}% of Total</p>
              </div>
            </div>

            {/* Charts Section for PDF */}
            <div className="grid grid-cols-2 gap-8 mb-12">
              <div className="p-6 border border-zinc-200 rounded-2xl">
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-6">Issue Analysis (Inactive)</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={issueDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        isAnimationActive={false}
                      >
                        {issueDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.name] || '#cbd5e1'} />
                        ))}
                      </Pie>
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-6 border border-zinc-200 rounded-2xl">
                <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-500 mb-6">Status Distribution</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Active', value: currentReport.activeCount },
                          { name: 'Inactive', value: currentReport.pairedCount - currentReport.activeCount },
                          { name: 'Not Paired', value: currentReport.totalInstalled - currentReport.pairedCount }
                        ].filter(d => d.value > 0)}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                        isAnimationActive={false}
                      >
                        <Cell fill="#10b981" />
                        <Cell fill="#f59e0b" />
                        <Cell fill="#ef4444" />
                      </Pie>
                      <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '10px', textTransform: 'uppercase', fontWeight: 'bold' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Tables Section */}
            <div className="space-y-12">
              {/* Active Devices Table */}
              <div>
                <h2 className="text-xl font-black text-zinc-900 mb-4 flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
                  Active Devices ({currentReport.devices.filter(d => d.activeStatus === 'Active').length})
                </h2>
                <table className="w-full text-left border-collapse border border-zinc-200 rounded-xl overflow-hidden">
                  <thead className="bg-zinc-50 border-b border-zinc-200">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Device Name</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Device ID</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">User ID</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {currentReport.devices.filter(d => d.activeStatus === 'Active').map((device, idx) => (
                      <tr key={idx}>
                        <td className="px-6 py-4 text-sm font-bold text-zinc-900">{device.deviceName}</td>
                        <td className="px-6 py-4 text-sm font-mono text-zinc-600">{device.deviceId}</td>
                        <td className="px-6 py-4 text-sm font-mono text-zinc-600">{device.userId}</td>
                        <td className="px-6 py-4 text-sm text-zinc-500">{device.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Inactive Devices Table */}
              <div>
                <h2 className="text-xl font-black text-zinc-900 mb-4 flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                  Inactive Devices ({currentReport.devices.filter(d => d.activeStatus === 'Inactive').length})
                </h2>
                <table className="w-full text-left border-collapse border border-zinc-200 rounded-xl overflow-hidden">
                  <thead className="bg-zinc-50 border-b border-zinc-200">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Device Info</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">User ID</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Issue Status</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Analysis Details</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {currentReport.devices.filter(d => d.activeStatus === 'Inactive').map((device, idx) => {
                      const analysis = analysisData.find(p => p.devicename === device.deviceId);
                      return (
                        <tr key={idx}>
                          <td className="px-6 py-4">
                            <div className="text-sm font-bold text-zinc-900">{device.deviceName}</div>
                            <div className="text-xs font-mono text-zinc-400">{device.deviceId}</div>
                          </td>
                          <td className="px-6 py-4 text-sm font-mono text-zinc-600">{device.userId}</td>
                          <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${
                              device.issueStatus === 'Healthy' ? 'bg-emerald-100 text-emerald-700' :
                              device.issueStatus === 'Warning' ? 'bg-amber-100 text-amber-700' :
                              device.issueStatus === 'Offline' ? 'bg-rose-100 text-rose-700' : 'bg-zinc-100 text-zinc-500'
                            }`}>
                              {device.issueStatus || 'No Analysis'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-xs text-zinc-500">
                            {device.issues?.join(', ') || '-'}
                          </td>
                          <td className="px-6 py-4">
                            <button 
                              onClick={() => analysis && handleDeepDive(analysis)}
                              disabled={!analysis}
                              className="text-xs font-bold text-emerald-600 hover:text-emerald-700 disabled:text-zinc-300 flex items-center gap-1"
                            >
                              <Activity size={14} />
                              View Telemetry
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Not Paired Devices Table */}
              <div>
                <h2 className="text-xl font-black text-zinc-900 mb-4 flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full bg-zinc-400"></div>
                  Not Paired Devices ({currentReport.devices.filter(d => d.activeStatus === 'Not Paired').length})
                </h2>
                <table className="w-full text-left border-collapse border border-zinc-200 rounded-xl overflow-hidden">
                  <thead className="bg-zinc-50 border-b border-zinc-200">
                    <tr>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Device Name</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Device ID</th>
                      <th className="px-6 py-4 text-xs font-bold uppercase text-zinc-500">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {currentReport.devices.filter(d => d.activeStatus === 'Not Paired').map((device, idx) => (
                      <tr key={idx}>
                        <td className="px-6 py-4 text-sm font-bold text-zinc-900">{device.deviceName}</td>
                        <td className="px-6 py-4 text-sm font-mono text-zinc-600">{device.deviceId}</td>
                        <td className="px-6 py-4 text-sm text-zinc-500">{device.date}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-20 pt-8 border-t border-zinc-100 text-center">
              <p className="text-xs text-zinc-400 font-bold uppercase tracking-widest">End of Report</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const RefreshCw = ({ size, className }: { size?: number, className?: string }) => (
  <svg 
    xmlns="http://www.w3.org/2000/svg" 
    width={size || 24} 
    height={size || 24} 
    viewBox="0 0 24 24" 
    fill="none" 
    stroke="currentColor" 
    strokeWidth="2" 
    strokeLinecap="round" 
    strokeLinejoin="round" 
    className={className}
  >
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M3 21v-5h5" />
  </svg>
);
