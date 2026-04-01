import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware, AuthRequest } from "../middlewares/auth.middleware";
import { isNonEmptyString, isFiniteNumber, isPositiveInt } from "../utils/helpers";

const referralRouter = Router({ mergeParams: true });

referralRouter.post("/", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({ where: { id: launchId } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    if (launch.creatorId !== req.userId) return res.status(403).json({ error: "Forbidden" });

    const { code, discountPercent, maxUses } = req.body;
    if (!isNonEmptyString(code) || discountPercent === undefined || maxUses === undefined) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    if (!isFiniteNumber(discountPercent) || discountPercent < 0 || discountPercent > 100 || !isPositiveInt(maxUses)) {
      return res.status(400).json({ error: "Invalid referral fields" });
    }

    const existing = await prisma.referral.findUnique({
      where: { launchId_code: { launchId: launch.id, code } },
    });
    if (existing) {
      return res.status(409).json({ error: "Duplicate referral code" });
    }

    const referral = await prisma.referral.create({
      data: {
        launchId: launch.id,
        code,
        discountPercent,
        maxUses,
        usedCount: 0,
      },
    });

    return res.status(201).json({
      id: referral.id,
      code: referral.code,
      discountPercent: referral.discountPercent,
      maxUses: referral.maxUses,
      usedCount: referral.usedCount,
    });
  } catch (err: any) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Duplicate referral code" });
    }
    return res.status(500).json({ error: "Internal server error" });
  }
});

referralRouter.get("/", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({ where: { id: launchId } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    if (launch.creatorId !== req.userId) return res.status(403).json({ error: "Forbidden" });

    const referrals = await prisma.referral.findMany({
      where: { launchId: launch.id },
    });

    return res.json({ referrals, total: referrals.length });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default referralRouter;
