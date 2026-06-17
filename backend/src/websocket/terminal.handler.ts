import type { Server as SocketIOServer, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";
import { linuxService } from "../services/linux.service.js";
import { logger } from "../utils/logger.js";
import type { JwtPayload } from "../middleware/auth.middleware.js";

const ESCAPE_SEQUENCES = new Set([
  "\x1b[A", "\x1b[B", "\x1b[C", "\x1b[D",
  "\x03", "\x0c", "\x01", "\x05", "\x15", "\x0b", "\x04",
  "\x09", "\x7f",
  "\x1b[3~", "\x1b[H", "\x1b[F", "\x1b[1~", "\x1b[4~",
  "\x1b[Z",
]);

function isEscapeSequence(data: string): boolean {
  return ESCAPE_SEQUENCES.has(data);
}

function checkBlockedCommand(data: string): string | null {
  if (!data.includes("\n")) return null;
  const lines = data.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed && linuxService.isBlocked(trimmed)) {
      return trimmed;
    }
  }
  return null;
}

export function setupTerminalWebSocket(io: SocketIOServer): void {
  const terminalNamespace = io.of("/terminal");

  terminalNamespace.on("connection", async (socket: Socket) => {
    const sessionId = socket.handshake.query.sessionId as string;
    const token = socket.handshake.auth.token as string;

    if (!token || !sessionId) {
      socket.emit("terminal:error", "Token dan session ID diperlukan");
      socket.disconnect(true);
      return;
    }

    let userPayload: JwtPayload;
    try {
      userPayload = jwt.verify(token, config.jwt.secret) as JwtPayload;
    } catch {
      socket.emit("terminal:error", "Token tidak valid");
      socket.disconnect(true);
      return;
    }

    try {
      const session = await prisma.linuxSession.findUnique({
        where: { id: sessionId },
      });

      if (!session || session.userId !== userPayload.userId) {
        socket.emit("terminal:error", "Sesi tidak ditemukan atau akses ditolak");
        socket.disconnect(true);
        return;
      }

      if (session.status !== "ACTIVE") {
        socket.emit("terminal:error", "Sesi sudah tidak aktif");
        socket.disconnect(true);
        return;
      }

      const exec = await linuxService.createExec(sessionId);
      const stream: NodeJS.ReadWriteStream = await exec.start({ Tty: true, hijack: true });

      stream.on("data", (chunk: Buffer) => {
        socket.emit("terminal:output", chunk.toString("utf-8"));
      });

      stream.on("error", (err: Error) => {
        logger.error("Terminal stream error:", err);
        socket.emit("terminal:error", "Koneksi terminal terputus");
      });

      stream.on("end", () => {
        socket.emit("terminal:output", "\r\n[Sesi terputus]\r\n");
      });

      socket.on("terminal:input", (data: string) => {
        if (typeof data !== "string") return;

        if (data.length > 1 && !isEscapeSequence(data)) {
          prisma.pasteAttempt.create({
            data: {
              userId: userPayload.userId,
              sessionId,
            },
          }).catch(() => {});
        }

        const blocked = checkBlockedCommand(data);
        if (blocked) {
          const msg = `\r\n⚠️ Perintah '${blocked}' tidak diizinkan di terminal ini.\r\n`;
          stream.write(msg);
          return;
        }

        stream.write(data);
        linuxService.updateLastActivity(sessionId);
      });

      socket.on("terminal:resize", async ({ cols, rows }: { cols: number; rows: number }) => {
        try {
          await exec.resize({ w: cols, h: rows });
        } catch (err) {
          logger.error("Failed to resize terminal:", err);
        }
      });

      socket.on("disconnect", () => {
        try { (stream as any).end(); } catch {}
        logger.info(`Terminal disconnected: session ${sessionId}`);
      });
    } catch (error) {
      logger.error("Terminal connection error:", error);
      socket.emit("terminal:error", "Gagal terhubung ke terminal");
      socket.disconnect(true);
    }
  });
}
