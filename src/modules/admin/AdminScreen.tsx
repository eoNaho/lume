import { useState } from 'react';
import { Alert, RefreshControl, Share, View } from 'react-native';
import { useNav } from '@/core/routes';
import { useServer } from '@/data/server/session';
import { useServerQuery } from '@/data/server/useQuery';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Reveal, Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { createInvite, deleteInvite, fmtBytes, listBackups, listInvites, listUsers, patchUser, runBackup, storage } from './api';

declare module '@/core/routes' {
  interface RouteMap {
    Admin: Record<string, never>;
  }
}

const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const hours = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h` : `${min} min`);

/** Administração do servidor pelo celular: convites, pessoas, espaço e backups. Só para quem é admin. */
export function AdminScreen() {
  const nav = useNav();
  const { c, accent } = useTheme();
  const me = useServer((s) => s.user);
  const users = useServerQuery(listUsers, []);
  const invites = useServerQuery(listInvites, []);
  const backups = useServerQuery(listBackups, []);
  const space = useServerQuery(storage, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const reloadAll = () => {
    void users.reload();
    void invites.reload();
    void backups.reload();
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
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="body" color="dim" style={{ marginTop: 24 }}>Só administradores do servidor veem esta tela.</Text>
      </Screen>
    );
  }

  return (
    <Screen glow="right" contentStyle={{ gap: 14 }} refreshControl={<RefreshControl refreshing={false} onRefresh={reloadAll} tintColor={accent} />}>
      <Reveal style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="arrowLeft" label="Voltar" onPress={() => nav.goBack()} />
        <Text variant="display" size={38}>Servidor</Text>
      </Reveal>
      {message ? <Text variant="small" color="accent">{message}</Text> : null}

      {/* espaço */}
      <Reveal i={1} style={card}>
        <Text variant="label" color="faint">Espaço usado</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View>
            <Text variant="title" size={22}>{space.data ? fmtBytes(space.data.files) : '—'}</Text>
            <Text variant="caption" color="dim">livros</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="title" size={22}>{space.data ? fmtBytes(space.data.backups) : '—'}</Text>
            <Text variant="caption" color="dim">backups</Text>
          </View>
        </View>
      </Reveal>

      {/* convites */}
      <Reveal i={2} style={card}>
        <Text variant="label" color="faint">Convites</Text>
        <Button
          label={busy === 'invite' ? 'Criando…' : 'Gerar convite (vale 7 dias)'}
          variant="accent"
          onPress={() =>
            void run('invite', async () => {
              const inv = await createInvite(7);
              await invites.reload();
              await Share.share({ message: `Convite para o Lume: ${inv.code}` });
            })
          }
        />
        {(invites.data?.invites ?? []).slice(0, 6).map((i) => {
          const used = !!i.usedBy;
          const expired = !used && i.expiresAt < Date.now();
          return (
            <View key={i.code} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text variant="body" weight={800} style={{ flex: 1, letterSpacing: 2, opacity: used || expired ? 0.45 : 1 }}>{i.code}</Text>
              <Text variant="caption" color="dim">{used ? 'usado' : expired ? 'expirou' : `até ${when(i.expiresAt)}`}</Text>
              {!used ? (
                <IconButton icon="close" label={`Apagar convite ${i.code}`} tone="ghost" size={36} onPress={() => void run('del', async () => { await deleteInvite(i.code); await invites.reload(); })} />
              ) : null}
            </View>
          );
        })}
      </Reveal>

      {/* pessoas */}
      <Reveal i={3} style={card}>
        <Text variant="label" color="faint">Pessoas</Text>
        {(users.data?.users ?? []).map((u) => (
          <View key={u.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700} style={{ opacity: u.disabled ? 0.45 : 1 }}>
                {u.displayName}{u.isAdmin ? ' · admin' : ''}{u.disabled ? ' · desativado' : ''}
              </Text>
              <Text variant="caption" color="dim">@{u.username} · {hours(u.totalMinutes)} lidas · {fmtBytes(u.storageBytes)}</Text>
            </View>
            {u.id !== me.id ? (
              <Button
                size="sm"
                variant="ghost"
                label={u.disabled ? 'Reativar' : 'Desativar'}
                onPress={() =>
                  u.disabled
                    ? void run('user', async () => { await patchUser(u.id, { disabled: false }); await users.reload(); })
                    : Alert.alert(`Desativar ${u.displayName}?`, 'A pessoa é desconectada de todos os aparelhos. Os dados ficam guardados.', [
                        { text: 'Cancelar', style: 'cancel' },
                        { text: 'Desativar', style: 'destructive', onPress: () => void run('user', async () => { await patchUser(u.id, { disabled: true }); await users.reload(); }) },
                      ])
                }
              />
            ) : null}
          </View>
        ))}
      </Reveal>

      {/* backups */}
      <Reveal i={4} style={card}>
        <Text variant="label" color="faint">Backups</Text>
        <Button
          label={busy === 'backup' ? 'Fazendo backup…' : 'Fazer backup agora'}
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
            <Text variant="small" color="dim">banco {fmtBytes(b.dbBytes)}</Text>
          </View>
        ))}
        {backups.data && backups.data.backups.length === 0 ? <Text variant="small" color="dim">Nenhum backup ainda. O automático roda de madrugada.</Text> : null}
      </Reveal>
    </Screen>
  );
}
