import Docker from "dockerode";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { AppError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

const docker = new Docker({ socketPath: "/var/run/docker.sock" });

const BLOCKED_COMMANDS = new Set([
  "sudo", "su", "docker", "kubectl", "reboot", "shutdown",
  "halt", "poweroff", "dd", "nc", "ncat", "netcat", "nmap",
  "iptables", "ufw", "passwd", "chpasswd", "adduser", "useradd",
  "deluser", "userdel", "chown", "chmod", "mount", "umount",
  "mkfs", "fdisk", "parted", "ddrescue",
]);

function isBlocked(cmd: string): boolean {
  const tokens = cmd.split(/\s+/);
  return tokens.some((token) => {
    const stripped = token.replace(/^["']|["']$/g, "");
    return BLOCKED_COMMANDS.has(stripped);
  });
}

const lastActivity = new Map<string, number>();

function getContainerConfig(userId: string) {
  return {
    Image: "ubuntu:22.04",
    Cmd: ["/bin/sleep", "infinity"],
    Tty: true,
    OpenStdin: true,
    HostConfig: {
      Memory: 512 * 1024 * 1024,
      NanoCpus: 500000000,
      PidsLimit: 100,
      NetworkMode: "bridge",
      ReadonlyRootfs: false,
      CapDrop: [
        "SYS_ADMIN", "NET_ADMIN", "SYS_MODULE", "SYS_PTRACE",
        "SYS_RAWIO", "SYS_BOOT", "SYS_TIME", "MKNOD",
        "AUDIT_WRITE", "SETFCAP",
      ],
      Binds: [`simaws-home-${userId}:/home/siswa-${userId}`],
    },
    Env: ["TERM=xterm-256color", "DEBIAN_FRONTEND=noninteractive"],
  };
}

export const linuxService = {
  async createSession(userId: string) {
    let activeSession = await prisma.linuxSession.findFirst({
      where: { userId, status: "ACTIVE" },
    });

    if (activeSession) {
      const stale = await this.expireIfStopped(activeSession);
      if (stale) {
        activeSession = null;
      } else {
        throw new AppError("Anda masih memiliki sesi aktif. Akhiri sesi sebelumnya terlebih dahulu.", 409);
      }
    }

    let container: Docker.Container;
    try {
      const images = await docker.listImages({ filters: { reference: ["ubuntu:22.04"] } });
      if (images.length === 0) {
        logger.info("Pulling ubuntu:22.04 image...");
        await new Promise<void>((resolve, reject) => {
          docker.pull("ubuntu:22.04", (err: Error | null, stream: NodeJS.ReadableStream | undefined) => {
            if (err) { reject(err); return; }
            docker.modem.followProgress(stream!, (pullErr: Error | null) => {
              if (pullErr) { reject(pullErr); return; }
              resolve();
            });
          });
        });
        logger.info("ubuntu:22.04 image pulled successfully");
      }

      container = await docker.createContainer(getContainerConfig(userId));
      await container.start();
    } catch (error) {
      logger.error("Failed to create Docker container:", error);
      throw new AppError("Gagal membuat sesi terminal. Silakan coba lagi.", 500);
    }

    const containerInfo = await container.inspect();
    const containerId = containerInfo.Id;

    const session = await prisma.linuxSession.create({
      data: {
        userId,
        containerId,
        status: "ACTIVE",
      },
    });

    lastActivity.set(session.id, Date.now());

    logger.info(`Linux session created: ${session.id} for user ${userId}`);
    return session;
  },

  async executeCommand(sessionId: string, command: string) {
    const session = await this.getSession(sessionId);
    if (session.status !== "ACTIVE") {
      throw new AppError("Sesi tidak aktif", 400);
    }

    if (!session.containerId) {
      throw new AppError("Container tidak ditemukan", 404);
    }

    const container = docker.getContainer(session.containerId);

    if (isBlocked(command)) {
      return { stdout: "", stderr: "⚠️ Perintah tidak diizinkan di terminal ini.\n", exitCode: 1 };
    }

    try {
      const exec = await container.exec({
        Cmd: ["/bin/bash", "-c", command],
        AttachStdout: true,
        AttachStderr: true,
      });

      const stream: NodeJS.ReadWriteStream = await exec.start({ Tty: false, hijack: false });

      let stdout = "";
      let stderr = "";

      await new Promise<void>((resolve, reject) => {
        stream.setEncoding("utf8");
        stream.on("data", (chunk: Buffer) => {
          const str = chunk.toString("utf8");
          try {
            if (chunk.length > 8) {
              const header = chunk[0];
              const payload = chunk.slice(8).toString("utf8");
              if (header === 1) stdout += payload;
              else if (header === 2) stderr += payload;
              else stdout += str;
            } else {
              stdout += str;
            }
          } catch {
            stdout += str;
          }
        });
        stream.on("end", () => resolve());
        stream.on("error", (err: Error) => reject(err));
      });

      const inspectData = await exec.inspect();
      lastActivity.set(sessionId, Date.now());

      return { stdout, stderr, exitCode: inspectData.ExitCode ?? 0 };
    } catch (error) {
      logger.error("Failed to execute command:", error);
      throw new AppError("Gagal menjalankan perintah", 500);
    }
  },

  async createExec(sessionId: string) {
    const session = await this.getSession(sessionId);
    if (session.status !== "ACTIVE" || !session.containerId) {
      throw new AppError("Sesi tidak aktif", 400);
    }

    const container = docker.getContainer(session.containerId);

    try {
      const exec = await container.exec({
        Cmd: ["/bin/bash"],
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Tty: true,
      });

      return exec;
    } catch (error) {
      await this.expireIfStopped(session);
      logger.error("Failed to create exec instance:", error);
      throw new AppError("Gagal membuat sesi terminal", 500);
    }
  },

  async getSession(sessionId: string) {
    const session = await prisma.linuxSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new AppError("Sesi tidak ditemukan", 404);
    }

    let containerStatus: string | null = null;
    if (session.containerId) {
      try {
        const container = docker.getContainer(session.containerId);
        const info = await container.inspect();
        containerStatus = info.State.Status;
      } catch {
        containerStatus = "removed";
      }
    }

    return { ...session, containerStatus };
  },

  async stopSession(sessionId: string) {
    const session = await this.getSession(sessionId);
    if (session.status !== "ACTIVE") {
      throw new AppError("Sesi sudah tidak aktif", 400);
    }

    if (session.containerId) {
      try {
        const container = docker.getContainer(session.containerId);
        await container.stop({ t: 10 });
      } catch (error: any) {
        if (error.statusCode !== 304 && !error.message?.includes("already")) {
          logger.error("Failed to stop container:", error);
        }
      }
    }

    const updated = await prisma.linuxSession.update({
      where: { id: sessionId },
      data: { status: "EXPIRED", endedAt: new Date() },
    });

    lastActivity.delete(sessionId);
    logger.info(`Linux session stopped: ${sessionId}`);
    return updated;
  },

  async terminateSession(sessionId: string) {
    const session = await this.getSession(sessionId);

    if (session.containerId) {
      try {
        const container = docker.getContainer(session.containerId);
        await container.kill();
        await container.remove({ force: true });
      } catch (error: any) {
        if (!error.message?.includes("not found") && !error.message?.includes("no such")) {
          logger.error("Failed to remove container:", error);
        }
      }
    }

    const updated = await prisma.linuxSession.update({
      where: { id: sessionId },
      data: { status: "TERMINATED", endedAt: new Date() },
    });

    lastActivity.delete(sessionId);
    logger.info(`Linux session terminated: ${sessionId}`);
    return updated;
  },

  async getContainerStats(containerId: string) {
    try {
      const container = docker.getContainer(containerId);
      const stats = await container.stats({ stream: false });

      const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100 : 0;

      return {
        cpuPercent: Math.round(cpuPercent * 100) / 100,
        memoryUsage: stats.memory_stats.usage ?? 0,
        memoryLimit: stats.memory_stats.limit ?? 0,
        networkRx: stats.networks ? Object.values(stats.networks).reduce((sum, n) => sum + n.rx_bytes, 0) : 0,
        networkTx: stats.networks ? Object.values(stats.networks).reduce((sum, n) => sum + n.tx_bytes, 0) : 0,
        pids: stats.pids_stats?.current ?? 0,
      };
    } catch (error) {
      logger.error("Failed to get container stats:", error);
      throw new AppError("Gagal mendapatkan statistik container", 500);
    }
  },

  async resetSessionFiles(sessionId: string) {
    const session = await this.getSession(sessionId);
    if (session.status !== "ACTIVE" || !session.containerId) {
      throw new AppError("Sesi tidak aktif", 400);
    }

    const container = docker.getContainer(session.containerId);

    try {
      const exec = await container.exec({
        Cmd: ["/bin/bash", "-c", "find /home -mindepth 1 ! -name '.bashrc' ! -name '.profile' -exec rm -rf {} + 2>/dev/null; echo 'OK'"],
        AttachStdout: true,
        AttachStderr: true,
      });

      const stream: NodeJS.ReadWriteStream = await exec.start({ Tty: false, hijack: false });
      let output = "";
      await new Promise<void>((resolve, reject) => {
        stream.setEncoding("utf8");
        stream.on("data", (chunk: Buffer) => { output += chunk.toString("utf8"); });
        stream.on("end", () => resolve());
        stream.on("error", (err: Error) => reject(err));
      });

      return { success: output.includes("OK") };
    } catch (error) {
      logger.error("Failed to reset session files:", error);
      throw new AppError("Gagal me-reset file sesi", 500);
    }
  },

  async expireIfStopped(session: { id: string; containerId: string | null }): Promise<boolean> {
    if (!session.containerId) return false;
    try {
      const container = docker.getContainer(session.containerId);
      const info = await container.inspect();
      if (info.State.Status !== "running") {
        await prisma.linuxSession.update({
          where: { id: session.id },
          data: { status: "EXPIRED", endedAt: new Date() },
        });
        lastActivity.delete(session.id);
        logger.info(`Stale session auto-expired: ${session.id}`);
        return true;
      }
    } catch {
      await prisma.linuxSession.update({
        where: { id: session.id },
        data: { status: "EXPIRED", endedAt: new Date() },
      });
      lastActivity.delete(session.id);
      logger.info(`Stale session auto-expired (container missing): ${session.id}`);
      return true;
    }
    return false;
  },

  isBlocked(cmd: string): boolean {
    return isBlocked(cmd);
  },

  getBlockedCommands(): string[] {
    return Array.from(BLOCKED_COMMANDS);
  },

  updateLastActivity(sessionId: string) {
    lastActivity.set(sessionId, Date.now());
  },

  async checkIdleContainers(): Promise<string[]> {
    const sessions = await prisma.linuxSession.findMany({
      where: { status: "ACTIVE" },
    });

    const now = Date.now();
    const idleThreshold = 30 * 60 * 1000;
    const terminated: string[] = [];

    for (const session of sessions) {
      const lastActive = lastActivity.get(session.id) ?? session.startedAt.getTime();
      if (now - lastActive > idleThreshold) {
        try {
          await this.terminateSession(session.id);
          terminated.push(session.id);
          logger.info(`Idle session auto-terminated: ${session.id}`);
        } catch (error) {
          logger.error(`Failed to auto-terminate idle session ${session.id}:`, error);
        }
      }
    }

    return terminated;
  },
};
