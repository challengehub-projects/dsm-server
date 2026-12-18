import { Router } from "express";
import * as subscriberController from "../controllers/subscriber.controller.js";
export const subscriberRouter = Router();
subscriberRouter.post("/subscribe", subscriberController.subscribe);
subscriberRouter.post("/unsubscribe", subscriberController.unsubscribe);
//# sourceMappingURL=subscriber.routes.js.map