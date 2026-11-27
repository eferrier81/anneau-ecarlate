import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Card } from '@/components/card';
import { GlowButton } from '@/components/glow-button';
import { ThemedText } from '@/components/themed-text';
import { formatDateTimeCompact } from '@/core/format';

type Status = 'idle' | 'checking' | 'downloading' | 'uptodate';

function describeCurrent(): string {
  if (!Updates.isEnabled) return 'Mises à jour automatiques indisponibles ici (Expo Go ou mode développement).';
  if (Updates.isEmbeddedLaunch || !Updates.createdAt) return 'Version d’origine de l’APK.';
  return `Mise à jour du ${formatDateTimeCompact(Updates.createdAt.getTime())}.`;
}

/** Version installée + recherche manuelle d'une mise à jour (EAS Update). */
export function UpdatesCard() {
  const [status, setStatus] = useState<Status>('idle');
  const version = Constants.expoConfig?.version ?? '?';

  const check = async () => {
    if (!Updates.isEnabled) {
      Alert.alert('Indisponible', 'La recherche de mise à jour fonctionne seulement dans l’appli installée (APK).');
      return;
    }
    setStatus('checking');
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        setStatus('uptodate');
        return;
      }
      setStatus('downloading');
      await Updates.fetchUpdateAsync();
      setStatus('idle');
      Alert.alert('Mise à jour prête', 'L’appli va redémarrer pour l’appliquer. Tes données sont conservées.', [
        { text: 'Plus tard', style: 'cancel' },
        { text: 'Redémarrer', onPress: () => Updates.reloadAsync() },
      ]);
    } catch {
      setStatus('idle');
      Alert.alert('Recherche impossible', 'Vérifie la connexion Internet et réessaie.');
    }
  };

  return (
    <Card>
      <ThemedText variant="bodyStrong">{`Version ${version}`}</ThemedText>
      <ThemedText variant="caption" tone="muted">
        {describeCurrent()}
      </ThemedText>
      <ThemedText variant="caption" tone="muted">
        Les mises à jour arrivent toutes seules : téléchargées à l’ouverture de l’appli, appliquées
        à l’ouverture suivante.
      </ThemedText>
      {status === 'uptodate' ? (
        <ThemedText variant="caption" tone="ember">
          L’appli est à jour.
        </ThemedText>
      ) : null}
      <GlowButton
        title={status === 'downloading' ? 'Téléchargement…' : 'Rechercher une mise à jour'}
        variant="secondary"
        size="sm"
        loading={status === 'checking'}
        disabled={status === 'downloading'}
        onPress={check}
      />
    </Card>
  );
}
