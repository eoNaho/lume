import assert from 'node:assert/strict';
import { test } from 'node:test';
import { manifestForApk } from '../scripts/release-lib';
import { canCheckAutomatically, fetchUpdate } from '../src/data/updates/github';
import type { UpdateManifest } from '../src/data/updates/manifest';

const manifest: UpdateManifest = {
  version: '0.2.0', versionCode: 2, apk: 'lume-v0.2.0-2.apk',
  architectures: ['arm64-v8a'], certificateSha256: 'a'.repeat(64), sha256: 'b'.repeat(64), minSdk: 24,
};
const installed = { versionCode: 1, architectures: ['arm64-v8a'], apiLevel: 36, certificateSha256: manifest.certificateSha256 };
const releaseUrl = 'https://github.com/eoNaho/lume/releases/download/v0.2.0';
const asset = (name: string, digest?: string) => ({ name, state: 'uploaded', browser_download_url: `${releaseUrl}/${name}`, digest });
const release = {
  tag_name: 'v0.2.0', draft: false, prerelease: false, body: '### Novidades\n\n- Um recurso novo',
  assets: [asset('update.json'), asset(manifest.apk, `sha256:${manifest.sha256}`)],
};

function source(m = manifest, r: Partial<typeof release> = release): typeof fetch {
  return async (url) => url === `${releaseUrl}/update.json` ? Response.json(m) : Response.json(r);
}

test('manifesto traz versão, assinatura e ABIs do APK efetivamente gerado', () => {
  const badging = "package: name='app.lume.reader' versionCode='2' versionName='0.2.0'\nsdkVersion:'24'\nnative-code: 'arm64-v8a'\n";
  const cert = `V2 Signer: certificate SHA-256 digest: ${manifest.certificateSha256}`;
  assert.deepEqual(manifestForApk(badging, cert, manifest.apk, manifest.sha256), manifest);
  assert.throws(() => manifestForApk(badging, cert, 'lume-v0.2.0-3.apk', manifest.sha256));
});

test('versão A encontra B e a versão B informa que já está atualizada', async () => {
  assert.deepEqual(await fetchUpdate(installed, source()), {
    kind: 'available',
    offer: { version: '0.2.0', versionCode: 2, apk: manifest.apk, sha256: manifest.sha256, notes: release.body, url: `${releaseUrl}/${manifest.apk}` },
  });
  assert.deepEqual(await fetchUpdate({ ...installed, versionCode: 2 }, source()), { kind: 'latest' });
});

test('só oferece APK com ABI, nível de API e certificado compatíveis', async () => {
  assert.deepEqual(await fetchUpdate({ ...installed, architectures: ['x86_64'] }, source()), { kind: 'incompatible' });
  assert.deepEqual(await fetchUpdate({ ...installed, apiLevel: 23 }, source()), { kind: 'incompatible' });
  await assert.rejects(fetchUpdate({ ...installed, certificateSha256: 'f'.repeat(64) }, source()), /assinatura/);
});

test('offline, ausência de release, manifesto incompleto e hash divergente são falhas de consulta', async () => {
  await assert.rejects(fetchUpdate(installed, async () => { throw new Error('offline'); }), /conexão/);
  await assert.rejects(fetchUpdate(installed, async () => new Response(null, { status: 404 })), /Nenhuma versão/);
  await assert.rejects(fetchUpdate(installed, source(manifest, { ...release, assets: [asset('update.json')] })), /incompleta/);
  await assert.rejects(fetchUpdate(installed, source({ ...manifest, sha256: 'c'.repeat(64) })), /corresponde/);
});

test('consulta automática espera 24 horas desde a última tentativa', () => {
  const day = 86_400_000;
  assert.equal(canCheckAutomatically(0, day), true);
  assert.equal(canCheckAutomatically(1, day), false);
  assert.equal(canCheckAutomatically(1, day + 1), true);
  assert.equal(canCheckAutomatically(day, 1), false);
});

test('um build de teste consulta o repositório configurado e rejeita assets de outro canal', async () => {
  const repo = 'lume/test-apks';
  let checked = '';
  await assert.rejects(fetchUpdate(installed, async (url) => {
    checked = String(url);
    return Response.json(release);
  }, repo), /incompleta/);
  assert.equal(checked, `https://api.github.com/repos/${repo}/releases/latest`);
});
