import { pbkdf2Sync, webcrypto } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { verifyAdminPassword } from "@/lib/admin-password.server";

const password = "correct horse battery staple";
const salt = Buffer.alloc(16, 42);
const digest = pbkdf2Sync(password, salt, 600_000, 32, "sha256");
const encodedHash = `pbkdf2-sha256$600000$${salt.toString("base64")}$${digest.toString("base64")}`;

beforeAll(() => vi.stubGlobal("crypto", webcrypto));
afterAll(() => vi.unstubAllGlobals());

describe("admin password verification", () => {
  it("accepts the matching password", async () => {
    await expect(verifyAdminPassword(password, encodedHash)).resolves.toBe(true);
  });

  it("rejects a wrong password and malformed hashes", async () => {
    await expect(verifyAdminPassword("wrong password", encodedHash)).resolves.toBe(false);
    await expect(verifyAdminPassword(password, "not-a-hash")).resolves.toBe(false);
  });
});
