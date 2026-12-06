/** Repete somente bloqueios transitórios do SQLite durante a abertura do banco. */
export async function retrySqliteLock<T>(run: () => Promise<T>, wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt >= 3 || !/database (?:is )?(?:locked|busy)|SQLITE_(?:BUSY|LOCKED)/i.test(message)) throw error;
      await wait(200 * (attempt + 1));
    }
  }
}
