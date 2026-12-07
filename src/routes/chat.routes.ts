import { Router } from "express";

import {
  getOrCreateConversation,
  getMessages,
  sendMessage,
  markMessagesAsRead,
  getUnreadMessageCount,
  getAllConversations,
} from "../controllers/chat.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";

const router = Router();

router.use(authenticate);

// Customer membuka ruang chat miliknya
router.post("/conversation", authorize("customer"), getOrCreateConversation);

// Admin melihat seluruh percakapan
router.get("/conversations", authorize("admin"), getAllConversations);

// Jumlah pesan belum dibaca
router.get("/unread-count", getUnreadMessageCount);

// Mengambil riwayat pesan
router.get("/:conversationId/messages", getMessages);

// Mengirim pesan
router.post("/:conversationId/messages", sendMessage);

// Menandai pesan sudah dibaca
router.patch("/:conversationId/read", markMessagesAsRead);

export default router;
