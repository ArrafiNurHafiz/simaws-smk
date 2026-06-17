import { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma.js";
import { logger } from "../utils/logger.js";

export interface AuditConfig {
  action: string;
  resourceType: string;
  getResourceId?: (req: Request) => string | undefined;
  getDetail?: (req: Request) => Record<string, unknown> | undefined;
}

export function auditMiddleware(config: AuditConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const originalJson = res.json.bind(res);

    res.json = function (body: unknown) {
      if (req.user) {
        const resourceId = config.getResourceId ? config.getResourceId(req) : undefined;
        const detail = config.getDetail ? config.getDetail(req) : undefined;

        prisma.auditLog
          .create({
            data: {
              userId: req.user.userId,
              action: config.action,
              resourceType: config.resourceType,
              resourceId,
              detail: detail as any,
              ip: req.ip || req.socket.remoteAddress || undefined,
            },
          })
          .catch((err) => logger.error("Audit log failed:", err));
      }

      return originalJson(body);
    } as unknown as typeof res.json;

    next();
  };
}
