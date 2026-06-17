import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { prisma } from "../lib/prisma.js";
import { getRedis } from "../lib/redis.js";
import { config } from "../config.js";
import { AppError, ValidationError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import type { JwtPayload } from "../middleware/auth.middleware.js";

const registerSchema = z
  .object({
    name: z.string().min(3, "Nama minimal 3 karakter").max(100, "Nama maksimal 100 karakter"),
    email: z.string().email("Format email tidak valid"),
    password: z.string().min(6, "Password minimal 6 karakter").max(100),
    confirmPassword: z.string(),
    role: z.enum(["SISWA", "GURU"]).default("SISWA"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  password: z.string().min(1, "Password harus diisi"),
});

function generateTokens(payload: JwtPayload) {
  const accessToken = jwt.sign(payload, config.jwt.secret, {
    expiresIn: 3600,
  });
  const refreshToken = jwt.sign(payload, config.jwt.refreshSecret, {
    expiresIn: 604800,
  });
  return { accessToken, refreshToken };
}

function parseRefreshExpiry(): number {
  const match = config.jwt.refreshExpiresIn.match(/^(\d+)([dhms])$/);
  if (!match) return 7 * 24 * 60 * 60;
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case "d": return value * 24 * 60 * 60;
    case "h": return value * 60 * 60;
    case "m": return value * 60;
    case "s": return value;
    default: return 7 * 24 * 60 * 60;
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join(".");
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { email, password } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || !user.isActive) {
      throw new AppError("Email atau password salah", 401);
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      throw new AppError("Email atau password salah", 401);
    }

    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const { accessToken, refreshToken } = generateTokens(payload);

    const redis = getRedis();
    const sessionKey = `session:${user.id}`;
    await redis.set(sessionKey, accessToken, "EX", parseRefreshExpiry());

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: "strict",
      maxAge: parseRefreshExpiry() * 1000,
      path: "/api/auth",
    });

    logger.info(`User logged in: ${user.email}`);
    res.json({
      success: true,
      message: "Login berhasil",
      data: {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join(".");
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { name, email, password, role } = parsed.data;

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError("Email sudah terdaftar", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        id: uuidv4(),
        name,
        email,
        password: hashedPassword,
        role: role === "GURU" ? "GURU" : "SISWA",
      },
    });

    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const { accessToken, refreshToken } = generateTokens(payload);

    const redis = getRedis();
    const sessionKey = `session:${user.id}`;
    await redis.set(sessionKey, accessToken, "EX", parseRefreshExpiry());

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: "strict",
      maxAge: parseRefreshExpiry() * 1000,
      path: "/api/auth",
    });

    logger.info(`User registered: ${user.email}`);
    res.status(201).json({
      success: true,
      message: "Registrasi berhasil",
      data: {
        accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          avatar: user.avatar,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) {
      throw new AppError("Refresh token tidak ditemukan", 401);
    }

    const decoded = jwt.verify(token, config.jwt.refreshSecret) as JwtPayload;

    const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
    if (!user || !user.isActive) {
      throw new AppError("User tidak ditemukan", 401);
    }

    const payload: JwtPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = jwt.sign(payload, config.jwt.secret, {
      expiresIn: 3600,
    });

    const redis = getRedis();
    const sessionKey = `session:${user.id}`;
    await redis.set(sessionKey, accessToken, "EX", parseRefreshExpiry());

    res.json({
      success: true,
      data: { accessToken },
    });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      next(new AppError("Refresh token telah kedaluwarsa, silakan login ulang", 401));
    } else if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError("Refresh token tidak valid", 401));
    } else {
      next(error);
    }
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (req.user) {
      const redis = getRedis();
      const sessionKey = `session:${req.user.userId}`;
      await redis.del(sessionKey);
      logger.info(`User logged out: ${req.user.email}`);
    }

    res.clearCookie("refreshToken", { path: "/api/auth" });
    res.json({
      success: true,
      message: "Logout berhasil",
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatar: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new AppError("User tidak ditemukan", 404);
    }

    res.json({
      success: true,
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}
