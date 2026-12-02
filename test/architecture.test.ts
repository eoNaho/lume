import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import ts from 'typescript';

const src = path.resolve('src');
const modules = path.join(src, 'modules');
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

test('módulos não importam outros módulos e WebView usa o wrapper', () => {
  const failures: string[] = [];
  for (const file of files(src)) {
    if (file.endsWith('.generated.ts')) continue;
    const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node: ts.Node) => {
      let specifier: string | undefined;
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specifier = node.moduleSpecifier.text;
      if (ts.isCallExpression(node) && node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0]) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(tree) === 'require')) specifier = node.arguments[0].text;
      if (specifier === 'react-native-webview' && file !== path.join(src, 'ui', 'WebView.tsx')) failures.push(`${file}: importe WebView de @/ui/WebView`);
      if (specifier && file.startsWith(modules + path.sep) && file !== path.join(modules, 'index.ts')) {
        const origin = path.relative(modules, file).split(path.sep)[0];
        const target = specifier.startsWith('@/modules/') ? path.resolve(modules, specifier.slice('@/modules/'.length)) : specifier.startsWith('.') ? path.resolve(path.dirname(file), specifier) : '';
        const relative = target && path.relative(modules, target);
        if (relative && !relative.startsWith('..') && relative.split(path.sep)[0] !== origin) failures.push(`${file}: importação de outro módulo: ${specifier}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepEqual(failures, []);
});

// Cores são dados de capas, escolhas de avatar ou tema, e arte exportada.
const colorData: Record<string, readonly string[]> = {
  'themes/ThemesSection.tsx': ['#C8372D'],
  'settings/SettingsScreen.tsx': ['#1E2633', '#C8372D'],
  'sync/SyncSection.tsx': ['#C8372D', '#E0A458', '#9DB3CF', '#D9CFC0', '#7C9A6E', '#A8231C'],
  'explore/RecommendationCard.tsx': ['#172431', '#EAE3D7'],
  'stats/YearWrapCard.tsx': ['#151417', '#F3EEE5', '#A8A196'],
};

test('cores literais em telas ficam restritas a dados visuais documentados', () => {
  const failures: string[] = [];
  for (const file of files(modules).filter((f) => f.endsWith('.tsx'))) {
    const relative = path.relative(modules, file).replace(/\\/g, '/');
    const tree = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && /^#[0-9a-f]{3,8}$/i.test(node.text) && !colorData[relative]?.includes(node.text)) failures.push(`${relative}: ${node.text}`);
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepEqual(failures, []);
});
