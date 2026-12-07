import { Router } from "express";

import {
  register,
  login,
  getProfile,
  updateProfile,
  getAllCustomers,
} from "../controllers/auth.controller";

import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";
import { uploadProfileImages } from "../middlewares/upload.middleware";

const router = Router();

router.post("/register", register);
router.post("/login", login);

router.get("/profile", authenticate, getProfile);
router.put("/profile", authenticate, uploadProfileImages, updateProfile);

// Admin melihat seluruh customer
router.get("/customers", authenticate, authorize("admin"), getAllCustomers);

export default router;
