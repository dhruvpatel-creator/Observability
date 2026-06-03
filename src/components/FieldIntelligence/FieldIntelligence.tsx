import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ClipboardList, 
  ChevronLeft, 
  Camera, 
  CheckCircle2, 
  ArrowRight,
  X,
  Wrench,
  Save,
  Trash2,
  FileText,
  AlertCircle
} from 'lucide-react';
import { FacilityReport, FacilityDevice } from '../../types';

interface FieldIntelligenceProps {
  report: FacilityReport;
  onClose: () => void;
}

interface DeviceVisitRecord {
  deviceId: string;
  deviceName: string;
  photos: string[];
  notes: string;
  outcome: 'Resolved' | 'Pending' | 'Replacement Needed' | 'Escalated';
  timestamp: number;
}

export default function FieldIntelligence({ report, onClose }: FieldIntelligenceProps) {
  const [step, setStep] = useState<'list' | 'capture' | 'summary'>('list');
  const [selectedDevice, setSelectedDevice] = useState<FacilityDevice | null>(null);
  const [visitRecords, setVisitRecords] = useState<Record<string, DeviceVisitRecord>>({});
  
  // Current capture state
  const [currentNotes, setCurrentNotes] = useState('');
  const [currentPhotos, setCurrentPhotos] = useState<string[]>([]);
  const [currentOutcome, setCurrentOutcome] = useState<DeviceVisitRecord['outcome']>('Resolved');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inactiveDevices = report.devices.filter(d => d.activeStatus === 'Inactive');

  const startCapture = (device: FacilityDevice) => {
    setSelectedDevice(device);
    const existing = visitRecords[device.deviceId];
    if (existing) {
      setCurrentNotes(existing.notes);
      setCurrentPhotos(existing.photos);
      setCurrentOutcome(existing.outcome);
    } else {
      setCurrentNotes('');
      setCurrentPhotos([]);
      setCurrentOutcome('Resolved');
    }
    setStep('capture');
  };

  const saveRecord = () => {
    if (!selectedDevice) return;
    
    setVisitRecords(prev => ({
      ...prev,
      [selectedDevice.deviceId]: {
        deviceId: selectedDevice.deviceId,
        deviceName: selectedDevice.deviceName,
        photos: currentPhotos,
        notes: currentNotes,
        outcome: currentOutcome,
        timestamp: Date.now()
      }
    }));
    setStep('list');
    setSelectedDevice(null);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCurrentPhotos(prev => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    }
  };

  const removePhoto = (index: number) => {
    setCurrentPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const completedCount = Object.keys(visitRecords).length;

  return (
    <div className="fixed inset-0 z-50 bg-zinc-50 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="bg-white border-b border-zinc-200 px-4 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button 
            onClick={step === 'list' ? onClose : () => setStep('list')}
            className="p-2 hover:bg-zinc-100 rounded-full transition-colors"
          >
            <ChevronLeft size={20} className="text-zinc-600" />
          </button>
          <div>
            <h1 className="text-lg font-black text-zinc-900 leading-tight">Field Intelligence</h1>
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest">{report.orgName}</p>
          </div>
        </div>
        {step === 'list' && completedCount > 0 && (
          <button 
            onClick={() => setStep('summary')}
            className="px-4 py-2 bg-emerald-600 text-white text-xs font-black uppercase tracking-widest rounded-lg shadow-lg shadow-emerald-200 hover:bg-emerald-700 transition-all"
          >
            Finish Visit
          </button>
        )}
      </header>

      <main className="flex-1 overflow-y-auto p-4 pb-24">
        <AnimatePresence mode="wait">
          {step === 'list' ? (
            <motion.div 
              key="list"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-4"
            >
              <div className="bg-zinc-900 text-white p-6 rounded-3xl mb-6 shadow-xl relative overflow-hidden">
                <div className="relative z-10">
                  <h2 className="text-sm font-black uppercase tracking-wider mb-1 opacity-60">Visit Progress</h2>
                  <div className="flex items-end gap-2">
                    <span className="text-4xl font-black">{completedCount}</span>
                    <span className="text-xl font-bold opacity-40 mb-1">/ {inactiveDevices.length}</span>
                  </div>
                  <p className="text-xs font-medium mt-2 opacity-60">Devices requiring field inspection</p>
                </div>
                <Wrench className="absolute -right-4 -bottom-4 w-32 h-32 text-white/5 rotate-12" />
              </div>

              {inactiveDevices.map((device) => {
                const record = visitRecords[device.deviceId];
                return (
                  <button 
                    key={device.deviceId}
                    onClick={() => startCapture(device)}
                    className={`w-full text-left bg-white border ${record ? 'border-emerald-200 bg-emerald-50/30' : 'border-zinc-200'} p-4 rounded-2xl shadow-sm transition-all active:scale-[0.98] flex justify-between items-center`}
                  >
                    <div>
                      <h3 className="text-base font-black text-zinc-900">{device.deviceName}</h3>
                      <p className="text-xs font-mono text-zinc-400">{device.deviceId}</p>
                      {record && (
                        <div className="flex items-center gap-2 mt-2">
                          <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase rounded">
                            {record.outcome}
                          </span>
                          <span className="text-[10px] font-bold text-zinc-400">
                            {record.photos.length} Photos • Notes Added
                          </span>
                        </div>
                      )}
                    </div>
                    {record ? (
                      <CheckCircle2 size={24} className="text-emerald-500" />
                    ) : (
                      <ArrowRight size={20} className="text-zinc-300" />
                    )}
                  </button>
                );
              })}
            </motion.div>
          ) : step === 'capture' && selectedDevice ? (
            <motion.div 
              key="capture"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="bg-white p-6 rounded-3xl border border-zinc-200 shadow-sm">
                <h2 className="text-xl font-black text-zinc-900 mb-1">{selectedDevice.deviceName}</h2>
                <p className="text-xs font-mono text-zinc-400 mb-4">{selectedDevice.deviceId}</p>
                
                <div className="space-y-4">
                  {/* Photo Capture */}
                  <div>
                    <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-2 block">Visual Evidence</label>
                    <div className="grid grid-cols-3 gap-2">
                      {currentPhotos.map((photo, i) => (
                        <div key={i} className="relative aspect-square rounded-xl overflow-hidden border border-zinc-200">
                          <img src={photo} alt="Evidence" className="w-full h-full object-cover" />
                          <button 
                            onClick={() => removePhoto(i)}
                            className="absolute top-1 right-1 p-1 bg-black/50 text-white rounded-full"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="aspect-square rounded-xl border-2 border-dashed border-zinc-200 flex flex-col items-center justify-center text-zinc-400 hover:border-zinc-400 hover:text-zinc-600 transition-all"
                      >
                        <Camera size={24} />
                        <span className="text-[8px] font-black uppercase mt-1">Add Photo</span>
                      </button>
                    </div>
                    <input 
                      type="file" 
                      accept="image/*" 
                      capture="environment" 
                      className="hidden" 
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                    />
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-2 block">Observations & Actions</label>
                    <textarea 
                      value={currentNotes}
                      onChange={(e) => setCurrentNotes(e.target.value)}
                      placeholder="Describe what you observed and what actions you took..."
                      className="w-full p-4 bg-zinc-50 border border-zinc-200 rounded-2xl text-sm font-medium focus:ring-2 focus:ring-zinc-900 focus:border-transparent min-h-[120px] resize-none"
                    />
                  </div>

                  {/* Outcome */}
                  <div>
                    <label className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-2 block">Final Outcome</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['Resolved', 'Pending', 'Replacement Needed', 'Escalated'] as const).map((o) => (
                        <button
                          key={o}
                          onClick={() => setCurrentOutcome(o)}
                          className={`p-3 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                            currentOutcome === o 
                              ? 'bg-zinc-900 border-zinc-900 text-white shadow-lg' 
                              : 'bg-white border-zinc-200 text-zinc-500 hover:bg-zinc-50'
                          }`}
                        >
                          {o}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <button 
                onClick={saveRecord}
                className="w-full p-5 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-emerald-200 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <Save size={20} />
                Save Device Record
              </button>
            </motion.div>
          ) : step === 'summary' ? (
            <motion.div 
              key="summary"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-6"
            >
              <div className="text-center py-8">
                <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 size={40} />
                </div>
                <h2 className="text-2xl font-black text-zinc-900">Visit Summary</h2>
                <p className="text-zinc-500 font-medium">{completedCount} devices inspected</p>
              </div>

              <div className="space-y-4">
                {Object.values(visitRecords).map((record: DeviceVisitRecord) => (
                  <div key={record.deviceId} className="bg-white border border-zinc-200 p-6 rounded-3xl shadow-sm">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-base font-black text-zinc-900">{record.deviceName}</h3>
                        <p className="text-xs font-mono text-zinc-400">{record.deviceId}</p>
                      </div>
                      <span className={`px-2 py-1 rounded text-[10px] font-black uppercase ${
                        record.outcome === 'Resolved' ? 'bg-emerald-100 text-emerald-700' :
                        record.outcome === 'Replacement Needed' ? 'bg-rose-100 text-rose-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                        {record.outcome}
                      </span>
                    </div>
                    
                    <div className="space-y-4">
                      {record.notes && (
                        <div className="p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                          <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-1 flex items-center gap-1">
                            <FileText size={10} /> Observations
                          </p>
                          <p className="text-xs text-zinc-700 font-medium leading-relaxed">{record.notes}</p>
                        </div>
                      )}
                      
                      {record.photos.length > 0 && (
                        <div>
                          <p className="text-[10px] font-black text-zinc-400 uppercase tracking-widest mb-2">Evidence Photos</p>
                          <div className="flex gap-2 overflow-x-auto pb-2">
                            {record.photos.map((p, i) => (
                              <img key={i} src={p} alt="Evidence" className="w-20 h-20 object-cover rounded-xl border border-zinc-100 shrink-0" />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <button 
                onClick={onClose}
                className="w-full p-5 bg-zinc-900 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-zinc-200 active:scale-[0.98] transition-all"
              >
                Close & Return
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}
