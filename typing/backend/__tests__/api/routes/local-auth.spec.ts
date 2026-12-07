import { describe, it, expect, vi } from "vitest";

vi.mock("../../../src/utils/auth", () => ({
  createLocalUser: vi.fn(),
  issueToken: vi.fn(),
  verifyCredentials: vi.fn(),
}));

import { RegisterSchema } from "../../../src/api/routes/local-auth";

const base = { name: "tester", email: "tester@example.test" };

describe("local auth RegisterSchema password", () => {
  it("accepts a 72-byte ascii password", () => {
    expect(
      RegisterSchema.safeParse({ ...base, password: "a".repeat(72) }).success,
    ).toBe(true);
  });

  it("rejects a password over 72 bytes even when under 72 characters", () => {
    // 30 chars x 3 bytes = 90 bytes: bcrypt would silently ignore the tail
    const password = "€".repeat(30);
    expect(password.length).toBeLessThan(72);
    expect(RegisterSchema.safeParse({ ...base, password }).success).toBe(false);
  });
});
