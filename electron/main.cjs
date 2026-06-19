const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');

let pty = null;
try {
  pty = require('node-pty');
} catch (error) {
  console.warn('node-pty is unavailable, using child_process fallback.', error);
}

const sessions = new Map();
let mainWindow;
const isDevServerMode = process.argv.includes('--dev');
const RUN_ENTRY_NAME = 'MultiTerminal';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

function windowsStartupCommand() {
  return `"${process.execPath}" "${app.getAppPath()}"`;
}

function getWindowsRunEntry() {
  try {
    const output = execFileSync('reg', ['query', RUN_KEY, '/v', RUN_ENTRY_NAME], {
      encoding: 'utf8',
      windowsHide: true
    });
    const match = output.match(new RegExp(`^\\s*${RUN_ENTRY_NAME}\\s+REG_\\w+\\s+(.+)$`, 'm'));
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

function setWindowsRunEntry(enabled) {
  if (enabled) {
    execFileSync('reg', ['add', RUN_KEY, '/v', RUN_ENTRY_NAME, '/t', 'REG_SZ', '/d', windowsStartupCommand(), '/f'], {
      windowsHide: true
    });
    return;
  }

  try {
    execFileSync('reg', ['delete', RUN_KEY, '/v', RUN_ENTRY_NAME, '/f'], {
      windowsHide: true
    });
  } catch {
    // The entry is already absent.
  }
}

function loginItemOptions(openAtLogin) {
  const options = {
    openAtLogin,
    openAsHidden: false
  };

  if (!app.isPackaged) {
    options.path = process.execPath;
    options.args = [app.getAppPath()];
  }

  return options;
}

function getLaunchAtLogin() {
  if (process.platform === 'win32' && !app.isPackaged) {
    return getWindowsRunEntry() === windowsStartupCommand();
  }

  return app.getLoginItemSettings(loginItemOptions(false)).openAtLogin;
}

function setLaunchAtLogin(enabled) {
  if (process.platform === 'win32' && !app.isPackaged) {
    setWindowsRunEntry(Boolean(enabled));
    return getLaunchAtLogin();
  }

  app.setLoginItemSettings(loginItemOptions(Boolean(enabled)));
  return getLaunchAtLogin();
}

function findGitBash() {
  const candidates = [
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files (x86)\\Git\\bin\\bash.exe'
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'bash.exe';
}

function profileFor(shellId = 'powershell') {
  const isWindows = process.platform === 'win32';

  const profiles = {
    powershell: {
      label: 'PowerShell',
      command: isWindows ? 'powershell.exe' : process.env.SHELL || 'pwsh',
      args: []
    },
    cmd: {
      label: 'CMD',
      command: isWindows ? 'cmd.exe' : process.env.SHELL || 'sh',
      args: []
    },
    wsl: {
      label: 'WSL',
      command: isWindows ? 'wsl.exe' : process.env.SHELL || 'sh',
      args: []
    },
    gitbash: {
      label: 'Git Bash',
      command: isWindows ? findGitBash() : process.env.SHELL || 'bash',
      args: ['--login', '-i']
    }
  };

  return profiles[shellId] || profiles.powershell;
}

function spawnTerminal(profile, options) {
  if (pty) {
    return pty.spawn(profile.command, profile.args, {
      name: 'xterm-256color',
      cols: options.cols || 100,
      rows: options.rows || 30,
      cwd: options.cwd,
      env: process.env
    });
  }

  const child = spawn(profile.command, profile.args, {
    cwd: options.cwd,
    env: process.env,
    shell: false,
    windowsHide: true
  });

  return {
    onData(callback) {
      child.stdout.on('data', (chunk) => callback(chunk.toString()));
      child.stderr.on('data', (chunk) => callback(chunk.toString()));
    },
    onExit(callback) {
      child.on('exit', (exitCode, signal) => callback({ exitCode, signal }));
    },
    write(data) {
      child.stdin.write(data);
    },
    resize() {
      // Only real PTYs support terminal geometry.
    },
    kill() {
      child.kill();
    }
  };
}

function send(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  mainWindow.webContents.send(channel, payload);
}

function serializeSession(session) {
  return {
    id: session.id,
    title: session.title,
    shell: session.shell,
    cwd: session.cwd,
    status: session.status,
    createdAt: session.createdAt,
    exitCode: session.exitCode,
    signal: session.signal
  };
}

function createTerminal(options = {}) {
  const profile = profileFor(options.shell);
  const id = `term-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const cwd = options.cwd || os.homedir();

  const terminal = spawnTerminal(profile, {
    cols: options.cols,
    rows: options.rows,
    cwd
  });

  const session = {
    id,
    title: typeof options.title === 'string' && options.title.trim() ? options.title.trim() : `${profile.label} ${sessions.size + 1}`,
    shell: profile.label,
    cwd,
    status: 'running',
    createdAt: Date.now(),
    exitCode: null,
    signal: null,
    terminal
  };

  sessions.set(id, session);

  terminal.onData((data) => {
    send('terminal:data', { id, data });
  });

  terminal.onExit(({ exitCode, signal }) => {
    const stored = sessions.get(id);
    if (!stored) {
      return;
    }

    stored.status = 'exited';
    stored.exitCode = exitCode;
    stored.signal = signal;
    send('terminal:exit', serializeSession(stored));
  });

  if (typeof options.initialCommand === 'string' && options.initialCommand.trim()) {
    const command = options.initialCommand.trimEnd();
    setTimeout(() => terminal.write(`${command}\r`), 120);
  }

  send('terminal:created', serializeSession(session));
  return serializeSession(session);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 920,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#111318',
    title: 'MultiTerminal',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  if (isDevServerMode) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  for (const session of sessions.values()) {
    try {
      session.terminal.kill();
    } catch {
      // Session already closed.
    }
  }

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('terminal:create', (_event, options) => createTerminal(options));

ipcMain.handle('app:get-launch-at-login', () => getLaunchAtLogin());

ipcMain.handle('app:set-launch-at-login', (_event, enabled) => setLaunchAtLogin(enabled));

ipcMain.handle('terminal:list', () => {
  return Array.from(sessions.values()).map(serializeSession);
});

ipcMain.handle('terminal:kill', (_event, id) => {
  const session = sessions.get(id);
  if (!session) {
    return null;
  }

  const serialized = serializeSession(session);
  sessions.delete(id);

  try {
    session.terminal.kill();
  } catch {
    // Session already closed.
  }

  return { ...serialized, status: 'exited' };
});

ipcMain.on('terminal:write', (_event, payload) => {
  const session = sessions.get(payload.id);
  if (session && session.status === 'running') {
    session.terminal.write(payload.data);
  }
});

ipcMain.on('terminal:resize', (_event, payload) => {
  const session = sessions.get(payload.id);
  if (!session || session.status !== 'running') {
    return;
  }

  const cols = Math.max(2, Math.floor(payload.cols || 100));
  const rows = Math.max(1, Math.floor(payload.rows || 30));
  session.terminal.resize(cols, rows);
});
