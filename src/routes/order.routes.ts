import { Router } from "express";

import {
  createOrder,
  getMyOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  cancelMyOrder,
  simulatePayment,
  updateOrderShipping,
  confirmOrderReceived,
} from "../controllers/order.controller";

import { uploadProductImage } from "../middlewares/upload.middleware";

import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";

const router = Router();

// Customer membuat pesanan
router.post("/", authenticate, authorize("customer"), createOrder);

// Customer melihat semua pesanannya
router.get("/my", authenticate, authorize("customer"), getMyOrders);

// Admin melihat seluruh pesanan
router.get("/admin", authenticate, authorize("admin"), getAllOrders);

// Customer melakukan simulasi pembayaran
router.patch("/:id/pay", authenticate, authorize("customer"), simulatePayment);

// Customer mengonfirmasi pesanan diterima
router.patch(
  "/:id/confirm-received",
  authenticate,
  authorize("customer"),
  confirmOrderReceived,
);

// Customer membatalkan pesanannya
router.patch("/:id/cancel", authenticate, authorize("customer"), cancelMyOrder);

// Admin memperbarui status pesanan
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin"),
  updateOrderStatus,
);

// Admin memasukkan informasi pengiriman
router.patch(
  "/:id/shipping",
  authenticate,
  authorize("admin"),
  uploadProductImage.single("shippingProof"),
  updateOrderShipping,
);

// Customer atau admin melihat detail pesanan
router.get("/:id", authenticate, getOrderById);

export default router;
