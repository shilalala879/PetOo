import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  const dispatchQuotaExceeded = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  };

  // Tier 1: Global Google Maps Platform auth/quota failure hook
  const win = window as Window & { gm_authFailure?: () => void };
  const prevAuthFailure = win.gm_authFailure;
  win.gm_authFailure = () => {
    dispatchQuotaExceeded();
    if (typeof prevAuthFailure === 'function') {
      prevAuthFailure();
    }
  };

  // Tier 1: Intercept console.error messages emitted asynchronously by Google Maps JS SDK
  const originalConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const joined = args
      .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : ''))
      .join(' ');
    if (
      /OverQuotaMapError|QuotaExceeded|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|Google Maps JavaScript API error/i.test(
        joined,
      )
    ) {
      dispatchQuotaExceeded();
    }
    originalConsoleError(...args);
  };
}

createRoot(document.getElementById('root')!).render(<App />);
