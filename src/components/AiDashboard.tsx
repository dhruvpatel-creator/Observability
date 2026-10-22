import React, { useState } from 'react';
import Dashboard from './Dashboard';
import { Sparkles, MessageSquare, X, Send, Bot, User, Loader2, ShieldCheck, Activity } from 'lucide-react';

export default function AiDashboard() {
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'model'; text: string }>>([
    { role: 'model', text: 'Hello! I am your Dozee Fleet AI Copilot. How can I help you analyze telemetry, FSR thresholds, or device anomalies on this dashboard?' }
  ]);
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || isSending) return;

    const userText = inputMessage.trim();
    setInputMessage('');
    const newMessages = [...messages, { role: 'user' as const, text: userText }];
    setMessages(newMessages);
    setIsSending(true);

    try {
      const response = await fetch('/api/device-chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          deviceContext: { mode: 'fleet_ai_dashboard', query: userText },
          agentRole: 'general'
        })
      });

      if (!response.ok) {
        throw new Error('Failed to get AI response');
      }

      const data = await response.json();
      setMessages([...newMessages, { role: 'model', text: data.text || 'No response generated.' }]);
    } catch (err: any) {
      setMessages([...newMessages, { role: 'model', text: `Error: ${err.message || 'Failed to connect to AI engine.'}` }]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-zinc-50">
      {/* Render the exact main dashboard */}
      <Dashboard />

      {/* Floating AI Mode Header Banner / Indicator */}
      <div className="fixed top-4 right-24 z-[150] pointer-events-auto">
        <button
          onClick={() => setIsAiOpen(true)}
          className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white px-4 py-2 rounded-full shadow-lg flex items-center gap-2 font-semibold text-xs tracking-wide transition-all hover:scale-105 border border-violet-400/30"
        >
          <Sparkles size={16} className="text-amber-300 animate-pulse" />
          <span>AI Copilot Mode Active</span>
        </button>
      </div>

      {/* Floating AI Copilot Trigger Button */}
      <div className="fixed bottom-24 right-6 z-[160] pointer-events-auto">
        <button
          onClick={() => setIsAiOpen(!isAiOpen)}
          className="bg-gradient-to-br from-violet-600 to-indigo-700 hover:from-violet-700 hover:to-indigo-800 text-white p-4 rounded-full shadow-2xl transition-all hover:scale-110 flex items-center justify-center border-2 border-white/20 group"
          title="Open AI Fleet Copilot"
        >
          <Sparkles size={24} className="text-amber-300 group-hover:rotate-12 transition-transform" />
        </button>
      </div>

      {/* AI Copilot Drawer / Chat Modal */}
      {isAiOpen && (
        <div className="fixed inset-y-0 right-0 w-full sm:w-[450px] bg-white shadow-2xl z-[200] border-l border-zinc-200 flex flex-col animate-in slide-in-from-right duration-300">
          {/* Header */}
          <div className="bg-gradient-to-r from-violet-900 via-indigo-900 to-zinc-900 text-white p-4 flex items-center justify-between shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-violet-600/50 border border-violet-400/30 flex items-center justify-center">
                <Sparkles size={20} className="text-amber-300" />
              </div>
              <div>
                <h3 className="font-bold text-sm tracking-wide">Dozee Fleet AI Copilot</h3>
                <p className="text-[11px] text-violet-200">Powered by Gemini Advanced Diagnostics</p>
              </div>
            </div>
            <button
              onClick={() => setIsAiOpen(false)}
              className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Chat Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-zinc-50">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={cn(
                  "flex gap-3 max-w-[85%]",
                  msg.role === 'user' ? "ml-auto flex-row-reverse" : "mr-auto"
                )}
              >
                <div className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold",
                  msg.role === 'user' ? "bg-violet-600 text-white" : "bg-indigo-900 text-amber-300"
                )}>
                  {msg.role === 'user' ? <User size={14} /> : <Bot size={14} />}
                </div>
                <div className={cn(
                  "p-3 rounded-2xl text-xs leading-relaxed shadow-sm",
                  msg.role === 'user'
                    ? "bg-violet-600 text-white rounded-tr-none"
                    : "bg-white text-zinc-800 border border-zinc-200 rounded-tl-none"
                )}>
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                </div>
              </div>
            ))}
            {isSending && (
              <div className="flex gap-3 max-w-[85%] mr-auto items-center text-zinc-400 text-xs italic">
                <div className="w-8 h-8 rounded-full bg-indigo-900 text-amber-300 flex items-center justify-center shrink-0">
                  <Bot size={14} />
                </div>
                <div className="bg-white p-3 rounded-2xl rounded-tl-none border border-zinc-200 flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin text-violet-600" />
                  <span>Analyzing fleet telemetry & runbooks...</span>
                </div>
              </div>
            )}
          </div>

          {/* Input Footer */}
          <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-zinc-200 flex items-center gap-2">
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              placeholder="Ask AI about fleet anomalies, FSR, or vitals..."
              className="flex-1 bg-zinc-100 border border-zinc-200 rounded-xl px-4 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-violet-500 focus:bg-white text-zinc-800"
            />
            <button
              type="submit"
              disabled={!inputMessage.trim() || isSending}
              className="bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition-colors flex items-center justify-center"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function cn(...inputs: any[]) {
  return inputs.filter(Boolean).join(' ');
}
