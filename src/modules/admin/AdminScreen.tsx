import { useState } from 'react';
import { Alert, RefreshControl, Share, TextInput, View } from 'react-native';
import { formatDate, useLocale, useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import { useServerQuery } from '@/data/server/useQuery';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { createInvite, deleteDiagnostic, deleteInvite, fmtBytes, listBackups, listDiagnostics, listInvites, listUsers, patchUser, resetUserPassword, runBackup, storage } from './api';

declare module '@/core/routes' {
  interface RouteMap {
    Admin: Record<string, never>;
  }
}

/** Administração do servidor pelo celular: convites, pessoas, espaço e backups. Só para quem é admin. */
export function AdminScreen() {
  const nav = useNav();
  const t = useT();
  const locale = useLocale();
  const { c, accent } = useTheme();
  const me = useServer((s) => s.user);
  const users = useServerQuery(listUsers, []);
  const invites = useServerQuery(listInvites, []);
  const backups = useServerQuery(listBackups, []);
  const space = useServerQuery(storage, []);
  const diagnostics = useServerQuery(listDiagnostics, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPass, setResetPass] = useState('');

  const when = (ts: number) =>
    formatDate(ts, locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const hours = (min: number) =>
    min >= 60 ? t('admin.time.hours', { n: Math.floor(min / 60) }) : t('admin.time.minutes', { n: min });

  const reloadAll = () => {
    void users.reload();
    void invites.reload();
    void backups.reload();
    void diagnostics.reload();
    void space.reload();
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const card = { backgroundColor: c.surface2, borderRadius: 20, padding: 14, gap: 10 } as const;

  if (!me?.isAdmin) {
    return (
      <Screen glow="right">
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="body" color="dim" style={{ marginTop: 24 }}>{t('admin.notAllowed')}</Text>
      </Screen>
    );
  }

  return (
    <Screen glow="right" contentStyle={{ gap: 14 }} refreshControl={<RefreshControl refreshing={false} onRefresh={reloadAll} tintColor={accent} />}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="display" size={38}>{t('admin.title')}</Text>
      </Reveal>
      {message ? <Text variant="small" color="accent">{message}</Text> : null}

      {/* espaço */}
      <Reveal i={1} style={card}>
        <Text variant="label" color="faint">{t('admin.storage')}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <Text variant="title" size={22}>{space.data ? fmtBytes(space.data.files + (space.data.library ?? 0)) : '—'}</Text>
            <Text variant="caption" color="dim">{t('admin.storage.files')}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="title" size={22}>{space.data ? fmtBytes(space.data.backups) : '—'}</Text>
            <Text variant="caption" color="dim">{t('admin.storage.backups')}</Text>
          </View>
        </View>
        {space.data?.byType
          ? (() => {
              const byType = space.data.byType;
              const kinds = (['books', 'audiobooks', 'comics', 'other'] as const).filter((k) => byType[k].count > 0);
              const total = Math.max(1, ...kinds.map((k) => byType[k].bytes));
              return kinds.map((k) => (
                <View key={k} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text variant="small">
                      {t(`admin.storage.kind.${k}`)}
                      <Text variant="small" color="faint">{`  ·  ${t('admin.storage.count', { n: byType[k].count })}`}</Text>
                    </Text>
                    <Text variant="small" color="dim">{fmtBytes(byType[k].bytes)}</Text>
                  </View>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: c.bg, overflow: 'hidden' }}>
                    <View style={{ width: `${Math.max(2, (byType[k].bytes / total) * 100)}%`, height: 4, borderRadius: 2, backgroundColor: accent }} />
                  </View>
                </View>
              ));
            })()
          : null}
      </Reveal>

      {/* convites */}
      <Reveal i={2} style={card}>
        <Text variant="label" color="faint">{t('admin.invites')}</Text>
        <Button
          label={busy === 'invite' ? t('admin.invite.creating') : t('admin.invite.create')}
          variant="accent"
          onPress={() =>
            void run('invite', async () => {
              const inv = await createInvite(7);
              await invites.reload();
              await Share.share({ message: t('admin.invite.share', { code: inv.code }) });
            })
          }
        />
        {(invites.data?.invites ?? []).slice(0, 6).map((i) => {
          const used = !!i.usedBy;
          const expired = !used && i.expiresAt < Date.now();
          return (
            <View key={i.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text variant="body" weight={800} style={{ flex: 1, letterSpacing: 2, opacity: used || expired ? 0.45 : 1 }}>{i.code}</Text>
              <Text variant="caption" color="dim">
                {used ? t('admin.invite.used') : expired ? t('admin.invite.expired') : t('admin.invite.until', { date: when(i.expiresAt) })}
              </Text>
              {!used ? (
                <IconButton
                  icon="close"
                  label={t('admin.invite.delete', { code: i.code })}
                  tone="ghost"
                  size={44}
                  onPress={() => void run('del', async () => { await deleteInvite(i.code); await invites.reload(); })}
                />
              ) : null}
            </View>
          );
        })}
      </Reveal>

      {/* pessoas */}
      <Reveal i={3} style={card}>
        <Text variant="label" color="faint">{t('admin.people')}</Text>
        {(users.data?.users ?? []).map((u) => (
          <View key={u.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text variant="body" weight={700} style={{ opacity: u.disabled ? 0.45 : 1 }}>
                  {u.displayName}
                  {u.isAdmin ? ` · ${t('admin.role.admin')}` : ''}
                  {u.totpEnabled ? ` · ${t('admin.user.totp')}` : ''}
                  {u.disabled ? ` · ${t('admin.user.disabledTag')}` : ''}
                </Text>
                <Text variant="caption" color="dim">
                  {t('admin.people.line', { username: u.username, time: hours(u.totalMinutes), size: fmtBytes(u.storageBytes) })}
                </Text>
              </View>
              {u.id !== me.id ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    label={t('admin.user.reset')}
                    onPress={() => {
                      setResetId((cur) => (cur === u.id ? null : u.id));
                      setResetPass('');
                    }}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    label={u.disabled ? t('admin.user.enable') : t('admin.user.disable')}
                    onPress={() =>
                      u.disabled
                        ? void run('user', async () => { await patchUser(u.id, { disabled: false }); await users.reload(); })
                        : Alert.alert(t('admin.user.disableTitle', { name: u.displayName }), t('admin.user.disableBody'), [
                            { text: t('common.cancel'), style: 'cancel' },
                            { text: t('admin.user.disable'), style: 'destructive', onPress: () => void run('user', async () => { await patchUser(u.id, { disabled: true }); await users.reload(); }) },
                          ])
                    }
                  />
                </View>
              ) : null}
            </View>
            {resetId === u.id ? (
              <View style={{ gap: 8 }}>
                <Text variant="small" color="dim">{t('admin.user.resetBody')}</Text>
                <TextInput
                  value={resetPass}
                  onChangeText={setResetPass}
                  placeholder={t('admin.user.resetPlaceholder')}
                  placeholderTextColor={c.faint}
                  secureTextEntry
                  accessibilityLabel={t('admin.user.resetPlaceholder')}
                  style={{ height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: c.bg, color: c.text, fontSize: 15 }}
                />
                <Button
                  size="sm"
                  variant="accent"
                  label={busy === `reset-${u.id}` ? t('sync.wait') : t('admin.user.resetConfirm')}
                  onPress={() =>
                    void run(`reset-${u.id}`, async () => {
                      await resetUserPassword(u.id, resetPass);
                      setResetId(null);
                      setResetPass('');
                      setMessage(t('admin.user.resetDone'));
                      await users.reload();
                    })
                  }
                />
              </View>
            ) : null}
          </View>
        ))}
      </Reveal>

      {/* backups */}
      <Reveal i={4} style={card}>
        <Text variant="label" color="faint">{t('admin.backups')}</Text>
        <Button
          label={busy === 'backup' ? t('admin.backup.running') : t('admin.backup.run')}
          onPress={() =>
            void run('backup', async () => {
              await runBackup();
              await Promise.all([backups.reload(), space.reload()]);
            })
          }
        />
        {(backups.data?.backups ?? []).slice(0, 5).map((b) => (
          <View key={b.name} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text variant="small">{when(b.createdAt)}</Text>
            <Text variant="small" color="dim">{t('admin.backup.size', { size: fmtBytes(b.dbBytes) })}</Text>
          </View>
        ))}
        {backups.data && backups.data.backups.length === 0 ? <Text variant="small" color="dim">{t('admin.backup.empty')}</Text> : null}
      </Reveal>

      {/* diagnósticos enviados pelas pessoas */}
      <Reveal i={5} style={card}>
        <Text variant="label" color="faint">{t('admin.diagnostics')}</Text>
        {(diagnostics.data?.reports ?? []).slice(0, 10).map((r) => (
          <View key={r.id} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text variant="small" weight={700}>{t('admin.diagnostics.from', { user: r.username || '?', version: r.version })}</Text>
                <Text variant="caption" color="dim">{when(r.createdAt)} · {r.platform}</Text>
              </View>
              <IconButton icon="close" label={t('admin.diagnostics.delete')} tone="ghost" size={44}
                onPress={() => void run(`diag-${r.id}`, async () => { await deleteDiagnostic(r.id); await diagnostics.reload(); })} />
            </View>
            {r.logs.slice(0, 3).map((l, i) => <Text key={i} variant="caption" color="dim" numberOfLines={2}>{l.area}: {l.message}</Text>)}
            <Button label={t('admin.diagnostics.share')} variant="ghost" size="sm" style={{ alignSelf: 'flex-start' }}
              onPress={() => void Share.share({ message: JSON.stringify(r, null, 2) }).catch(() => {})} />
          </View>
        ))}
        {diagnostics.data && diagnostics.data.reports.length === 0 ? <Text variant="small" color="dim">{t('admin.diagnostics.empty')}</Text> : null}
      </Reveal>
    </Screen>
  );
}
