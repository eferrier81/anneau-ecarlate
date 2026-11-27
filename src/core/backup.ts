/**
 * Sauvegarde / restauration des données — module PUR.
 * Le fichier est un JSON lisible : { format, version, exportedAt, events, settings }.
 */
import { format } from 'date-fns';

import { isCycleEvent } from './cycle';
import type { RingEvent } from './types';

export const BACKUP_FORMAT = 'ecarlate-sauvegarde';
export const BACKUP_VERSION = 1;

/** Bornes de plausibilité des dates (évite d'importer n'importe quoi). */
const MIN_DATE = Date.UTC(2000, 0, 1);
const MAX_DATE = Date.UTC(2100, 0, 1);

export interface BackupSettings {
  theme?: 'sombre' | 'clair' | 'systeme';
  repeatCount?: number;
  eveReminder?: boolean;
}

export interface BackupData {
  exportedAt: number;
  events: RingEvent[];
  settings: BackupSettings;
}

export interface BackupSummary {
  eventCount: number;
  firstAt: number;
  lastAt: number;
}

export type BackupError =
  | 'json_invalide'
  | 'format_inconnu'
  | 'version_non_supportee'
  | 'donnees_invalides'
  | 'aucun_cycle';

export type ParseResult =
  | { ok: true; data: BackupData; summary: BackupSummary }
  | { ok: false; error: BackupError };

export function backupFileName(now: number): string {
  return `${BACKUP_FORMAT}-${format(now, 'yyyy-MM-dd')}.json`;
}

export function serializeBackup(
  events: readonly RingEvent[],
  settings: BackupSettings,
  now: number,
): string {
  const sorted = [...events].sort((a, b) => a.at - b.at);
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: now,
      events: sorted.map((e) =>
        e.type === 'retrait_imprevu'
          ? { id: e.id, type: e.type, at: e.at, duree: e.duree }
          : { id: e.id, type: e.type, at: e.at },
      ),
      settings: {
        theme: settings.theme,
        repeatCount: settings.repeatCount,
        eveReminder: settings.eveReminder,
      },
    },
    null,
    2,
  );
}

function parseEvent(raw: unknown): RingEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || r.id.length === 0 || r.id.length > 100) return null;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || r.at < MIN_DATE || r.at > MAX_DATE) {
    return null;
  }
  if (r.type === 'pose' || r.type === 'retrait') return { id: r.id, type: r.type, at: r.at };
  if (r.type === 'retrait_imprevu' && (r.duree === 'moins3h' || r.duree === 'plus3h')) {
    return { id: r.id, type: r.type, at: r.at, duree: r.duree };
  }
  return null;
}

function parseSettings(raw: unknown): BackupSettings {
  const out: BackupSettings = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (r.theme === 'sombre' || r.theme === 'clair' || r.theme === 'systeme') out.theme = r.theme;
  if (typeof r.repeatCount === 'number' && Number.isInteger(r.repeatCount) && r.repeatCount >= 1 && r.repeatCount <= 59) {
    out.repeatCount = r.repeatCount;
  }
  if (typeof r.eveReminder === 'boolean') out.eveReminder = r.eveReminder;
  return out;
}

/**
 * Lit et valide un fichier de sauvegarde. Tout ou rien : un seul événement invalide
 * fait refuser le fichier (on ne restaure jamais une sauvegarde à moitié).
 * Les réglages invalides sont simplement ignorés.
 */
export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'json_invalide' };
  }
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'format_inconnu' };
  const r = raw as Record<string, unknown>;
  if (r.format !== BACKUP_FORMAT) return { ok: false, error: 'format_inconnu' };
  if (r.version !== BACKUP_VERSION) return { ok: false, error: 'version_non_supportee' };
  if (!Array.isArray(r.events)) return { ok: false, error: 'donnees_invalides' };

  const events: RingEvent[] = [];
  const ids = new Set<string>();
  for (const item of r.events) {
    const e = parseEvent(item);
    if (!e || ids.has(e.id)) return { ok: false, error: 'donnees_invalides' };
    ids.add(e.id);
    events.push(e);
  }
  if (!events.some(isCycleEvent)) return { ok: false, error: 'aucun_cycle' };

  events.sort((a, b) => a.at - b.at);
  const exportedAt = typeof r.exportedAt === 'number' && Number.isFinite(r.exportedAt) ? r.exportedAt : 0;
  return {
    ok: true,
    data: { exportedAt, events, settings: parseSettings(r.settings) },
    summary: {
      eventCount: events.length,
      firstAt: events[0].at,
      lastAt: events[events.length - 1].at,
    },
  };
}

export const BACKUP_ERROR_MESSAGES: Record<BackupError, string> = {
  json_invalide: 'Ce fichier n’est pas lisible (ce n’est pas un fichier de sauvegarde JSON).',
  format_inconnu: 'Ce fichier n’est pas une sauvegarde de cette appli.',
  version_non_supportee: 'Cette sauvegarde vient d’une version de l’appli qui n’est pas prise en charge.',
  donnees_invalides: 'La sauvegarde est abîmée ou modifiée : certaines dates sont invalides. Rien n’a été importé.',
  aucun_cycle: 'La sauvegarde ne contient aucune pose ni aucun retrait : rien à restaurer.',
};
