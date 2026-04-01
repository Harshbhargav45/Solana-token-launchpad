import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware, AuthRequest } from "../middlewares/auth.middleware";
import {
  computeStatus,
  formatLaunch,
  getTotalPurchased,
  isFiniteNumber,
  isNonEmptyString,
  parseValidDate,
  validateTiers,
  validateVesting
} from "../utils/helpers";

const launchRouter = Router();

launchRouter.post("/", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { name, symbol, totalSupply, pricePerToken, startsAt, endsAt, maxPerWallet, description, tiers, vesting } = req.body;

    if (!isNonEmptyString(name) || !isNonEmptyString(symbol) || totalSupply === undefined || totalSupply === null || pricePerToken === undefined || pricePerToken === null || startsAt === undefined || endsAt === undefined || maxPerWallet === undefined || maxPerWallet === null) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    if (!isFiniteNumber(totalSupply) || !isFiniteNumber(pricePerToken) || !isFiniteNumber(maxPerWallet)) {
      return res.status(400).json({ error: "Invalid numeric fields" });
    }

    if (totalSupply <= 0 || pricePerToken < 0 || maxPerWallet <= 0) {
      return res.status(400).json({ error: "Invalid numeric fields" });
    }

    const parsedStartsAt = parseValidDate(startsAt);
    const parsedEndsAt = parseValidDate(endsAt);
    if (!parsedStartsAt || !parsedEndsAt || parsedStartsAt >= parsedEndsAt) {
      return res.status(400).json({ error: "Invalid launch dates" });
    }

    if (tiers !== undefined && !validateTiers(tiers)) {
      return res.status(400).json({ error: "Invalid tiers" });
    }

    if (vesting !== undefined && vesting !== null && !validateVesting(vesting)) {
      return res.status(400).json({ error: "Invalid vesting" });
    }

    const launch = await prisma.launch.create({
      data: {
        name,
        symbol,
        totalSupply,
        pricePerToken,
        startsAt: parsedStartsAt,
        endsAt: parsedEndsAt,
        maxPerWallet,
        description: description ?? null,
        creatorId: req.userId!,
        tiers: tiers && Array.isArray(tiers) && tiers.length > 0
          ? {
              create: tiers.map((t: any, i: number) => ({
                minAmount: t.minAmount,
                maxAmount: t.maxAmount,
                pricePerToken: t.pricePerToken,
                orderIndex: i,
              })),
            }
          : undefined,
        vesting: vesting
          ? {
              create: {
                cliffDays: vesting.cliffDays,
                vestingDays: vesting.vestingDays,
                tgePercent: vesting.tgePercent,
              },
            }
          : undefined,
      },
      include: { tiers: { orderBy: { orderIndex: 'asc' } }, vesting: true },
    });

    const status = computeStatus(launch, 0);
    return res.status(201).json(formatLaunch(launch, status));
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

launchRouter.get("/", async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.max(1, parseInt(req.query.limit as string) || 10);
    const statusFilterRaw = req.query.status as string | undefined;
    const statusFilter = statusFilterRaw ? statusFilterRaw.toUpperCase() : undefined;
    const skip = (page - 1) * limit;

    const allLaunches = await prisma.launch.findMany({
      include: { tiers: { orderBy: { orderIndex: 'asc' } }, vesting: true, purchases: { select: { amount: true } } },
      orderBy: { createdAt: "desc" },
    });

    const launchesWithStatus = allLaunches.map((l) => {
      const totalPurchased = l.purchases.reduce((sum, p) => sum + p.amount, 0);
      const status = computeStatus(l, totalPurchased);
      const { purchases, ...rest } = l;
      return { ...rest, status };
    });

    const filtered = statusFilter
      ? launchesWithStatus.filter((l) => l.status === statusFilter)
      : launchesWithStatus;

    const total = filtered.length;
    const paginated = filtered.slice(skip, skip + limit);

    return res.json({ launches: paginated, total, page, limit });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

launchRouter.get("/:id", async (req: Request, res: Response) => {
  try {
    const launch = await prisma.launch.findUnique({
      where: { id: req.params.id },
      include: { tiers: { orderBy: { orderIndex: 'asc' } }, vesting: true },
    });

    if (!launch) {
      return res.status(404).json({ error: "Launch not found" });
    }

    const totalPurchased = await getTotalPurchased(launch.id);
    const status = computeStatus(launch, totalPurchased);
    return res.json(formatLaunch(launch, status));
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

launchRouter.put("/:id", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launch = await prisma.launch.findUnique({
      where: { id: req.params.id },
    });

    if (!launch) {
      return res.status(404).json({ error: "Launch not found" });
    }

    if (launch.creatorId !== req.userId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const { name, symbol, totalSupply, pricePerToken, startsAt, endsAt, maxPerWallet, description, tiers, vesting } = req.body;

    if (name !== undefined && !isNonEmptyString(name)) {
      return res.status(400).json({ error: "Invalid name" });
    }
    if (symbol !== undefined && !isNonEmptyString(symbol)) {
      return res.status(400).json({ error: "Invalid symbol" });
    }
    if (totalSupply !== undefined && (!isFiniteNumber(totalSupply) || totalSupply <= 0)) {
      return res.status(400).json({ error: "Invalid totalSupply" });
    }
    if (pricePerToken !== undefined && (!isFiniteNumber(pricePerToken) || pricePerToken < 0)) {
      return res.status(400).json({ error: "Invalid pricePerToken" });
    }
    if (maxPerWallet !== undefined && (!isFiniteNumber(maxPerWallet) || maxPerWallet <= 0)) {
      return res.status(400).json({ error: "Invalid maxPerWallet" });
    }

    const parsedStartsAt = startsAt !== undefined ? parseValidDate(startsAt) : new Date(launch.startsAt);
    const parsedEndsAt = endsAt !== undefined ? parseValidDate(endsAt) : new Date(launch.endsAt);
    if (!parsedStartsAt || !parsedEndsAt || parsedStartsAt >= parsedEndsAt) {
      return res.status(400).json({ error: "Invalid launch dates" });
    }

    if (tiers !== undefined && tiers !== null && !validateTiers(tiers)) {
      return res.status(400).json({ error: "Invalid tiers" });
    }

    if (vesting !== undefined && vesting !== null && !validateVesting(vesting)) {
      return res.status(400).json({ error: "Invalid vesting" });
    }

    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (symbol !== undefined) updateData.symbol = symbol;
    if (totalSupply !== undefined) updateData.totalSupply = totalSupply;
    if (pricePerToken !== undefined) updateData.pricePerToken = pricePerToken;
    if (startsAt !== undefined) updateData.startsAt = parsedStartsAt;
    if (endsAt !== undefined) updateData.endsAt = parsedEndsAt;
    if (maxPerWallet !== undefined) updateData.maxPerWallet = maxPerWallet;
    if (description !== undefined) updateData.description = description;

    if (tiers !== undefined) {
      await prisma.tier.deleteMany({ where: { launchId: launch.id } });
      if (tiers && tiers.length > 0) {
        await prisma.tier.createMany({
          data: tiers.map((t: any, i: number) => ({
            launchId: launch.id,
            minAmount: t.minAmount,
            maxAmount: t.maxAmount,
            pricePerToken: t.pricePerToken,
            orderIndex: i,
          })),
        });
      }
    }

    if (vesting !== undefined) {
      await prisma.vesting.deleteMany({ where: { launchId: launch.id } });
      if (vesting) {
        await prisma.vesting.create({
          data: {
            launchId: launch.id,
            cliffDays: vesting.cliffDays,
            vestingDays: vesting.vestingDays,
            tgePercent: vesting.tgePercent,
          },
        });
      }
    }

    const updated = await prisma.launch.update({
      where: { id: launch.id },
      data: updateData,
      include: { tiers: { orderBy: { orderIndex: 'asc' } }, vesting: true },
    });

    const totalPurchased = await getTotalPurchased(updated.id);
    const status = computeStatus(updated, totalPurchased);
    return res.json(formatLaunch(updated, status));
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default launchRouter;
