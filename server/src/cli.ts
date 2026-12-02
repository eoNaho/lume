/**
 * Administração pela linha de comando, direto no banco (útil se você perder o acesso de admin).
 *   docker compose exec lume node dist/cli.js invite
 *   docker compose exec lume node dist/cli.js reset-password <usuario> <nova-senha>
 *   docker compose exec lume node dist/cli.js backup
 *   docker compose exec lume node dist/cli.js users
 */
import path from 'node:path';
import { runBackup } from './backup.js';
import { loadConfig } from './config.js';
import { openDb } from './db.js';
import { hashPassword, newInviteCode } from './security.js';

const config = loadConfig();
const db = openDb(path.join(config.dataDir, 'lume.db'));
const [cmd, ...args] = process.argv.slice(2);

switch (cmd) {
  case 'users': {
    const rows = db.prepare('SELECT username, display_name, is_admin, disabled FROM users ORDER BY created_at').all() as {
      username: string;
      display_name: string;
      is_admin: number;
      disabled: number;
    }[];
    for (const r of rows) console.log(`${r.username}\t${r.display_name}${r.is_admin ? '\t[admin]' : ''}${r.disabled ? '\t[desativado]' : ''}`);
    break;
  }
  case 'invite': {
    const admin = db.prepare('SELECT id FROM users WHERE is_admin = 1 ORDER BY created_at LIMIT 1').get() as { id: string } | undefined;
    if (!admin) {
      console.error('Ainda não há usuários. O primeiro cadastro pelo app já vira administrador.');
      process.exit(1);
    }
    const code = newInviteCode();
    const now = Date.now();
    db.prepare('INSERT INTO invites (code, created_by, created_at, expires_at) VALUES (?, ?, ?, ?)').run(code, admin.id, now, now + 7 * 86_400_000);
    console.log(`Convite: ${code}  (vale 7 dias)`);
    break;
  }
  case 'reset-password': {
    const [username, password] = args;
    if (!username || !password || password.length < 8) {
      console.error('Uso: reset-password <usuario> <nova-senha com 8+ caracteres>');
      process.exit(1);
    }
    const row = db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string } | undefined;
    if (!row) {
      console.error('Usuário não encontrado.');
      process.exit(1);
    }
    db.prepare('UPDATE users SET pass_hash = ? WHERE id = ?').run(await hashPassword(password), row.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
    console.log('Senha trocada; todos os aparelhos dessa conta foram desconectados.');
    break;
  }
  case 'backup': {
    const info = await runBackup(db, config);
    console.log(`Backup ${info.name}: banco ${info.dbBytes} bytes, ${info.files} arquivos.`);
    break;
  }
  default:
    console.log('Comandos: users | invite | reset-password <usuario> <senha> | backup');
}
db.close();
