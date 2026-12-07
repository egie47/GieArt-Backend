import { Request, Response } from "express";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { uploadToCloudinary } from "../utils/cloudinary.util";
import { db } from "../db";
import {
  orders,
  orderItems,
  products,
  productImages,
  notifications,
  users,
  cartItems,
} from "../db/schema";
import { AuthRequest } from "../middlewares/auth.middleware";

// ==========================================
// KONFIGURASI ONGKIR
// ==========================================

const SHIPPING_COST = 8500;

// ==========================================
// VALIDASI PESANAN
// ==========================================

const orderSchema = z
  .object({
    shippingAddress: z.string().trim().min(5),

    paymentMethod: z.enum(["card", "ewallet", "qris"]),

    items: z
      .array(
        z.object({
          productId: z.coerce.number().int().positive(),
          quantity: z.coerce.number().int().positive(),
        }),
      )
      .min(1),
  })
  .refine(
    (data) =>
      new Set(data.items.map((item) => item.productId)).size ===
      data.items.length,
    {
      message: "Duplicate products are not allowed",
      path: ["items"],
    },
  );

// ==========================================
// ATURAN PERUBAHAN STATUS PESANAN
// ==========================================

const allowedTransitions: Record<string, string[]> = {
  pending: ["processing", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["completed"],
  completed: [],
  cancelled: [],
};

// ==========================================
// MEMBUAT PESANAN
// ==========================================

export const createOrder = async (req: AuthRequest, res: Response) => {
  const validation = orderSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid order data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const userId = req.user!.id;

    const { shippingAddress, paymentMethod, items } = validation.data;

    const orderResult = await db.transaction(async (tx) => {
      let subtotalAmount = 0;

      const orderDetails: {
        productId: number;
        quantity: number;
        unitPrice: string;
        subtotal: string;
      }[] = [];

      // Periksa produk dan hitung subtotal
      for (const item of items) {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId))
          .for("update");

        if (!product) {
          throw new Error(`Product ${item.productId} not found`);
        }

        if (!product.isActive) {
          throw new Error(`Product ${product.name} is unavailable`);
        }

        if (product.stock < item.quantity) {
          throw new Error(`Insufficient stock for ${product.name}`);
        }

        const unitPrice = Number(product.price);
        const subtotal = unitPrice * item.quantity;

        subtotalAmount += subtotal;

        orderDetails.push({
          productId: product.id,
          quantity: item.quantity,
          unitPrice: unitPrice.toFixed(2),
          subtotal: subtotal.toFixed(2),
        });

        // Kurangi stok produk
        await tx
          .update(products)
          .set({
            stock: product.stock - item.quantity,
          })
          .where(eq(products.id, product.id));
      }

      // Total pesanan = subtotal produk + ongkir
      const totalAmount = subtotalAmount + SHIPPING_COST;

      // Simpan pesanan
      const result = await tx.insert(orders).values({
        userId,
        totalAmount: totalAmount.toFixed(2),
        shippingCost: SHIPPING_COST.toFixed(2),
        shippingAddress,
        paymentMethod,
        paymentStatus: "unpaid",
      });

      const newOrderId = Number(result[0].insertId);

      // Simpan detail pesanan
      await tx.insert(orderItems).values(
        orderDetails.map((item) => ({
          orderId: newOrderId,
          ...item,
        })),
      );

      // Hapus hanya produk yang dibeli dari keranjang.
      const purchasedProductIds = items.map((item) => item.productId);

      await tx
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.userId, userId),
            inArray(cartItems.productId, purchasedProductIds),
          ),
        );

      return {
        orderId: newOrderId,
        subtotalAmount,
        shippingCost: SHIPPING_COST,
        totalAmount,
      };
    });

    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      data: {
        orderId: orderResult.orderId,
        subtotalAmount: orderResult.subtotalAmount.toFixed(2),
        shippingCost: orderResult.shippingCost.toFixed(2),
        totalAmount: orderResult.totalAmount.toFixed(2),
        paymentMethod,
        paymentStatus: "unpaid",
        status: "pending",
      },
    });
  } catch (error) {
    console.error("Create order error:", error);

    if (error instanceof Error) {
      if (error.message.includes("not found")) {
        return res.status(404).json({
          success: false,
          message: error.message,
        });
      }

      if (
        error.message.includes("Insufficient stock") ||
        error.message.includes("unavailable")
      ) {
        return res.status(400).json({
          success: false,
          message: error.message,
        });
      }
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create order",
    });
  }
};

// ==========================================
// MELIHAT PESANAN MILIK CUSTOMER
// ==========================================

export const getMyOrders = async (req: AuthRequest, res: Response) => {
  try {
    const data = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.user!.id));

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Get my orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
};

// ==========================================
// ADMIN MELIHAT SEMUA PESANAN
// ==========================================

export const getAllOrders = async (_req: Request, res: Response) => {
  try {
    const data = await db
      .select({
        id: orders.id,
        userId: orders.userId,
        customerName: users.name,
        customerEmail: users.email,
        totalAmount: orders.totalAmount,
        shippingCost: orders.shippingCost,
        shippingAddress: orders.shippingAddress,
        paymentMethod: orders.paymentMethod,
        paymentStatus: orders.paymentStatus,
        status: orders.status,
        courier: orders.courier,
        trackingNumber: orders.trackingNumber,
        shippingProof: orders.shippingProof,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .orderBy(desc(orders.createdAt));

    return res.status(200).json({
      success: true,
      total: data.length,
      data,
    });
  } catch (error) {
    console.error("Get all orders error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch all orders",
    });
  }
};

// ==========================================
// MELIHAT DETAIL PESANAN
// ==========================================

export const getOrderById = async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    const [order] = await db.select().from(orders).where(eq(orders.id, id));

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (req.user!.role !== "admin" && order.userId !== req.user!.id) {
      return res.status(403).json({
        success: false,
        message: "Access forbidden",
      });
    }

    const items = await db
      .select({
        id: orderItems.id,
        productId: orderItems.productId,
        productName: products.name,
        productImage: productImages.imagePath,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
        subtotal: orderItems.subtotal,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .leftJoin(productImages, eq(products.id, productImages.productId))
      .where(eq(orderItems.orderId, id));

    return res.status(200).json({
      success: true,
      data: {
        ...order,
        items,
      },
    });
  } catch (error) {
    console.error("Get order error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch order",
    });
  }
};

// ==========================================
// SIMULASI PEMBAYARAN
// ==========================================

export const simulatePayment = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  try {
    await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update");

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (order.userId !== req.user!.id) {
        throw new Error("ACCESS_FORBIDDEN");
      }

      if (order.status === "cancelled") {
        throw new Error("ORDER_CANCELLED");
      }

      if (order.paymentStatus === "paid") {
        throw new Error("PAYMENT_ALREADY_COMPLETED");
      }

      if (order.paymentStatus !== "unpaid") {
        throw new Error("INVALID_PAYMENT_STATUS");
      }

      // Simulasi pembayaran berhasil
      await tx
        .update(orders)
        .set({
          paymentStatus: "paid",
        })
        .where(eq(orders.id, id));
    });

    return res.status(200).json({
      success: true,
      message: "Payment simulation successful",
      data: {
        orderId: id,
        paymentStatus: "paid",
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "ACCESS_FORBIDDEN") {
        return res.status(403).json({
          success: false,
          message: "You cannot pay this order",
        });
      }

      if (error.message === "ORDER_CANCELLED") {
        return res.status(400).json({
          success: false,
          message: "Cancelled orders cannot be paid",
        });
      }

      if (error.message === "PAYMENT_ALREADY_COMPLETED") {
        return res.status(400).json({
          success: false,
          message: "Payment has already been completed",
        });
      }

      if (error.message === "INVALID_PAYMENT_STATUS") {
        return res.status(400).json({
          success: false,
          message: "Invalid payment status",
        });
      }
    }

    console.error("Simulate payment error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to process payment",
    });
  }
};

// ==========================================
// ADMIN MEMPERBARUI STATUS PESANAN
// ==========================================

export const updateOrderStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const validation = z
    .object({
      status: z.enum([
        "pending",
        "processing",
        "shipped",
        "completed",
        "cancelled",
      ]),
    })
    .safeParse(req.body);

  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
    return;
  }

  if (!validation.success) {
    res.status(400).json({
      success: false,
      message: "Invalid order status",
      errors: validation.error.flatten(),
    });
    return;
  }

  try {
    await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update");

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      const newStatus = validation.data.status;

      // Shipped hanya melalui endpoint shipping.
      // Completed hanya melalui konfirmasi customer.
      if (newStatus === "shipped" || newStatus === "completed") {
        throw new Error("STATUS_REQUIRES_DEDICATED_ENDPOINT");
      }

      if (order.status === newStatus) {
        throw new Error("STATUS_UNCHANGED");
      }

      if (!allowedTransitions[order.status]?.includes(newStatus)) {
        throw new Error("INVALID_STATUS_TRANSITION");
      }

      // Pesanan wajib dibayar sebelum diproses.
      if (newStatus === "processing" && order.paymentStatus !== "paid") {
        throw new Error("PAYMENT_REQUIRED");
      }

      // Kembalikan stok jika pesanan dibatalkan.
      if (newStatus === "cancelled") {
        const items = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, id));

        for (const item of items) {
          const [product] = await tx
            .select()
            .from(products)
            .where(eq(products.id, item.productId))
            .for("update");

          if (product) {
            await tx
              .update(products)
              .set({
                stock: product.stock + item.quantity,
              })
              .where(eq(products.id, item.productId));
          }
        }
      }

      await tx
        .update(orders)
        .set({
          status: newStatus,
        })
        .where(eq(orders.id, id));
    });

    res.status(200).json({
      success: true,
      message: "Order status updated successfully",
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        res.status(404).json({
          success: false,
          message: "Order not found",
        });
        return;
      }

      if (error.message === "STATUS_UNCHANGED") {
        res.status(400).json({
          success: false,
          message: "Order status is already the requested status",
        });
        return;
      }

      if (error.message === "INVALID_STATUS_TRANSITION") {
        res.status(400).json({
          success: false,
          message: "Invalid order status transition",
        });
        return;
      }

      if (error.message === "PAYMENT_REQUIRED") {
        res.status(400).json({
          success: false,
          message: "Payment must be completed before processing",
        });
        return;
      }

      if (error.message === "STATUS_REQUIRES_DEDICATED_ENDPOINT") {
        res.status(400).json({
          success: false,
          message:
            "Use the dedicated shipping or customer confirmation endpoint",
        });
        return;
      }
    }

    console.error("Update order status error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update order status",
    });
  }
};

// ==========================================
// CUSTOMER MEMBATALKAN PESANAN
// ==========================================

export const cancelMyOrder = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  try {
    await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update");

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (order.userId !== req.user!.id) {
        throw new Error("ACCESS_FORBIDDEN");
      }

      if (order.status !== "pending") {
        throw new Error("ORDER_CANNOT_BE_CANCELLED");
      }

      const items = await tx
        .select()
        .from(orderItems)
        .where(eq(orderItems.orderId, id));

      // Kembalikan stok produk
      for (const item of items) {
        const [product] = await tx
          .select()
          .from(products)
          .where(eq(products.id, item.productId))
          .for("update");

        if (product) {
          await tx
            .update(products)
            .set({
              stock: product.stock + item.quantity,
            })
            .where(eq(products.id, item.productId));
        }
      }

      await tx
        .update(orders)
        .set({
          status: "cancelled",
        })
        .where(eq(orders.id, id));
    });

    return res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "ACCESS_FORBIDDEN") {
        return res.status(403).json({
          success: false,
          message: "You cannot cancel this order",
        });
      }

      if (error.message === "ORDER_CANNOT_BE_CANCELLED") {
        return res.status(400).json({
          success: false,
          message: "Only pending orders can be cancelled",
        });
      }
    }

    console.error("Cancel order error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to cancel order",
    });
  }
};

// ==========================================
// ADMIN MEMPERBARUI INFORMASI PENGIRIMAN
// ==========================================

export const updateOrderShipping = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  const validation = z
    .object({
      courier: z.string().trim().min(1).max(100),
      trackingNumber: z.string().trim().min(1).max(100),
    })
    .safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid shipping data",
      errors: validation.error.flatten(),
    });
  }

  try {
    const { courier, trackingNumber } = validation.data;

    // Periksa pesanan sebelum upload
    const [existingOrder] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, id));

    if (!existingOrder) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    if (existingOrder.paymentStatus !== "paid") {
      return res.status(400).json({
        success: false,
        message: "Order must be paid before shipping",
      });
    }

    if (existingOrder.status !== "processing") {
      return res.status(400).json({
        success: false,
        message: "Only processing orders can be shipped",
      });
    }

    // Upload bukti pengiriman jika tersedia
    let shippingProof: string | undefined;

    if (req.file) {
      const uploaded = await uploadToCloudinary(
        req.file.buffer,
        "cosplayverse/shipping-proofs",
      );

      shippingProof = uploaded.secure_url;
    }

    const shippedAt = new Date();

    // Update pesanan dan buat notifikasi dalam satu transaksi
    await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update");

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (order.paymentStatus !== "paid") {
        throw new Error("PAYMENT_REQUIRED");
      }

      if (order.status !== "processing") {
        throw new Error("ORDER_NOT_PROCESSING");
      }

      await tx
        .update(orders)
        .set({
          courier,
          trackingNumber,
          status: "shipped",
          shippedAt,
          ...(shippingProof ? { shippingProof } : {}),
        })
        .where(eq(orders.id, id));

      await tx.insert(notifications).values({
        userId: order.userId,
        orderId: order.id,
        type: "order_shipped",
        title: "Pesanan Sedang Dikirim",
        message: `Pesanan #${order.id} telah dikirim menggunakan ${courier}. Nomor resi: ${trackingNumber}.`,
      });
    });

    return res.status(200).json({
      success: true,
      message: "Order shipping information updated successfully",
      data: {
        orderId: id,
        courier,
        trackingNumber,
        shippingProof: shippingProof ?? existingOrder.shippingProof,
        status: "shipped",
        shippedAt,
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "PAYMENT_REQUIRED") {
        return res.status(400).json({
          success: false,
          message: "Order must be paid before shipping",
        });
      }

      if (error.message === "ORDER_NOT_PROCESSING") {
        return res.status(400).json({
          success: false,
          message: "Only processing orders can be shipped",
        });
      }
    }

    console.error("Update order shipping error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update order shipping",
    });
  }
};

// ==========================================
// CUSTOMER KONFIRMASI PESANAN DITERIMA
// ==========================================

export const confirmOrderReceived = async (req: AuthRequest, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid order ID",
    });
  }

  try {
    const confirmedAt = new Date();

    await db.transaction(async (tx) => {
      // Ambil dan kunci pesanan
      const [order] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .for("update");

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      // Pastikan pesanan milik customer yang login
      if (order.userId !== req.user!.id) {
        throw new Error("ACCESS_FORBIDDEN");
      }

      if (order.status !== "shipped") {
        throw new Error("ORDER_NOT_SHIPPED");
      }

      if (!order.courier || !order.trackingNumber) {
        throw new Error("SHIPPING_DATA_INCOMPLETE");
      }

      // Update status pesanan
      await tx
        .update(orders)
        .set({
          status: "completed",
          receivedConfirmedAt: confirmedAt,
        })
        .where(eq(orders.id, id));

      // Ambil seluruh akun admin
      const admins = await tx
        .select({
          id: users.id,
        })
        .from(users)
        .where(eq(users.role, "admin"));

      // Buat notifikasi untuk seluruh admin
      if (admins.length > 0) {
        await tx.insert(notifications).values(
          admins.map((admin) => ({
            userId: admin.id,
            orderId: order.id,
            type: "order_received" as const,
            title: "Pesanan Telah Diterima",
            message: `Customer telah mengonfirmasi bahwa pesanan #${order.id} sudah diterima.`,
          })),
        );
      }
    });

    return res.status(200).json({
      success: true,
      message: "Order receipt confirmed successfully",
      data: {
        orderId: id,
        status: "completed",
        receivedConfirmedAt: confirmedAt,
      },
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ORDER_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      if (error.message === "ACCESS_FORBIDDEN") {
        return res.status(403).json({
          success: false,
          message: "You cannot confirm this order",
        });
      }

      if (error.message === "ORDER_NOT_SHIPPED") {
        return res.status(400).json({
          success: false,
          message: "Only shipped orders can be confirmed",
        });
      }

      if (error.message === "SHIPPING_DATA_INCOMPLETE") {
        return res.status(400).json({
          success: false,
          message: "Shipping information is incomplete",
        });
      }
    }

    console.error("Confirm order received error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to confirm order receipt",
    });
  }
};
