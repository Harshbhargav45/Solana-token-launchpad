import { Router, Request, Response } from "express";
import { prisma } from "../lib/prisma";

const vestingRouter = Router({ mergeParams: true });

vestingRouter.get("/vesting", async (req: Request, res: Response) => {
  try {
    const launchId = req.params.id;
    const { walletAddress } = req.query;
    if (!walletAddress) {
      return res.status(400).json({ error: "Missing walletAddress" });
    }

    const launch = await prisma.launch.findUnique({
      where: { id: launchId },
      include: { vesting: true },
    });

    if (!launch) return res.status(404).json({ error: "Launch not found" });

    const purchases = await prisma.purchase.findMany({
      where: { launchId: launch.id, walletAddress: walletAddress as string },
    });

    const totalPurchased = purchases.reduce((sum, p) => sum + p.amount, 0);

    if (!launch.vesting) {
      return res.json({
        totalPurchased,
        tgeAmount: totalPurchased,
        cliffEndsAt: null,
        vestedAmount: totalPurchased,
        lockedAmount: 0,
        claimableAmount: totalPurchased,
      });
    }

    const vesting = launch.vesting;
    const tgeAmount = Math.floor(totalPurchased * vesting.tgePercent / 100);
    const remaining = totalPurchased - tgeAmount;

    const launchEnd = new Date(launch.endsAt);
    const cliffEndsAt = new Date(launchEnd.getTime() + vesting.cliffDays * 24 * 60 * 60 * 1000);
    const vestingEndsAt = new Date(cliffEndsAt.getTime() + vesting.vestingDays * 24 * 60 * 60 * 1000);

    const now = new Date();
    let vestedAmount: number;

    if (now < cliffEndsAt) {
      vestedAmount = tgeAmount;
    } else if (now >= vestingEndsAt) {
      vestedAmount = totalPurchased;
    } else {
      const elapsed = now.getTime() - cliffEndsAt.getTime();
      const totalVestingMs = vesting.vestingDays * 24 * 60 * 60 * 1000;
      const vestedPortion = remaining * (elapsed / totalVestingMs);
      vestedAmount = tgeAmount + vestedPortion;
    }

    const lockedAmount = Math.max(0, totalPurchased - vestedAmount);
    const claimableAmount = vestedAmount;

    return res.json({
      totalPurchased,
      tgeAmount,
      cliffEndsAt: cliffEndsAt.toISOString(),
      vestedAmount,
      lockedAmount,
      claimableAmount,
    });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default vestingRouter;
