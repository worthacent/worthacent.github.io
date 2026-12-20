import "server-only";
import type { ObjectId } from "mongodb";
import type { Role } from "@/lib/auth/roles";

/**
 * Documents written by Better Auth's MongoDB adapter (D-071). Field names are
 * the library's; collection names are set in lib/auth/auth.ts. The app reads
 * these collections directly only for the session list, account clean-up and
 * the role CLI. All other access goes through the auth API.
 *
 * Privacy (D-071): sessions never store an IP address (ipAddress is always ""),
 * and userAgent is a coarse label such as "Edge on Windows".
 */
export type UserDoc = {
  _id: ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  role?: Role;
  twoFactorEnabled?: boolean;
  /** Phase 8C (D-079): set only by staff from /admin/users/. A missing value means active. */
  status?: UserStatus;
  suspendedAt?: Date;
  suspendedBy?: ObjectId;
  suspensionReason?: string;
  createdAt: Date;
  updatedAt: Date;
};

export const USER_STATUSES = ["active", "suspended"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];
export const SUSPENSION_REASON_MAX = 500;

/** Phase 8 (D-074). Written by the Better Auth two-factor plugin; values are encrypted. */
export type TwoFactorDoc = {
  _id: ObjectId;
  userId: ObjectId;
  secret: string;
  backupCodes: string;
  verified?: boolean;
  failedVerificationCount?: number;
  lockedUntil?: Date | null;
};

export type SessionDoc = {
  _id: ObjectId;
  userId: ObjectId;
  token: string;
  expiresAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AccountDoc = {
  _id: ObjectId;
  userId: ObjectId;
  accountId: string;
  providerId: string;
  password?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type VerificationDoc = {
  _id: ObjectId;
  identifier: string;
  value: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};
