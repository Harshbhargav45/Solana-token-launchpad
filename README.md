# Solana Token Launchpad

A robust backend service for managing token launches on Solana.

## Project Overview
This project provides an Express.js API to create and manage token launches, allowlist users, provide referral codes, handle token purchases, and process vesting schedules.

## Technologies Used
- Node.js
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- bcryptjs
- jsonwebtoken

## Application Structure
The codebase follows a modular architecture:
- `src/index.ts`: Application entry point.
- `src/routes`: API route definitions.
- `src/controllers`: Request handlers (integrated within routes for simplicity).
- `src/middlewares`: Authentication and custom middlewares.
- `src/utils`: Helper functions and shared logic.
- `src/lib`: Database clients and external service initializations.

## Setup Instructions

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables in `.env`
   ```env
   DATABASE_URL="postgresql://user:password@localhost:5432/launchpad"
   JWT_SECRET="your-secret"
   ```
3. Run database migrations:
   ```bash
   npx prisma migrate dev
   ```
4. Start the server:
   ```bash
   npm run dev
   ```

## API Modules
- Authentication: User registration and login.
- Launches: Create, update, and fetch token launches.
- Whitelist: Manage eligible wallet addresses.
- Referrals: Discount code management.
- Purchases: Process token purchases.
- Vesting: Calculate claimable and locked token allocations.
