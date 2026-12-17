import { spawnSync, type SpawnSyncOptions } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  apkName, cmakeInitScript, compareUrl, groupCommits, isBeta, manifestForApk, nextVersion, nextVersionCode, parseArgs, pickCmakeVersion, prependChangelog, renderEntry,
  renderReleaseNotes, repoWebUrl,
  type ApkInfo, type Commit, type Options,
} from './release-lib';
import { isSha256 } from '../src/data/updates/manifest';
import { isReleaseRepository } from '../src/data/updates/github';

/**
 * CLI de release do Lume: sobe a versão, escreve o changelog, compila o APK (local, sem EAS), guarda em
 * `releases/`, faz o commit + tag e, se pedido, publica no GitHub e instala no celular.
 * Uso: `npm run release -- help`. A lógica pura está em scripts/release-lib.ts (com testes).
 */

const ROOT = resolve(__dirname, '..');
const WIN = process.platform === 'win32';
const APP_JSON = join(ROOT, 'app.json');
const PKG_JSON = join(ROOT, 'package.json');
const LOCK_JSON = join(ROOT, 'package-lock.json');
const CHANGELOG = join(ROOT, 'CHANGELOG.md');
const RELEASES = join(ROOT, 'releases');
const ANDROID = join(ROOT, 'android');

const c = {
  b: (s: string) => `\x1b[1m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  ok: (s: string) => `\x1b[32m${s}\x1b[0m`,
  warn: (s: string) => `\x1b[33m${s}\x1b[0m`,
  err: (s: string) => `\x1b[31m${s}\x1b[0m`,
};

class Fail extends Error {}

// ---------- execução ----------

/**
 * `spawnSync` com shell (preciso para npm, npx e gradlew.bat no Windows) não aceita lista de argumentos sem
 * aviso de segurança; então monto a linha de comando já com aspas nos argumentos que têm espaço.
 */
function spawn(cmd: string, args: string[], opts: SpawnSyncOptions) {
  if (!opts.shell) return spawnSync(cmd, args, opts);
  const quote = (a: string) => (/\s/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
  return spawnSync([cmd, ...args].map(quote).join(' '), { ...opts, shell: true });
}

/** Roda um comando mostrando a saída. `npm`, `npx` e `gradlew.bat` precisam de shell no Windows. */
function run(cmd: string, args: string[], opts: SpawnSyncOptions & { shell?: boolean } = {}) {
  const r = spawn(cmd, args, { cwd: ROOT, stdio: 'inherit', shell: false, ...opts });
  if (r.error) throw new Fail(`Não consegui rodar "${cmd}": ${r.error.message}`);
  if (r.status !== 0) throw new Fail(`"${cmd} ${args.join(' ')}" terminou com erro (código ${r.status}).`);
}

/** Roda e devolve a saída (ou null se falhar). */
function capture(cmd: string, args: string[], opts: SpawnSyncOptions = {}): string | null {
  const r = spawn(cmd, args, { cwd: ROOT, encoding: 'utf8', shell: false, ...opts });
  if (r.error || r.status !== 0) return null;
  return `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
}

const has = (cmd: string, arg = '--version') => capture(cmd, [arg], { shell: WIN }) !== null;
const git = (...args: string[]) => capture('git', args);

let stepNo = 0;
const step = (msg: string) => console.log(`\n${c.b(`[${++stepNo}]`)} ${c.b(msg)}`);
const info = (msg: string) => console.log(`    ${msg}`);

// ---------- arquivos de versão ----------

interface AppJson {
  expo: { version: string; android?: { versionCode?: number; [k: string]: unknown }; [k: string]: unknown };
}
const readApp = (): AppJson => JSON.parse(readFileSync(APP_JSON, 'utf8')) as AppJson;
const writeJson = (path: string, data: unknown) => writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);

/** Conteúdo original dos arquivos que o release altera, para desfazer se o build falhar. */
function snapshot(): Map<string, string | null> {
  return new Map([APP_JSON, PKG_JSON, LOCK_JSON, CHANGELOG].map((p) => [p, existsSync(p) ? readFileSync(p, 'utf8') : null]));
}
function restore(snap: Map<string, string | null>) {
  for (const [p, content] of snap) {
    if (content !== null) writeFileSync(p, content);
    else if (existsSync(p)) unlinkSync(p); // não existia antes do release
  }
}

// ---------- ambiente ----------

function findSdk(): string | null {
  const candidates = [
    process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    join(homedir(), 'Library', 'Android', 'sdk'),
    join(homedir(), 'Android', 'Sdk'),
  ].filter(Boolean) as string[];
  return candidates.find((p) => existsSync(join(p, 'platforms'))) ?? null;
}

/** O Gradle precisa saber onde está o SDK; sem `local.properties` ele falha com uma mensagem confusa. */
function ensureLocalProperties(sdk: string, androidDir: string) {
  const file = join(androidDir, 'local.properties');
  const line = `sdk.dir=${sdk.replace(/\\/g, '\\\\').replace(/:/g, '\\:')}`;
  if (existsSync(file) && readFileSync(file, 'utf8').includes('sdk.dir=')) return;
  writeFileSync(file, `${line}\n`);
}

interface Env { sdk: string; java: boolean; gh: boolean; adb: boolean }
function inspectEnv(): Env {
  return { sdk: findSdk() ?? '', java: has('java', '-version'), gh: has('gh'), adb: has('adb', 'version') };
}

// ---------- Git ----------

const lastTag = () => git('describe', '--tags', '--abbrev=0', '--match', 'v*');
function commitsSince(tag: string | null): Commit[] {
  const out = git('log', tag ? `${tag}..HEAD` : 'HEAD', '--no-merges', '--format=%h%x09%s') ?? '';
  return out.split('\n').filter(Boolean).map((l) => {
    const [hash, ...rest] = l.split('\t');
    return { hash, subject: rest.join('\t') };
  });
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ---------- comandos ----------

const HELP = `
${c.b('Lume — CLI de release')}

  npm run release -- [versão] [opções]   versão = patch (padrão), minor, major ou 1.2.3
  npm run release -- build               só compila o APK (sem mexer em versão, changelog nem Git)
  npm run release -- status              mostra versão, commits pendentes e o ambiente
  npm run release -- install             instala o APK mais novo de releases/ no celular (adb)

${c.b('Opções')}
  --dry-run       mostra o que faria, sem escrever nada
  --skip-checks   pula typecheck e testes
  --dirty         permite sair com arquivos não commitados
  --clean         refaz o projeto nativo do zero (prebuild --clean); use se o build quebrar
  --all-abis      APK para todas as arquiteturas (padrão: só arm64-v8a, menor e mais rápido)
  --install       instala no celular ao terminar (adb)
  --no-git        não faz commit nem tag
  --push          sobe o commit e a tag para o GitHub
  --github        cria o release no GitHub com o APK anexado (inclui --push)

${c.b('O que ele faz')}  checagens → versão (app.json + package.json) → changelog → prebuild + gradle → releases/ → commit + tag
${c.dim('O APK público exige a chave de produção configurada. Builds locais sem essa chave são de teste.')}
`;

function status() {
  const app = readApp();
  const env = inspectEnv();
  const tag = lastTag();
  const commits = commitsSince(tag).filter((x) => !/^chore\(release\)|^Merge /.test(x.subject));
  console.log(`${c.b('Versão')}        ${app.expo.version} (versionCode ${app.expo.android?.versionCode ?? 1})`);
  console.log(`${c.b('Última tag')}    ${tag ?? c.dim('nenhuma ainda')}`);
  console.log(`${c.b('Pendente')}      ${commits.length} commit(s) desde ${tag ?? 'o início'}`);
  console.log(`${c.b('Branch')}        ${git('branch', '--show-current') ?? '?'}${git('status', '--porcelain') ? c.warn('  (há mudanças não commitadas)') : ''}`);
  console.log(`\n${c.b('Ambiente')}`);
  console.log(`  Java         ${env.java ? c.ok('ok') : c.err('não achei (instale o JDK 17)')}`);
  console.log(`  Android SDK  ${env.sdk ? c.ok(env.sdk) : c.err('não achei (defina ANDROID_HOME)')}`);
  console.log(`  adb          ${env.adb ? c.ok('ok') : c.warn('não achei (só precisa para --install)')}`);
  console.log(`  gh           ${env.gh ? c.ok('ok') : c.warn('não achei (só precisa para --github)')}`);
  console.log(`  android/     ${existsSync(ANDROID) ? c.ok('existe') : c.dim('será gerado no primeiro build')}`);
  const apks = listApks();
  console.log(`\n${c.b('APKs em releases/')}  ${apks.length ? apks.slice(0, 3).map((a) => a.name).join(', ') : c.dim('nenhum')}`);
  if (commits.length) {
    console.log(`\n${c.b('Entraria no changelog')}\n${renderEntry('próxima', today(), groupCommits(commits))}`);
  }
}

function listApks() {
  if (!existsSync(RELEASES)) return [];
  return readdirSync(RELEASES)
    .filter((f) => f.endsWith('.apk'))
    .map((name) => ({ name, path: join(RELEASES, name), mtime: statSync(join(RELEASES, name)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
}

function installApk(path: string) {
  if (!has('adb', 'version')) throw new Fail('Não achei o adb. Instale o platform-tools do Android.');
  const devices = (capture('adb', ['devices']) ?? '').split('\n').slice(1).filter((l) => /\tdevice$/.test(l));
  if (devices.length === 0) throw new Fail('Nenhum celular conectado (ou a depuração USB está desligada). Rode `adb devices`.');
  if (devices.length > 1) throw new Fail(`Há ${devices.length} aparelhos conectados; deixe só um ligado para instalar.`);
  run('adb', ['install', '-r', path]);
}

/**
 * No Windows o build nativo falha com "ninja: error: mkdir(...): No such file or directory" quando um caminho passa de
 * 260 caracteres (o codegen espelha o caminho do projeto dentro da pasta de build). Habilitar "caminhos longos" no
 * Windows não basta: o Ninja do CMake 3.22.1, que o AGP usa por padrão, não os entende; o do 3.31+ entende.
 * Devolve os argumentos do Gradle que fazem o build usar o CMake mais novo instalado (vazio fora do Windows).
 */
function cmakeArgs(sdk: string, androidDir: string): string[] {
  if (!WIN) return [];
  const dir = join(sdk, 'cmake');
  const version = pickCmakeVersion(existsSync(dir) ? readdirSync(dir) : []);
  if (!version) {
    info(c.warn('Não achei o CMake 3.31+ no SDK; se o build falhar com "ninja: error: mkdir", instale-o: sdkmanager "cmake;3.31.6".'));
    return [];
  }
  const init = join(androidDir, 'lume-init.gradle');
  writeFileSync(init, cmakeInitScript(version));
  info(`CMake ${version} (Ninja com suporte a caminhos longos)`);
  return ['-I', init];
}

function signingConfig(required: boolean) {
  const { LUME_APK_KEYSTORE: store, LUME_APK_KEY_ALIAS: alias, LUME_APK_STORE_PASSWORD: storePassword, LUME_APK_KEY_PASSWORD: keyPassword } = process.env;
  const certificate = process.env.LUME_APK_CERT_SHA256?.toLowerCase();
  if (!required && ![store, alias, storePassword, keyPassword, certificate].some(Boolean)) return null;
  if (!store || !alias || !storePassword || !keyPassword || !isSha256(certificate) || !existsSync(resolve(store))) {
    throw new Fail('Configure LUME_APK_KEYSTORE, LUME_APK_KEY_ALIAS, LUME_APK_STORE_PASSWORD, LUME_APK_KEY_PASSWORD e LUME_APK_CERT_SHA256 para assinar o APK.');
  }
  return { store: resolve(store), alias, certificate };
}

function apkTools(sdk: string) {
  const root = join(sdk, 'build-tools');
  const aapt = WIN ? 'aapt.exe' : 'aapt';
  const dirs = existsSync(root) ? readdirSync(root).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })) : [];
  const dir = dirs.map((name) => join(root, name)).find((p) => existsSync(join(p, aapt)) && existsSync(join(p, 'lib', 'apksigner.jar')));
  if (!dir) throw new Fail('Instale o Android SDK Build-Tools (aapt e apksigner).');
  return { aapt: join(dir, aapt), apksigner: join(dir, 'lib', 'apksigner.jar') };
}

const updateFile = (apk: string) => join(dirname(apk), basename(apk, '.apk'), 'update.json');

function bundleArgs() {
  const init = join(ANDROID, 'lume-bundle.gradle');
  writeFileSync(init, `allprojects {
    tasks.matching { it.name == 'createBundleReleaseJsAndAssets' }.configureEach {
      inputs.property('lumeUpdateCertificate', System.getenv('EXPO_PUBLIC_LUME_APK_CERT_SHA256') ?: '')
      inputs.property('lumeUpdateRepository', System.getenv('EXPO_PUBLIC_LUME_APK_TEST_REPOSITORY') ?: '')
    }
  }\n`);
  return ['-I', init];
}

/** Compila o APK e devolve o caminho do arquivo final em releases/. */
function buildApk(o: Options, version: string, code: number): string {
  const env = inspectEnv();
  if (!env.java) throw new Fail('Java não encontrado. Instale o JDK 17 e confira o JAVA_HOME.');
  if (!env.sdk) throw new Fail('Android SDK não encontrado. Defina ANDROID_HOME (ou instale o Android Studio).');
  const signing = signingConfig(o.push || process.env.LUME_APK_REQUIRE_SIGNING === '1');
  const tools = apkTools(env.sdk);
  const testRepo = process.env.LUME_APK_TEST_REPOSITORY;
  if (testRepo && (!signing || o.push || process.env.LUME_APK_REQUIRE_SIGNING === '1' || !isReleaseRepository(testRepo))) {
    throw new Fail('LUME_APK_TEST_REPOSITORY exige um build assinado para teste local e um repositório no formato dono/nome.');
  }
  const buildEnv: NodeJS.ProcessEnv = {
    ...process.env,
    EXPO_PUBLIC_LUME_APK_CERT_SHA256: signing?.certificate ?? '',
    EXPO_PUBLIC_LUME_APK_TEST_REPOSITORY: testRepo ?? '',
  };
  delete buildEnv.LUME_APK_STORE_PASSWORD;
  delete buildEnv.LUME_APK_KEY_PASSWORD;

  const t0 = Date.now();

  step('Gerando o projeto nativo (expo prebuild)');
  run('npx', ['expo', 'prebuild', '--platform', 'android', '--no-install', ...(o.clean ? ['--clean'] : [])], {
    shell: WIN, env: { ...buildEnv, CI: '1' },
  });
  ensureLocalProperties(env.sdk, ANDROID);

  if (!WIN) chmodSync(join(ANDROID, 'gradlew'), 0o755); // o arquivo gerado pode vir sem permissão de execução (CI no Linux)

  step(`Compilando o APK (${o.allAbis ? 'todas as arquiteturas' : 'arm64-v8a'}) — a primeira vez demora`);
  run(WIN ? '.\\gradlew.bat' : './gradlew', [
    ...cmakeArgs(env.sdk, ANDROID),
    ...bundleArgs(),
    'assembleRelease',
    `-PreactNativeArchitectures=${o.allAbis ? 'armeabi-v7a,arm64-v8a,x86,x86_64' : 'arm64-v8a'}`,
  ], {
    cwd: ANDROID, shell: WIN, env: { ...buildEnv, ANDROID_HOME: env.sdk, NODE_ENV: 'production' },
  });
  const apk = join(ANDROID, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  if (!existsSync(apk)) throw new Fail(`O Gradle terminou mas não achei o APK em ${apk}.`);
  mkdirSync(RELEASES, { recursive: true });
  const out = join(RELEASES, apkName(version, code));
  const manifestPath = updateFile(out);
  const staged = `${out}.tmp`;
  let sha: string;
  try {
    if (signing) {
      run('java', ['-jar', tools.apksigner, 'sign', '--ks', signing.store, '--ks-key-alias', signing.alias,
        '--ks-pass', 'env:LUME_APK_STORE_PASSWORD', '--key-pass', 'env:LUME_APK_KEY_PASSWORD',
        '--v4-signing-enabled', 'false', '--out', staged, apk]);
    } else {
      info(c.warn('Chave de debug do template. Este APK é apenas para teste local.'));
      copyFileSync(apk, staged);
    }
    const certificates = capture('java', ['-jar', tools.apksigner, 'verify', '--print-certs', staged]);
    const badging = capture(tools.aapt, ['dump', 'badging', staged]);
    sha = createHash('sha256').update(readFileSync(staged)).digest('hex');
    const m = manifestForApk(badging ?? '', certificates ?? '', basename(out), sha);
    if (signing && (m.certificateSha256 !== signing.certificate || /CN=Android Debug/i.test(certificates ?? ''))) {
      throw new Fail('O certificado do APK não corresponde à identidade de produção configurada.');
    }
    copyFileSync(staged, out);
    writeFileSync(`${out}.sha256`, `${sha}  ${m.apk}\n`);
    mkdirSync(dirname(manifestPath), { recursive: true });
    writeJson(manifestPath, m);
  } finally {
    if (existsSync(staged)) unlinkSync(staged);
  }
  info(`${c.ok('APK pronto')} em ${Math.round((Date.now() - t0) / 1000)} s: ${out}`);
  info(`${(statSync(out).size / 1024 / 1024).toFixed(1)} MB · sha256 ${sha.slice(0, 16)}…`);
  return out;
}

function apkInfoOf(path: string): ApkInfo {
  return { name: basename(path), size: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
}

function preflight(o: Options) {
  step('Conferindo o ambiente');
  const env = inspectEnv();
  if (!env.java) throw new Fail('Java não encontrado. Instale o JDK 17 e confira o JAVA_HOME.');
  if (!env.sdk) throw new Fail('Android SDK não encontrado. Defina ANDROID_HOME.');
  if (!o.dryRun && o.push) signingConfig(true);
  if (o.github && !env.gh) throw new Fail('--github precisa do GitHub CLI (`gh`) instalado e logado.');
  if (o.install && !env.adb) throw new Fail('--install precisa do adb.');
  info(`Java ok · SDK ${env.sdk}`);
  if (!o.noGit && !o.dirty && git('status', '--porcelain')) {
    throw new Fail('Há mudanças não commitadas. Commite antes, ou use --dirty (só os arquivos do release entram no commit).');
  }
  const branch = git('branch', '--show-current');
  if (branch && branch !== 'main') info(c.warn(`Atenção: você está na branch "${branch}", não na main.`));
}

function release(o: Options) {
  const app = readApp();
  const current = app.expo.version;
  const version = nextVersion(current, o.bump);
  // sem versionCode no app.json o Expo usa 1; o próximo tem que ser maior que o do APK que já está instalado
  const currentCode = app.expo.android?.versionCode ?? 1;
  const code = nextVersionCode(currentCode);
  const tag = `v${version}`;
  if (git('tag', '--list', tag)) throw new Fail(`A tag ${tag} já existe.`);

  const prev = lastTag();
  const sections = groupCommits(commitsSince(prev));
  const entry = renderEntry(version, today(), sections);

  console.log(`${c.b(`Lume ${current} → ${version}`)}  (versionCode ${currentCode} → ${code})${o.dryRun ? c.warn('  [simulação]') : ''}`);
  console.log(c.dim(`Changelog desde ${prev ?? 'o início'}:`));
  console.log(entry.split('\n').map((l) => `    ${l}`).join('\n'));

  preflight(o);

  if (o.skipChecks) info(c.warn('Checagens puladas (--skip-checks).'));
  else if (o.dryRun) info(c.dim('Simulação: typecheck e testes não rodam.'));
  else {
    step('Typecheck e testes');
    run('npm', ['run', 'typecheck', '--silent'], { shell: WIN });
    run('npm', ['test', '--silent'], { shell: WIN });
  }

  if (o.dryRun) {
    console.log(`\n${c.b('Simulação: nada foi escrito.')} Faria: atualizar app.json e package.json, escrever o CHANGELOG, compilar o APK, ` +
      `guardar em releases/${apkName(version, code)}${o.noGit ? '' : `, commitar e criar a tag ${tag}`}${o.push ? ', subir para o GitHub' : ''}${o.github ? ' e criar o release' : ''}${o.install ? ', instalar no celular' : ''}.`);
    return;
  }

  const snap = snapshot();
  let apk: string;
  try {
    step(`Atualizando a versão para ${version}`);
    app.expo.version = version;
    app.expo.android = { ...app.expo.android, versionCode: code };
    writeJson(APP_JSON, app);
    run('npm', ['version', version, '--no-git-tag-version', '--allow-same-version', '--silent'], { shell: WIN });
    writeFileSync(CHANGELOG, prependChangelog(snap.get(CHANGELOG) ?? '', entry, version));
    info('app.json, package.json e CHANGELOG.md atualizados');
    apk = buildApk(o, version, code);
  } catch (e) {
    restore(snap);
    console.error(c.warn('\nO build falhou: voltei app.json, package.json e CHANGELOG.md ao que eram. Nenhum commit foi feito.'));
    throw e;
  }

  if (!o.noGit) {
    step('Commit e tag');
    run('git', ['add', 'app.json', 'package.json', 'package-lock.json', 'CHANGELOG.md']);
    run('git', ['commit', '-m', `chore(release): ${tag}`]);
    run('git', ['tag', '-a', tag, '-m', `Lume ${version}`]);
    info(`commit e tag ${c.ok(tag)} criados (ainda não enviados)`);
    info(c.dim('Dica: ao enviar a tag, o GitHub Actions compila o APK e cria o release sozinho.'));
  }
  if (o.push) {
    step('Enviando para o GitHub');
    run('git', ['push', 'origin', 'HEAD']);
    run('git', ['push', 'origin', tag]);
  }
  if (o.github) {
    step('Criando o release no GitHub');
    // a mesma descrição que o GitHub Actions gera (scripts/release-notes.ts)
    const notes = join(tmpdir(), `lume-notes-${version}.md`);
    const repo = repoWebUrl(git('remote', 'get-url', 'origin'));
    writeFileSync(notes, renderReleaseNotes({ version, sections, compare: compareUrl(repo, prev, tag), apk: apkInfoOf(apk) }));
    run('gh', ['release', 'create', tag, apk, `${apk}.sha256`, updateFile(apk), '--title', `Lume ${version}`, '--notes-file', notes, '--verify-tag', ...(isBeta(version) ? ['--prerelease'] : ['--latest'])]);
  }
  if (o.install) {
    step('Instalando no celular');
    installApk(apk);
  }

  console.log(`\n${c.ok(c.b(`Pronto: Lume ${version}`))}  ${apk}`);
  if (!o.push && !o.noGit) console.log(c.dim(`Para publicar: git push origin HEAD && git push origin ${tag}  (ou rode com --push / --github)`));
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.command === 'help') return void console.log(HELP);
  if (o.command === 'status') return status();
  if (o.command === 'install') {
    const latest = listApks()[0];
    if (!latest) throw new Fail('Não há APK em releases/. Rode `npm run release -- build` primeiro.');
    console.log(`Instalando ${latest.name}`);
    return installApk(latest.path);
  }
  if (o.command === 'build') {
    const app = readApp();
    const code = app.expo.android?.versionCode ?? 1;
    if (o.dryRun) return void console.log('Simulação: compilaria o APK atual sem mexer em versão, changelog nem Git.');
    const apk = buildApk(o, app.expo.version, code);
    if (o.install) installApk(apk);
    return;
  }
  release(o);
}

try {
  main();
} catch (e) {
  console.error(`\n${c.err('Erro:')} ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
