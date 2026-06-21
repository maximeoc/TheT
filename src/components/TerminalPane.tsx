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
  const fitRef = useRef<(() => void) | null>(null);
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

    const copySelection = () => {
      if (!terminal.hasSelection()) {
        return false;
      }

      const selection = terminal.getSelection();
      if (!selection) {
        return false;
      }

      window.terminalAPI.writeClipboardText(selection);
      terminal.clearSelection();
      return true;
    };

    const pasteClipboard = () => {
      const text = window.terminalAPI.readClipboardText();
      if (text) {
        terminal.paste(text);
      }
    };

    terminal.attachCustomKeyEventHandler((event) => {
      if (event.type !== 'keydown') {
        return true;
      }

      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;

      if (ctrlOrMeta && event.shiftKey && key === 'c') {
        copySelection();
        return false;
      }

      if (ctrlOrMeta && key === 'c' && terminal.hasSelection()) {
        copySelection();
        return false;
      }

      if ((ctrlOrMeta && key === 'v') || (event.shiftKey && event.key === 'Insert')) {
        pasteClipboard();
        return false;
      }

      if (ctrlOrMeta && event.key === 'Insert') {
        copySelection();
        return false;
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
    fitRef.current = fit;

    const resizeObserver = new ResizeObserver(() => window.requestAnimationFrame(fit));
    resizeObserver.observe(hostRef.current);
    window.requestAnimationFrame(() => {
      fit();
      window.requestAnimationFrame(fit);
    });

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
      fitRef.current = null;
    };
  }, [session.id]);

  useEffect(() => {
    if (isActive) {
      const focusAndFit = () => {
        fitRef.current?.();
        terminalRef.current?.focus();
      };

      window.requestAnimationFrame(() => {
        focusAndFit();
        window.requestAnimationFrame(focusAndFit);
      });
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) {
        return false;
      }

      return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
    };

    const pasteText = (text: string) => {
      if (text) {
        terminalRef.current?.paste(text);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (hostRef.current?.contains(target as Node) || isEditableTarget(target)) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        event.preventDefault();
        pasteText(window.terminalAPI.readClipboardText());
      }
    };

    const onPaste = (event: ClipboardEvent) => {
      const target = event.target;
      if (hostRef.current?.contains(target as Node) || isEditableTarget(target)) {
        return;
      }

      const text = event.clipboardData?.getData('text/plain') || window.terminalAPI.readClipboardText();
      if (text) {
        event.preventDefault();
        pasteText(text);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('paste', onPaste, true);

    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('paste', onPaste, true);
    };
  }, [isActive]);

  return (
    <article
      className={`terminal-pane ${isActive ? 'is-active' : ''}`}
      onContextMenu={(event) => {
        event.preventDefault();
        onFocus(session.id);

        const terminal = terminalRef.current;
        if (!terminal) {
          return;
        }

        if (terminal.hasSelection()) {
          const selection = terminal.getSelection();
          if (selection) {
            window.terminalAPI.writeClipboardText(selection);
            terminal.clearSelection();
          }
          return;
        }

        const text = window.terminalAPI.readClipboardText();
        if (text) {
          terminal.paste(text);
        }
      }}
      onMouseDown={() => {
        onFocus(session.id);
        terminalRef.current?.focus();
      }}
    >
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
