import { Router } from "express";

import {
  getProductTypes,
  getProductTypeById,
  createProductType,
  updateProductType,
  deleteProductType,
} from "../controllers/product-type.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";

const router = Router();

// Semua pengguna bisa melihat product types
router.get("/", getProductTypes);
router.get("/:id", getProductTypeById);

// Hanya admin yang bisa mengelola product types
router.post("/", authenticate, authorize("admin"), createProductType);

router.put("/:id", authenticate, authorize("admin"), updateProductType);

router.delete("/:id", authenticate, authorize("admin"), deleteProductType);

export default router;
