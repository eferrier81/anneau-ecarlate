/**
 * Export / import de la sauvegarde via le système de fichiers du téléphone.
 * Rien n'est envoyé nulle part automatiquement : c'est l'utilisatrice qui choisit
 * où partager le fichier (Drive, mail à soi-même, Fichiers…).
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { backupFileName, parseBackup, serializeBackup, type ParseResult } from '@/core/backup';
import type { RingEvent } from '@/core/types';

import type { Settings } from './db';

/** Supprime les anciennes sauvegardes laissées dans le cache (données de santé). */
function cleanCache() {
  for (const entry of Paths.cache.list()) {
    if (entry instanceof File && entry.name.startsWith('ecarlate-sauvegarde-')) {
      try {
        entry.delete();
      } catch {
        // déjà supprimé
      }
    }
  }
}

/** Crée le fichier puis ouvre la feuille de partage Android. */
export async function exportBackup(events: readonly RingEvent[], settings: Settings): Promise<void> {
  const now = Date.now();
  cleanCache();
  const file = new File(Paths.cache, backupFileName(now));
  file.create({ overwrite: true });
  await file.write(serializeBackup(events, settings, now));

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Le partage de fichiers n’est pas disponible sur cet appareil.');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Enregistrer la sauvegarde',
  });
}

/** Ouvre le sélecteur de fichiers et valide le fichier choisi. null si annulé. */
export async function pickBackup(): Promise<ParseResult | null> {
  const res = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (res.canceled) return null;
  const text = await res.result.text();
  return parseBackup(text);
}
