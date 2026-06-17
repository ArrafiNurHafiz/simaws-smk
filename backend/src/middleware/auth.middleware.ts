import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { UnauthorizedError, ForbiddenError } from "../utils/errors.js";
import { getRedis } from "../lib/redis.js";

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new UnauthorizedError("Token tidak ditemukan");
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, config.jwt.secret) as JwtPayload;

    const redis = getRedis();
    const sessionKey = `session:${decoded.userId}`;
    const storedToken = await redis.get(sessionKey);

    if (!storedToken || storedToken !== token) {
      throw new UnauthorizedError("Sesi telah berakhir");
    }

    req.user = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(new UnauthorizedError("Token telah kedaluwarsa"));
    } else if (error instanceof jwt.JsonWebTokenError) {
      next(new UnauthorizedError("Token tidak valid"));
    } else {
      next(error);
    }
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Unauthorized"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError("Anda tidak memiliki akses ke resource ini"));
      return;
    }
    next();
  };
}
