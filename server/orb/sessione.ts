import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { SESSION_FILE } from '../config.ts';

/** Una sola sessione che dura nel tempo: è la vita continua di Orb. */
export type SessionInfo = { id: string; started: boolean; createdAt: string; turns: number };

export function saveSession(info: SessionInfo) {
  fs.mkdirSync(path.dirname(SESSION_FILE), { recursive: true });
  fs.writeFileSync(SESSION_FILE, JSON.stringify(info, null, 2));
}
export function newSession(): SessionInfo {
  const info = { id: randomUUID(), started: false, createdAt: new Date().toISOString(), turns: 0 };
  saveSession(info);
  return info;
}
export function loadSession(): SessionInfo {
  try { return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8')); } catch { return newSession(); }
}
