import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Columns2, Grid2X2, Grid3X3, Maximize2, Plus, SquareTerminal } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TerminalGrid } from './components/TerminalGrid';
import type { LayoutMode, ResizeState, StartupSettings, TerminalDataPayload, TerminalSession } from './types';

const DEFAULT_RESIZE: ResizeState = {
  colSplit: 50,
  rowSplit: 50
};

const STARTUP_SETTINGS_KEY = 'multiterminal.startupSettings';
const STARTUP_SETTINGS_VERSION_KEY = 'multiterminal.startupSettings.version';
const STARTUP_SETTINGS_VERSION = '2';
const MAX_STARTUP_TERMINALS = 12;
const DEFAULT_STARTUP_SETTINGS: StartupSettings = {
  shell: 'powershell',
  command: '',
  terminalCount: 4,
  terminals: [
    {
      title: 'MultiTerminal',
      cwd: 'C:\\Users\\Admin\\multiterminal'
    },
    {
      title: 'voiceNik',
      cwd: 'C:\\Users\\Admin\\Documents\\voiceNik'
    },
    {
      title: 'Horizon',
      cwd: 'C:\\Users\\Admin\\Documents\\Bot_To_Become_RichAsFuck\\dark-matter-company\\Horizon'
    },
    {
      title: 'TradingAgents',
      cwd: 'C:\\Users\\Admin\\Documents\\Bot_To_Become_RichAsFuck\\dark-matter-company\\TradingAgents'
    }
  ]
};

function clampTerminalCount(value: unknown) {
  return Math.min(MAX_STARTUP_TERMINALS, Math.max(0, Number(value) || 0));
}

type TerminalSwitchDetail = {
  direction?: number;
  index?: number;
};

function readStartupSettings(): StartupSettings {
  try {
    const savedVersion = window.localStorage.getItem(STARTUP_SETTINGS_VERSION_KEY);
    const saved = window.localStorage.getItem(STARTUP_SETTINGS_KEY);
    if (!saved || savedVersion !== STARTUP_SETTINGS_VERSION) {
      return DEFAULT_STARTUP_SETTINGS;
    }

    const parsed = JSON.parse(saved) as Partial<StartupSettings>;
    const terminals = Array.isArray(parsed.terminals) ? parsed.terminals : DEFAULT_STARTUP_SETTINGS.terminals;

    return {
      shell: parsed.shell || DEFAULT_STARTUP_SETTINGS.shell,
      command: parsed.command || '',
      terminalCount: clampTerminalCount(parsed.terminalCount ?? DEFAULT_STARTUP_SETTINGS.terminalCount),
      terminals: terminals
        .filter((terminal) => terminal && typeof terminal.cwd === 'string' && typeof terminal.title === 'string')
        .slice(0, MAX_STARTUP_TERMINALS)
    };
  } catch {
    return DEFAULT_STARTUP_SETTINGS;
  }
}

export function App() {
  const [startupSettings, setStartupSettings] = useState<StartupSettings>(() => readStartupSettings());
  const [launchAtLogin, setLaunchAtLogin] = useState(false);
  const [sessions, setSessions] = useState<TerminalSession[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [layout, setLayout] = useState<LayoutMode>(startupSettings.terminalCount >= 5 ? 5 : 4);
  const [resize, setResize] = useState<ResizeState>(DEFAULT_RESIZE);
  const [buffers, setBuffers] = useState<Record<string, string>>({});

  const upsertSession = useCallback((session: TerminalSession) => {
    setSessions((current) => {
      const exists = current.some((item) => item.id === session.id);
      if (exists) {
        return current.map((item) => (item.id === session.id ? session : item));
      }

      return [...current, session];
    });
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STARTUP_SETTINGS_KEY, JSON.stringify(startupSettings));
    window.localStorage.setItem(STARTUP_SETTINGS_VERSION_KEY, STARTUP_SETTINGS_VERSION);
  }, [startupSettings]);

  useEffect(() => {
    let mounted = true;

    window.terminalAPI.getLaunchAtLogin().then((enabled) => {
      if (mounted) {
        setLaunchAtLogin(enabled);
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  const changeLaunchAtLogin = useCallback(async (enabled: boolean) => {
    setLaunchAtLogin(enabled);
    const confirmed = await window.terminalAPI.setLaunchAtLogin(enabled);
    setLaunchAtLogin(confirmed);
  }, []);

  const focusSessionByOffset = useCallback(
    (offset: number) => {
      setActiveId((current) => {
        if (sessions.length === 0) {
          return null;
        }

        const currentIndex = sessions.findIndex((session) => session.id === current);
        const baseIndex = currentIndex >= 0 ? currentIndex : 0;
        const nextIndex = (baseIndex + offset + sessions.length) % sessions.length;
        return sessions[nextIndex].id;
      });
    },
    [sessions]
  );

  const focusSessionByIndex = useCallback(
    (index: number) => {
      const session = sessions[index];
      if (session) {
        setActiveId(session.id);
      }
    },
    [sessions]
  );

  useEffect(() => {
    const onTerminalSwitch = (event: Event) => {
      const detail = (event as CustomEvent<TerminalSwitchDetail>).detail;
      if (typeof detail.index === 'number') {
        focusSessionByIndex(detail.index);
        return;
      }

      focusSessionByOffset(detail.direction || 1);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key === 'Tab') {
        event.preventDefault();
        focusSessionByOffset(event.shiftKey ? -1 : 1);
        return;
      }

      if (event.altKey && /^[1-9]$/.test(event.key)) {
        event.preventDefault();
        focusSessionByIndex(Number(event.key) - 1);
      }
    };

    window.addEventListener('terminal-switch', onTerminalSwitch);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('terminal-switch', onTerminalSwitch);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [focusSessionByIndex, focusSessionByOffset]);

  const createSession = useCallback(async () => {
    const session = await window.terminalAPI.createTerminal({
      shell: startupSettings.shell,
      initialCommand: startupSettings.command
    });
    upsertSession(session);
    setActiveId(session.id);
    setLayout((current) => (current === 4 && sessions.length + 1 >= 5 ? 5 : current));
  }, [sessions.length, startupSettings.command, startupSettings.shell, upsertSession]);

  useEffect(() => {
    let mounted = true;

    window.terminalAPI.listTerminals().then(async (existing) => {
      if (!mounted) {
        return;
      }

      if (existing.length > 0) {
        setSessions(existing);
        setActiveId(existing[0].id);
        setLayout((current) => (current === 4 && existing.length >= 5 ? 5 : current));
        return;
      }

      const requestedCount = startupSettings.terminalCount;
      if (requestedCount === 0) {
        setSessions([]);
        setActiveId(null);
        return;
      }

      const createdSessions: TerminalSession[] = [];
      for (let index = 0; index < requestedCount; index += 1) {
        const startupTerminal = startupSettings.terminals[index];
        const session = await window.terminalAPI.createTerminal({
          shell: startupSettings.shell,
          title: startupTerminal?.title,
          cwd: startupTerminal?.cwd,
          initialCommand: startupSettings.command
        });
        createdSessions.push(session);
      }

      if (mounted) {
        setSessions(createdSessions);
        setActiveId(createdSessions[0]?.id || null);
        setLayout((current) => (current === 4 && createdSessions.length >= 5 ? 5 : current));
      }
    });

    const cleanupCreated = window.terminalAPI.onCreated(upsertSession);
    const cleanupExit = window.terminalAPI.onExit(upsertSession);
    const cleanupData = window.terminalAPI.onData((payload: TerminalDataPayload) => {
      setBuffers((current) => {
        const next = `${current[payload.id] || ''}${payload.data}`;
        return {
          ...current,
          [payload.id]: next.length > 200000 ? next.slice(-200000) : next
        };
      });
    });

    return () => {
      mounted = false;
      cleanupCreated();
      cleanupExit();
      cleanupData();
    };
  }, []);

  const closeSession = useCallback(
    async (id: string) => {
      await window.terminalAPI.killTerminal(id);
      setSessions((current) => current.filter((session) => session.id !== id));
      setBuffers((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });

      if (activeId === id) {
        setActiveId((current) => {
          if (current !== id) {
            return current;
          }

          const remaining = sessions.filter((session) => session.id !== id);
          return remaining[0]?.id || null;
        });
      }
    },
    [activeId, sessions]
  );

  const visibleSessions = useMemo(() => {
    if (sessions.length === 0) {
      return [];
    }

    if (layout === 1) {
      return [sessions.find((session) => session.id === activeId) || sessions[0]];
    }

    const activeIndex = sessions.findIndex((session) => session.id === activeId);
    if (activeIndex >= layout) {
      return [...sessions.slice(0, layout - 1), sessions[activeIndex]];
    }

    return sessions.slice(0, layout);
  }, [activeId, layout, sessions]);

  const runningCount = sessions.filter((session) => session.status === 'running').length;

  return (
    <div className="app-shell">
      <Sidebar
        sessions={sessions}
        activeId={activeId}
        runningCount={runningCount}
        startupSettings={startupSettings}
        launchAtLogin={launchAtLogin}
        onChangeStartupSettings={setStartupSettings}
        onChangeLaunchAtLogin={changeLaunchAtLogin}
        onCreate={createSession}
        onFocus={setActiveId}
        onClose={closeSession}
      />

      <main className="workspace">
        <header className="workspace-toolbar">
          <div className="workspace-title">
            <SquareTerminal size={20} />
            <div>
              <strong>MultiTerminal</strong>
              <span>{runningCount} process actif{runningCount > 1 ? 's' : ''}</span>
            </div>
          </div>

          <div className="toolbar-actions" aria-label="Disposition">
            <button
              disabled={sessions.length < 2}
              onClick={() => focusSessionByOffset(-1)}
              title="Terminal precedent"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              disabled={sessions.length < 2}
              onClick={() => focusSessionByOffset(1)}
              title="Terminal suivant"
            >
              <ChevronRight size={17} />
            </button>
            <button className={layout === 1 ? 'is-selected' : ''} onClick={() => setLayout(1)} title="Focus">
              <Maximize2 size={17} />
            </button>
            <button className={layout === 2 ? 'is-selected' : ''} onClick={() => setLayout(2)} title="Deux panneaux">
              <Columns2 size={17} />
            </button>
            <button className={layout === 4 ? 'is-selected' : ''} onClick={() => setLayout(4)} title="Quatre panneaux">
              <Grid2X2 size={17} />
            </button>
            <button className={layout === 5 ? 'is-selected' : ''} onClick={() => setLayout(5)} title="Cinq panneaux">
              <Grid3X3 size={17} />
            </button>
            <button className="primary-action" onClick={createSession}>
              <Plus size={17} />
              Nouveau
            </button>
          </div>
        </header>

        <TerminalGrid
          sessions={visibleSessions}
          activeId={activeId}
          layout={layout}
          resize={resize}
          buffers={buffers}
          onResize={setResize}
          onFocus={setActiveId}
          onCreate={createSession}
        />
      </main>
    </div>
  );
}
