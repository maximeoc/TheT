import { Circle, Minus, Play, Plus, Power, Shell, X } from 'lucide-react';
import type { ShellId, StartupSettings, TerminalSession } from '../types';

type SidebarProps = {
  sessions: TerminalSession[];
  activeId: string | null;
  runningCount: number;
  startupSettings: StartupSettings;
  launchAtLogin: boolean;
  onChangeStartupSettings: (settings: StartupSettings) => void;
  onChangeLaunchAtLogin: (enabled: boolean) => void;
  onCreate: () => void;
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
};

const shellOptions: Array<{ id: ShellId; label: string }> = [
  { id: 'powershell', label: 'PowerShell' },
  { id: 'cmd', label: 'CMD' },
  { id: 'wsl', label: 'WSL' },
  { id: 'gitbash', label: 'Git Bash' }
];
const MAX_STARTUP_TERMINALS = 12;

export function Sidebar({
  sessions,
  activeId,
  runningCount,
  startupSettings,
  launchAtLogin,
  onChangeStartupSettings,
  onChangeLaunchAtLogin,
  onCreate,
  onFocus,
  onClose
}: SidebarProps) {
  const updateStartup = (settings: Partial<StartupSettings>) => {
    onChangeStartupSettings({ ...startupSettings, ...settings });
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Shell size={21} />
        </div>
        <div>
          <strong>Console Desk</strong>
          <span>{sessions.length} session{sessions.length > 1 ? 's' : ''}</span>
        </div>
      </div>

      <section className="admin-section">
        <div className="section-label">Shell</div>
        <div className="shell-picker">
          {shellOptions.map((option) => (
            <button
              key={option.id}
              className={startupSettings.shell === option.id ? 'is-selected' : ''}
              onClick={() => updateStartup({ shell: option.id })}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      <section className="admin-section startup-section">
        <div className="section-heading">
          <div className="section-label">Demarrage</div>
          <div className="terminal-count-stepper">
            <button
              title="Moins de terminaux au lancement"
              disabled={startupSettings.terminalCount <= 0}
              onClick={() => updateStartup({ terminalCount: Math.max(0, startupSettings.terminalCount - 1) })}
            >
              <Minus size={14} />
            </button>
            <span>{startupSettings.terminalCount}</span>
            <button
              title="Plus de terminaux au lancement"
              disabled={startupSettings.terminalCount >= MAX_STARTUP_TERMINALS}
              onClick={() =>
                updateStartup({ terminalCount: Math.min(MAX_STARTUP_TERMINALS, startupSettings.terminalCount + 1) })
              }
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
        <label className="startup-command">
          <Play size={15} />
          <input
            value={startupSettings.command}
            placeholder="Commande au demarrage"
            spellCheck={false}
            onChange={(event) => updateStartup({ command: event.target.value })}
          />
        </label>
        <label className="startup-toggle">
          <input
            type="checkbox"
            checked={launchAtLogin}
            onChange={(event) => onChangeLaunchAtLogin(event.target.checked)}
          />
          <span>Lancer avec Windows</span>
        </label>
      </section>

      <section className="admin-section status-strip">
        <div>
          <span>Actifs</span>
          <strong>{runningCount}</strong>
        </div>
        <div>
          <span>Total</span>
          <strong>{sessions.length}</strong>
        </div>
      </section>

      <button className="new-terminal-button" onClick={onCreate}>
        <Plus size={18} />
        Nouveau terminal
      </button>

      <section className="admin-section sessions-section">
        <div className="section-label">Terminaux</div>
        <div className="session-list">
          {sessions.map((session) => (
            <button
              key={session.id}
              className={`session-item ${activeId === session.id ? 'is-active' : ''}`}
              onClick={() => onFocus(session.id)}
            >
              <span className={`status-dot ${session.status}`}>
                <Circle size={8} fill="currentColor" />
              </span>
              <span className="session-copy">
                <strong>{session.title}</strong>
                <small>{session.status === 'running' ? session.cwd : `Termine (${session.exitCode ?? 0})`}</small>
              </span>
              <span
                role="button"
                tabIndex={0}
                className="close-session"
                title="Fermer"
                onClick={(event) => {
                  event.stopPropagation();
                  onClose(session.id);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    event.stopPropagation();
                    onClose(session.id);
                  }
                }}
              >
                <X size={15} />
              </span>
            </button>
          ))}

          {sessions.length === 0 && (
            <div className="empty-state">
              <Power size={22} />
              <span>Aucune session ouverte</span>
            </div>
          )}
        </div>
      </section>
    </aside>
  );
}
