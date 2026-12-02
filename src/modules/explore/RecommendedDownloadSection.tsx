import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useT } from '@/core/i18n';
import { formatFileSize, type DownloadOption } from '@/data/discover/matchDownload';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/Pressable';
import { Text } from '@/ui/Text';
import { toast } from '@/ui/Toast';

export interface RecommendedDownloadSectionProps {
  checkingServer: boolean;
  canImportFromSources: boolean;
  downloadOptions: readonly DownloadOption[];
  downloadingId: string | null;
  downloadStage: string | null;
  onDownload: (opt: DownloadOption) => void;
  onCancelDownload: () => void;
  onOpenSources: () => void;
}

/**
 * Cartão de disponibilidade no servidor Lume (catálogo compartilhado + fontes habilitadas)
 * dentro da folha de recomendação.
 */
export function RecommendedDownloadSection({
  checkingServer,
  canImportFromSources,
  downloadOptions,
  downloadingId,
  downloadStage,
  onDownload,
  onCancelDownload,
  onOpenSources,
}: RecommendedDownloadSectionProps) {
  const t = useT();
  const { c, accent } = useTheme();

  return (
    <View
      style={{
        padding: 12,
        borderRadius: 16,
        backgroundColor: c.surface2,
        borderWidth: 1,
        borderColor: c.border,
        gap: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text variant="small" weight={700}>
          {t('explore.rec.serverDownloadTitle')}
        </Text>
        {checkingServer ? <ActivityIndicator size="small" color={accent} /> : null}
      </View>

      {checkingServer ? (
        <Text variant="caption" color="dim">
          {t('explore.rec.serverChecking')}
        </Text>
      ) : downloadOptions.length > 0 ? (
        <View style={{ gap: 8 }}>
          {downloadOptions.map((opt) => {
            const isBusy = downloadingId === opt.id;
            const locked = opt.kind === 'provider' && !opt.providerItem?.libraryId && !canImportFromSources;
            const sizeLabel = formatFileSize(opt.sizeBytes);
            const meta = [
              opt.format ? opt.format.toUpperCase() : null,
              sizeLabel,
              opt.language ? opt.language.toUpperCase() : null,
              opt.sourceName,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <PressableScale
                key={opt.id}
                pressedScale={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${t('explore.rec.downloadA11y', { title: opt.title })} (${meta})`}
                onPress={() => {
                  if (locked) {
                    toast.show(t('explore.rec.adminOnlyImport'));
                    return;
                  }
                  if (!downloadingId) onDownload(opt);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: isBusy ? accent : c.border,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="small" weight={700} numberOfLines={1}>
                    {opt.kind === 'catalog' ? t('explore.rec.readyInCatalog') : opt.title}
                  </Text>
                  <Text variant="caption" color={isBusy ? 'accent' : 'dim'} numberOfLines={1}>
                    {isBusy ? (downloadStage ?? t('explore.rec.stageDownloading')) : meta}
                  </Text>
                </View>
                {isBusy ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.cancel')}
                    onPress={onCancelDownload}
                    hitSlop={10}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}
                  >
                    <Text variant="caption" color="accent" weight={700}>
                      {t('common.cancel')}
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: locked ? c.surface3 : accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name="download" size={16} color={locked ? c.dim : c.onAccent} />
                  </View>
                )}
              </PressableScale>
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('explore.rec.moreEditions')}
            onPress={onOpenSources}
            hitSlop={8}
            style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}
          >
            <Text variant="caption" color="dim" weight={600}>
              {t('explore.rec.moreEditions')}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text variant="caption" color="dim">
            {t('explore.rec.noQuickMatch')}
          </Text>
          <Button
            label={t('explore.rec.searchSources')}
            icon="search"
            size="sm"
            style={{ alignSelf: 'flex-start' }}
            onPress={onOpenSources}
          />
        </View>
      )}
    </View>
  );
}
