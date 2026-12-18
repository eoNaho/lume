import type { ComponentType } from 'react';
import type { IconName } from '@/ui/Icon';
import type { Book, HighlightColor, Note, PdfHighlightRange } from '@/domain/types';
import type { ReaderTheme } from '@/theme/tokens';
import type { MessageKey } from './i18n/core';

/**
 * ============================================================
 *  CONTRATO DE MÓDULO
 * ============================================================
 * Cada funcionalidade do app é um LumeModule: um objeto que DECLARA o que oferece.
 * O núcleo lê os manifestos e monta navegação, banco, telas e extensões sozinho.
 * Adicionar uma função nova = criar uma pasta em src/modules e listá-la em src/modules/index.ts.
 */

/** Aba da barra inferior. */
export interface TabSpec {
  name: string;
  /** Rótulo de reserva. Telas usam `titleKey`; o teste de módulos confere que existe. */
  title: string;
  /** Chave do rótulo em `@/core/i18n`. */
  titleKey?: MessageKey;
  icon: IconName;
  /** Posição na barra (menor = mais à esquerda). */
  order: number;
  component: ComponentType;
}

/** Tela empilhada sobre as abas (detalhes, leitor, configurações...). */
export interface ScreenSpec {
  name: string;
  component: ComponentType;
  animation?: 'slide_from_right' | 'slide_from_bottom' | 'fade' | 'none';
}

/**
 * Pontos de extensão: lugares nomeados onde um módulo pode encaixar um componente
 * em uma tela que pertence a OUTRO módulo. Amplie `SlotPropsMap` para criar slots novos.
 */
export interface SlotPropsMap {
  'app.background': Record<string, never>;
  /** Acima da barra de abas flutuante (mini player...). `bottom` é a distância da borda de baixo até o topo da barra. */
  'tabs.above': { bottom: number };
  'home.header': Record<string, never>;
  'home.body': Record<string, never>;
  /** Ação principal da Estante, sempre à vista no cabeçalho (importar). */
  'library.primary': Record<string, never>;
  /** Demais ações, num menu "Mais" com texto. Os `IconButton` viram linhas ali dentro. */
  'library.actions': Record<string, never>;
  'book-options.sections': { book: Book };
  /** Cartões da tela do livro, sempre à vista (série, resenha, estado do arquivo). */
  'detail.actions': { book: Book };
  /** Botões da tela do livro, recolhidos sob "Mais ações". */
  'detail.menu': { book: Book };
  /** Por cima do leitor (folhas e avisos de um módulo). Recebe o livro aberto. */
  'reader.overlay': { book: Book; tools: ReaderTools | null; chromeVisible: boolean };
  'settings.sections': Record<string, never>;
}
export type SlotName = keyof SlotPropsMap;

/** Onde uma seção de `settings.sections` aparece: `appearance` direto nos Ajustes, as outras numa subtela. */
export type SettingsGroup = 'appearance' | 'reading' | 'account' | 'data' | 'advanced';
export const SETTINGS_GROUPS: readonly SettingsGroup[] = ['appearance', 'reading', 'account', 'data', 'advanced'];

export type SlotSpec<K extends SlotName = SlotName> = {
  [P in K]: {
  slot: P;
  /** Ordem dentro do slot (menor = primeiro). */
  order?: number;
  /** Só para `settings.sections`: em qual grupo dos Ajustes a seção entra. Obrigatório ali (um teste confere). */
  group?: SettingsGroup;
  /** Só para `home.body`: identifica o bloco para a pessoa poder ocultar e reordenar, com o nome em `titleKey`. */
  id?: string;
  titleKey?: MessageKey;
  component: ComponentType<SlotPropsMap[P]>;
  }
}[K];

/** Sumário que um motor pode oferecer ao leitor (EPUB). `target` é o que `goTo` entende. */
export interface ReaderTools {
  /** Texto a partir da posição atual, para leitura em voz alta. */
  readAloud?: () => Promise<string>;
  toc: { label: string; depth: number; target: number }[];
  /** Vai ao início do capítulo; com `mark`, destaca a primeira ocorrência desse texto. */
  goTo: (target: number, mark?: string, offset?: number) => void;
  /** Procura um texto no livro inteiro. */
  search?: (query: string) => Promise<{ target: number; snippet: string; /** Rótulo do lugar ("Página 12"); sem ele, a folha mostra "Capítulo N". */ where?: string }[]>;
  /** Vira a página (volume, toque nas bordas). `1` avança, `-1` volta. */
  turn?: (dir: 1 | -1) => void;
  /** Imagem de uma página (1 = primeira), para a grade de páginas dos quadrinhos. */
  pageImage?: (page: number) => Promise<string>;
}

export type ReaderFont = 'serif' | 'sans' | 'mono' | 'literata' | 'atkinson' | 'palatino' | 'news';

/** Contrato de um motor de leitura. Um por formato: texto de exemplo, EPUB, PDF, CBZ... */
export interface ReaderEngineProps {
  book: Book;
  fontFamily: ReaderFont;
  fontSize: number;
  lineSpacing?: number;
  /** Margem horizontal do texto (EPUB/TXT), em pixels. */
  pageMargin?: number;
  justify?: boolean;
  hyphenate?: boolean;
  theme: ReaderTheme;
  pageMode?: 'scroll' | 'page';
  /** Anima a virada de página (rolagem suave). Respeita "reduzir movimento" do sistema. */
  pageAnimation?: boolean;
  /** Onde tocar vira a página: padrão (bordas), largas ou invertidas (esquerda avança). */
  tapZones?: 'default' | 'wide' | 'swapped';
  columns?: 1 | 2;
  indent?: number;
  paragraphGap?: number;
  fontWeight?: number;
  /** Ampliação da página no PDF (1 = caber na largura). */
  pdfZoom?: number;
  pdfScroll?: boolean;
  pdfCrop?: boolean;
  /** Página (0-based) em que o motor deve abrir. */
  initialPage: number;
  /** O motor avisa a cada virada de página. */
  onPage: (page: number, total: number, options?: { rebase?: boolean; chapter?: string; chapterPagesRemaining?: number }) => void;
  /** Pressão longa num trecho: vira grifo. */
  onHighlight?: (quote: string, page: number, chapter?: string, pdfRange?: PdfHighlightRange) => void;
  /** Uma palavra selecionada (sem espaço). `context` é o parágrafo em volta, para guardar junto. */
  onWord?: (word: string, context?: string) => void;
  /** Trecho selecionado (palavra ou frase): traduzir, copiar, definir ou grifar. */
  onSelect?: (sel: { quote: string; context?: string; page: number; chapter?: string; pdfRange?: PdfHighlightRange }) => void;
  /** Toque no centro: esconder ou mostrar a moldura. */
  onChrome?: () => void;
  /** Nota de rodapé (texto já extraído), sem sair do parágrafo. */
  onFootnote?: (note: { label?: string; text: string }) => void;
  /** Enquanto consulta links internos, oferece o retorno à posição de leitura. */
  onReferenceReturn?: (back: (() => void) | null) => void;
  /** Trechos já grifados, para o motor destacar. */
  highlights: string[];
  /** Cor escolhida para cada trecho. Grifos antigos usam a cor padrão do leitor. */
  highlightColors?: Record<string, HighlightColor>;
  /** Grifos com posição na página, usados pelo PDF. */
  pdfHighlights?: Pick<Note, 'id' | 'page' | 'color' | 'pdfRange'>[];
  /** O motor entrega (ou retira, com null) o que o leitor pode mostrar além da moldura, como o sumário. */
  onTools?: (tools: ReaderTools | null) => void;
}

export interface FormatEngine {
  id: Book['format'];
  label: string;
  extensions: string[];
  Reader: ComponentType<ReaderEngineProps>;
}

/** O que um módulo recebe ao iniciar. */
export interface ModuleContext {
  isFirstRun: boolean;
}

export interface LumeModule {
  /** Identificador único e estável. */
  id: string;
  /** Módulos que precisam existir (e iniciar antes) para este funcionar. */
  dependsOn?: string[];
  /**
   * Coleções de documentos que este módulo LÊ ou GRAVA (dele ou compartilhadas, como "books").
   * O banco carrega no boot a união de todas; declare toda coleção que a tela usar.
   */
  collections?: string[];
  tabs?: TabSpec[];
  screens?: ScreenSpec[];
  slots?: SlotSpec[];
  formats?: FormatEngine[];
  /** Roda uma vez no boot, depois do banco pronto. Pode devolver uma função de limpeza. */
  setup?: (ctx: ModuleContext) => void | (() => void);
}

/** Ajuda de tipagem: `export default defineModule({...})`. */
export const defineModule = (m: LumeModule): LumeModule => m;
