import React from 'react';
import { DeviceRecord } from '../types';
import { Activity, Wifi, AlertTriangle, CheckCircle, ChevronRight } from 'lucide-react';

interface DeviceListProps {
  devices: DeviceRecord[];
  onSelectDevice: (id: string) => void;
  selectedDeviceId: string | null;
}

const DeviceList: React.FC<DeviceListProps> = ({ devices, onSelectDevice, selectedDeviceId }) => {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-black/5 overflow-hidden">
      <div className="p-4 border-bottom border-black/5 flex justify-between items-center">
        <h3 className="text-sm font-bold uppercase tracking-widest text-black/40">Devices</h3>
        <span className="text-xs font-bold text-black/20">{devices.length} Total</span>
      </div>
      <div className="divide-y divide-black/5">
        {devices.map((device) => (
          <button
            key={device.devicename}
            onClick={() => onSelectDevice(device.devicename)}
            className={`w-full p-4 flex items-center gap-4 transition-all text-left hover:bg-[#F5F5F0] ${selectedDeviceId === device.devicename ? 'bg-[#F5F5F0] border-l-4 border-[#FF6321]' : 'border-l-4 border-transparent'}`}
          >
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              device.status === 'Critical' || device.status === 'Sheet Disconnected' ? 'bg-red-50 text-red-600' : 
              device.status === 'WiFi Disconnected' ? 'bg-orange-50 text-orange-600' :
              device.status === 'Warning' || device.status === 'Low FSR (Not Occupied)' || device.status === 'Low Confidence' ? 'bg-amber-50 text-amber-600' : 
              'bg-green-50 text-green-600'
            }`}>
              {device.status === 'Healthy' ? <CheckCircle size={20} /> : <AlertTriangle size={20} />}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-center mb-1">
                <h4 className="font-bold text-sm truncate">{device.devicename}</h4>
                <span className="text-[10px] font-bold text-black/30 uppercase">{device.deviceType}</span>
              </div>
              <p className="text-xs text-black/40 truncate">{device.facility || device.orgName}</p>
            </div>
            <ChevronRight size={16} className="text-black/20" />
          </button>
        ))}
      </div>
    </div>
  );
};

export default DeviceList;
