import { useEffect, useLayoutEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { TerminalSession } from '../types';

type TerminalPaneProps = {
  session: TerminalSession;
  buffer: string;
  isActive: boolean;
  onFocus: (id: string) => void;
};

export function TerminalPane({ session, buffer, isActive, onFocus }: TerminalPaneProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const initialBufferRef = useRef(buffer);

  useLayoutEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const terminal = new Terminal({
      cursorBlink: true,
      convertEol: true,
      fontFamily: '"Cascadia Mono", "JetBrains Mono", Consolas, monospace',
      fontSize: 13,
      lineHeight: 1.1,
      letterSpacing: 0,
      scrollback: 8000,
      theme: {
        background: '#090b10',
        foreground: '#e6edf2',
        cursor: '#b6f09c',
        selectionBackground: '#355c7d',
        black: '#090b10',
        red: '#ff6b6b',
        green: '#8bd66f',
        yellow: '#f6c177',
        blue: '#75a7ff',
        magenta: '#c792ea',
        cyan: '#59d9d9',
        white: '#e6edf2',
        brightBlack: '#6b7280',
        brightRed: '#ff8585',
        brightGreen: '#a7f07a',
        brightYellow: '#ffd27d',
        brightBlue: '#9fc0ff',
        brightMagenta: '#dab6ff',
        brightCyan: '#85eeee',
        brightWhite: '#ffffff'
      }
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(hostRef.current);
    terminal.write(initialBufferRef.current);
    terminal.onData((data) => window.terminalAPI.write(session.id, data));
    terminal.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown') {
        return true;
      }

      if (event.ctrlKey && event.key === 'Tab') {
        window.dispatchEvent(
          new CustomEvent('terminal-switch', {
            detail: { direction: event.shiftKey ? -1 : 1 }
          })
        );
        return false;
      }

      if (event.ctrlKey && (event.key === 'PageDown' || event.key === 'PageUp')) {
        window.dispatchEvent(
          new CustomEvent('terminal-switch', {
            detail: { direction: event.key === 'PageUp' ? -1 : 1 }
          })
        );
        return false;
      }

      if (event.altKey && /^[1-9]$/.test(event.key)) {
        window.dispatchEvent(
          new CustomEvent('terminal-switch', {
            detail: { index: Number(event.key) - 1 }
          })
        );
        return false;
      }

      return true;
    });

    const fit = () => {
      try {
        fitAddon.fit();
        window.terminalAPI.resize(session.id, terminal.cols, terminal.rows);
      } catch {
        // xterm can throw while the panel is between layout states.
      }
    };

    const resizeObserver = new ResizeObserver(() => window.requestAnimationFrame(fit));
    resizeObserver.observe(hostRef.current);
    window.requestAnimationFrame(fit);

    const cleanupData = window.terminalAPI.onData((payload) => {
      if (payload.id === session.id) {
        terminal.write(payload.data);
      }
    });

    const cleanupExit = window.terminalAPI.onExit((payload) => {
      if (payload.id === session.id) {
        terminal.writeln('');
        terminal.writeln(`[process exited with code ${payload.exitCode ?? 0}]`);
      }
    });

    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    return () => {
      cleanupData();
      cleanupExit();
      resizeObserver.disconnect();
      terminal.dispose();
      terminalRef.current = null;
      fitAddonRef.current = null;
    };
  }, [session.id]);

  useEffect(() => {
    if (isActive) {
      terminalRef.current?.focus();
    }
  }, [isActive]);

  return (
    <article className={`terminal-pane ${isActive ? 'is-active' : ''}`} onMouseDown={() => onFocus(session.id)}>
      <header className="terminal-pane-header">
        <div>
          <strong>{session.title}</strong>
          <span>{session.shell}</span>
        </div>
        <span className={`terminal-state ${session.status}`}>{session.status}</span>
      </header>
      <div className="terminal-host" ref={hostRef} />
    </article>
  );
}
