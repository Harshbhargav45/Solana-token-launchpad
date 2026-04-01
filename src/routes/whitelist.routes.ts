import { Router, Response } from "express";
import { prisma } from "../lib/prisma";
import { authMiddleware, AuthRequest } from "../middlewares/auth.middleware";
import { isNonEmptyString } from "../utils/helpers";

const whitelistRouter = Router({ mergeParams: true });

whitelistRouter.post("/", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({ where: { id: launchId } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    if (launch.creatorId !== req.userId) return res.status(403).json({ error: "Forbidden" });

    const { addresses } = req.body;
    if (!addresses || !Array.isArray(addresses) || !addresses.every(isNonEmptyString)) {
      return res.status(400).json({ error: "addresses must be an array of strings" });
    }

    let added = 0;
    for (const address of addresses) {
      try {
        await prisma.whitelistEntry.create({
          data: { launchId: launch.id, address },
        });
        added++;
      } catch {
      }
    }

    const total = await prisma.whitelistEntry.count({ where: { launchId: launch.id } });
    return res.json({ added, total });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

whitelistRouter.get("/", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const launchId = req.params.id;
    const launch = await prisma.launch.findUnique({ where: { id: launchId } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    if (launch.creatorId !== req.userId) return res.status(403).json({ error: "Forbidden" });

    const entries = await prisma.whitelistEntry.findMany({
      where: { launchId: launch.id },
    });
    const addresses = entries.map((e) => e.address);
    return res.json({ addresses, total: addresses.length });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

whitelistRouter.delete("/:address", authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { id, address } = req.params;
    const launch = await prisma.launch.findUnique({ where: { id } });
    if (!launch) return res.status(404).json({ error: "Launch not found" });
    if (launch.creatorId !== req.userId) return res.status(403).json({ error: "Forbidden" });

    const entry = await prisma.whitelistEntry.findUnique({
      where: { launchId_address: { launchId: launch.id, address } },
    });
    if (!entry) return res.status(404).json({ error: "Address not found" });

    await prisma.whitelistEntry.delete({ where: { id: entry.id } });
    return res.json({ removed: true });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default whitelistRouter;
