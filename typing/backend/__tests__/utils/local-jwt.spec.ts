import { describe, it, expect } from "vitest";
import {
  signToken,
  verifyToken,
  TOKEN_TTL_SECONDS,
} from "../../src/utils/local-jwt";

const secret = "x".repeat(32);
const claims = { uid: "abc", email: "a@b.com", name: "bob" };
const b64 = (o: object): string =>
  Buffer.from(JSON.stringify(o)).toString("base64url");

describe("local-jwt", () => {
  it("verifies a valid token", () => {
    const now = 1_700_000_000_000;
    const payload = verifyToken(signToken(claims, secret, now), secret, now);
    expect(payload).toEqual({
      ...claims,
      iat: now / 1000,
      exp: now / 1000 + TOKEN_TTL_SECONDS,
    });
  });

  it("rejects a tampered signature", () => {
    const [h, p, s] = signToken(claims, secret).split(".") as [
      string,
      string,
      string,
    ];
    const flipped = (s.startsWith("A") ? "B" : "A") + s.slice(1);
    expect(() => verifyToken(`${h}.${p}.${flipped}`, secret)).toThrow(
      "Invalid token",
    );
  });

  it("rejects a tampered payload", () => {
    const [h, , s] = signToken(claims, secret).split(".");
    const p = b64({ ...claims, uid: "evil", iat: 0, exp: 9e9 });
    expect(() => verifyToken(`${h}.${p}.${s}`, secret)).toThrow(
      "Invalid token",
    );
  });

  it("rejects a token signed with another secret", () => {
    expect(() =>
      verifyToken(signToken(claims, "y".repeat(32)), secret),
    ).toThrow("Invalid token");
  });

  it("rejects an expired token", () => {
    const issued = Date.now() - (TOKEN_TTL_SECONDS + 1) * 1000;
    expect(() =>
      verifyToken(signToken(claims, secret, issued), secret),
    ).toThrow("Token expired");
  });

  it("rejects alg none", () => {
    const p = b64({ ...claims, iat: 0, exp: 9e9 });
    expect(() =>
      verifyToken(`${b64({ alg: "none", typ: "JWT" })}.${p}.`, secret),
    ).toThrow("Invalid token");
  });

  it("rejects malformed tokens", () => {
    expect(() => verifyToken("garbage", secret)).toThrow("Invalid token");
    expect(() => verifyToken("a.b.c", secret)).toThrow("Invalid token");
  });
});
