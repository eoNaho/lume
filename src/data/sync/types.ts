import type { RemoteDoc } from '../docStore';

export type { RemoteDoc };

export interface PullResult {
  docs: RemoteDoc[];
  /** Marcador opaco da última página lida; volta na próxima chamada de pull. */
  cursor: string | null;
  hasMore: boolean;
}

/**
 * Contrato de um backend de sincronização. O app usa o servidor próprio (server/); para
 * trocar por outro backend, basta implementar esta interface e chamar `syncEngine.setAdapter()`.
 */
export interface SyncAdapter {
  readonly id: string;
  /** Há credenciais válidas (usuário logado)? */
  isReady(): Promise<boolean>;
  push(docs: RemoteDoc[]): Promise<void>;
  pull(cursor: string | null): Promise<PullResult>;
}

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'offline' | 'error';
