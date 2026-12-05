const SCHEME = "pbkdf2-sha256";
const MIN_ITERATIONS = 600_000;
const MAX_ITERATIONS = 1_000_000;
const SALT_LENGTH = 16;
const HASH_LENGTH = 32;

export async function verifyAdminPassword(password: string, encodedHash: string): Promise<boolean> {
  const parts = encodedHash.split("$");
  const [scheme, iterationValue, saltValue, hashValue] = parts;
  if (
    parts.length !== 4 ||
    scheme !== SCHEME ||
    !iterationValue ||
    !saltValue ||
    !hashValue
  ) {
    return false;
  }

  const iterations = Number(iterationValue);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < MIN_ITERATIONS ||
    iterations > MAX_ITERATIONS
  ) {
    return false;
  }

  const salt = decodeBase64(saltValue);
  const expected = decodeBase64(hashValue);
  if (!salt || salt.length !== SALT_LENGTH || !expected || expected.length !== HASH_LENGTH) {
    return false;
  }

  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: saltBuffer, iterations },
      key,
      HASH_LENGTH * 8,
    ),
  );

  let difference = 0;
  for (let index = 0; index < HASH_LENGTH; index++) {
    difference |= (derived[index] ?? 0) ^ (expected[index] ?? 0);
  }
  return difference === 0;
}

function decodeBase64(value: string): Uint8Array | null {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    return null;
  }
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}
