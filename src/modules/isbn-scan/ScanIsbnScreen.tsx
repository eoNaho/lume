import { useEffect, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { CameraView, useCameraPermissions, type BarcodeSettings } from 'expo-camera';
import { Linking, TextInput, View } from 'react-native';
import { useT } from '@/core/i18n';
import { useNav } from '@/core/routes';
import { findIsbnDuplicate } from '@/data/books/duplicates';
import { normalizeIsbn } from '@/data/books/isbn';
import { isbnEditionUrl, parseIsbnEdition, type IsbnEdition } from '@/data/books/openLibrary';
import { docStore } from '@/data/docStore';
import { addIsbnBook, COLL } from '@/domain/actions';
import type { Book } from '@/domain/types';
import { useTheme } from '@/theme/useTheme';
import { Button, IconButton } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { booksSnapshot } from '@/domain/books';

declare module '@/core/routes' {
  interface RouteMap {
    ScanIsbn: undefined;
  }
}

const barcodeScannerSettings: BarcodeSettings = { barcodeTypes: ['ean13'] };

type Lookup =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error'; message: string }
  | { kind: 'found'; edition: IsbnEdition }
  | { kind: 'duplicate'; book: Book };

export function IsbnScanButton() {
  const t = useT();
  const nav = useNav();
  return <IconButton icon="barcode" label={t('isbn.add')} onPress={() => nav.navigate('ScanIsbn')} />;
}

export function ScanIsbnScreen() {
  const t = useT();
  const nav = useNav();
  const focused = useIsFocused();
  const { c, accent } = useTheme();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [camera, setCamera] = useState(false);
  const [torch, setTorch] = useState(false);
  const [input, setInput] = useState('');
  const [lookup, setLookup] = useState<Lookup>({ kind: 'idle' });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const request = useRef<AbortController | null>(null);
  const saveLock = useRef(false);
  const lastInvalid = useRef('');
  const acceptingBarcodes = useRef(false);

  useEffect(() => () => request.current?.abort(), []);

  const search = async (value: string, fromCamera = false) => {
    if (request.current || saveLock.current || (fromCamera && !acceptingBarcodes.current)) return;
    const isbn = normalizeIsbn(value);
    if (!isbn) {
      if (fromCamera && lastInvalid.current === value) return;
      if (fromCamera) lastInvalid.current = value;
      setLookup({ kind: 'error', message: t('isbn.invalidCode') });
      return;
    }
    acceptingBarcodes.current = false;
    setInput(isbn);
    setCamera(false);
    setTorch(false);
    setSaveError('');
    const existing = findIsbnDuplicate(booksSnapshot(), { isbn });
    if (existing) {
      setLookup({ kind: 'duplicate', book: existing });
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 10_000);
    setLookup({ kind: 'loading' });
    try {
      const response = await fetch(isbnEditionUrl(isbn), { signal: controller.signal });
      if (!response.ok) throw new Error(t('isbn.unavailable'));
      const edition = parseIsbnEdition(await response.json(), isbn);
      if (request.current !== controller) return;
      if (!edition) {
        setLookup({ kind: 'missing' });
        return;
      }
      const duplicate = findIsbnDuplicate(booksSnapshot(), edition);
      setLookup(duplicate ? { kind: 'duplicate', book: duplicate } : { kind: 'found', edition });
    } catch (error) {
      if (request.current === controller) {
        setLookup({ kind: 'error', message: controller.signal.aborted || error instanceof TypeError
          ? t('isbn.lookupFailed')
          : t('isbn.unavailable') });
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) request.current = null;
    }
  };

  const openCamera = async () => {
    setLookup({ kind: 'idle' });
    lastInvalid.current = '';
    try {
      const current = await getPermission();
      const granted = current.granted || (current.canAskAgain && (await requestPermission()).granted);
      if (granted) {
        acceptingBarcodes.current = true;
        setCamera(true);
      }
      else setLookup({ kind: 'error', message: t('isbn.cameraPermission') });
    } catch {
      setLookup({ kind: 'error', message: t('isbn.cameraOpenFailed') });
    }
  };

  const save = async (edition: IsbnEdition) => {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const { book, created } = await addIsbnBook(edition);
      if (created) nav.replace('BookDetail', { bookId: book.id });
      else setLookup({ kind: 'duplicate', book });
    } catch {
      setSaveError(t('isbn.saveFailed'));
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const busy = lookup.kind === 'loading' || saving;
  const scanVisible = focused && camera && permission?.granted;

  return (
    <Screen glow="right">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="back" label={t('common.back')} onPress={() => nav.goBack()} />
        <Text variant="title">{t('isbn.title')}</Text>
      </View>
      <View style={{ marginTop: 18, gap: 12 }}>
        {scanVisible ? (
          <>
            <View style={{ height: 220, borderRadius: 18, overflow: 'hidden', justifyContent: 'center', backgroundColor: c.surface2 }}>
              <CameraView
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={barcodeScannerSettings}
                onBarcodeScanned={({ data }) => void search(data, true)}
                onMountError={() => {
                  acceptingBarcodes.current = false;
                  setCamera(false);
                  setLookup({ kind: 'error', message: t('isbn.cameraStartFailed') });
                }}
                style={{ position: 'absolute', inset: 0 }}
              />
              <View pointerEvents="none" style={{ marginHorizontal: 28, height: 94, borderWidth: 2, borderRadius: 12, borderColor: accent }} />
            </View>
            <Text variant="small" color="dim">{t('isbn.frameHint')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button label={t(torch ? 'isbn.torchOff' : 'isbn.torchOn')} onPress={() => setTorch((value) => !value)} />
              <Button label={t('isbn.closeCamera')} variant="ghost" onPress={() => { acceptingBarcodes.current = false; setCamera(false); setTorch(false); }} />
            </View>
          </>
        ) : (
          <Button label={t('isbn.scan')} icon="barcode" onPress={busy ? undefined : () => void openCamera()} />
        )}
        {permission?.canAskAgain === false && !permission.granted ? (
          <Button label={t('isbn.openSettings')} variant="ghost" onPress={() => void Linking.openSettings().catch(() => {})} />
        ) : null}
        <TextInput
          accessibilityLabel={t('isbn.isbnLabel')}
          placeholder={t('isbn.isbnPlaceholder')}
          placeholderTextColor={c.faint}
          autoCorrect={false}
          autoCapitalize="characters"
          maxLength={30}
          editable={!busy}
          value={input}
          returnKeyType="search"
          onChangeText={(value) => {
            setInput(value);
            setLookup({ kind: 'idle' });
            setSaveError('');
          }}
          onSubmitEditing={() => void search(input)}
          style={{ minHeight: 48, paddingHorizontal: 14, color: c.text, backgroundColor: c.surface2, borderRadius: 14 }}
        />
        <Button label={t(lookup.kind === 'loading' ? 'isbn.looking' : 'isbn.search')} variant="accent"
          onPress={busy || !input.trim() ? undefined : () => void search(input)} />
        <Text variant="small" color="dim">{t('isbn.privacyHint')}</Text>
        {lookup.kind === 'missing' || lookup.kind === 'error' ? (
          <Text variant="body" accessibilityLiveRegion="polite">
            {lookup.kind === 'missing' ? t('isbn.notFound') : lookup.message}
          </Text>
        ) : null}
        {lookup.kind === 'duplicate' ? (
          <View style={{ gap: 8, backgroundColor: c.surface2, borderRadius: 16, padding: 14 }}>
            <Text variant="title">{lookup.book.title}</Text>
            <Text variant="small">{t('isbn.duplicate')}</Text>
            <Button label={t('isbn.openBook')} onPress={() => nav.replace('BookDetail', { bookId: lookup.book.id })} />
          </View>
        ) : null}
        {lookup.kind === 'found' ? (
          <View style={{ gap: 8, backgroundColor: c.surface2, borderRadius: 16, padding: 14 }}>
            <Text variant="title">{lookup.edition.title}</Text>
            {lookup.edition.author ? <Text>{lookup.edition.author}</Text> : null}
            {lookup.edition.pages > 0 ? <Text variant="small" color="dim">{t('common.units.page', { n: lookup.edition.pages })}</Text> : null}
            <Text variant="small" color="dim">{t('isbn.addHint')}</Text>
            <Button label={t(saving ? 'common.saving' : 'isbn.addToLibrary')}
              onPress={saving ? undefined : () => void save(lookup.edition)} />
            {saveError ? <Text variant="small" accessibilityLiveRegion="polite">{saveError}</Text> : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}
