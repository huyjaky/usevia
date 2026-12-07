import { Collection, MongoServerError, ObjectId, WithId } from "mongodb";
import * as db from "../init/db";
import MonkeyError from "../utils/error";

export type LocalAuthRecord = {
  uid: string;
  name: string;
  nameLower: string;
  email: string;
  emailLower: string;
  passwordHash: string;
  tokensValidAfter: number;
};

export const getCollection = (): Collection<WithId<LocalAuthRecord>> =>
  db.collection("local_auth");

export async function createIndicies(): Promise<void> {
  await getCollection().createIndex({ uid: 1 }, { unique: true });
  await getCollection().createIndex({ nameLower: 1 }, { unique: true });
  await getCollection().createIndex({ emailLower: 1 }, { unique: true });
}

/** Maps duplicate key errors to 409, rethrows anything else. */
export function throwIfDuplicate(err: unknown): never {
  if (err instanceof MongoServerError && err.code === 11000) {
    const field = Object.keys(
      (err["keyPattern"] as Record<string, unknown> | undefined) ?? {},
    )[0];
    throw new MonkeyError(
      409,
      field === "nameLower"
        ? "Username is already taken"
        : field === "emailLower"
          ? "Email is already in use"
          : "Account already exists",
    );
  }
  throw err;
}

export async function insert(record: LocalAuthRecord): Promise<void> {
  try {
    await getCollection().insertOne({ _id: new ObjectId(), ...record });
  } catch (e) {
    throwIfDuplicate(e);
  }
}

export async function findByUid(
  uid: string,
): Promise<WithId<LocalAuthRecord> | null> {
  return getCollection().findOne({ uid });
}

export async function findByNameOrEmail(
  nameLower: string,
  emailLower: string,
): Promise<WithId<LocalAuthRecord> | null> {
  return getCollection().findOne({ $or: [{ nameLower }, { emailLower }] });
}

export async function findByIdentifier(
  identifier: string,
): Promise<WithId<LocalAuthRecord> | null> {
  const lower = identifier.toLowerCase();
  return getCollection().findOne({
    $or: [{ nameLower: lower }, { emailLower: lower }],
  });
}

export async function update(
  uid: string,
  fields: Partial<Omit<LocalAuthRecord, "uid">>,
): Promise<void> {
  try {
    const { matchedCount } = await getCollection().updateOne(
      { uid },
      { $set: fields },
    );
    if (matchedCount === 0) {
      throw new MonkeyError(404, "User not found in the auth system");
    }
  } catch (e) {
    throwIfDuplicate(e);
  }
}

export async function deleteByUid(uid: string): Promise<void> {
  await getCollection().deleteOne({ uid });
}
