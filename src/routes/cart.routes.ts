import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";
import { addCartItem, clearMyCart, getMyCart, removeCartItem, updateCartItem } from "../controllers/cart.controller";

const router = Router();
router.use(authenticate, authorize("customer"));
router.get("/", getMyCart);
router.post("/items", addCartItem);
router.patch("/items/:productId", updateCartItem);
router.delete("/items/:productId", removeCartItem);
router.delete("/", clearMyCart);

export default router;
