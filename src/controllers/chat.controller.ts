import { Request, Response } from "express";
import { and, desc, eq, ne } from "drizzle-orm";

import { db } from "../db";
import { conversations, messages, users } from "../db/schema";

import { AuthRequest } from "../middlewares/auth.middleware";

// ==========================================
// HELPER: MEMERIKSA AKSES CONVERSATION
// ==========================================

const getAccessibleConversation = async (
  conversationId: number,
  userId: number,
  role: "admin" | "customer",
) => {
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  if (!conversation) return null;

  if (role === "customer" && conversation.customerId !== userId) {
    return null;
  }

  return conversation;
};

// ==========================================
// CUSTOMER: MEMBUAT / MEMBUKA CONVERSATION
// ==========================================

export const getOrCreateConversation = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const customerId = req.user!.id;

    const [existing] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.customerId, customerId))
      .limit(1);

    if (existing) {
      return res.status(200).json({
        success: true,
        message: "Conversation fetched successfully",
        data: existing,
      });
    }

    await db.insert(conversations).values({
      customerId,
    });

    const [created] = await db
      .select()
      .from(conversations)
      .where(eq(conversations.customerId, customerId))
      .limit(1);

    return res.status(201).json({
      success: true,
      message: "Conversation created successfully",
      data: created,
    });
  } catch (error) {
    // Jika dua request bersamaan membuat conversation,
    // ambil conversation yang berhasil dibuat request lain.
    try {
      const [existing] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.customerId, req.user!.id))
        .limit(1);

      if (existing) {
        return res.status(200).json({
          success: true,
          message: "Conversation fetched successfully",
          data: existing,
        });
      }
    } catch (_) {
      // Lanjut ke error response.
    }

    console.error("Get or create conversation error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to open conversation",
    });
  }
};

// ==========================================
// MENGAMBIL RIWAYAT PESAN
// ==========================================

export const getMessages = async (req: AuthRequest, res: Response) => {
  try {
    const conversationId = Number(req.params.conversationId);

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await getAccessibleConversation(
      conversationId,
      req.user!.id,
      req.user!.role,
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const data = await db
      .select({
        id: messages.id,
        conversationId: messages.conversationId,
        senderId: messages.senderId,
        senderName: users.name,
        senderRole: users.role,
        content: messages.content,
        isRead: messages.isRead,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);

    return res.status(200).json({
      success: true,
      message: "Messages fetched successfully",
      data,
    });
  } catch (error) {
    console.error("Get messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch messages",
    });
  }
};

// ==========================================
// MENGIRIM PESAN
// ==========================================

export const sendMessage = async (req: AuthRequest, res: Response) => {
  try {
    const conversationId = Number(req.params.conversationId);
    const senderId = req.user!.id;
    const role = req.user!.role;

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const content =
      typeof req.body.content === "string" ? req.body.content.trim() : "";

    if (!content) {
      return res.status(400).json({
        success: false,
        message: "Message content is required",
      });
    }

    if (content.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Message cannot exceed 5000 characters",
      });
    }

    const conversation = await getAccessibleConversation(
      conversationId,
      senderId,
      role,
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Pastikan customer tidak mengirim pesan sebagai admin.
    if (role === "customer" && conversation.customerId !== senderId) {
      return res.status(403).json({
        success: false,
        message: "Access forbidden",
      });
    }

    const createdAt = new Date();

    await db.transaction(async (tx) => {
      await tx.insert(messages).values({
        conversationId,
        senderId,
        content,
        isRead: false,
        createdAt,
      });

      await tx
        .update(conversations)
        .set({ updatedAt: createdAt })
        .where(eq(conversations.id, conversationId));
    });

    const [createdMessage] = await db
      .select({
        id: messages.id,
        conversationId: messages.conversationId,
        senderId: messages.senderId,
        senderName: users.name,
        senderRole: users.role,
        content: messages.content,
        isRead: messages.isRead,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.senderId, senderId),
        ),
      )
      .orderBy(desc(messages.id))
      .limit(1);

    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: createdMessage,
    });
  } catch (error) {
    console.error("Send message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send message",
    });
  }
};

// ==========================================
// MENANDAI PESAN DARI PIHAK LAIN SUDAH DIBACA
// ==========================================

export const markMessagesAsRead = async (req: AuthRequest, res: Response) => {
  try {
    const conversationId = Number(req.params.conversationId);
    const userId = req.user!.id;
    const role = req.user!.role;

    if (!Number.isInteger(conversationId) || conversationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid conversation ID",
      });
    }

    const conversation = await getAccessibleConversation(
      conversationId,
      userId,
      role,
    );

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Customer membaca pesan admin, admin membaca pesan customer.
    const otherRole = role === "customer" ? "admin" : "customer";

    const otherUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, otherRole));

    const otherUserIds = otherUsers.map((user) => user.id);

    if (otherUserIds.length > 0) {
      for (const otherUserId of otherUserIds) {
        await db
          .update(messages)
          .set({ isRead: true })
          .where(
            and(
              eq(messages.conversationId, conversationId),
              eq(messages.senderId, otherUserId),
              eq(messages.isRead, false),
            ),
          );
      }
    }

    return res.status(200).json({
      success: true,
      message: "Messages marked as read",
    });
  } catch (error) {
    console.error("Mark messages as read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update messages",
    });
  }
};

// ==========================================
// MENGHITUNG PESAN BELUM DIBACA
// ==========================================

export const getUnreadMessageCount = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    if (role === "customer") {
      const [conversation] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.customerId, userId))
        .limit(1);

      if (!conversation) {
        return res.status(200).json({
          success: true,
          data: { unreadCount: 0 },
        });
      }

      const unread = await db
        .select({ id: messages.id })
        .from(messages)
        .innerJoin(users, eq(messages.senderId, users.id))
        .where(
          and(
            eq(messages.conversationId, conversation.id),
            eq(messages.isRead, false),
            eq(users.role, "admin"),
          ),
        );

      return res.status(200).json({
        success: true,
        data: { unreadCount: unread.length },
      });
    }

    const unread = await db
      .select({ id: messages.id })
      .from(messages)
      .innerJoin(users, eq(messages.senderId, users.id))
      .where(and(eq(messages.isRead, false), eq(users.role, "customer")));

    return res.status(200).json({
      success: true,
      data: { unreadCount: unread.length },
    });
  } catch (error) {
    console.error("Unread message count error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to count unread messages",
    });
  }
};

// ==========================================
// ADMIN: MELIHAT DAFTAR CONVERSATION
// ==========================================

export const getAllConversations = async (_req: AuthRequest, res: Response) => {
  try {
    const data = await db
      .select({
        id: conversations.id,
        customerId: conversations.customerId,
        customerName: users.name,
        customerEmail: users.email,
        createdAt: conversations.createdAt,
        updatedAt: conversations.updatedAt,
      })
      .from(conversations)
      .innerJoin(users, eq(conversations.customerId, users.id))
      .orderBy(desc(conversations.updatedAt));

    const result = await Promise.all(
      data.map(async (conversation) => {
        const [lastMessage] = await db
          .select({
            content: messages.content,
            senderId: messages.senderId,
            isRead: messages.isRead,
            createdAt: messages.createdAt,
          })
          .from(messages)
          .where(eq(messages.conversationId, conversation.id))
          .orderBy(desc(messages.id))
          .limit(1);

        const unread = await db
          .select({ id: messages.id })
          .from(messages)
          .innerJoin(users, eq(messages.senderId, users.id))
          .where(
            and(
              eq(messages.conversationId, conversation.id),
              eq(messages.isRead, false),
              eq(users.role, "customer"),
            ),
          );

        return {
          ...conversation,
          lastMessage: lastMessage ?? null,
          unreadCount: unread.length,
        };
      }),
    );

    return res.status(200).json({
      success: true,
      message: "Conversations fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Get conversations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch conversations",
    });
  }
};
