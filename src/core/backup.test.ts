import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  parseBackup,
  serializeBackup,
} from './backup';
import type { RingEvent } from './types';

const d = (y: number, m: number, day: number, h = 0, min = 0) =>
  new Date(y, m - 1, day, h, min).getTime();

const events: RingEvent[] = [
  { id: 'b', type: 'retrait', at: d(2026, 11, 22, 20) },
  { id: 'a', type: 'pose', at: d(2026, 11, 1, 20) },
  { id: 'c', type: 'retrait_imprevu', at: d(2026, 11, 10, 9), duree: 'plus3h' },
];
const settings = { theme: 'clair' as const, repeatCount: 24, eveReminder: false };

function file(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: d(2026, 11, 27),
    events: [{ id: 'a', type: 'pose', at: d(2026, 11, 1, 20) }],
    settings: {},
    ...overrides,
  });
}

describe('sauvegarde', () => {
  test('nom de fichier daté', () => {
    expect(backupFileName(d(2026, 11, 27, 15))).toBe('ecarlate-sauvegarde-2026-11-27.json');
  });

  test('aller-retour export → import sans perte', () => {
    const text = serializeBackup(events, settings, d(2026, 11, 27));
    const res = parseBackup(text);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.events).toEqual([...events].sort((x, y) => x.at - y.at));
    expect(res.data.settings).toEqual(settings);
    expect(res.data.exportedAt).toBe(d(2026, 11, 27));
    expect(res.summary).toEqual({
      eventCount: 3,
      firstAt: d(2026, 11, 1, 20),
      lastAt: d(2026, 11, 22, 20),
    });
  });

  test('le fichier exporté est un JSON lisible et identifiable', () => {
    const parsed = JSON.parse(serializeBackup(events, settings, 0));
    expect(parsed.format).toBe('ecarlate-sauvegarde');
    expect(parsed.version).toBe(1);
    expect(parsed.events[0]).toEqual({ id: 'a', type: 'pose', at: d(2026, 11, 1, 20) });
  });
});

describe('import : fichiers refusés', () => {
  test.each([
    ['pas du JSON', 'coucou', 'json_invalide'],
    ['JSON d’une autre appli', JSON.stringify({ hello: 'world' }), 'format_inconnu'],
    ['tableau JSON', '[]', 'format_inconnu'],
    ['version future', file({ version: 2 }), 'version_non_supportee'],
    ['events absent', file({ events: undefined }), 'donnees_invalides'],
    ['type inconnu', file({ events: [{ id: 'x', type: 'danse', at: d(2026, 1, 1) }] }), 'donnees_invalides'],
    ['date texte', file({ events: [{ id: 'x', type: 'pose', at: '2026-01-01' }] }), 'donnees_invalides'],
    ['date absurde', file({ events: [{ id: 'x', type: 'pose', at: 12 }] }), 'donnees_invalides'],
    [
      'retrait imprévu sans durée',
      file({ events: [{ id: 'a', type: 'pose', at: d(2026, 1, 1) }, { id: 'x', type: 'retrait_imprevu', at: d(2026, 1, 2) }] }),
      'donnees_invalides',
    ],
    [
      'identifiants en double',
      file({ events: [{ id: 'a', type: 'pose', at: d(2026, 1, 1) }, { id: 'a', type: 'retrait', at: d(2026, 1, 22) }] }),
      'donnees_invalides',
    ],
    ['aucune pose ni retrait', file({ events: [{ id: 'x', type: 'retrait_imprevu', at: d(2026, 1, 2), duree: 'moins3h' }] }), 'aucun_cycle'],
    ['aucun événement', file({ events: [] }), 'aucun_cycle'],
  ])('%s', (_label, text, error) => {
    expect(parseBackup(text)).toEqual({ ok: false, error });
  });
});

describe('import : réglages', () => {
  test('les réglages invalides sont ignorés, pas bloquants', () => {
    const res = parseBackup(file({ settings: { theme: 'fluo', repeatCount: 9999, eveReminder: 'oui' } }));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.settings).toEqual({});
  });

  test('réglages absents : import possible', () => {
    const res = parseBackup(file({ settings: undefined }));
    expect(res.ok).toBe(true);
  });
});
