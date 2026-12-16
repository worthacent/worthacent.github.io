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
  createdAt: Date;
  updatedAt: Date;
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
