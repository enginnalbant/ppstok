import { bootstrapApplication } from '@angular/platform-browser';
import { provideZonelessChangeDetection } from '@angular/core';
import { App } from './app/app';
import { initWasmEngine } from './app/core/wasm/wasm-engine';

void initWasmEngine();

bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection()]
}).then(() => {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    });
  }
}).catch(err => console.error(err));
