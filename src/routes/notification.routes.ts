import { Router } from "express";

import {
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../controllers/notification.controller";

import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

// Semua endpoint hanya untuk pengguna yang login
router.use(authenticate);

// Mengambil seluruh notifikasi milik pengguna
router.get("/", getMyNotifications);

// Menghitung notifikasi yang belum dibaca
router.get("/unread-count", getUnreadNotificationCount);

// Menandai semua notifikasi sudah dibaca
router.patch("/read-all", markAllNotificationsAsRead);

// Menandai satu notifikasi sudah dibaca
router.patch("/:id/read", markNotificationAsRead);

export default router;
