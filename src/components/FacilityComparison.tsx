import React, { useMemo } from 'react';
import { DeviceRecord, FacilityStats } from '../types';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { Building2, AlertTriangle, Wifi, Activity, Database } from 'lucide-react';

interface FacilityComparisonProps {
  devices: DeviceRecord[];
}

const FacilityComparison: React.FC<FacilityComparisonProps> = ({ devices }) => {
  const facilityStats = useMemo(() => {
    const statsMap = new Map<string, FacilityStats>();

    devices.forEach(d => {
      const facilityName = d.facility || d.orgName || 'Unknown';
      const current = statsMap.get(facilityName) || {
        name: facilityName,
        deviceCount: 0,
        criticalCount: 0,
        warningCount: 0,
        avgVitalsQuality: 0,
        avgWiFiRssi: 0,
        uploadStuckTotal: 0
      };

      current.deviceCount++;
      if (d.status === 'Critical' || d.status === 'Sheet Disconnected') current.criticalCount++;
      if (d.status === 'Warning' || d.status === 'Low FSR (Not Occupied)') current.warningCount++;
      current.avgVitalsQuality += d.vitalsQuality === 'High' ? 100 : d.vitalsQuality === 'Moderate' ? 60 : 20;
      current.avgWiFiRssi += d.wifiAvgRssi || 0;
      current.uploadStuckTotal += d.uploadStuckCount || 0;

      statsMap.set(facilityName, current);
    });

    return Array.from(statsMap.values()).map(s => ({
      ...s,
      avgVitalsQuality: s.avgVitalsQuality / s.deviceCount,
      avgWiFiRssi: s.avgWiFiRssi / s.deviceCount
    }));
  }, [devices]);

  const COLORS = ['#FF6321', '#141414', '#999', '#ddd'];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="grid grid-cols-12 gap-8">
        {/* Facility Cards */}
        {facilityStats.map(facility => (
          <div key={facility.name} className="col-span-12 lg:col-span-6 bg-white p-8 rounded-2xl shadow-sm border border-black/5">
            <div className="flex justify-between items-start mb-8">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-[#F5F5F0] rounded-xl flex items-center justify-center text-[#141414]">
                  <Building2 size={24} />
                </div>
                <div>
                  <h3 className="text-2xl font-bold tracking-tight">{facility.name}</h3>
                  <p className="text-sm text-black/40 font-medium">{facility.deviceCount} Active Devices</p>
                </div>
              </div>
              <div className="flex gap-2">
                {facility.criticalCount > 0 && (
                  <span className="px-3 py-1 bg-red-50 text-red-600 rounded-full text-[10px] font-bold uppercase tracking-widest">
                    {facility.criticalCount} Critical
                  </span>
                )}
                {facility.warningCount > 0 && (
                  <span className="px-3 py-1 bg-amber-50 text-amber-600 rounded-full text-[10px] font-bold uppercase tracking-widest">
                    {facility.warningCount} Warning
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 mb-8">
              <div className="p-4 bg-[#F5F5F0] rounded-xl border border-black/5">
                <p className="text-[10px] uppercase tracking-widest text-black/40 mb-1">Avg WiFi</p>
                <div className="flex items-center gap-2">
                  <Wifi size={14} className={facility.avgWiFiRssi < -75 ? 'text-red-500' : 'text-green-500'} />
                  <span className="text-lg font-bold">{facility.avgWiFiRssi.toFixed(1)} dBm</span>
                </div>
              </div>
              <div className="p-4 bg-[#F5F5F0] rounded-xl border border-black/5">
                <p className="text-[10px] uppercase tracking-widest text-black/40 mb-1">Vitals Quality</p>
                <div className="flex items-center gap-2">
                  <Activity size={14} className={facility.avgVitalsQuality < 50 ? 'text-red-500' : 'text-green-500'} />
                  <span className="text-lg font-bold">{facility.avgVitalsQuality.toFixed(0)}%</span>
                </div>
              </div>
              <div className="p-4 bg-[#F5F5F0] rounded-xl border border-black/5">
                <p className="text-[10px] uppercase tracking-widest text-black/40 mb-1">Upload Stuck</p>
                <div className="flex items-center gap-2">
                  <Database size={14} className={facility.uploadStuckTotal > 50 ? 'text-red-500' : 'text-green-500'} />
                  <span className="text-lg font-bold">{facility.uploadStuckTotal}</span>
                </div>
              </div>
            </div>

            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[
                  { name: 'Critical', value: facility.criticalCount },
                  { name: 'Warning', value: facility.warningCount },
                  { name: 'Healthy', value: facility.deviceCount - facility.criticalCount - facility.warningCount }
                ]}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#999'}} />
                  <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#999'}} />
                  <Tooltip 
                    contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    <Cell fill="#ef4444" />
                    <Cell fill="#f59e0b" />
                    <Cell fill="#10b981" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>

      {/* Aggregate Comparison */}
      <div className="bg-white p-8 rounded-2xl shadow-sm border border-black/5">
        <h4 className="text-sm font-bold uppercase tracking-widest text-black/40 mb-8">WiFi Quality vs. Upload Stuck Correlation</h4>
        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={facilityStats} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f0f0f0" />
              <XAxis type="number" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#999'}} />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{fontSize: 10, fill: '#141414', fontWeight: 'bold'}} width={120} />
              <Tooltip 
                contentStyle={{borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)'}}
              />
              <Bar dataKey="uploadStuckTotal" name="Total Upload Stuck Events" fill="#FF6321" radius={[0, 4, 4, 0]} barSize={20} />
              <Bar dataKey="avgWiFiRssi" name="Avg WiFi RSSI" fill="#141414" radius={[0, 4, 4, 0]} barSize={20} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-6 p-4 bg-amber-50 border border-amber-100 rounded-xl flex items-start gap-4">
          <AlertTriangle className="text-amber-600 shrink-0 mt-1" size={18} />
          <p className="text-xs text-amber-800 leading-relaxed">
            <span className="font-bold">Root cause finding:</span> Upload Stuck at Vibrant is a WiFi infrastructure problem, not a device or server problem. 
            14 devices affected. DOZ-9074 (-86 dBm avg) and DOZ-9411 (-83 dBm avg) are the worst. Access point placement or additional APs needed.
          </p>
        </div>
      </div>
    </div>
  );
};

export default FacilityComparison;
