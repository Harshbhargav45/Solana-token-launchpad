import { Router, Request, Response } from "express";
import authRouter from "./auth.routes";
import launchRouter from "./launch.routes";
import whitelistRouter from "./whitelist.routes";
import referralRouter from "./referral.routes";
import purchaseRouter from "./purchase.routes";
import vestingRouter from "./vesting.routes";

const apiRouter = Router();

apiRouter.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok" });
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/launches", launchRouter);
apiRouter.use("/launches/:id/whitelist", whitelistRouter);
apiRouter.use("/launches/:id/referrals", referralRouter);
apiRouter.use("/launches/:id", purchaseRouter);
apiRouter.use("/launches/:id", vestingRouter);

export default apiRouter;
