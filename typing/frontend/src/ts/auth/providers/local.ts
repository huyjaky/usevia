import { envConfig } from "virtual:env-config";
import { AuthError, AuthProvider, AuthUser, isPasswordMethod } from "./types";

/** Self-hosted username/password auth: our backend issues a JWT. */

const tokenKey = "localAuthToken";

type TokenPayload = { uid: string; email: string; name: string; exp: number };

let token: string | null = null;
let notify: (user: AuthUser | null) => void = () => undefined;

function decode(jwt: string): TokenPayload | null {
  try {
    const part = (jwt.split(".")[1] ?? "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    return JSON.parse(atob(part)) as TokenPayload;
  } catch {
    return null;
  }
}

function isExpired(jwt: string): boolean {
  const payload = decode(jwt);
  return payload === null || payload.exp * 1000 <= Date.now();
}

function clearSession(): void {
  token = null;
  localStorage.removeItem(tokenKey);
  sessionStorage.removeItem(tokenKey);
  notify(null);
}

function storeToken(newToken: string, rememberMe: boolean): void {
  token = newToken;
  (rememberMe ? localStorage : sessionStorage).setItem(tokenKey, newToken);
  (rememberMe ? sessionStorage : localStorage).removeItem(tokenKey);
}

function setSession(newToken: string, rememberMe: boolean): AuthUser {
  storeToken(newToken, rememberMe);
  const user = localAuthProvider.getUser() as AuthUser;
  notify(user);
  return user;
}

/** POSTs to our backend's auth routes: the token, or the status and message. */
async function post(
  path: "login" | "register",
  body: Record<string, string>,
): Promise<{ token: string } | { status: number; message: string }> {
  const response = await fetch(`${envConfig.backendUrl}/auth/local/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json().catch(() => ({}))) as {
    message?: string;
    data?: { token?: string };
  };
  if (response.ok && typeof json.data?.token === "string") {
    return { token: json.data.token };
  }
  return {
    status: response.status,
    message: json.message ?? `Request failed (${response.status})`,
  };
}

export const localAuthProvider: AuthProvider = {
  methods: [{ id: "password", display: "Password", fa: { icon: "fa-lock" } }],

  async init(onUserChange) {
    notify = onUserChange;
    const stored =
      localStorage.getItem(tokenKey) ?? sessionStorage.getItem(tokenKey);
    if (stored !== null && !isExpired(stored)) {
      token = stored;
      onUserChange(localAuthProvider.getUser());
    } else {
      // clearSession reports the sign out
      clearSession();
    }
  },

  getUser() {
    const payload = token === null ? null : decode(token);
    if (payload === null) return null;
    return {
      uid: payload.uid,
      email: payload.email,
      emailVerified: true,
      methods: [{ id: "password", email: payload.email }],
    };
  },

  async getToken() {
    if (token === null) return null;
    if (isExpired(token)) {
      clearSession();
      return null;
    }
    return token;
  },

  async signIn(options) {
    if (!isPasswordMethod(options)) {
      throw new AuthError("unknown", "Only password sign in is supported");
    }
    // `email` carries the username or email the user typed
    const result = await post("login", {
      identifier: options.email,
      password: options.password,
    });
    if (!("token" in result)) {
      throw new AuthError(
        result.status === 401 ? "invalidCredential" : "unknown",
        result.message,
      );
    }
    return {
      user: setSession(result.token, options.rememberMe),
      isNewUser: false,
    };
  },

  async createUser({ email, password, name }) {
    const result = await post("register", { name, email, password });
    if (!("token" in result)) {
      throw new AuthError(
        result.status === 409 ? "emailInUse" : "unknown",
        result.message,
      );
    }
    return setSession(result.token, true);
  },

  // the backend deletes the auth record with the account (users.delete)
  async deleteUser() {
    clearSession();
  },

  async signOut() {
    clearSession();
  },

  async reauthenticate(options) {
    const email = localAuthProvider.getUser()?.email;
    if (!isPasswordMethod(options) || typeof email !== "string") {
      throw new AuthError("unknown", "Password reauthentication required");
    }
    const result = await post("login", {
      identifier: email,
      password: options.password,
    });
    if (!("token" in result)) {
      throw new AuthError(
        result.status === 401 ? "wrongPassword" : "unknown",
        result.message,
      );
    }
    // sensitive endpoints want a fresh token; keep the remember me choice
    storeToken(result.token, localStorage.getItem(tokenKey) !== null);
  },

  async addMethod() {
    throw new AuthError("unknown", "Not supported with local accounts");
  },

  async removeMethod() {
    throw new AuthError("unknown", "Not supported with local accounts");
  },
};
