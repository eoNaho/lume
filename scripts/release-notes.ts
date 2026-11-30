import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compareUrl, groupCommits, renderReleaseNotes, repoWebUrl, type ApkInfo } from './release-lib';

/**
 * Gera a descrição de um release a partir dos commits entre a tag anterior e a tag pedida.
 * É o que o GitHub Actions usa (.github/workflows/release.yml) e também serve para ver o texto antes de publicar.
 *
 *   npm run release:notes                        # da última tag
 *   npm run release:notes -- v0.2.0 --apk releases/lume-v0.2.0-3.apk --out notas.md
 */

const git = (...args: string[]): string | null => {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  return r.status === 0 ? r.stdout.trim() : null;
};

function apkInfo(path: string): ApkInfo {
  if (!existsSync(path)) throw new Error(`APK não encontrado: ${path}`);
  return { name: basename(path), size: statSync(path).size, sha256: createHash('sha256').update(readFileSync(path)).digest('hex') };
}

function main() {
  const argv = process.argv.slice(2);
  let tag: string | null = null;
  let apk: string | null = null;
  let out: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apk') apk = argv[++i] ?? null;
    else if (a === '--out') out = argv[++i] ?? null;
    else if (a.startsWith('--')) throw new Error(`Opção desconhecida: ${a}`);
    else tag = a;
  }
  tag ??= git('describe', '--tags', '--abbrev=0', '--match', 'v*', 'HEAD');
  if (!tag) throw new Error('Não há nenhuma tag v*. Passe a tag: npm run release:notes -- v0.1.0');
  if (!git('rev-parse', '--verify', '--quiet', `${tag}^{commit}`)) throw new Error(`A tag ${tag} não existe neste repositório.`);

  const prev = git('describe', '--tags', '--abbrev=0', '--match', 'v*', `${tag}^`);
  const log = git('log', prev ? `${prev}..${tag}` : tag, '--no-merges', '--format=%h%x09%s') ?? '';
  const commits = log.split('\n').filter(Boolean).map((l) => {
    const [hash, ...rest] = l.split('\t');
    return { hash, subject: rest.join('\t') };
  });

  const server = process.env.GITHUB_SERVER_URL;
  const slug = process.env.GITHUB_REPOSITORY;
  const repo = repoWebUrl(server && slug ? `${server}/${slug}` : git('remote', 'get-url', 'origin'));

  const notes = renderReleaseNotes({
    version: tag.replace(/^v/, ''),
    sections: groupCommits(commits),
    compare: compareUrl(repo, prev, tag),
    apk: apk ? apkInfo(apk) : null,
  });
  if (out) writeFileSync(out, notes);
  else process.stdout.write(notes);
}

try {
  main();
} catch (e) {
  console.error(`Erro: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
