import http from "http";
import { Server as SocketIOServer } from "socket.io";
import { config } from "./config.js";
import { logger } from "./utils/logger.js";
import { getRedis } from "./lib/redis.js";
import { prisma } from "./lib/prisma.js";
import app from "./app.js";
import { setupTerminalWebSocket } from "./websocket/terminal.handler.js";

const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: config.frontendUrls,
    credentials: true,
  },
});

io.on("connection", (socket) => {
  logger.info(`Socket connected: ${socket.id}`);

  socket.on("disconnect", () => {
    logger.info(`Socket disconnected: ${socket.id}`);
  });
});

setupTerminalWebSocket(io);

app.set("io", io);

async function start(): Promise<void> {
  try {
    getRedis();

    await prisma.$connect();
    logger.info("Database connected");

    server.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`);
      logger.info(`Environment: ${config.nodeEnv}`);
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

start();

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received. Shutting down...");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received. Shutting down...");
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
});
