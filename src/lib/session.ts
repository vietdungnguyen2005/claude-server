import { randomUUID, createHash } from "node:crypto"
import { hostname } from "node:os"

// Tao moi moi lan server start
// Real VS Code format: UUID directly concatenated with unix timestamp (NO separator)
// Dump confirmed: "9ed748ca-8c20-49b9-80d2-d9401851409f1774714937169"
export function generateSessionId(): string {
  return `${randomUUID()}${Date.now()}`
}

// Tao tu hardware info, on dinh qua cac lan restart
export function generateMachineId(): string {
  return createHash("sha256")
    .update(`${hostname()}-${process.arch}-${process.platform}`)
    .digest("hex")
}
