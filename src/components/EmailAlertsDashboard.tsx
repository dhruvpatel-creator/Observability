import React, { useState, useEffect } from 'react';
import { 
  ArrowLeft, 
  Mail, 
  Plus, 
  Trash2, 
  ToggleLeft, 
  ToggleRight, 
  Send, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Clock, 
  Settings, 
  Sliders, 
  History, 
  AlertCircle 
} from 'lucide-react';
import { auth } from '../lib/firebase';

interface EmailAlertsDashboardProps {
  onBack: () => void;
}

interface TriggerRule {
  id: string;
  name: string;
  triggerType: 'DEVICE_STATUS_CHANGE' | 'CRITICAL_ALERT' | 'LOW_FSR';
  statusCondition: 'inactive_no_vitals' | 'inactive_low_conf' | 'unpaired' | 'all_errors' | string;
  emails: string;
  isActive: boolean;
  createdBy: string;
  updatedAt: string;
}

interface EmailLogEntry {
  id: string;
  triggerId: string;
  triggerName: string;
  recipient: string;
  subject: string;
  body: string;
  status: 'SUCCESS' | 'FAILED';
  error: string;
  timestamp: string;
}

export default function EmailAlertsDashboard({ onBack }: EmailAlertsDashboardProps) {
  // Navigation / Tabs
  const [activeTab, setActiveTab] = useState<'rules' | 'test' | 'logs'>('rules');

  // Rules list state
  const [rules, setRules] = useState<TriggerRule[]>([]);
  const [isLoadingRules, setIsLoadingRules] = useState(true);

  // Form state for creating rule
  const [ruleName, setRuleName] = useState('');
  const [triggerType, setTriggerType] = useState<'DEVICE_STATUS_CHANGE' | 'CRITICAL_ALERT' | 'LOW_FSR'>('DEVICE_STATUS_CHANGE');
  const [statusCondition, setStatusCondition] = useState('inactive_no_vitals');
  const [targetEmails, setTargetEmails] = useState(auth.currentUser?.email || '');
  const [isRuleActive, setIsRuleActive] = useState(true);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleSuccess, setRuleSuccess] = useState<string | null>(null);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  // Test Email state
  const [testRecipient, setTestRecipient] = useState(auth.currentUser?.email || '');
  const [testSubject, setTestSubject] = useState('Dozee System Notification: Operational Test Alert');
  const [testBody, setTestBody] = useState('Dear Engineer,\n\nThis is an automated test email confirming your Dozee Alerts & Monitoring connection is active and properly routing notifications.\n\nBest regards,\nDozee Dashboard Daemon');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Email Logs history
  const [logs, setLogs] = useState<EmailLogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);
  const [logRefreshCount, setLogRefreshCount] = useState(0);

  // Load Rules on mount
  const fetchRules = async () => {
    setIsLoadingRules(true);
    try {
      const response = await fetch('/api/email-triggers');
      if (!response.ok) throw new Error('Failed to load rules');
      const data = await response.json();
      setRules(data);
    } catch (err) {
      console.error('Failed to fetch email triggers:', err);
    } finally {
      setIsLoadingRules(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  // Load Email Dispatch Logs
  const fetchLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const response = await fetch('/api/email-logs');
      if (!response.ok) throw new Error('Failed to load logs');
      const data = await response.json();
      setLogs(data);
    } catch (err) {
      console.error('Failed to fetch email logs:', err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [logRefreshCount]);

  // Handle Create / Edit Rule
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError(null);
    setRuleSuccess(null);

    if (!ruleName.trim()) {
      setRuleError('Trigger name is required.');
      return;
    }

    if (!targetEmails.trim()) {
      setRuleError('Please specify at least one recipient email address.');
      return;
    }

    // Email validation
    const emailsList = targetEmails.split(',').map(e => e.trim()).filter(Boolean);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const email of emailsList) {
      if (!emailRegex.test(email)) {
        setRuleError(`Invalid email address format: "${email}"`);
        return;
      }
    }

    const id = editingRuleId || `trigger-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const triggerRule: TriggerRule = {
      id,
      name: ruleName.trim(),
      triggerType,
      statusCondition,
      emails: targetEmails.trim(),
      isActive: isRuleActive,
      createdBy: auth.currentUser?.email || 'unknown@dozee.io',
      updatedAt: new Date().toISOString()
    };

    try {
      const response = await fetch('/api/email-triggers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(triggerRule)
      });
      if (!response.ok) throw new Error('Failed to save trigger');

      setRuleSuccess(editingRuleId ? 'Trigger rule updated successfully!' : 'Trigger rule created and registered successfully!');
      
      // Reset form
      setRuleName('');
      setEditingRuleId(null);
      setIsRuleActive(true);
      fetchRules();
    } catch (err) {
      setRuleError('Failed to save trigger rule to database.');
    }
  };

  // Toggle active rule state instantly
  const handleToggleRuleActive = async (rule: TriggerRule) => {
    const updatedRule: TriggerRule = {
      ...rule,
      isActive: !rule.isActive,
      updatedAt: new Date().toISOString()
    };

    try {
      const response = await fetch('/api/email-triggers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedRule)
      });
      if (!response.ok) throw new Error('Failed to toggle status');
      fetchRules();
    } catch (err) {
      console.error('Failed to toggle rule active state', err);
    }
  };

  // Delete trigger rule
  const handleDeleteRule = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this trigger rule? This cannot be undone.')) {
      return;
    }

    try {
      const response = await fetch('/api/delete-email-trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      if (!response.ok) throw new Error('Failed to delete trigger');
      fetchRules();
    } catch (err) {
      console.error('Failed to delete trigger rule', err);
    }
  };

  // Edit trigger loader
  const handleEditRuleClick = (rule: TriggerRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setTriggerType(rule.triggerType);
    setStatusCondition(rule.statusCondition);
    setTargetEmails(rule.emails);
    setIsRuleActive(rule.isActive);
    setRuleError(null);
    setRuleSuccess(null);
  };

  // Cancel edit mode
  const handleCancelEdit = () => {
    setEditingRuleId(null);
    setRuleName('');
    setIsRuleActive(true);
    setRuleError(null);
    setRuleSuccess(null);
  };

  // Send Test Email Action
  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testRecipient.trim()) {
      setTestResult({ success: false, message: 'Please enter a target recipient email.' });
      return;
    }

    setIsSendingTest(true);
    setTestResult(null);

    try {
      // Get the Google Auth token from localStorage if available
      const accessToken = localStorage.getItem('google_access_token') || undefined;

      const response = await fetch('/api/send-test-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          to: testRecipient.trim(),
          subject: testSubject.trim(),
          body: testBody.trim(),
          accessToken
        })
      });

      if (!response.ok) {
        throw new Error(`Server response error: ${response.status} ${response.statusText}`);
      }

      const resData = await response.json();
      if (resData.success) {
        setTestResult({ 
          success: true, 
          message: 'Test email processed successfully. Verified logs recorded in history!' 
        });
      } else {
        setTestResult({ 
          success: false, 
          message: resData.error || 'The email delivery system failed to route the mail.' 
        });
      }
    } catch (err: any) {
      setTestResult({ 
        success: false, 
        message: err.message || 'An unexpected transport/connection error occurred.' 
      });
    } finally {
      setIsSendingTest(false);
      // Trigger logs reload
      setLogRefreshCount(prev => prev + 1);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-900 flex flex-col font-sans text-zinc-100 select-none pb-12">
      {/* Upper Navigation Header */}
      <header className="sticky top-0 bg-zinc-950 border-b border-zinc-800 z-50 shadow-md px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button 
            onClick={onBack}
            className="p-2 hover:bg-zinc-800 rounded-full text-zinc-400 hover:text-zinc-100 transition-colors border border-zinc-800 bg-zinc-900 shadow-sm flex items-center justify-center"
            title="Go back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="bg-red-950 text-red-400 px-2.5 py-0.5 rounded-full text-[10px] font-bold border border-red-900/60 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                EMAIL SYSTEM ACTIVE
              </span>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
                <Mail size={20} className="text-red-500" />
                Notification & Alerts Manager
              </h1>
            </div>
            <p className="text-xs text-zinc-400 font-medium mt-0.5">Define trigger conditions on real-time Device Activity Rates (DAR) and map automated email dispatches.</p>
          </div>
        </div>

        {/* Dashboard Menu Tabs */}
        <div className="flex bg-zinc-900 p-1 border border-zinc-800 rounded-xl">
          <button
            onClick={() => setActiveTab('rules')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'rules' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Settings size={13} />
            Trigger Rules ({rules.length})
          </button>
          <button
            onClick={() => setActiveTab('test')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'test' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Send size={13} />
            Send Test Mail
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'logs' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <History size={13} />
            Dispatch Logs ({logs.length})
          </button>
        </div>
      </header>

      {/* Main Grid View */}
      <main className="flex-1 p-6 max-w-7xl mx-auto w-full flex flex-col gap-6">
        
        {activeTab === 'rules' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Rule Config Form (5 cols) */}
            <div className="lg:col-span-5 bg-zinc-950 p-5 rounded-2xl border border-zinc-800 shadow-sm flex flex-col gap-4">
              <div className="border-b border-zinc-800 pb-3">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Sliders size={16} className="text-red-500" />
                  {editingRuleId ? 'Modify Email Trigger Rule' : 'Add New Email Trigger Rule'}
                </h2>
                <p className="text-[10px] text-zinc-400 font-medium mt-0.5">Determine which active scan metrics will auto-fire mailings.</p>
              </div>

              {ruleError && (
                <div className="bg-red-950/50 border border-red-900/60 text-red-300 p-3 rounded-lg text-xs flex items-start gap-2.5">
                  <AlertCircle size={15} className="mt-0.5 flex-shrink-0 text-red-400" />
                  <span>{ruleError}</span>
                </div>
              )}

              {ruleSuccess && (
                <div className="bg-emerald-950/50 border border-emerald-900/60 text-emerald-300 p-3 rounded-lg text-xs flex items-start gap-2.5">
                  <CheckCircle2 size={15} className="mt-0.5 flex-shrink-0 text-emerald-400" />
                  <span>{ruleSuccess}</span>
                </div>
              )}

              <form onSubmit={handleSaveRule} className="flex flex-col gap-4">
                {/* Trigger Name */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-zinc-300">Trigger Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Critical Bed Unpaired Alert"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    className="bg-zinc-900 border border-zinc-800 focus:border-red-500 text-xs font-medium p-2.5 rounded-lg focus:outline-none transition-colors placeholder:text-zinc-500 text-white"
                  />
                </div>

                {/* Trigger Type */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-zinc-300">Trigger Type Category</label>
                  <select
                    value={triggerType}
                    onChange={(e) => setTriggerType(e.target.value as any)}
                    className="bg-zinc-900 border border-zinc-800 text-xs font-bold p-2.5 rounded-lg focus:outline-none focus:border-red-500 text-white"
                  >
                    <option value="DEVICE_STATUS_CHANGE">Device Activity State Change (DAR)</option>
                  </select>
                </div>

                {/* Condition Rule */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-zinc-300">Fires When Device Status is:</label>
                  <select
                    value={statusCondition}
                    onChange={(e) => setStatusCondition(e.target.value)}
                    className="bg-zinc-900 border border-zinc-800 text-xs font-bold p-2.5 rounded-lg focus:outline-none focus:border-red-500 text-white"
                  >
                    <option value="inactive_no_vitals">Device Offline (No Vitals)</option>
                    <option value="inactive_low_conf">Low Confidence Vitals Alert</option>
                    <option value="unpaired">Device Unpaired State</option>
                    <option value="all_errors">Any Anomalous State (All of the above)</option>
                  </select>
                </div>

                {/* Recipients */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-zinc-300 flex items-center justify-between">
                    <span>Recipients Emails</span>
                    <span className="text-[10px] text-zinc-500 font-medium">Use commas for multiples</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="dhruvpatel@dozee.io, backup@dozee.io"
                    value={targetEmails}
                    onChange={(e) => setTargetEmails(e.target.value)}
                    className="bg-zinc-900 border border-zinc-800 focus:border-red-500 text-xs font-medium p-2.5 rounded-lg focus:outline-none transition-colors placeholder:text-zinc-500 text-white"
                  />
                </div>

                {/* Toggle Is Active */}
                <div className="flex items-center justify-between bg-zinc-900/40 p-3 rounded-lg border border-zinc-800">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs font-bold text-white">Trigger Rule Status</span>
                    <span className="text-[10px] text-zinc-400 font-medium">Auto-fires immediately if scanning matches</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsRuleActive(!isRuleActive)}
                    className="text-zinc-400 hover:text-white transition-colors"
                  >
                    {isRuleActive ? (
                      <ToggleRight className="text-red-500" size={32} />
                    ) : (
                      <ToggleLeft className="text-zinc-500" size={32} />
                    )}
                  </button>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2.5 mt-2">
                  <button
                    type="submit"
                    className="flex-1 bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-lg text-xs font-bold shadow-md transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Plus size={14} />
                    {editingRuleId ? 'Update Trigger' : 'Register Trigger'}
                  </button>
                  
                  {editingRuleId && (
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-3.5 py-2.5 rounded-lg text-xs font-bold border border-zinc-700 transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Configured Triggers List (7 cols) */}
            <div className="lg:col-span-7 bg-zinc-950 p-5 rounded-2xl border border-zinc-800 shadow-sm flex flex-col gap-4">
              <div className="border-b border-zinc-800 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-white flex items-center gap-1.5">
                    <Sliders size={16} className="text-red-500" />
                    Active Trigger Gates Registry
                  </h2>
                  <p className="text-[10px] text-zinc-400 font-medium mt-0.5">List of automated mail listeners configured on this applet.</p>
                </div>
              </div>

              {isLoadingRules ? (
                <div className="flex flex-col items-center justify-center py-24 gap-3 text-zinc-500">
                  <RefreshCw className="animate-spin text-red-500" size={24} />
                  <span className="text-xs font-bold">Querying trigger registry...</span>
                </div>
              ) : rules.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center gap-2 border border-dashed border-zinc-800 rounded-xl bg-zinc-900/20">
                  <Mail className="text-zinc-600" size={32} />
                  <p className="text-xs font-bold text-zinc-400">No Trigger Rules Registered</p>
                  <p className="text-[10px] text-zinc-500 max-w-[250px]">Create an alert rule on the left panel to auto-send email alerts based on scan outputs.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 max-h-[440px] overflow-y-auto pr-1">
                  {rules.map((rule) => (
                    <div 
                      key={rule.id}
                      className={`p-4 rounded-xl border transition-all ${
                        rule.isActive 
                          ? 'bg-zinc-900/60 border-zinc-800 hover:border-zinc-700' 
                          : 'bg-zinc-950 border-zinc-800/40 opacity-70'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-xs font-extrabold text-white">{rule.name}</h3>
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-black ${
                              rule.isActive 
                                ? 'bg-red-950 text-red-400 border border-red-900/40' 
                                : 'bg-zinc-800 text-zinc-500 border border-zinc-700/50'
                            }`}>
                              {rule.isActive ? 'ACTIVE' : 'MUTED'}
                            </span>
                          </div>
                          
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-zinc-400 font-medium mt-2">
                            <span>Condition: <strong className="text-red-400">{rule.statusCondition.replace('_', ' ')}</strong></span>
                            <span>•</span>
                            <span>Recipients: <strong className="text-zinc-300 font-mono">{rule.emails}</strong></span>
                          </div>

                          <p className="text-[9px] text-zinc-500 font-bold mt-2">Updated: {new Date(rule.updatedAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</p>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleRuleActive(rule)}
                            className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-750 text-zinc-400 hover:text-white transition-colors border border-zinc-700/50"
                            title={rule.isActive ? 'Mute/Disable Rule' : 'Activate Rule'}
                          >
                            {rule.isActive ? <ToggleRight className="text-red-500" size={16} /> : <ToggleLeft size={16} />}
                          </button>
                          
                          <button
                            onClick={() => handleEditRuleClick(rule)}
                            className="p-1.5 rounded bg-zinc-800 hover:bg-zinc-750 text-zinc-300 hover:text-white transition-colors border border-zinc-700/50 text-[10px] font-bold"
                            title="Edit Rule"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDeleteRule(rule.id)}
                            className="p-1.5 rounded bg-red-950/40 hover:bg-red-900/30 text-red-400 hover:text-red-300 transition-colors border border-red-900/40"
                            title="Delete Rule"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>
        )}

        {activeTab === 'test' && (
          <div className="max-w-xl mx-auto w-full bg-zinc-950 border border-zinc-800 rounded-2xl p-6 shadow-sm">
            <div className="border-b border-zinc-800 pb-3 mb-5">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Send className="text-red-500" size={18} />
                Send Operational Test Email
              </h2>
              <p className="text-[10px] text-zinc-400 font-semibold mt-0.5">Quickly verify backend email configurations (SMTP or Google OAuth credentials) by sending a manual test payload.</p>
            </div>

            {testResult && (
              <div className={`p-4 rounded-xl text-xs flex items-start gap-3 mb-5 border ${
                testResult.success 
                  ? 'bg-emerald-950/40 border-emerald-900/50 text-emerald-300' 
                  : 'bg-rose-950/40 border-rose-900/50 text-rose-300'
              }`}>
                {testResult.success ? (
                  <CheckCircle2 size={16} className="text-emerald-400 mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertTriangle size={16} className="text-rose-400 mt-0.5 flex-shrink-0" />
                )}
                <div>
                  <p className="font-bold">{testResult.success ? 'Success!' : 'Dispatch Error'}</p>
                  <p className="mt-0.5 text-[11px] leading-normal">{testResult.message}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSendTestEmail} className="flex flex-col gap-4">
              {/* Recipient */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-zinc-300">Recipient Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="e.g., yourname@dozee.io"
                  value={testRecipient}
                  onChange={(e) => setTestRecipient(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 focus:border-red-500 text-xs font-semibold p-2.5 rounded-lg focus:outline-none text-white font-mono"
                />
              </div>

              {/* Subject */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-zinc-300">Email Subject Line</label>
                <input
                  type="text"
                  required
                  value={testSubject}
                  onChange={(e) => setTestSubject(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 focus:border-red-500 text-xs font-semibold p-2.5 rounded-lg focus:outline-none text-white"
                />
              </div>

              {/* Body */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-zinc-300">Email Body Message</label>
                <textarea
                  rows={6}
                  required
                  value={testBody}
                  onChange={(e) => setTestBody(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 focus:border-red-500 text-xs font-semibold p-2.5 rounded-lg focus:outline-none text-white leading-relaxed"
                />
              </div>

              {/* Action Button */}
              <button
                type="submit"
                disabled={isSendingTest}
                className="bg-red-600 hover:bg-red-500 text-white py-2.5 rounded-lg text-xs font-black shadow-md transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 mt-2"
              >
                {isSendingTest ? (
                  <>
                    <RefreshCw className="animate-spin" size={14} />
                    Processing Dispatch...
                  </>
                ) : (
                  <>
                    <Send size={14} />
                    Send Test Email Now
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/50">
              <div>
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <History size={16} className="text-red-500" />
                  Email Notification Dispatch Log Stream
                </h2>
                <p className="text-[10px] text-zinc-400 font-semibold mt-0.5">Real-time trace log audits for all automated and manual email actions.</p>
              </div>

              <button
                onClick={() => setLogRefreshCount(prev => prev + 1)}
                className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 px-3 py-1.5 border border-zinc-800 rounded-lg text-xs font-bold transition-all"
              >
                <RefreshCw size={12} className={isLoadingLogs ? 'animate-spin' : ''} />
                Refresh Logs
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-900/50 border-b border-zinc-850 text-[10px] font-bold uppercase text-zinc-400 tracking-wider">
                    <th className="px-5 py-3">Timestamp (UTC)</th>
                    <th className="px-5 py-3">Trigger / Source</th>
                    <th className="px-5 py-3">Recipient</th>
                    <th className="px-5 py-3">Subject Line</th>
                    <th className="px-5 py-3">Log Details</th>
                    <th className="px-5 py-3 text-right">Delivery Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-850 text-xs">
                  {isLoadingLogs ? (
                    <tr>
                      <td colSpan={6} className="py-20 text-center">
                        <div className="flex flex-col items-center justify-center gap-2 text-zinc-500">
                          <RefreshCw className="animate-spin text-red-500" size={20} />
                          <span className="text-[11px] font-bold">Scanning dispatch log databases...</span>
                        </div>
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-16 text-center text-zinc-500 italic">
                        No emails have been dispatched or logged by this applet yet. Try triggering a DAR analysis or sending a manual test email above.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-zinc-900/40 transition-colors">
                        <td className="px-5 py-3.5 font-mono text-zinc-400 whitespace-nowrap">
                          {new Date(log.timestamp).toLocaleString('en-US', { timeZone: 'UTC' })}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-zinc-200 font-bold">{log.triggerName}</span>
                            <span className="text-[10px] text-zinc-500 font-semibold font-mono">{log.triggerId}</span>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-zinc-300 font-semibold font-mono">
                          {log.recipient}
                        </td>
                        <td className="px-5 py-3.5 text-zinc-300 max-w-xs truncate" title={log.subject}>
                          {log.subject}
                        </td>
                        <td className="px-5 py-3.5 max-w-xs text-zinc-400 truncate text-[10px] font-medium" title={log.error || log.body}>
                          {log.status === 'FAILED' ? (
                            <span className="text-red-400 font-bold flex items-center gap-1">
                              <AlertTriangle size={11} />
                              {log.error}
                            </span>
                          ) : (
                            <span className="text-zinc-500 italic">No delivery warnings. Body: {log.body}</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-black ${
                            log.status === 'SUCCESS' 
                              ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-900/40' 
                              : 'bg-rose-950/50 text-rose-400 border border-rose-900/40'
                          }`}>
                            {log.status === 'SUCCESS' ? 'DELIVERED' : 'BOUNCED'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
