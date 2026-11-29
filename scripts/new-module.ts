import fs from 'node:fs';
import path from 'node:path';
import { moduleIndex, moduleSection, pascal, registerInIndex, validName } from './scaffold';

const name = process.argv[2];
if (!name || !validName(name)) {
  console.error('Uso: npm run new:module <nome-em-kebab-case>   (ex.: npm run new:module metas-semanais)');
  process.exit(1);
}
const root = path.resolve(__dirname, '..', 'src', 'modules');
const dir = path.join(root, name);
if (fs.existsSync(dir)) {
  console.error(`Já existe src/modules/${name}.`);
  process.exit(1);
}
fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, 'index.ts'), moduleIndex(name));
fs.writeFileSync(path.join(dir, `${pascal(name)}Section.tsx`), moduleSection(name));
const idx = path.join(root, 'index.ts');
fs.writeFileSync(idx, registerInIndex(fs.readFileSync(idx, 'utf8'), name));
console.log(`Módulo criado em src/modules/${name} e ligado em src/modules/index.ts.\nRode o app: ele aparece no fim dos Ajustes.`);
