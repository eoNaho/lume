import { useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { config } from '@/config';
import { api, type ServerInfo } from '@/data/server/api';
import { connect, login, loginTotp, logout, register, TotpRequiredError } from '@/data/server/auth';
import { updateServerUser, useServer, type ServerUser } from '@/data/server/session';
import { syncEngine, useSyncState } from '@/data/sync/engine';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { PressableScale } from '@/ui/Pressable';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useLocale, useT } from '@/core/i18n';
import { KosyncAccess } from './KosyncAccess';
import { OpdsAccess } from './OpdsAccess';

const AVATARS = ['#C8372D', '#E0A458', '#9DB3CF', '#D9CFC0', '#7C9A6E', '#A8231C'];

/** Seção "Conta e servidor" dos Ajustes, encaixada pelo slot `settings.sections`. */
export function SyncSection() {
  const t = useT();
  const locale = useLocale();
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
  const [totpTicket, setTotpTicket] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');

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
        <Text variant="label" color="faint">{t('sync.title')}</Text>
        <View style={{ backgroundColor: c.surface2, borderRadius: 20, padding: 16, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: user.avatarColor, alignItems: 'center', justifyContent: 'center' }}>
              <Text variant="body" weight={800} color="onAccent">{user.displayName.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="body" weight={700}>{user.displayName}{user.isAdmin ? `  · ${t('sync.adminRole')}` : ''}</Text>
              <Text variant="small" color="dim">@{user.username} · {savedUrl.replace(/^https?:\/\//, '')}</Text>
            </View>
          </View>

          <View>
            <Text variant="small" color="dim">
              {t(`sync.status.${status}`)}
              {lastSyncAt ? ` · ${t('sync.lastSync', { time: new Date(lastSyncAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) })}` : ''}
            </Text>
            {error ? <Text variant="small" color="accent" style={{ marginTop: 4 }}>{error}</Text> : null}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {AVATARS.map((col) => (
              <PressableScale
                key={col}
                accessibilityLabel={t('sync.avatarColor', { color: col })}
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
              <Text variant="body" weight={700}>{t('sync.share.title')}</Text>
              <Text variant="small" color="dim">{t('sync.share.hint')}</Text>
            </View>
            <Switch value={user.share} onValueChange={(v) => void patchMe({ share: v })} accessibilityLabel={t('sync.share.title')} />
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('sync.syncNow')} variant="accent" onPress={() => void syncEngine.sync()} />
            <Button label={t('sync.logout')} variant="ghost" onPress={() => void run(logout)} />
          </View>
          <TotpBox user={user} />
          <OpdsAccess key={`${savedUrl}:${user.id}`} serverUrl={savedUrl} />
          <KosyncAccess key={`kosync:${savedUrl}:${user.id}`} serverUrl={savedUrl} />
        </View>
        {message ? <Text variant="small" color="accent">{message}</Text> : null}
      </Reveal>
    );
  }

  // ---------- passo 1: endereço do servidor ----------
  if (!info) {
    return (
      <Reveal i={5} style={{ gap: 10, marginTop: 8 }}>
        <Text variant="label" color="faint">{t('sync.title')}</Text>
        <Text variant="small" color="dim" style={{ lineHeight: 19 }}>
          {t('sync.server.hint')}
        </Text>
        <TextInput
          value={url}
          onChangeText={setUrl}
          placeholder={t('sync.server.address')}
          placeholderTextColor={c.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel={t('sync.server.address')}
          style={field}
        />
        <Button
          label={t(busy ? 'sync.connecting' : 'sync.connect')}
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
      <Text variant="label" color="faint">{t('sync.title')}</Text>
      <Text variant="small" color="dim">
        {url.replace(/^https?:\/\//, '')}
        {info.needsFirstUser ? ` · ${t('sync.newServer')}` : ''}
      </Text>
      <TextInput
        value={username}
        onChangeText={setUsername}
        placeholder={t('sync.username')}
        placeholderTextColor={c.faint}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        accessibilityLabel={t('sync.username')}
        style={field}
      />
      {creating ? (
        <TextInput
          value={displayName}
          onChangeText={setDisplayName}
          placeholder={t('sync.displayName.placeholder')}
          placeholderTextColor={c.faint}
          accessibilityLabel={t('sync.displayName')}
          style={field}
        />
      ) : null}
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={t(creating ? 'sync.password.new' : 'sync.password')}
        placeholderTextColor={c.faint}
        secureTextEntry
        autoComplete={creating ? 'new-password' : 'password'}
        accessibilityLabel={t('sync.password')}
        style={field}
      />
      {totpTicket ? (
        <>
          <Text variant="small" color="dim">{t('sync.totp.hint')}</Text>
          <TextInput
            value={totpCode}
            onChangeText={setTotpCode}
            placeholder={t('sync.totp.code')}
            placeholderTextColor={c.faint}
            keyboardType="number-pad"
            accessibilityLabel={t('sync.totp.code')}
            style={field}
          />
        </>
      ) : null}
      {creating && needsInvite ? (
        <TextInput
          value={invite}
          onChangeText={(t) => setInvite(t.toUpperCase())}
          placeholder={t('sync.invite')}
          placeholderTextColor={c.faint}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel={t('sync.invite')}
          style={field}
        />
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label={t(busy ? 'sync.wait' : creating ? 'sync.register' : totpTicket ? 'sync.totp.confirm' : 'sync.login')}
          variant="accent"
          onPress={() =>
            void run(async () => {
              if (creating) await register(url, { username, password, displayName, invite });
              else if (totpTicket) {
                await loginTotp(url, totpTicket, totpCode);
                setTotpTicket(null);
                setTotpCode('');
              } else {
                try {
                  await login(url, username, password);
                } catch (e) {
                  if (e instanceof TotpRequiredError) {
                    setTotpTicket(e.ticket);
                    return;
                  }
                  throw e;
                }
              }
              setPassword('');
              setInfo(null);
            })
          }
        />
        {canRegister && !info.needsFirstUser ? (
          <Button label={t(creating ? 'sync.haveAccount' : 'sync.register')} variant="ghost" onPress={() => setCreating((v) => !v)} />
        ) : null}
        <Button
          label={t('sync.changeServer')}
          variant="ghost"
          onPress={() => {
            setInfo(null);
            setTotpTicket(null);
            setTotpCode('');
          }}
        />
      </View>
      {message ? <Text variant="small" color="accent">{message}</Text> : null}
    </Reveal>
  );
}

function TotpBox({ user }: { user: ServerUser }) {
  const t = useT();
  const { c } = useTheme();
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const field = {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    backgroundColor: c.surface3,
    color: c.text,
    fontSize: 15,
  } as const;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 8, alignSelf: 'stretch' }}>
      <Text variant="body" weight={700}>{t('sync.totp.title')}</Text>
      <Text variant="small" color="dim">{user.totpEnabled ? t('sync.totp.on') : t('sync.totp.off')}</Text>
      {user.totpEnabled ? (
        <>
          <Text variant="caption" color="dim">{t('sync.totp.disableHint')}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={t('sync.password')}
            placeholderTextColor={c.faint}
            secureTextEntry
            accessibilityLabel={t('sync.password')}
            style={field}
          />
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder={t('sync.totp.code')}
            placeholderTextColor={c.faint}
            keyboardType="number-pad"
            accessibilityLabel={t('sync.totp.code')}
            style={field}
          />
          <Button
            label={t(busy ? 'sync.wait' : 'sync.totp.disable')}
            variant="ghost"
            onPress={() =>
              void run(async () => {
                await api('/v1/me/totp/disable', { body: { password, code } });
                await updateServerUser({ ...user, totpEnabled: false });
                setPassword('');
                setCode('');
              })
            }
          />
        </>
      ) : secret ? (
        <>
          <Text selectable variant="small">{t('sync.totp.secret', { secret })}</Text>
          <Button
            label={t('sync.totp.copy')}
            variant="ghost"
            onPress={() =>
              void Clipboard.setStringAsync(secret).then(() => setMsg(t('sync.totp.copied'))).catch(() => {
                /* copiar cancelado */
              })
            }
          />
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder={t('sync.totp.code')}
            placeholderTextColor={c.faint}
            keyboardType="number-pad"
            accessibilityLabel={t('sync.totp.code')}
            style={field}
          />
          <Button
            label={t(busy ? 'sync.wait' : 'sync.totp.enable')}
            variant="accent"
            onPress={() =>
              void run(async () => {
                await api('/v1/me/totp/confirm', { body: { code } });
                await updateServerUser({ ...user, totpEnabled: true });
                setSecret(null);
                setCode('');
              })
            }
          />
        </>
      ) : (
        <Button
          label={t(busy ? 'sync.wait' : 'sync.totp.start')}
          variant="ghost"
          onPress={() =>
            void run(async () => {
              const r = await api<{ secret: string }>('/v1/me/totp/start', { body: {} });
              setSecret(r.secret);
            })
          }
        />
      )}
      {msg ? <Text variant="small" color="accent">{msg}</Text> : null}
    </View>
  );
}
