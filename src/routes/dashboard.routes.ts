import { Router } from "express";

import { getDashboardOverview } from "../controllers/dashboard.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/role.middleware";

const router = Router();

router.get("/overview", authenticate, authorize("admin"), getDashboardOverview);

export default router;
