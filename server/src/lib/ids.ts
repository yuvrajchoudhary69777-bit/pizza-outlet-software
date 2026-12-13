import { randomUUID } from "node:crypto";

export function newId(prefix = ""): string {
  const id = randomUUID().replace(/-/g, "").slice(0, 21);
  return prefix ? prefix + "_" + id : id;
}

export function slugId(prefix: string, ...parts: string[]): string {
  const slug = parts
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return prefix + "_" + slug;
}
