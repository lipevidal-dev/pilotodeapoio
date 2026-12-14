import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";

const AUTH_SECRET = process.env.MFA_ENCRYPTION_KEY ?? process.env.JWT_SECRET ?? "piloto-dev-secret-change-in-prod";
const KEY = createHash("sha256").update(AUTH_SECRET).digest();

export function encryptMfaSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", KEY, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptMfaSecret(value: string): string {
  const [iv, tag, encrypted] = value.split(".").map((part) => Buffer.from(part, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", KEY, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function createMfaSecret(): string {
  return generateSecret();
}

export async function verifyMfaCode(secret: string, code: string): Promise<boolean> {
  return (await verify({ secret, token: code })).valid;
}

export async function createMfaQrCode(login: string, secret: string): Promise<string> {
  const uri = generateURI({ label: login, issuer: "Portal Escala PAO", secret });
  return QRCode.toDataURL(uri, { errorCorrectionLevel: "M", margin: 1, width: 240 });
}

export function createMfaChallenge(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 300 })).toString("base64url");
  const signature = createHmac("sha256", AUTH_SECRET).update(`mfa.${payload}`).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyMfaChallenge(token: string): string | null {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", AUTH_SECRET).update(`mfa.${payload}`).digest("base64url");
  try {
    if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString()) as { sub?: string; exp?: number };
    return parsed.sub && parsed.exp && parsed.exp >= Math.floor(Date.now() / 1000) ? parsed.sub : null;
  } catch {
    return null;
  }
}
