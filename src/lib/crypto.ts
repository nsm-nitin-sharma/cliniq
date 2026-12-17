import "server-only";
import crypto from "node:crypto";
import { getServerEnv } from "@/lib/env";

const PAYLOAD_VERSION = "v1";
const IV_LENGTH_BYTES = 12;

function getMasterKeyBuffer(): Buffer {
  const { PHI_ENCRYPTION_KEY } = getServerEnv();
  return Buffer.from(PHI_ENCRYPTION_KEY, "hex");
}

function getHmacSubkey(): Buffer {
  // Derive an isolated subkey for deterministic HMAC blind indexes via HKDF-like SHA-256 domain separation.
  return crypto
    .createHmac("sha256", getMasterKeyBuffer())
    .update("cliniq:blind-index:v1")
    .digest();
}

/**
 * Encrypts sensitive patient PHI with AES-256-GCM and a fresh 96-bit IV per value.
 */
export function encryptPhi(plaintext: string): string {
  const key = getMasterKeyBuffer();
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    PAYLOAD_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

/**
 * Decrypts and authenticates a versioned AES-256-GCM PHI payload.
 */
export function decryptPhi(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== PAYLOAD_VERSION) {
    throw new Error("Unsupported encrypted PHI payload format");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivB64, "base64url")
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Produces a keyed deterministic HMAC-SHA256 blind index for exact DB lookups.
 */
export function createBlindIndex(namespace: string, normalizedValue: string): string {
  return crypto
    .createHmac("sha256", getHmacSubkey())
    .update(`${namespace}:${normalizedValue}`)
    .digest("hex");
}

export function normalizePhone(rawPhone: string): string {
  const digits = rawPhone.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

export function hashPhone(rawPhone: string): string {
  return createBlindIndex("phone", normalizePhone(rawPhone));
}

export function hashIp(ipAddress: string): string {
  return createBlindIndex("ip", ipAddress.trim().toLowerCase());
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
