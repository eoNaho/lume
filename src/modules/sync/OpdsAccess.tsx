import { useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { createOpdsLink, getOpdsToken, revokeOpdsToken } from '@/data/server/opds';
import { Button } from '@/ui/Button';
import { Text } from '@/ui/Text';

export function OpdsAccess({ serverUrl }: { serverUrl: string }) {
  const [token, setToken] = useState<Awaited<ReturnType<typeof getOpdsToken>> | undefined>();
  const [url, setUrl] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  const run = async (action: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  const generate = () => void run(async () => {
    const result = await createOpdsLink(serverUrl);
    setToken(result);
    setUrl(result.url);
  });

  const revoke = () => void run(async () => {
    await revokeOpdsToken();
    setToken(null);
    setUrl(undefined);
    setMessage('Link revogado.');
  });

  return (
    <View style={{ gap: 8, alignItems: 'flex-start' }}>
      {token === undefined ? (
        <Button label={loading ? 'Consultando…' : 'Acesso OPDS'} variant="ghost"
          onPress={() => void run(async () => setToken(await getOpdsToken()))} />
      ) : (
        <>
          <Text variant="body" weight={700}>Acesso OPDS</Text>
          <Text variant="small" color="dim">Cadastre o link do catálogo compartilhado em um leitor como o KOReader.</Text>
          {url ? <Text selectable variant="small" color="dim">{url}</Text> : null}
          {token ? <Text variant="caption" color="dim">
            Criado em {new Date(token.createdAt).toLocaleDateString('pt-BR')}
            {token.lastUsedAt ? ` · Usado em ${new Date(token.lastUsedAt).toLocaleDateString('pt-BR')}` : ''}
          </Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button label={token ? 'Gerar novo link' : 'Gerar link'} variant="ghost"
              onPress={() => token
                ? Alert.alert('Substituir link OPDS?', 'O link atual deixará de abrir o catálogo.', [
                  { text: 'Cancelar', style: 'cancel' }, { text: 'Substituir', onPress: generate },
                ])
                : generate()} />
            {url ? <Button label="Compartilhar link" variant="ghost"
              onPress={() => void run(async () => { await Share.share({ message: url }); })} /> : null}
            {token ? <Button label="Revogar link" variant="ghost" onPress={revoke} /> : null}
          </View>
        </>
      )}
      {loading && token !== undefined ? <Text variant="small" color="dim">Aguarde…</Text> : null}
      {message ? <Text variant="small" color="dim">{message}</Text> : null}
    </View>
  );
}
