import engineJsUrl from 'stockfish/bin/stockfish-19-lite-single.js?url';
import engineWasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import type { ChessEngine } from '../domain/engine';
import { UciEngine } from './uciEngine';
import type { UciTransport } from './uciEngine';

/**
 * Talk to Stockfish 19 (lite, single-threaded WASM, about 1.8 MB) running in a Web Worker.
 * The single-threaded build needs no SharedArrayBuffer, so no COOP/COEP headers on any host.
 * Nothing is downloaded until `new Worker` runs, which happens in `UciEngine.init()`.
 */
function createWorkerTransport(): UciTransport {
  // The worker script reads the location of its .wasm from the URL hash.
  const wasm = new URL(engineWasmUrl, location.href).href;
  const worker = new Worker(`${new URL(engineJsUrl, location.href).href}#${encodeURIComponent(wasm)}`);
  return {
    send: (line) => worker.postMessage(line),
    onLine: (listener) => {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        for (const line of String(event.data).split('\n')) if (line) listener(line);
      };
    },
    onError: (listener) => {
      worker.onerror = (event: ErrorEvent) => listener(event.message || 'the engine worker could not be loaded');
    },
    terminate: () => worker.terminate(),
  };
}

export function createStockfishEngine(): ChessEngine {
  return new UciEngine(createWorkerTransport, { hashMb: 32, initTimeoutMs: 45_000 });
}
