import { pairingPage, takeInitialPairingToken } from './lib/pairing-bootstrap';
import { PairDevice } from './components/PairDevice';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary';
import {BytelightProvider} from './bytelight';
import './index.css';
import {registerPhoneWorker} from './bytelight/push';

const pairingSecret = { current: takeInitialPairingToken() };
const pairingView = pairingPage ? <PairDevice secret={pairingSecret} /> : null;

// Excalidraw is lazy-loaded by The Press. Set its self-hosted font root before
// that chunk can evaluate so no editor asset ever falls back to a CDN.
(window as typeof window & {EXCALIDRAW_ASSET_PATH?: string}).EXCALIDRAW_ASSET_PATH = `${import.meta.env.BASE_URL}excalidraw-assets/`;

// Claim / with the phone's own worker (notifications only — no fetch
// handling). Registering at / also replaces the retired Svelte client's old
// worker there, so it stops controlling these pages.
// Skipped inside the native shell, where Capacitor owns notifications.
if (!(window as typeof window & {Capacitor?: {isNativePlatform?: () => boolean}}).Capacitor?.isNativePlatform?.()) {
  void registerPhoneWorker();
}

// The Desktop look is permanent (2026-12-06), and ~45 components read it
// straight off <html class="dk-on"> while rendering. App only added the class in an
// effect AFTER the first render, so a screen drawn in that first pass wore the old
// UI until something re-rendered it: the house sometimes "reverted" on open
// (her report, 2026-12-10). Dress the page before React draws anything.
document.documentElement.classList.add('dk-on');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {pairingPage ? pairingView : <BytelightProvider>
      <ErrorBoundary fullScreen>
        <App />
      </ErrorBoundary>
    </BytelightProvider>}
  </StrictMode>,
);
