/** Lógica pura do gerador de módulo (testável sem tocar em arquivos). */

export function validName(name: string): boolean {
  return /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name);
}

/** "meu-modulo" -> "meuModulo" */
export const camel = (n: string) => n.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
/** "meu-modulo" -> "MeuModulo" */
export const pascal = (n: string) => camel(n).replace(/^./, (c) => c.toUpperCase());

export function moduleIndex(name: string): string {
  const id = camel(name);
  const C = pascal(name);
  return `import { defineModule } from '@/core/module';
import { ${C}Section } from './${C}Section';

/**
 * ${C}: descreva aqui, em uma frase, o que este módulo faz.
 * Regras: não importe outro módulo; converse por slots, eventos e coleções (veja AGENTS.md).
 */
export default defineModule({
  id: '${id}',
  dependsOn: ['settings'],
  // collections: ['books'],            // toda coleção que o módulo lê ou grava
  slots: [{ slot: 'settings.sections', order: 90, component: ${C}Section }],
  // setup() { return () => {}; },      // roda no boot; devolva a limpeza
});
`;
}

export function moduleSection(name: string): string {
  const C = pascal(name);
  return `import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { Reveal } from '@/ui/Screen';
import { Text } from '@/ui/Text';

/** Seção de exemplo dos Ajustes. Troque pelo que o módulo precisa mostrar. */
export function ${C}Section() {
  const { c } = useTheme();
  return (
    <Reveal i={2} style={{ gap: 10, marginTop: 8 }}>
      <Text variant="label" color="faint">${C}</Text>
      <View style={{ borderRadius: 20, padding: 14, backgroundColor: c.surface2 }}>
        <Text variant="body">Módulo ${name} funcionando.</Text>
      </View>
    </Reveal>
  );
}
`;
}

/** Acrescenta o import (em ordem) e a entrada na lista de src/modules/index.ts. Idempotente. */
export function registerInIndex(src: string, name: string): string {
  const id = camel(name);
  if (new RegExp(`^import ${id} from '\\./${name}';`, 'm').test(src)) return src;
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  const lastImport = lines.map((l, i) => (l.startsWith('import ') ? i : -1)).filter((i) => i >= 0).pop();
  if (lastImport === undefined) throw new Error('Não achei os imports em src/modules/index.ts.');
  lines.splice(lastImport + 1, 0, `import ${id} from './${name}';`);
  const close = lines.lastIndexOf('];');
  if (close < 0) throw new Error('Não achei o fim da lista `modules` em src/modules/index.ts.');
  lines.splice(close, 0, `  ${id},`);
  return lines.join(eol);
}

/** Para o teste de integridade: nomes de pasta em src/modules referenciados no registro. */
export function importedFolders(indexSrc: string): string[] {
  return [...indexSrc.matchAll(/^import \w+ from '\.\/([\w-]+)';/gm)].map((m) => m[1]);
}
