export type ShellId = 'powershell' | 'cmd' | 'wsl' | 'gitbash';
export type SessionStatus = 'running' | 'exited';
export type LayoutMode = 1 | 2 | 4 | 5;

export type TerminalSession = {
  id: string;
  title: string;
  shell: string;
  cwd: string;
  status: SessionStatus;
  createdAt: number;
  exitCode: number | null;
  signal: number | string | null;
};

export type TerminalDataPayload = {
  id: string;
  data: string;
};

export type ResizeState = {
  colSplit: number;
  rowSplit: number;
};

export type StartupSettings = {
  shell: ShellId;
  command: string;
  terminalCount: number;
  terminals: Array<{
    title: string;
    cwd: string;
  }>;
};

export type TerminalAPI = {
  getLaunchAtLogin: () => Promise<boolean>;
  setLaunchAtLogin: (enabled: boolean) => Promise<boolean>;
  createTerminal: (options: {
    shell: ShellId;
    title?: string;
    cwd?: string;
    cols?: number;
    rows?: number;
    initialCommand?: string;
  }) => Promise<TerminalSession>;
  listTerminals: () => Promise<TerminalSession[]>;
  killTerminal: (id: string) => Promise<TerminalSession | null>;
  write: (id: string, data: string) => void;
  resize: (id: string, cols: number, rows: number) => void;
  readClipboardText: () => string;
  writeClipboardText: (text: string) => void;
  onData: (callback: (payload: TerminalDataPayload) => void) => () => void;
  onExit: (callback: (session: TerminalSession) => void) => () => void;
  onCreated: (callback: (session: TerminalSession) => void) => () => void;
};
