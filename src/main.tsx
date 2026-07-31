import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Global fetch monkey-patch to secure API requests with Firebase Auth ID tokens
const originalFetch = window.fetch;
const authenticatedFetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  let url = '';
  if (typeof input === 'string') {
    url = input;
  } else if (input instanceof URL) {
    url = input.href;
  } else if (input && typeof input === 'object' && 'url' in input) {
    url = (input as any).url;
  }

  if (url && (url.startsWith('/api/') || url.includes('/api/'))) {
    try {
      const { auth } = await import('./lib/firebase');
      const currentUser = auth.currentUser;
      if (currentUser) {
        const idToken = await currentUser.getIdToken();
        
        init = init || {};
        let headers: Record<string, string> = {};
        if (init.headers) {
          if (init.headers instanceof Headers) {
            init.headers.forEach((value, key) => {
              headers[key] = value;
            });
          } else if (Array.isArray(init.headers)) {
            init.headers.forEach(([key, value]) => {
              headers[key] = value;
            });
          } else {
            headers = { ...init.headers } as Record<string, string>;
          }
        }
        
        headers['X-Firebase-Id-Token'] = idToken;
        init.headers = headers;
      }
    } catch (err) {
      console.warn('[Fetch Interceptor] Failed to inject Firebase ID token:', err);
    }
  }

  const response = await originalFetch(input, init);

  // Safely wrap response.json() to prevent HTML/text parsing errors from crashing the app
  const originalJson = response.json;
  response.json = async function() {
    try {
      const contentType = response.headers.get("content-type");
      if (contentType && !contentType.includes("application/json")) {
        console.warn(`[Fetch Interceptor] Non-JSON content-type received for ${url}: ${contentType}`);
        return { error: `Server error (${response.status}): Non-JSON response received.` };
      }
      return await originalJson.call(response);
    } catch (err: any) {
      console.error(`[Fetch Interceptor] Error parsing JSON for ${url}:`, err);
      return { error: err.message || "Failed to parse JSON response" };
    }
  };

  return response;
};

try {
  Object.defineProperty(window, 'fetch', {
    value: authenticatedFetch,
    configurable: true,
    writable: true,
    enumerable: true
  });
} catch (err) {
  console.warn('[Fetch Interceptor] Failed to redefine window.fetch, falling back to direct property definition:', err);
  try {
    (window as any).fetch = authenticatedFetch;
  } catch (innerErr) {
    console.error('[Fetch Interceptor] Critical: Could not intercept fetch:', innerErr);
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
