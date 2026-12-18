import { Router } from "express";
import * as notificationController from "../controllers/notification.controller.js";
export const notificationRouter = Router();
// Public/client endpoints (called by web/app after user has stayed long enough and granted permission)
notificationRouter.post("/register", notificationController.registerToken);
notificationRouter.post("/unregister", notificationController.unregisterToken);
//# sourceMappingURL=notification.routes.js.map