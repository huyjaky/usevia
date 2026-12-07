import { LRUCache } from "lru-cache";
import { compare, hash } from "bcrypt";
import { randomUUID } from "crypto";
import {
  recordTokenCacheAccess,
  setTokenCacheLength,
  setTokenCacheSize,
} from "./prometheus";
import * as LocalAuthDAL from "../dal/local-auth";
import MonkeyError from "./error";
import Logger from "./logger";
import {
  getLocalAuthSecret,
  signToken,
  verifyToken,
  type LocalTokenPayload,
} from "./local-jwt";

const BCRYPT_ROUNDS = 12;

// email/name optional so firebase-shaped test mocks stay assignable
export type DecodedAuthToken = {
  uid: string;
  email?: string;
  name?: string;
  iat: number;
  exp: number;
};

const tokenCache = new LRUCache<string, DecodedAuthToken>({
  max: 20000,
  maxSize: 50000000, // 50MB
  sizeCalculation: (token, key): number =>
    JSON.stringify(token).length + key.length, //sizeInBytes
});

const TOKEN_CACHE_BUFFER = 1000 * 60 * 5; // 5 minutes

async function verifyAndCheckRevoked(
  idToken: string,
): Promise<LocalTokenPayload> {
  const decoded = verifyToken(idToken, getLocalAuthSecret());
  const record = await LocalAuthDAL.findByUid(decoded.uid);
  if (record === null) {
    throw new MonkeyError(401, "User not found in the auth system");
  }
  if (decoded.iat * 1000 < record.tokensValidAfter) {
    throw new MonkeyError(401, "Token revoked - please login again");
  }
  return decoded;
}

export async function verifyIdToken(
  idToken: string,
  noCache = false,
): Promise<DecodedAuthToken> {
  if (noCache) {
    return await verifyAndCheckRevoked(idToken);
  }

  setTokenCacheLength(tokenCache.size);
  setTokenCacheSize(tokenCache.calculatedSize ?? 0);

  const cached = tokenCache.get(idToken);

  if (cached) {
    const expirationDate = cached.exp * 1000 - TOKEN_CACHE_BUFFER;

    if (expirationDate < Date.now()) {
      recordTokenCacheAccess("hit_expired");
      tokenCache.delete(idToken);
    } else {
      recordTokenCacheAccess("hit");
      return cached;
    }
  } else {
    recordTokenCacheAccess("miss");
  }

  const decoded = await verifyAndCheckRevoked(idToken);
  tokenCache.set(idToken, decoded);
  return decoded;
}

export type LocalAuthUser = { uid: string; email: string; name: string };

export function issueToken(user: LocalAuthUser): string {
  return signToken(user, getLocalAuthSecret());
}

/** Creates the auth record only; the Monkeytype user document is created by /users/signup. */
export async function createLocalUser(
  name: string,
  email: string,
  password: string,
): Promise<LocalAuthUser> {
  const nameLower = name.toLowerCase();
  const emailLower = email.toLowerCase();

  const existing = await LocalAuthDAL.findByNameOrEmail(nameLower, emailLower);
  if (existing !== null) {
    throw new MonkeyError(
      409,
      existing.nameLower === nameLower
        ? "Username is already taken"
        : "Email is already in use",
    );
  }

  const user: LocalAuthUser = {
    uid: randomUUID().replace(/-/g, ""),
    email: emailLower,
    name,
  };
  // unique indexes still guard the race between the check above and the insert
  await LocalAuthDAL.insert({
    ...user,
    nameLower,
    emailLower,
    passwordHash: await hash(password, BCRYPT_ROUNDS),
    tokensValidAfter: 0,
  });
  return user;
}

let dummyHash: Promise<string> | undefined;

/** Returns null on any failure so callers can't enumerate users. */
export async function verifyCredentials(
  identifier: string,
  password: string,
): Promise<LocalAuthUser | null> {
  const record = await LocalAuthDAL.findByIdentifier(identifier);
  if (record === null) {
    // equalize timing with the found-user path
    dummyHash ??= hash("dummy-password", BCRYPT_ROUNDS);
    await compare(password, await dummyHash);
    return null;
  }
  if (!(await compare(password, record.passwordHash))) return null;
  return { uid: record.uid, email: record.email, name: record.name };
}

export async function updateUserEmail(
  uid: string,
  email: string,
): Promise<void> {
  await LocalAuthDAL.update(uid, {
    email: email.toLowerCase(),
    emailLower: email.toLowerCase(),
  });
  await revokeTokensByUid(uid);
}

export async function updateUserPassword(
  uid: string,
  password: string,
): Promise<void> {
  await LocalAuthDAL.update(uid, {
    passwordHash: await hash(password, BCRYPT_ROUNDS),
  });
  await revokeTokensByUid(uid);
}

export async function deleteUser(uid: string): Promise<void> {
  await revokeTokensByUid(uid);
  await LocalAuthDAL.deleteByUid(uid);
}

export async function revokeTokensByUid(uid: string): Promise<void> {
  // floor to whole seconds: token iat has second precision, so a login right after revoking stays valid
  const tokensValidAfter = Math.floor(Date.now() / 1000) * 1000;
  await LocalAuthDAL.getCollection().updateOne(
    { uid },
    { $set: { tokensValidAfter } },
  );
  for (const entry of tokenCache.entries()) {
    if (entry[1].uid === uid) {
      tokenCache.delete(entry[0]);
    }
  }
}

export async function sendForgotPasswordEmail(_email: string): Promise<void> {
  // no email server in local auth mode
  Logger.info("Forgot password email requested (no-op in local auth mode)");
}
