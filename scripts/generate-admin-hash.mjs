#!/usr/bin/env node
// Génère un hash PBKDF2-SHA256 compatible avec src/security/auth.ts.
// Le mot de passe n'est jamais écrit sur stdout ni journalisé.
// Usage : npm run hash:admin  (saisie masquée) ou pipe sur stdin.

import { pbkdf2Sync, randomBytes } from "node:crypto";

const ITERATIONS = 600_000;
const MIN_LENGTH = 12;

function readFromPipe() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on("data", (c) => chunks.push(c));
    process.stdin.on("end", () => resolve(Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "")));
    process.stdin.on("error", reject);
  });
}

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      readFromPipe().then(resolve, reject);
      return;
    }
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let password = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\u0003") {
          cleanup();
          process.stdout.write("\n");
          process.exit(130);
        } else if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(password);
          return;
        } else if (ch === "\u007f" || ch === "\b") {
          if (password.length > 0) password = password.slice(0, -1);
        } else if (ch >= " ") {
          password += ch;
        }
      }
    };
    stdin.on("data", onData);
  });
}

const password = await readHidden("Mot de passe administrateur (saisie masquée) : ");
if (typeof password !== "string" || password.length < MIN_LENGTH) {
  console.error(`Le mot de passe doit contenir au moins ${MIN_LENGTH} caractères.`);
  process.exit(1);
}
if (password.length > 256) {
  console.error("Le mot de passe ne doit pas dépasser 256 caractères.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256");
const stored = `pbkdf2_sha256$${ITERATIONS}$${salt.toString("base64")}$${hash.toString("base64")}`;
console.log("Ajoutez cette ligne dans .env.local (ne pas committer) :");
console.log(`VITE_ADMIN_PASSWORD_HASH=${stored}`);
