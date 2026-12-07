import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { UserEmailSchema, UserNameSchema } from "@monkeytype/schemas/users";
import MonkeyError from "../../utils/error";
import { MonkeyResponse } from "../../utils/monkey-response";
import {
  customHandler,
  REQUEST_MULTIPLIER,
} from "../../middlewares/rate-limit";
import {
  createLocalUser,
  issueToken,
  verifyCredentials,
} from "../../utils/auth";

export const RegisterSchema = z.object({
  name: UserNameSchema,
  email: UserEmailSchema,
  // bcrypt ignores bytes past 72, so limit bytes (not characters)
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p, "utf8") <= 72, {
      message: "must be at most 72 bytes",
    }),
});

const LoginSchema = z.object({
  identifier: z.string().min(1).max(256),
  password: z.string().min(1).max(256),
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5 * REQUEST_MULTIPLIER,
  handler: customHandler,
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20 * REQUEST_MULTIPLIER,
  handler: customHandler,
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new MonkeyError(
      422,
      result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join(", "),
    );
  }
  return result.data;
}

const router = Router();

router.post("/register", registerLimiter, async (req, res) => {
  const { name, email, password } = parse(RegisterSchema, req.body);
  const user = await createLocalUser(name, email, password);
  res
    .status(200)
    .json(new MonkeyResponse("Registered", { token: issueToken(user), user }));
});

router.post("/login", loginLimiter, async (req, res) => {
  const { identifier, password } = parse(LoginSchema, req.body);
  const user = await verifyCredentials(identifier, password);
  if (user === null) {
    throw new MonkeyError(401, "Invalid username/email or password");
  }
  res
    .status(200)
    .json(new MonkeyResponse("Logged in", { token: issueToken(user), user }));
});

export default router;
