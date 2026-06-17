const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 } as const;
type LogLevel = keyof typeof LOG_LEVELS;

const currentLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) || "info";

function timestamp(): string {
  return new Date().toISOString();
}

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVELS[level] >= LOG_LEVELS[currentLevel];
}

export const logger = {
  info(message: string, ...args: unknown[]): void {
    if (!shouldLog("info")) return;
    console.log(`[${timestamp()}] [INFO] ${message}`, ...args);
  },

  warn(message: string, ...args: unknown[]): void {
    if (!shouldLog("warn")) return;
    console.warn(`[${timestamp()}] [WARN] ${message}`, ...args);
  },

  error(message: string, ...args: unknown[]): void {
    if (!shouldLog("error")) return;
    console.error(`[${timestamp()}] [ERROR] ${message}`, ...args);
  },

  debug(message: string, ...args: unknown[]): void {
    if (!shouldLog("debug")) return;
    console.debug(`[${timestamp()}] [DEBUG] ${message}`, ...args);
  },
};
