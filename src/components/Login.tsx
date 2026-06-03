import React from 'react';
import { auth, googleProvider, logActivity } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { LogIn, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';

export default function Login() {
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  const handleLogin = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
      }
      await logActivity('LOGIN', 'User logged in via Google');
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to sign in');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-emerald-50 via-zinc-50 to-zinc-100">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md"
      >
        <div className="bg-white rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden">
          <div className="p-8 text-center space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-emerald-100 rounded-2xl text-emerald-600 mb-4">
              <ShieldCheck size={40} />
            </div>
            
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight text-zinc-900">Secure Access</h1>
              <p className="text-zinc-500 text-sm">Sign in to access the Dozee Observability Dashboard</p>
            </div>

            {error && (
              <div className="bg-rose-50 border border-rose-100 text-rose-600 text-xs p-3 rounded-xl">
                {error}
              </div>
            )}

            <button
              onClick={handleLogin}
              disabled={isLoading}
              className="w-full py-4 bg-zinc-900 text-white rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-black transition-all shadow-xl shadow-zinc-900/10 disabled:opacity-50"
            >
              <img 
                src="https://www.gstatic.com/firebase/anonymous-scan.png" 
                alt="Google" 
                className="w-5 h-5 invert"
                referrerPolicy="no-referrer"
              />
              {isLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>

            <div className="pt-8 flex flex-col items-center gap-4">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center shadow-sm border border-zinc-100 overflow-hidden">
                  <img 
                    src="https://www.dozee.ai/wp-content/uploads/2021/04/dozee-logo.png" 
                    alt="Logo" 
                    className="w-6 h-6 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Dozee Observability</span>
              </div>
            </div>
          </div>
        </div>
        
        <p className="text-center mt-8 text-zinc-400 text-[10px] font-medium tracking-wide uppercase">
          Authorized Personnel Only
        </p>
      </motion.div>
    </div>
  );
}
