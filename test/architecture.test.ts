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

const PRIMITIVE_SELECTOR_CALLS = new Set(['Boolean', 'Number', 'String']);

function unwrapExpression(node: ts.Expression): ts.Expression {
  let current = node;
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isSatisfiesExpression(current)) {
    current = current.expression;
  }
  return current;
}

function selectorReturnExpressions(fn: ts.ArrowFunction | ts.FunctionExpression): ts.Expression[] {
  if (!ts.isBlock(fn.body)) return [fn.body];
  const out: ts.Expression[] = [];
  const collect = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && node !== fn) return;
    if (ts.isReturnStatement(node) && node.expression) out.push(node.expression);
    ts.forEachChild(node, collect);
  };
  collect(fn.body);
  return out;
}

test('seletores Zustand não alocam objetos ou arrays novos a cada snapshot', () => {
  const storeHooks = new Set<string>();
  const trees = files(src)
    .filter((f) => !f.endsWith('.generated.ts'))
    .map((file) => ({
      file,
      tree: ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
    }));

  for (const { tree } of trees) {
    let importsZustand = false;
    for (const stmt of tree.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier) && stmt.moduleSpecifier.text === 'zustand') {
        importsZustand = true;
      }
    }
    if (!importsZustand) continue;
    const findStores = (node: ts.Node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text.startsWith('use') &&
        node.initializer &&
        ts.isCallExpression(node.initializer) &&
        node.initializer.expression.getText(tree) === 'create'
      ) {
        storeHooks.add(node.name.text);
      }
      ts.forEachChild(node, findStores);
    };
    findStores(tree);
  }
  assert.ok(storeHooks.size > 0, 'nenhum store Zustand encontrado');

  const failures: string[] = [];
  for (const { file, tree } of trees) {
    const relative = path.relative(src, file).replace(/\\/g, '/');
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        storeHooks.has(node.expression.text) &&
        node.arguments.length >= 1
      ) {
        const arg = node.arguments[0];
        if (ts.isArrowFunction(arg) || ts.isFunctionExpression(arg)) {
          for (const raw of selectorReturnExpressions(arg)) {
            const expr = unwrapExpression(raw);
            if (ts.isObjectLiteralExpression(expr) || ts.isArrayLiteralExpression(expr) || ts.isNewExpression(expr)) {
              failures.push(`${relative}: ${node.expression.text}(${arg.getText(tree)}) aloca nova referência no seletor`);
            } else if (ts.isCallExpression(expr) && !PRIMITIVE_SELECTOR_CALLS.has(expr.expression.getText(tree))) {
              failures.push(`${relative}: ${node.expression.text}(${arg.getText(tree)}) chama função no seletor (use useMemo fora do seletor)`);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }
  assert.deepEqual(failures, []);
});

test('toda seção dos Ajustes diz em que grupo entra', () => {
  const faltando: string[] = [];
  for (const file of files(modules).filter((f) => f.endsWith(`${path.sep}index.ts`))) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (line.includes("slot: 'settings.sections'") && !/group: '(appearance|reading|account|data|advanced)'/.test(line)) faltando.push(path.relative(src, file));
    }
  }
  assert.deepEqual(faltando, [], `seção sem group: ${faltando.join(', ')}`);
});
