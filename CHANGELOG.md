# Changelog

Todas as versões do Lume, da mais nova para a mais antiga. Gerado por `npm run release`.

## 0.2.12 · 2026-12-17

### Novidades

- **leitor:** Seleção de texto nativa do Android no EPUB e no TXT, com Grifar e Mais na barra

### Correções

- **leitura-em-voz:** Botão de play só aparece com a barra do leitor

## 0.2.11 · 2026-12-17

### Novidades

- **organizador:** Reúne edição, coleções, duplicados, pendências e armazenamento

### Correções

- **interface:** Pílula do Segmented não balança mais ao abrir nem ao trocar
- **interface:** Mantém os botões dos painéis acima do teclado no Android
- **arquivos:** Confere integridade dos downloads e contabiliza todas as faixas
- **leitura-em-voz:** Normaliza acentos inválidos em UTF-8
- **download:** Valida a transferência e preserva edições feitas durante a baixa
- **biblioteca:** Apaga e restaura livros e progresso em uma única operação

### Desempenho

- **biblioteca:** Indexa ISBN, arquivo e autoria na revisão de duplicados

### Outras mudanças

- **organizador:** Cobre seleção, cancelamento e navegação das cinco seções

## 0.2.10 · 2026-12-17

### Novidades

- **leitura-em-voz:** Mantém a voz ativa com a tela apagada
- **release:** Versões beta (0.2.10-beta.1) publicadas como pré-lançamento
- **arquivos:** Avisa dos repetidos antes de importar e deixa cancelar
- **diagnóstico:** Mostra e limpa o cache temporário
- **busca:** Indexação em segundo plano espera bateria fraca e economia de energia
- **audiobookshelf:** Sincroniza a posição do audiolivro nos dois sentidos
- **arquivos:** Mostra o andamento ao importar vários livros de uma vez
- **estatísticas:** Compara com a semana anterior e exporta as sessões em CSV
- **busca:** Filtro por formato e status e livros ordenados por melhor correspondência
- **coleções:** Reordena as coleções com subir e descer
- **voz:** O trecho lido em voz alta fica marcado e acompanhado na tela do EPUB e do TXT
- **leitor:** Zonas de toque configuráveis para virar a página no EPUB e no TXT
- **leitor:** Animação opcional na virada de página do modo paginado
- **início:** Oculta e reordena os blocos do Início
- **servidor:** Lista os downloads em andamento com nome, passo e cancelar
- **livro:** Botões da tela do livro ficam sob Mais ações; cartões continuam à vista
- **ajustes:** Agrupa as seções dos módulos em subtelas por grupo
- **busca:** Escopo neste livro, histórico de buscas e atalho para procurar nas fontes
- **estante:** Atalho de continuar lendo e estados vazios no mesmo padrão
- **estatísticas:** Edita as metas na própria tela
- **leitor:** Escolha entre uma página, duas ou automático nos quadrinhos
- **notas:** Exporta grifos para uma pasta do Obsidian, uma nota por livro
- **estatísticas:** Páginas por semana, sequência atual, dias na meta e tendência de 8 semanas
- **estante:** Agrupa as ações num menu Mais com texto e deixa só importar à vista

### Correções

- **interface:** Limita linhas de títulos e autores longos nas listas
- **interface:** Move o hook de recuo para fora de layout.ts para o teste em Node rodar
- **interface:** Faixas e player respeitam o recuo da tela curva
- **coleções:** Mostra os nomes dos grupos automáticos e sobe um nível no voltar
- **estante:** Tira as ações do cabeçalho para o título não quebrar
- **coleções:** Lembra a navegação ao voltar, ajusta o seletor e esconde gênero genérico

### Outras mudanças

- **e2e:** Fluxos de busca, menu da Estante, grupos dos Ajustes e Início
- **coleções:** Cada nível vira uma tela empilhada e o voltar do sistema sobe um nível
- **readme:** Atualiza leitura de MOBI, busca sem teto, CBR, e2e, estatísticas, Obsidian e slots da Estante
- **i18n:** Barra português sem acento nas mensagens e acentua o CLI do servidor
- **servidor:** Script dev:env para testar sem reconstruir o Docker

## 0.2.9 · 2026-12-13

### Novidades

- **explorar:** Simplifica a vitrine inicial com expansão sob demanda
- **estante:** Concentra ordenação, agrupamento e visualização em uma folha
- **interface:** Reserva espaço do mini player e padroniza controles base

### Correções

- **interface:** Refina layout de início, notas, ajustes e leitor

## 0.2.8 · 2026-12-06

### Novidades

- **estante:** Facilita revisão de possíveis duplicados
- **estante:** Permite editar autor e série em lote
- **estante:** Adiciona central de organização da biblioteca
- **leitor:** Permite escolher voz do aparelho ou servidor
- **servidor:** Adiciona síntese de voz com Piper

## 0.2.7 · 2026-12-06

### Novidades

- **leitor:** Solicita senha de PDF e ajuda a localizar arquivos
- **arquivos:** Converte MOBI offline e recupera metadados de quadrinhos
- **busca:** Indexa arquivos grandes em partes

### Correções

- **colecoes:** Permite deslizar entre livros e corrige botoes
- **inicializacao:** Aguarda desbloqueio do banco

### Outras mudanças

- **e2e:** Amplia cobertura da estante e dos ajustes

## 0.2.6 · 2026-12-05

### Correções

- **ajustes:** Evita loop infinito ao abrir configurações

## 0.2.5 · 2026-12-05

### Correções

- **atualizacoes:** Evita repouso durante download do APK
- **interface:** Melhora largura de textos na estante
- **estante:** Agrupa variações do nome do autor

## 0.2.4 · 2026-12-05

### Novidades

- **colecoes:** Coleções automáticas por série, gênero, autor e mais
- **estante:** Divide Importados em série, título comum e autor

## 0.2.3 · 2026-12-05

### Novidades

- **servidor:** Converte MOBI/AZW em EPUB
- **servidor:** TOTP no login e redefinicao de senha pelo admin
- **opds:** Abre catalogos OPDS externos no aparelho
- **backup:** Importa a pasta da biblioteca do Calibre
- **hq:** Descompacta CBR e CB7 no aparelho, com o servidor de reserva
- **pdf:** Lê PDFs grandes por faixas e sobe o teto para 2 GB
- **catalogo:** Agrupa séries e melhora filtros de fontes

### Correções

- **android:** Deixa o R8 ignorar o binder opcional do slf4j
- **gitignore:** Adiciona o diretório build/ ao .gitignore
- **servidor:** Inclui totpEnabled no tipo publico do usuario
- **ajustes:** Tira o envio de logs de baixo do cartao de widgets
- **mangadex:** Numera blocos sem volume e entrega volumes com capitulo externo
- **mangadex:** Inclui erotica por padrão e corrige filtro de idiomas na busca

### Outras mudanças

- Atualiza formatos, Calibre, OPDS, TOTP e MOBI
- **pdf:** Extrai os limites de tamanho para um modulo testavel
- **e2e:** Adiciona fluxo de CBZ e livro de teste

## 0.2.2 · 2026-12-04

### Novidades

- **fontes:** Adiciona MangaDex ao catálogo
- **fontes:** Adiciona HQ Now ao catálogo
- **audiobookshelf:** Importa audiolivros do Audiobookshelf da pessoa
- **admin:** Espaço por tipo (livros, audiolivros, quadrinhos)
- **estante:** Audiolivro como fita cassete na prateleira
- **downloads:** Avisa quando o livro chega à estante com o app fechado
- **fontes:** Busca global numa lista só, por relevância e sem repetidos
- **estante:** Busca por campo (autor:, narrador:, serie:, ano:...)
- **audiolivro:** Narrador, série, ano, idioma e sinopse das tags
- **audiolivro:** Lê capítulos de M4B no formato QuickTime
- Adiciona suporte ao Anna's Archive
- **hq:** Converter CBR comprimido pelo servidor, com um toque
- **servidor:** Converte CBR (RAR, inclusive RAR5) em CBZ
- **hq:** Modo webtoon, rolagem vertical contínua
- **hq:** Quadrinhos em CBT (TAR)
- **hq:** Grade de páginas na navegação dos quadrinhos
- **hq:** Mangá por livro e página dupla sem desalinhar
- **hq:** Lê o ComicInfo.xml dos quadrinhos

## 0.2.1 · 2026-12-03

### Novidades

- **catalogo:** Fila para importações em segundo plano
- **audiolivro:** Player com segundo plano, tela de bloqueio e mini player
- **audiolivro:** Importar arquivos de áudio como livro
- **audiolivro:** Base de dados e leitura de tags de áudio

### Correções

- **widget:** Leitura cabe na célula real do launcher
- **audiolivro:** Notificação completa e player redesenhado
- **importar:** Copia o arquivo uma vez só, direto do seletor
- **audiolivro:** Progresso em horas e minutos no Início e nos detalhes

### Outras mudanças

- Test(e2e)+docs: audiolivro

## 0.2.0 · 2026-12-03

### Novidades

- **pdf:** Capa e metadados de verdade para PDFs
- **servidor:** Sincronização de progresso com o KOReader (kosync)
- **diagnostico:** Enviar o diagnóstico ao próprio servidor
- **leitor:** Ajustes de leitura só para um livro
- **notas:** Importar destaques e notas do Kindle
- **leitor:** Melhora navegação e salto para página
- **atividade:** Adiciona publicações e filtros ao feed
- **servidor:** Adiciona publicações e privacidade ao feed
- **atividade:** Reúne leituras, sugestões e atividade do servidor

### Correções

- **leitor:** Facilita recuperar arquivo ausente
- **widgets:** Adapta layouts e simplifica fundos

### Desempenho

- **navegacao:** Congela telas fora de vista

### Outras mudanças

- **leitor:** Separa a moldura do ReaderScreen
- **explorar:** Divide ExploreScreen em partes visuais
- Impede ler livros sem o progresso aplicado
- Atualiza README e AGENTS.md com o que mudou
- Scripts .sh sempre com LF (o bash quebra com CRLF)
- **e2e:** Fluxos Maestro para abrir, navegar e ler cada formato

## 0.1.9 · 2026-12-02

### Novidades

- **widgets:** Adiciona galeria ao vivo em Ajustes com prévia adaptiva e fixação
- **widgets:** Implementa 7 widgets Android adaptivos com Literata e arte 2.5D
- **idiomas:** Traduz leitor, dicionário, admin, metadados online e folhas base
- **idiomas:** Traduz editor de prateleiras inteligentes
- **idiomas:** Traduz busca global e diagnóstico do índice
- **idiomas:** Traduz placar e atividade recente
- **idiomas:** Traduz placar semanal no início
- **idiomas:** Traduz metas e sequência no início
- **idiomas:** Traduz erros conhecidos de atualização
- **idiomas:** Traduz atualizações e suporte
- **idiomas:** Traduz avisos de conflito entre aparelhos
- **idiomas:** Traduz citações e notas exportadas
- **idiomas:** Traduz acesso OPDS e conflitos
- **idiomas:** Traduz formulários de conta e servidor
- **idiomas:** Traduz ações de coleções e exportação
- **idiomas:** Traduz séries e estado de sincronização
- **idiomas:** Traduz edição em lote da estante
- **idiomas:** Traduz catálogo e downloads do servidor
- **idiomas:** Traduz editor e ajustes de temas
- **idiomas:** Traduz operações de backup
- **idiomas:** Traduz importação por ISBN
- **idiomas:** Traduz edição de livros e diagnóstico
- **idiomas:** Traduz leitura em voz alta e detalhes
- **idiomas:** Traduz primeiros passos e lembretes
- **idiomas:** Traduz telas de notas e coleções
- **idiomas:** Traduz estante e estatísticas
- **arquitetura:** Protege módulos, WebView e cores de tela
- **navegacao:** Permite recuperar falhas nas telas
- **descobrir:** Guarda recomendações para acesso offline

### Correções

- **diagnostico:** Falhas em segundo plano deixam de sumir
- **sincronizacao:** Progresso de leitura em documento próprio
- **idiomas:** Respeita idioma na ordenação e nos números
- **descobrir:** Preserva cache em gravações simultâneas
- **servidor:** Atualiza controle de logs do Fastify

### Desempenho

- **pdf:** Abrir PDF médio sem congelar a tela
- **estante:** Virtualiza prateleiras e limita lombadas

### Outras mudanças

- **deps:** Fixa @hzblj/expo-translation em 0.1.4
- **servidor:** Remove usos restantes de any nas rotas, backup e CLI
- **explorar,servidor:** Extrai seções de RecommendedBookSheet e filtros de ServerLibraryScreen
- **descobrir:** Verifica cache offline e privacidade
- **catalogo:** Separa busca e paginação das fontes
- **catalogo:** Separa carregamento dos livros
- **modulos:** Tipa propriedades dos pontos de extensão
- **tipos:** Restringe eventos e respostas do servidor
- **qualidade:** Adiciona Biome ao fluxo de verificação
- **catalogo:** Separa estado da fila de downloads
- **descobrir:** Separa busca de opções de download
- **descobrir:** Separa consulta e tradução da sinopse
- **descobrir:** Reutiliza trilho de recomendações
- **descobrir:** Separa carregamento das recomendações
- **descobrir:** Separa cartões e recomendações ocultas
- **servidor:** Executa compilação e testes no fluxo de integração

## 0.1.8 · 2026-12-01

### Novidades

- **estatisticas:** Adiciona cartão de resumo anual
- **fila:** Aprimora apresentação dos livros
- **notas:** Amplia cartões de citações
- **explorar:** Amplia recomendações e descoberta
- **visual:** Aprimora capas e exibição de livros
- **visual-engine,explorar:** Integrar motor visual Skia, estante física e recomendações com servidor
- **descobrir:** Adiciona ao motor visual Skia, recomendações e download pelo servidor

### Correções

- **busca:** Explica limite de PDFs sem texto
- **arquivos:** Mostra formato e tamanho da cópia local

## 0.1.7 · 2026-12-01

### Novidades

- **visual-engine:** Implementa motor editorial com Skia, shaders e livros em 2.5D
- **widget:** Adiciona leitura e meta diária no Android
- **i18n:** Inicia suporte a português, inglês e espanhol

### Correções

- **i18n:** Adiciona traduções em espanhol para recursos de exploração, notas, classificação, busca, estatísticas e temas
- **i18n:** Adiciona traduções em inglês e espanhol para recursos de updates
- **i18n:** Adiciona traduções em inglês e espanhol para recursos de sincronização
- **leitor:** Permite fechar ajustes ao arrastar
- **selection:** Melhora a barra de seleção

## 0.1.6 · 2026-11-30

### Novidades

- **leitor:** Integra seleção e tradução no aplicativo

### Correções

- **atualizações:** Melhora download e instalação do APK

## 0.1.5 · 2026-11-30

### Novidades

- **leitor:** Amplia leitura e consulta de expressões
- **quadrinhos:** Abre arquivos CBR RAR 4 sem compressão
- **leitor:** Amplia modos e interações de leitura
- **leitor:** Adiciona ações para trechos e amplia ajustes
- **acessibilidade:** Adapta controles e telas a áreas seguras
- **busca:** Encontra livros por título e ISBN
- **catalogo:** Filtra fontes e organiza downloads em fila
- **atualizações:** Valida APK e registra logs de suporte

### Correções

- **android:** Corrige configuração do keep awake

## 0.1.4 · 2026-11-30

### Novidades

- **backup:** Agenda a exportação também em segundo plano
- **leitor:** Estima o ritmo e o tempo restante de leitura
- **lembretes:** Avisa sobre livros parados e a meta semanal
- **leitor:** Adiciona fontes e opções de composição de texto
- **inicio:** Guia a primeira importação, tema e meta de leitura
- **backup:** Salva cópias periódicas em uma pasta no Android
- **biblioteca:** Adiciona diagnóstico de arquivos e do índice
- **busca:** Encontra grifos, anotações e palavras salvas
- **catalogo:** Melhora a busca e organiza os downloads em fila

### Correções

- **acessibilidade:** Mantém o contraste do botão voltar no leitor
- **android:** Preserva as classes usadas pelo agendamento de backups
- **acessibilidade:** Mantém o foco dentro dos ajustes de leitura
- **acessibilidade:** Melhora os controles e os primeiros passos
- **lembretes:** Inclui leituras que já estavam paradas ao ativar o aviso
- **biblioteca:** Sinaliza quando o índice aguarda atualização
- Ajusta espaçamentos da área segura

### Outras mudanças

- **fontes:** Normaliza os espaços nos arquivos de licença
- Descreve as melhorias de produto
- **leitor:** Cobre o cálculo do ritmo de leitura
- Adiciona guia e modelos de contribuição

## 0.1.3 · 2026-11-30

### Novidades

- **servidor:** Link revogável para o catálogo OPDS
- **importacao:** CSV do Calibre, StoryGraph e Hardcover
- **prateleiras:** Filtros salvos na tela Explorar
- **estante:** Edição em lote com desfazer
- **series:** Agrupa a série e mostra o próximo volume
- **isbn:** Lê o código pela câmera e anexa o arquivo
- **busca:** Busca no texto de toda a biblioteca
- **leitura:** Cores no grifo e nota presa ao trecho

### Correções

- Correct zlib binary copy path in Dockerfile

### Outras mudanças

- Descreve busca, ISBN, séries, prateleiras e OPDS
- Acelera busca do catálogo de livros
- Melhora notas e instalação de atualizações

## 0.1.2 · 2026-11-30

### Novidades

- Amplia busca e filtros das fontes
- **dicionario:** Dicionário Aberto (API) e importação por link
- **servidor:** Catálogo OPDS para leitores de terceiros
- **txt:** Leitor de livros em texto puro
- **voz:** Leitura em voz alta no EPUB e no PDF
- **notas:** Compartilhar citação como imagem
- **resenha:** Texto pessoal sobre o livro na tela de detalhes
- **dicionario:** Definição ao selecionar uma palavra, online e offline
- **quero-ler:** Fila de livros para ler e sorteio do próximo
- **arquivos:** Aparece em "Abrir com" para EPUB, PDF e CBZ/CBR
- **openlibrary:** Melhora busca na Open Library

### Correções

- Adiciona certificados CA ao Docker

### Outras mudanças

- Publica imagem Docker do servidor
- **servidor:** Documenta Tailscale do host

## 0.1.1 · 2026-11-29

### Novidades

- **servidor:** Integra cliente Z-Library ao catálogo
- **estante:** Organiza livros em subcoleções e agiliza ações
- **reader:** Lembra o contexto na próxima abertura do livro
- **epub:** Volta ao texto após consultar referências
- **updates:** Consulta releases do GitHub pelo Android
- **app:** Baixa livros do catálogo e das fontes do servidor
- **server:** Catálogo compartilhado e fontes de livros permitidas
- Remove os livros e dados de exemplo (e limpa os que já foram gravados)
- GitHub Actions para publicar o APK e descrição de release automática
- CLI de release (npm run release) para gerar APKs e versões novas
- Fonte padrão do sistema sem serifa no app inteiro; família e tamanho só no leitor
- Links internos do EPUB (capítulos, notas de rodapé, externos) e README corrigido
- Sumário e busca no texto do PDF (pdf.js), com teste de paridade da busca
- Dados do livro pela Open Library (opcional, desligado por padrão)
- Título, autor e páginas do PDF lidos do arquivo na importação
- Zoom por pinça no leitor de CBZ
- Aviso de conflito na sincronização, com opção de manter a versão local
- Importar planilha CSV do Goodreads
- Compartilhar citação em texto e listas virtualizadas (Notas e prateleiras)
- Importar vários livros, detectar duplicados, séries e tags
- Leitor com cronômetro de sessão, marcadores, busca no EPUB e escurecimento
- Meta semanal, conquistas e resumo do ano nas estatísticas
- Sumário do EPUB, busca e filtros na Estante, desfazer ao apagar e backup local
- Animações mais curtas, otimizações e gerenciamento de livros
- Initial open-source release of Lume

### Correções

- **servidor:** Reforça importação da Open Library
- **app:** Libera espaço ocupado por livros do catálogo
- **sync:** Remove dados de exemplo recebidos na sincronização
- **server:** Evita importações duplicadas no catálogo compartilhado
- **release:** Build no Windows com CMake 3.31 (Ninja com caminhos longos)
- Pontos da revisão automática (marcadores no desfazer, relógio em segundo plano, salto por marcador, duplicado sem arquivo)
- AMOLED com preto de verdade (sem brilho colorido) e escolher modo desfaz o tema ativo
- Ícone adaptativo do Android (fundo preto, logo dentro da área segura e opaco)
- Desempenho das telas (capas com menos formas e desgaste adiado), barra de abas sem mola e texto mais legível
- Contraste AA (texto apagado e botão de destaque) e teto para fonte do sistema

### Outras mudanças

- **android:** Assina APK público e gera manifesto de atualização
- Explica como baixar livros e configurar fontes OPDS
- **server:** Catálogo, fontes permitidas, segurança e variáveis de ambiente
- Update readme banner image
- README com as novas funções e as limitações que restam
- Tsc sem erros (types do node declarados, server/ fora do typecheck do app)
