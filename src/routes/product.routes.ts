import { Router } from "express";
import { uploadProductImage } from "../middlewares/upload.middleware";
import {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/product.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";

const router = Router();

// Semua pengguna bisa melihat produk
router.get("/", getProducts);
router.get("/:id", getProductById);

// Hanya admin yang bisa mengelola produk
router.post(
  "/",
  authenticate,
  authorize("admin"),
  uploadProductImage.single("image"),
  createProduct,
);
router.put("/:id", authenticate, authorize("admin"), updateProduct);
router.delete("/:id", authenticate, authorize("admin"), deleteProduct);

export default router;
