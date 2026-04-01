import { prisma } from "../lib/prisma";

export function computeStatus(launch: { totalSupply: number; startsAt: Date; endsAt: Date }, totalPurchased: number): string {
  if (totalPurchased >= launch.totalSupply) return "SOLD_OUT";
  const now = new Date();
  if (now < new Date(launch.startsAt)) return "UPCOMING";
  if (now > new Date(launch.endsAt)) return "ENDED";
  return "ACTIVE";
}

export async function getTotalPurchased(launchId: string): Promise<number> {
  const result = await prisma.purchase.aggregate({
    where: { launchId },
    _sum: { amount: true },
  });
  return result._sum.amount || 0;
}

export function formatLaunch(launch: any, status: string) {
  return { ...launch, status };
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function parseValidDate(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function isPositiveInt(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

export function validateTiers(tiers: any): boolean {
  if (!Array.isArray(tiers)) return false;
  return tiers.every((tier) => {
    if (typeof tier !== "object" || tier == null) return false;
    if (!isFiniteNumber(tier.minAmount) || !isFiniteNumber(tier.maxAmount) || !isFiniteNumber(tier.pricePerToken)) {
      return false;
    }
    if (tier.maxAmount <= tier.minAmount || tier.pricePerToken < 0) return false;
    return true;
  });
}

export function validateVesting(vesting: any): boolean {
  if (typeof vesting !== "object" || vesting == null) return false;
  if (!Number.isInteger(vesting.cliffDays) || vesting.cliffDays < 0) return false;
  if (!Number.isInteger(vesting.vestingDays) || vesting.vestingDays < 0) return false;
  if (!isFiniteNumber(vesting.tgePercent) || vesting.tgePercent < 0 || vesting.tgePercent > 100) return false;
  return true;
}

export function calculateTieredCost(amount: number, tiers: { minAmount: number; maxAmount: number; pricePerToken: number }[], flatPrice: number): number {
  let remaining = amount;
  let cost = 0;

  for (const tier of tiers) {
    if (remaining <= 0) break;
    const tierCapacity = tier.maxAmount - tier.minAmount;
    const fromTier = Math.min(remaining, tierCapacity);
    cost += fromTier * tier.pricePerToken;
    remaining -= fromTier;
  }

  if (remaining > 0) {
    cost += remaining * flatPrice;
  }

  return cost;
}
