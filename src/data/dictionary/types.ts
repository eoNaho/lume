/** Um bloco de definições: "Substantivo" e suas linhas. Sem título quando a fonte não separa por classe. */
export interface DefSection {
  heading?: string;
  lines: string[];
}

export interface LookupResult {
  /** A palavra como foi achada (pode ser a forma base: "casas" → "casa"). */
  word: string;
  source: 'offline' | 'dicionario-aberto' | 'wiktionary';
  /** Nome do dicionário offline ou da edição do Wiktionary. */
  from: string;
  sections: DefSection[];
}
