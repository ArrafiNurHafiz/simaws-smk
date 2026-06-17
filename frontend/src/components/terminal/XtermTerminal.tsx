"use client";

import { useEffect, useRef, useCallback } from "react";
import { Terminal } from "xterm";
import { FitAddon } from "xterm-addon-fit";
import { WebLinksAddon } from "xterm-addon-web-links";
import { io, type Socket } from "socket.io-client";
import "xterm/css/xterm.css";

const ESCAPE_SEQUENCES = new Set([
  "\x1b[A", "\x1b[B", "\x1b[C", "\x1b[D",
  "\x03", "\x0c", "\x01", "\x05", "\x15", "\x0b", "\x04",
  "\x09", "\x7f",
  "\x1b[3~", "\x1b[H", "\x1b[F", "\x1b[1~", "\x1b[4~",
  "\x1b[Z",
]);

function isEscapeSequence(data: string): boolean {
  if (data.length === 1) return true;
  return ESCAPE_SEQUENCES.has(data);
}

interface XtermTerminalProps {
  sessionId: string;
  token: string;
  readOnly?: boolean;
  onPasteAttempt?: () => void;
}

export function XtermTerminal({ sessionId, token, readOnly = false, onPasteAttempt }: XtermTerminalProps) {
  const terminalRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const socketRef = useRef<Socket | null>(null);

  const handleData = useCallback(
    (data: string) => {
      if (readOnly || !socketRef.current?.connected) return;

      if (data.length > 1 && !isEscapeSequence(data)) {
        onPasteAttempt?.();
        return;
      }

      socketRef.current.emit("terminal:input", data);
    },
    [readOnly, onPasteAttempt]
  );

  useEffect(() => {
    if (!terminalRef.current) return;

    const term = new Terminal({
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Courier New', monospace",
      fontSize: 14,
      lineHeight: 1.2,
      cursorBlink: true,
      cursorStyle: "block",
      allowProposedApi: true,
      theme: {
        background: "#1a1b26",
        foreground: "#a9b1d6",
        cursor: "#a9b1d6",
        selectionBackground: "#3b4261",
        black: "#32344a",
        red: "#f7768e",
        green: "#9ece6a",
        yellow: "#e0af68",
        blue: "#7aa2f7",
        magenta: "#bb9af7",
        cyan: "#7dcfff",
        white: "#a9b1d6",
        brightBlack: "#444b6a",
        brightRed: "#f7768e",
        brightGreen: "#9ece6a",
        brightYellow: "#e0af68",
        brightBlue: "#7aa2f7",
        brightMagenta: "#bb9af7",
        brightCyan: "#7dcfff",
        brightWhite: "#c0caf5",
      },
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);

    term.open(terminalRef.current);
    fitAddon.fit();

    term.onData(handleData);

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
    const socket = io(`${apiUrl}/terminal`, {
      auth: { token },
      query: { sessionId },
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      term.focus();
      socket.emit("terminal:resize", {
        cols: term.cols,
        rows: term.rows,
      });
    });

    socket.on("terminal:output", (data: string) => {
      term.write(data);
    });

    socket.on("terminal:error", (message: string) => {
      term.writeln(`\r\n\x1b[31mError: ${message}\x1b[0m`);
    });

    socket.on("disconnect", () => {
      term.writeln("\r\n\x1b[33mKoneksi terputus. Menghubungkan kembali...\x1b[0m");
    });

    socketRef.current = socket;

    const resizeObserver = new ResizeObserver(() => {
      fitAddon.fit();
      if (socket.connected) {
        socket.emit("terminal:resize", {
          cols: term.cols,
          rows: term.rows,
        });
      }
    });

    resizeObserver.observe(terminalRef.current);

    const preventPaste = (e: Event) => {
      e.preventDefault();
      onPasteAttempt?.();
    };

    const termElement = terminalRef.current.querySelector(".xterm") as HTMLElement | null;
    if (termElement) {
      termElement.addEventListener("contextmenu", preventPaste);
      termElement.addEventListener("drop", preventPaste);
      termElement.addEventListener("paste", preventPaste);
    }

    return () => {
      resizeObserver.disconnect();
      term.element?.removeEventListener("contextmenu", preventPaste);
      term.element?.removeEventListener("drop", preventPaste);
      term.element?.removeEventListener("paste", preventPaste);
      socket.disconnect();
      term.dispose();
    };
  }, [sessionId, token, handleData, onPasteAttempt]);

  return (
    <div
      ref={terminalRef}
      className="w-full h-full min-h-[400px] rounded-lg overflow-hidden"
      style={{ background: "#1a1b26" }}
    />
  );
}
