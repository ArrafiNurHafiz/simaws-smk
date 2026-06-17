import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { NotFoundError, AppError, ValidationError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

const sendNotificationSchema = z.object({
  userId: z.string().uuid('ID user tidak valid').optional(),
  classId: z.string().uuid('ID kelas tidak valid').optional(),
  title: z.string().min(1, 'Judul harus diisi').max(200, 'Judul maksimal 200 karakter'),
  message: z.string().min(1, 'Pesan harus diisi').max(2000, 'Pesan maksimal 2000 karakter'),
});

interface PaginationQuery {
  page: number;
  limit: number;
  skip: number;
}

function parsePagination(query: Record<string, unknown>): PaginationQuery {
  const page = Math.max(1, parseInt(query.page as string, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit as string, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

export async function listNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

    const [notifications, total] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.notification.count({ where: { userId } }),
    ]);

    res.json({
      success: true,
      data: {
        notifications,
        total,
        page,
        totalPages: Math.ceil(total / limit),
        unreadCount: notifications.filter((n) => !n.isRead).length,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function markAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const notification = await prisma.notification.findUnique({
      where: { id: req.params.id },
    });

    if (!notification) {
      throw new NotFoundError('Notifikasi tidak ditemukan');
    }
    if (notification.userId !== userId) {
      throw new AppError('Notifikasi ini bukan milik Anda', 403);
    }

    await prisma.notification.update({
      where: { id: req.params.id },
      data: { isRead: true },
    });

    res.json({ success: true, message: 'Notifikasi ditandai sebagai dibaca' });
  } catch (error) {
    next(error);
  }
}

export async function markAllAsRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const result = await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });

    res.json({ success: true, message: 'Semua notifikasi ditandai sebagai dibaca', data: { updated: result.count } });
  } catch (error) {
    next(error);
  }
}

export async function deleteNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const notification = await prisma.notification.findUnique({
      where: { id: req.params.id },
    });

    if (!notification) {
      throw new NotFoundError('Notifikasi tidak ditemukan');
    }
    if (notification.userId !== userId) {
      throw new AppError('Notifikasi ini bukan milik Anda', 403);
    }

    await prisma.notification.delete({ where: { id: req.params.id } });

    res.json({ success: true, message: 'Notifikasi berhasil dihapus' });
  } catch (error) {
    next(error);
  }
}

export async function sendNotification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = sendNotificationSchema.safeParse(req.body);
    if (!parsed.success) {
      const errors: Record<string, string[]> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join('.');
        if (!errors[path]) errors[path] = [];
        errors[path].push(issue.message);
      }
      throw new ValidationError(errors);
    }

    const { userId, classId, title, message } = parsed.data;

    if (!userId && !classId) {
      throw new AppError('Harap tentukan userId atau classId sebagai penerima', 400);
    }

    const targetUserIds: string[] = [];

    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        throw new NotFoundError('User penerima tidak ditemukan');
      }
      targetUserIds.push(userId);
    }

    if (classId) {
      const classData = await prisma.class.findUnique({ where: { id: classId } });
      if (!classData) {
        throw new NotFoundError('Kelas tidak ditemukan');
      }

      const members = await prisma.classMember.findMany({
        where: { classId },
        select: { userId: true },
      });
      const classUserIds = members.map((m) => m.userId);

      if (userId) {
        const deduped = classUserIds.filter((uid) => uid !== userId);
        targetUserIds.push(...deduped);
      } else {
        targetUserIds.push(...classUserIds);
      }
    }

    if (targetUserIds.length === 0) {
      throw new AppError('Tidak ada penerima notifikasi', 400);
    }

    await prisma.notification.createMany({
      data: targetUserIds.map((uid) => ({
        userId: uid,
        title,
        message,
      })),
    });

    const totalCreated = targetUserIds.length;
    logger.info(`Notification sent to ${totalCreated} users: ${title}`);
    res.status(201).json({
      success: true,
      message: `Notifikasi berhasil dikirim ke ${totalCreated} pengguna`,
      data: { totalRecipients: totalCreated },
    });
  } catch (error) {
    next(error);
  }
}

export async function getUnreadCount(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;

    const count = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    res.json({ success: true, data: { count } });
  } catch (error) {
    next(error);
  }
}
