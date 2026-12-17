import { apkFilename, isAndroidAbi, parseUpdateManifest } from '../src/data/updates/manifest';

/**
 * Lógica pura do CLI de release (versão, changelog, argumentos). Sem acesso a disco, Git ou rede,
 * para poder ser testada em Node (test/release.test.ts). O que roda comandos fica em scripts/release.ts.
 */

// ---------- versão ----------

export type Bump = 'major' | 'minor' | 'patch';
export const BUMPS: readonly (Bump | 'beta')[] = ['patch', 'minor', 'major', 'beta'];

/** Versão de teste: `1.2.3-beta.4`. O updater do app ignora releases assim (só segue `vX.Y.Z` sem sufixo). */
export const isBeta = (v: string) => /^\d+\.\d+\.\d+-beta\.\d+$/.test(v.trim());

export function parseVersion(v: string): [number, number, number] {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.\d+)?$/.exec(v.trim());
  if (!m) throw new Error(`Versão inválida: "${v}". Use o formato 1.2.3 (ou 1.2.3-beta.1).`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

const betaNumber = (v: string) => Number(/-beta\.(\d+)$/.exec(v.trim())?.[1] ?? Infinity);

/** -1, 0 ou 1. A beta de uma versão vem antes da versão final (1.2.3-beta.2 < 1.2.3). */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  const [p, q] = [betaNumber(a), betaNumber(b)];
  return p === q ? 0 : p < q ? -1 : 1;
}

/** Próxima versão a partir de `patch`, `minor`, `major` ou de uma versão explícita (que precisa ser maior que a atual). */
export function nextVersion(current: string, spec: string): string {
  const [maj, min, pat] = parseVersion(current);
  if (spec === 'beta') {
    // dentro de uma beta, sobe o número; saindo de uma versão final, é a primeira beta da próxima correção
    return isBeta(current) ? current.replace(/\d+$/, (n) => String(Number(n) + 1)) : `${maj}.${min}.${pat + 1}-beta.1`;
  }
  if (spec === 'patch') return isBeta(current) ? `${maj}.${min}.${pat}` : `${maj}.${min}.${pat + 1}`;
  if (spec === 'minor') return `${maj}.${min + 1}.0`;
  if (spec === 'major') return `${maj + 1}.0.0`;
  parseVersion(spec);
  if (compareVersions(spec, current) <= 0) throw new Error(`A versão ${spec} não é maior que a atual (${current}).`);
  return spec;
}

/** O Android só aceita atualizar por cima se o versionCode subir sempre. */
export const nextVersionCode = (current: number) => (Number.isInteger(current) && current > 0 ? current + 1 : 1);

export const apkName = apkFilename;

/** Extrai o que foi empacotado pelo Gradle, incluindo as ABIs reais do APK. */
export function manifestForApk(badging: string, certificates: string, name: string, sha256: string) {
  const id = /^package: name='app\.lume\.reader' versionCode='(\d+)' versionName='([^']+)'/m.exec(badging);
  const sdks = /^sdkVersion:'(\d+)'/m.exec(badging);
  const native = /^native-code: (.+)$/m.exec(badging);
  const architectures = [...(native?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const signers = new Set([...certificates.matchAll(/certificate SHA-256 digest:\s*([a-f\d]{64})/gi)].map((m) => m[1].toLowerCase()));
  if (!id || !sdks || !architectures.length || !architectures.every(isAndroidAbi) || signers.size !== 1) {
    throw new Error('Não foi possível verificar o pacote, as arquiteturas ou o certificado do APK.');
  }
  return parseUpdateManifest({
    version: id[2], versionCode: Number(id[1]), apk: name, architectures,
    sha256, certificateSha256: [...signers][0], minSdk: Number(sdks[1]),
  });
}

// ---------- changelog ----------

export interface Commit {
  hash: string;
  subject: string;
}

export interface Section {
  title: string;
  items: string[];
}

const SECTION_OF: Record<string, string> = {
  feat: 'Novidades',
  fix: 'Correções',
  perf: 'Desempenho',
};
const SECTION_ORDER = ['Novidades', 'Correções', 'Desempenho', 'Outras mudanças'];

/** "feat(leitor)!: texto" → { type, scope, text }. Mensagem fora do padrão vira { type: '' }. */
export function parseSubject(subject: string): { type: string; scope: string; text: string } {
  const m = /^([a-z]+)(?:\(([^)]*)\))?!?:\s*(.+)$/i.exec(subject.trim());
  return m ? { type: m[1].toLowerCase(), scope: m[2] ?? '', text: m[3].trim() } : { type: '', scope: '', text: subject.trim() };
}

/** Commits de merge e de release não entram: o merge repete o PR e o release repete o próprio changelog. */
export const isNoise = (subject: string) => /^Merge (pull request|branch)/i.test(subject) || /^chore\(release\)/i.test(subject);

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function groupCommits(commits: readonly Commit[]): Section[] {
  const map = new Map<string, string[]>();
  for (const c of commits) {
    if (isNoise(c.subject)) continue;
    const { type, scope, text } = parseSubject(c.subject);
    const title = SECTION_OF[type] ?? 'Outras mudanças';
    const line = `${scope ? `**${scope}:** ` : ''}${capitalize(text)}`;
    if (!map.has(title)) map.set(title, []);
    map.get(title)!.push(line);
  }
  return SECTION_ORDER.filter((t) => map.has(t)).map((title) => ({ title, items: map.get(title)! }));
}

export function renderEntry(version: string, date: string, sections: readonly Section[]): string {
  const body = sections.length
    ? sections.map((s) => `### ${s.title}\n\n${s.items.map((i) => `- ${i}`).join('\n')}`).join('\n\n')
    : '_Sem mudanças registradas._';
  return `## ${version} · ${date}\n\n${body}\n`;
}

const HEADER = '# Changelog\n\nTodas as versões do Lume, da mais nova para a mais antiga. Gerado por `npm run release`.\n';

/** Põe a entrada nova logo abaixo do cabeçalho, acima das versões antigas. Não duplica uma versão que já está lá. */
export function prependChangelog(existing: string, entry: string, version: string): string {
  const text = existing.trim() ? existing.replace(/\r\n/g, '\n') : HEADER;
  if (new RegExp(`^## ${version.replace(/\./g, '\\.')} ·`, 'm').test(text)) return text;
  const firstEntry = text.search(/^## /m);
  if (firstEntry < 0) return `${text.trimEnd()}\n\n${entry}`;
  return `${text.slice(0, firstEntry)}${entry}\n${text.slice(firstEntry)}`;
}

// ---------- argumentos ----------

export type Command = 'release' | 'build' | 'status' | 'install' | 'help';

export interface Options {
  command: Command;
  /** patch, minor, major ou uma versão explícita. */
  bump: string;
  dryRun: boolean;
  skipChecks: boolean;
  dirty: boolean;
  clean: boolean;
  allAbis: boolean;
  install: boolean;
  noGit: boolean;
  push: boolean;
  github: boolean;
}

const COMMANDS: readonly Command[] = ['build', 'status', 'install', 'help'];
const FLAGS: Record<string, keyof Options> = {
  '--dry-run': 'dryRun',
  '--skip-checks': 'skipChecks',
  '--dirty': 'dirty',
  '--clean': 'clean',
  '--all-abis': 'allAbis',
  '--install': 'install',
  '--no-git': 'noGit',
  '--push': 'push',
  '--github': 'github',
};

export function parseArgs(argv: readonly string[]): Options {
  const o: Options = {
    command: 'release', bump: 'patch', dryRun: false, skipChecks: false, dirty: false,
    clean: false, allAbis: false, install: false, noGit: false, push: false, github: false,
  };
  let positional = false;
  for (const a of argv) {
    if (a === '-h' || a === '--help') o.command = 'help';
    else if (a.startsWith('--')) {
      const key = FLAGS[a];
      if (!key) throw new Error(`Opção desconhecida: ${a}. Veja: npm run release -- help`);
      (o[key] as boolean) = true;
    } else if (!positional) {
      positional = true;
      if ((COMMANDS as readonly string[]).includes(a)) o.command = a as Command;
      else if ((BUMPS as readonly string[]).includes(a) || /^\d+\.\d+\.\d+(-beta\.\d+)?$/.test(a)) o.bump = a;
      else throw new Error(`Não entendi "${a}". Use patch, minor, major, beta, uma versão (1.2.3 ou 1.2.3-beta.1) ou build, status, install, help.`);
    } else throw new Error(`Argumento a mais: "${a}".`);
  }
  if ((o.push || o.github) && o.noGit) throw new Error('--push e --github precisam do commit e da tag; tire o --no-git.');
  if (o.github && !o.push) o.push = true; // o release no GitHub aponta para uma tag que precisa existir lá
  return o;
}

// ---------- descrição do release no GitHub ----------

export interface ApkInfo {
  name: string;
  /** Tamanho em bytes. */
  size: number;
  sha256: string;
}

/** "git@github.com:dono/repo.git" ou "https://github.com/dono/repo(.git)" → "https://github.com/dono/repo". */
export function repoWebUrl(remote: string | null | undefined): string | null {
  if (!remote) return null;
  const m = /^(?:git@([^:]+):|https?:\/\/(?:[^@/]+@)?([^/]+)\/)(.+?)(?:\.git)?\/?$/.exec(remote.trim());
  return m ? `https://${m[1] ?? m[2]}/${m[3]}` : null;
}

export const compareUrl = (repo: string | null, prev: string | null, tag: string) => (repo && prev ? `${repo}/compare/${prev}...${tag}` : null);

/**
 * Texto do release (GitHub): as mudanças agrupadas, como instalar e o arquivo com o hash.
 * É o mesmo texto no release criado pelo CLI e no criado pelo GitHub Actions.
 */
export function renderReleaseNotes(o: { version: string; sections: readonly Section[]; compare?: string | null; apk?: ApkInfo | null }): string {
  const changes = o.sections.length
    ? o.sections.map((s) => `### ${s.title}\n\n${s.items.map((i) => `- ${i}`).join('\n')}`).join('\n\n')
    : '_Sem mudanças registradas._';
  const lines = [`## Lume ${o.version}`, '', changes, '', '---', ''];
  lines.push('**Como instalar:** baixe o APK abaixo no celular Android e abra o arquivo (o Android pede para liberar "instalar apps desconhecidos" para o navegador). ' +
    'Para instalar por cima, as duas versões precisam ter a mesma assinatura. Se você estiver migrando de um APK de teste, consulte o guia de migração do repositório antes de desinstalar.');
  if (o.apk) {
    lines.push('', `**Arquivo:** \`${o.apk.name}\` · ${(o.apk.size / 1024 / 1024).toFixed(1)} MB`, `**SHA-256:** \`${o.apk.sha256}\``);
  }
  if (o.compare) lines.push('', `**Todas as mudanças:** ${o.compare}`);
  return `${lines.join('\n')}\n`;
}

// ---------- CMake no Windows ----------

/**
 * O Ninja do CMake 3.22.1 (o padrão do AGP) não entende caminhos com mais de 260 caracteres no Windows, mesmo com
 * "caminhos longos" habilitados; o do 3.31+ entende. Escolhe o CMake 3.x mais novo a partir de 3.31 entre os instalados
 * (o 4.x fica de fora: recusa projetos com `cmake_minimum_required` antigo, comum em bibliotecas nativas).
 */
export function pickCmakeVersion(installed: readonly string[]): string | null {
  const ok = installed
    .map((v) => /^3\.(\d+)\.(\d+)$/.exec(v.trim()))
    .filter((m): m is RegExpExecArray => !!m && Number(m[1]) >= 31)
    .map((m) => ({ v: m[0], minor: Number(m[1]), patch: Number(m[2]) }))
    .sort((a, b) => b.minor - a.minor || b.patch - a.patch);
  return ok[0]?.v ?? null;
}

/** Script de inicialização do Gradle (`-I`) que troca a versão do CMake dos módulos Android. */
export const cmakeInitScript = (version: string) => `// Gerado por \`npm run release\` (Windows): usa um CMake mais novo, cujo Ninja entende caminhos longos.
allprojects {
  afterEvaluate { p ->
    def android = p.extensions.findByName('android')
    if (android != null) {
      android.externalNativeBuild { cmake { version = '${version}' } }
    }
  }
}
`;
