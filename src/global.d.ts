import type { TerminalAPI } from './types';

declare global {
  interface Window {
    terminalAPI: TerminalAPI;
  }
}

export {};
