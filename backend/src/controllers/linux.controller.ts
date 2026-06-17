import type { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma.js";
import { linuxService } from "../services/linux.service.js";

export async function createSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await linuxService.createSession(req.user!.userId);
    res.status(201).json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function listSessions(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const sessions = await prisma.linuxSession.findMany({
      where: { userId: req.user!.userId },
      orderBy: { startedAt: "desc" },
    });
    res.json({ success: true, data: { sessions } });
  } catch (error) {
    next(error);
  }
}

export async function getSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await linuxService.getSession(req.params.id);
    if (session.userId !== req.user!.userId) {
      res.status(403).json({ success: false, message: "Akses ditolak" });
      return;
    }
    res.json({ success: true, data: { session } });
  } catch (error) {
    next(error);
  }
}

export async function stopSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await linuxService.getSession(req.params.id);
    if (session.userId !== req.user!.userId) {
      res.status(403).json({ success: false, message: "Akses ditolak" });
      return;
    }
    const updated = await linuxService.stopSession(req.params.id);
    res.json({ success: true, data: { session: updated } });
  } catch (error) {
    next(error);
  }
}

export async function executeCommand(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { command } = req.body;
    if (!command || typeof command !== "string") {
      res.status(400).json({ success: false, message: "Perintah harus diisi" });
      return;
    }

    const session = await linuxService.getSession(req.params.id);
    if (session.userId !== req.user!.userId) {
      res.status(403).json({ success: false, message: "Akses ditolak" });
      return;
    }

    const result = await linuxService.executeCommand(req.params.id, command);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function resetSessionFiles(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await linuxService.getSession(req.params.id);
    if (session.userId !== req.user!.userId) {
      res.status(403).json({ success: false, message: "Akses ditolak" });
      return;
    }
    const result = await linuxService.resetSessionFiles(req.params.id);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function getContainerStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const session = await linuxService.getSession(req.params.id);
    if (session.userId !== req.user!.userId) {
      res.status(403).json({ success: false, message: "Akses ditolak" });
      return;
    }
    if (!session.containerId) {
      res.status(400).json({ success: false, message: "Container tidak tersedia" });
      return;
    }
    const stats = await linuxService.getContainerStats(session.containerId);
    res.json({ success: true, data: stats });
  } catch (error) {
    next(error);
  }
}
