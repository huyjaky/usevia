import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function jwt(payload: object): string {
  return `h.${btoa(JSON.stringify(payload))}.s`;
}
const nowSec = (): number => Math.floor(Date.now() / 1000);
const claims = { uid: "u1", email: "a@b.c", name: "a" };
const valid = jwt({ ...claims, exp: nowSec() + 60 });
const expired = jwt({ ...claims, exp: nowSec() - 1 });

// fresh module state (token, listener) per test
async function freshProvider(): Promise<
  typeof import("../../../src/ts/auth/providers/local").localAuthProvider
> {
  vi.resetModules();
  return (await import("../../../src/ts/auth/providers/local"))
    .localAuthProvider;
}

function mockFetch(status: number, body: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(
    async () => new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("localAuthProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("restores a stored token and reports the user", async () => {
    localStorage.setItem("localAuthToken", valid);
    const provider = await freshProvider();
    const onUserChange = vi.fn();
    await provider.init(onUserChange);
    const user = {
      uid: "u1",
      email: "a@b.c",
      emailVerified: true,
      methods: [{ id: "password", email: "a@b.c" }],
    };
    expect(onUserChange).toHaveBeenLastCalledWith(user);
    expect(provider.getUser()).toEqual(user);
    expect(await provider.getToken()).toBe(valid);
  });

  it("drops an expired token on init", async () => {
    sessionStorage.setItem("localAuthToken", expired);
    const provider = await freshProvider();
    const onUserChange = vi.fn();
    await provider.init(onUserChange);
    expect(onUserChange).toHaveBeenLastCalledWith(null);
    expect(sessionStorage.getItem("localAuthToken")).toBeNull();
    expect(await provider.getToken()).toBeNull();
  });

  it("signs in by identifier and stores the token per remember me", async () => {
    const provider = await freshProvider();
    await provider.init(vi.fn());
    const fetchMock = mockFetch(200, { data: { token: valid } });
    const result = await provider.signIn({
      method: "password",
      email: "alice",
      password: "pw",
      rememberMe: false,
    });
    expect(result.user.uid).toBe("u1");
    expect(sessionStorage.getItem("localAuthToken")).toBe(valid);
    expect(localStorage.getItem("localAuthToken")).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/auth\/local\/login$/);
    expect(JSON.parse(init.body as string)).toEqual({
      identifier: "alice",
      password: "pw",
    });
  });

  it("maps a 401 sign in to invalidCredential", async () => {
    const provider = await freshProvider();
    await provider.init(vi.fn());
    mockFetch(401, { message: "Invalid credentials" });
    await expect(
      provider.signIn({
        method: "password",
        email: "a",
        password: "x",
        rememberMe: true,
      }),
    ).rejects.toMatchObject({
      name: "AuthError",
      code: "invalidCredential",
      message: "Invalid credentials",
    });
  });

  it("maps a 409 register to emailInUse", async () => {
    const provider = await freshProvider();
    await provider.init(vi.fn());
    mockFetch(409, { message: "Name taken" });
    await expect(
      provider.createUser({ email: "a@b.c", password: "pw", name: "a" }),
    ).rejects.toMatchObject({ code: "emailInUse", message: "Name taken" });
  });

  it("maps a wrong reauth password to wrongPassword", async () => {
    localStorage.setItem("localAuthToken", valid);
    const provider = await freshProvider();
    await provider.init(vi.fn());
    mockFetch(401, { message: "nope" });
    await expect(
      provider.reauthenticate({ method: "password", password: "x" }),
    ).rejects.toMatchObject({ code: "wrongPassword" });
  });
});

describe("localAuthProvider reauthenticate", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("stores the fresh token in the same storage", async () => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem("localAuthToken", valid);
    const provider = await freshProvider();
    await provider.init(vi.fn());
    const fresh = jwt({ ...claims, exp: nowSec() + 120 });
    const fetchMock = mockFetch(200, { data: { token: fresh } });
    await provider.reauthenticate({ method: "password", password: "pw" });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      identifier: "a@b.c",
      password: "pw",
    });
    expect(await provider.getToken()).toBe(fresh);
    expect(localStorage.getItem("localAuthToken")).toBe(fresh);
  });
});
