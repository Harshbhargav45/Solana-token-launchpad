import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware, AuthRequest } from "../middlewares/auth.middleware";
import { isNonEmptyString, isFiniteNumber, getTotalPurchased, computeStatus, calculateTieredCost } from "../utils/helpers";

const purchaseRouter = Router({ mergeParams: true });

purchaseRouter.post("/purchase", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({
      where: { id: launchId },
      include: { tiers: { orderBy: { orderIndex: 'asc' } }, whitelist: true },
    });

    if (!launch) return res.status(404).json({ error: "Launch not found" });

    const totalPurchased = await getTotalPurchased(launch.id);
    const status = computeStatus(launch, totalPurchased);

    if (status !== "ACTIVE") {
      return res.status(400).json({ error: `Launch is ${status}` });
    }

    const { walletAddress, amount, txSignature, referralCode } = req.body;
    if (!isNonEmptyString(walletAddress) || amount == null || !isNonEmptyString(txSignature)) {
      return res.status(400).json({ error: "Missing required fields" });
    }
    if (!isFiniteNumber(amount) || amount <= 0) {
      return res.status(400).json({ error: "Invalid amount" });
    }

    const normalizedReferralCode = isNonEmptyString(referralCode) ? referralCode : undefined;

    if (launch.whitelist.length > 0) {
      const isWhitelisted = launch.whitelist.some((w) => w.address === walletAddress);
      if (!isWhitelisted) {
        return res.status(400).json({ error: "Wallet not whitelisted" });
      }
    }

    const userPurchases = await prisma.purchase.aggregate({
      where: { launchId: launch.id, userId: req.userId! },
      _sum: { amount: true },
    });
    const userTotal = userPurchases._sum.amount || 0;
    if (userTotal + amount > launch.maxPerWallet) {
      return res.status(400).json({ error: "Exceeds max per wallet" });
    }

    if (totalPurchased + amount > launch.totalSupply) {
      return res.status(400).json({ error: "Exceeds total supply" });
    }

    const existingTx = await prisma.purchase.findUnique({ where: { txSignature } });
    if (existingTx) {
      return res.status(400).json({ error: "Duplicate transaction signature" });
    }

    let totalCost: number;
    if (launch.tiers && launch.tiers.length > 0) {
      totalCost = calculateTieredCost(amount, launch.tiers, launch.pricePerToken);
    } else {
      totalCost = amount * launch.pricePerToken;
    }

    if (normalizedReferralCode) {
      const referral = await prisma.referral.findUnique({
        where: { launchId_code: { launchId: launch.id, code: normalizedReferralCode } },
      });
      if (!referral) {
        return res.status(400).json({ error: "Invalid referral code" });
      }
      if (referral.usedCount >= referral.maxUses) {
        return res.status(400).json({ error: "Referral code exhausted" });
      }
      totalCost = totalCost * (1 - referral.discountPercent / 100);
      await prisma.referral.update({
        where: { id: referral.id },
        data: { usedCount: { increment: 1 } },
      });
    }

    const purchase = await prisma.purchase.create({
      data: {
        launchId: launch.id,
        userId: req.userId!,
        walletAddress,
        amount,
        totalCost,
        txSignature,
        referralCode: normalizedReferralCode || null,
      },
    });

    return res.status(201).json(purchase);
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

purchaseRouter.get("/purchases", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({ where: { id: launchId } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });

    let purchases;
    if (launch.creatorId === req.userId) {
      purchases = await prisma.purchase.findMany({ where: { launchId: launch.id } });
    } else {
      purchases = await prisma.purchase.findMany({
        where: { launchId: launch.id, userId: req.userId! },
      });
    }

    return res.json({ purchases, total: purchases.length });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default purchaseRouter;
