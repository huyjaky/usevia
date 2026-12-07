import { createHmac, timingSafeEqual } from "crypto";
import MonkeyError from "./error";
import Logger from "./logger";
import { isDevEnvironment } from "./misc";

export const TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;
const DEV_SECRET = "monkeytype-local-dev-secret-do-not-use-in-production";

export type LocalTokenPayload = {
  uid: string;
  email: string;
  name: string;
  iat: number;
  exp: number;
};

let warnedDevSecret = false;

/** Throws in production if LOCAL_AUTH_SECRET is missing or too short. */
export function getLocalAuthSecret(): string {
  const secret = process.env["LOCAL_AUTH_SECRET"] ?? "";
  if (secret.length >= 32) return secret;
  if (!isDevEnvironment()) {
    throw new MonkeyError(
      500,
      "LOCAL_AUTH_SECRET must be set to at least 32 characters in production",
      "getLocalAuthSecret",
    );
  }
  if (!warnedDevSecret) {
    Logger.warning(
      "LOCAL_AUTH_SECRET not set (or < 32 chars). Using a fixed dev secret.",
    );
    warnedDevSecret = true;
  }
  return DEV_SECRET;
}

const encode = (obj: object): string =>
  Buffer.from(JSON.stringify(obj)).toString("base64url");

const hmac = (data: string, secret: string): Buffer =>
  createHmac("sha256", secret).update(data).digest();

function decode(part: string | undefined): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(
      Buffer.from(part ?? "", "base64url").toString("utf8"),
    ) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function signToken(
  claims: Pick<LocalTokenPayload, "uid" | "email" | "name">,
  secret: string,
  nowMs = Date.now(),
): string {
  const iat = Math.floor(nowMs / 1000);
  const payload: LocalTokenPayload = {
    uid: claims.uid,
    email: claims.email,
    name: claims.name,
    iat,
    exp: iat + TOKEN_TTL_SECONDS,
  };
  const data = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  return `${data}.${hmac(data, secret).toString("base64url")}`;
}

export function verifyToken(
  token: string,
  secret: string,
  nowMs = Date.now(),
): LocalTokenPayload {
  const invalid = new MonkeyError(401, "Invalid token", "verifyToken");
  const parts = token.split(".");
  if (parts.length !== 3) throw invalid;
  const [headerPart, payloadPart, signaturePart] = parts as [
    string,
    string,
    string,
  ];

  if (decode(headerPart)?.["alg"] !== "HS256") throw invalid;

  const expected = hmac(`${headerPart}.${payloadPart}`, secret);
  const given = Buffer.from(signaturePart, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw invalid;
  }

  const payload = decode(payloadPart);
  if (
    typeof payload?.["uid"] !== "string" ||
    typeof payload["email"] !== "string" ||
    typeof payload["name"] !== "string" ||
    typeof payload["iat"] !== "number" ||
    typeof payload["exp"] !== "number"
  ) {
    throw invalid;
  }

  if (payload["exp"] * 1000 <= nowMs) {
    throw new MonkeyError(
      401,
      "Token expired - please login again",
      "verifyToken",
    );
  }

  return payload as LocalTokenPayload;
}
