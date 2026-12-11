import { bootstrapApplication } from '@angular/platform-browser';
import { provideZonelessChangeDetection } from '@angular/core';
import { App } from './app/app';
import { initWasmEngine } from './app/core/wasm/wasm-engine';

void initWasmEngine();

bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection()]
}).catch(err => console.error(err));
