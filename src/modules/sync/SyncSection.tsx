import { useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { config } from '@/config';
import { api, type ServerInfo } from '@/data/server/api';
import { connect, login, logout, register } from '@/data/server/auth';
import { updateServerUser, useServer, type ServerUser } from '@/data/server/session';
import { syncEngine, useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useT } from '@/core/i18n';
import { OpdsAccess } from './OpdsAccess';

const AVATARS = ['#C8372D', '#E0A458', '#9DB3CF', '#D9CFC0', '#7C9A6E', '#A8231C'];

/** Seção "Conta e servidor" dos Ajustes, encaixada pelo slot `settings.sections`. */
export function SyncSection() {
  const t = useT();
  const { c } = useTheme();
  const { url: savedUrl, user } = useServer();
  const { status, lastSyncAt, error } = useSyncState();

  const [url, setUrl] = useState(savedUrl || config.defaultServerUrl);
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const field = {
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 18,
    backgroundColor: c.surface2,
    color: c.text,
    fontWeight: '500',
    fontSize: 14,
  } as const;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const patchMe = (body: Partial<Pick<ServerUser, 'displayName' | 'avatarColor' | 'share'>>) =>
    run(async () => {
      const r = await api<{ user: ServerUser }>('/v1/me', { method: 'PATCH', body });
      await updateServerUser(r.user);
    });

  // ---------- conectado ----------
  if (user) {
    return (
      <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Conta e servidor</Text>
        <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: user.avatarColor, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="body" weight={800} color="onAccent">{user.displayName.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700}>{user.displayName}{user.isAdmin ? '  · admin' : ''}</Text>
              <Text variant="small" color="dim">@{user.username} · {savedUrl.replace(/^https?:\/\//, '')}</Text>
            </View>
          </View>

          <View>
            <Text variant="small" color="dim">
              {t(`sync.status.${status}`)}
              {lastSyncAt ? ` · última vez ${new Date(lastSyncAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
            </Text>
            {error ? <Text variant="small" color="accent" style={{ marginTop: 4 }}>{error}</Text> : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {AVATARS.map((col) => (
              <PressableScale
                key={col}
                accessibilityLabel={`Cor do perfil ${col}`}
                onPress={() => void patchMe({ avatarColor: col })}
                hitSlop={6}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: col,
                  borderWidth: user.avatarColor === col ? 2 : 0,
                  borderColor: c.text,
                }}
              />
            ))}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700}>Aparecer no placar</Text>
              <Text variant="small" color="dim">Outros perfis veem suas horas e livros terminados. Seus livros e notas nunca.</Text>
            </View>
            <Switch value={user.share} onValueChange={(v) => void patchMe({ share: v })} accessibilityLabel="Aparecer no placar" />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label="Sincronizar agora" variant="accent" onPress={() => void syncEngine.sync()} />
            <Button label="Sair" variant="ghost" onPress={() => void run(logout)} />
          </View>
          <OpdsAccess key={`${savedUrl}:${user.id}`} serverUrl={savedUrl} />
        </View>
        {message ? <Text variant="small" color="accent">{message}</Text> : null}
      </Reveal>
    );
  }

  // ---------- passo 1: endereço do servidor ----------
  if (!info) {
    return (
      <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">Conta e servidor</Text>
        <Text variant="small" color="dim" style={{ lineHeight: 19 }}>
          Seus livros, progresso e horas ficam no seu servidor. Use o endereço do Tailscale, por exemplo https://lume.seu-tailnet.ts.net
        </Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder="Endereço do servidor"
          placeholderTextColor={c.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Endereço do servidor"
          style={field}
        />
        <Button
          label={busy ? 'Conectando...' : 'Conectar'}
          variant="accent"
          onPress={() =>
            void run(async () => {
              const r = await connect(url);
              setUrl(r.url);
              setInfo(r.info);
              setCreating(r.info.needsFirstUser);
            })
          }
        />
        {message ? <Text variant="small" color="accent">{message}</Text> : null}
      </Reveal>
    );
  }

  // ---------- passo 2: entrar ou criar conta ----------
  const canRegister = info.registration !== 'closed';
  const needsInvite = info.registration === 'invite' && !info.needsFirstUser;

  return (
    <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">Conta e servidor</Text>
      <Text variant="small" color="dim">
        {url.replace(/^https?:\/\//, '')}
        {info.needsFirstUser ? ' · servidor novo: sua conta será a administradora.' : ''}
      </Text>
      <TextInput
        value={username}
        onChangeText={setUsername}
        placeholder="Usuário"
        placeholderTextColor={c.faint}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        accessibilityLabel="Usuário"
        style={field}
      />
      {creating ? (
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Seu nome no placar"
          placeholderTextColor={c.faint}
          accessibilityLabel="Nome de exibição"
          style={field}
        />
      ) : null}
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={creating ? 'Senha (8 ou mais caracteres)' : 'Senha'}
        placeholderTextColor={c.faint}
        secureTextEntry
        autoComplete={creating ? 'new-password' : 'password'}
        accessibilityLabel="Senha"
        style={field}
      />
      {creating && needsInvite ? (
        <TextInput
          value={invite}
          onChangeText={(t) => setInvite(t.toUpperCase())}
          placeholder="Código de convite"
          placeholderTextColor={c.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel="Código de convite"
          style={field}
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label={busy ? 'Aguarde...' : creating ? 'Criar conta' : 'Entrar'}
          variant="accent"
          onPress={() =>
            void run(async () => {
              if (creating) await register(url, { username, password, displayName, invite });
              else await login(url, username, password);
              setPassword('');
              setInfo(null);
            })
          }
        />
        {canRegister && !info.needsFirstUser ? (
          <Button label={creating ? 'Já tenho conta' : 'Criar conta'} variant="ghost" onPress={() => setCreating((v) => !v)} />
        ) : null}
        <Button label="Trocar servidor" variant="ghost" onPress={() => setInfo(null)} />
      </View>
      {message ? <Text variant="small" color="accent">{message}</Text> : null}
    </Reveal>
  );
}
