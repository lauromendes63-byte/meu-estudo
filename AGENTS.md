# Meu Estudo — Contexto do Projeto & Diretrizes Arquiteturais (v4.0.0)

Este arquivo preserva todo o histórico de decisões visuais, técnicas e de UX tomadas ao longo do desenvolvimento do **Meu Estudo** (Caderno Pessoal de Estudos Médicos com Agenda de Revisões `D+1`, `D+7`, `D+30` e Gestão de Provas), otimizado para o **Samsung Galaxy A54 (120Hz, Offline-First PWA)**.

---

## 1. Regras de Ouro (O que NUNCA deve ser quebrado ou alterado sem pedido explícito)

1. **Identidade Visual Oceano Claro & Oceano Escuro (`data-theme="oceano-light" | "oceano-dark"`):**
   - **Dois Temas Oficiais Alternáveis (`meu_estudo_theme_v4`):** **Oceano Claro** (`#EBF1FA` translúcido + Azul Marinho `#162654`) e **Oceano Escuro** (`#071024` profundo com atmosfera oceânica + turquesa `#38D9C0` + textos secundários de alto contraste `#B4C4E4`), alternáveis em 1 toque no cabeçalho e em Configurações, sincronizando `<meta name="theme-color">`.
   - **Tipografia Calma Empacotada Offline (`@fontsource/roboto`):** `Roboto` (`300`, `400`, `500`, `700`) em toda a interface com `tabular-nums` para números. **Proibido** usar fontes monoespaçadas/técnicas (`JetBrains Mono`, `monospace`, etc.) ou serifadas condensadas em textos, dicas ou cabeçalhos.
   - **Ícone Oficial (`public/icon.svg`, PNGs adaptativos & Brasão do App):** Emblema **Caderno Médico + Pulso Clínico** com `manifest.json` usando exclusivamente PNGs (`id: "./"`, `start_url: "./"`, `scope: "./"`) para máxima compatibilidade WebAPK no Android.
2. **Navegação Simétrica (3 Abas) & Layout Adaptativo:**
   - Ordem fixa das abas: **1. Módulos** (aba inicial), **2. Agenda** (revisões), **3. Notas** (Notas & Faltas por módulo).
   - **Mobile:** barra inferior simétrica de 3 abas + botão flutuante `+` no canto inferior direito (oculto na aba Notas). **Desktop:** rail lateral esquerdo com brasão, `+ Nova aula`, 3 abas e alternador Oceano Claro/Escuro.
   - Navegação horizontal por arrasto entre abas (`Módulos ↔ Agenda ↔ Notas`) protegida com `overscroll-behavior: none` e `touch-action: pan-y`.
3. **Compatibilidade 100% Direta de Dados (`meu_estudo_data_v1`) & Arquitetura Offline-First:**
   - Preserva integralmente o schema `meu_estudo_data_v1` (`modules`, `lessons`, `exams`, `reviews` `D+1/D+7/D+30`, `notes`, `number`, `moduleIds`) e backups JSON anteriores.
   - Zero CDNs externos de runtime; `vite.config.js` injeta `PRECACHE_ASSETS` automaticamente em `dist/sw.js`.
   - **Zero `innerHTML` em conteúdo do usuário:** Notas clínicas continuam renderizadas via `buildNotesFragment(document, text)` em nós DOM puros.
4. **Fluxos de Baixa Fricção (v4.0.0):**
   - **Cadastro Rápido em 1 Linha (`#sheet-lesson`):** Campo único (`neuro AVC hemorrágico` + `Enter`) com detecção automática de módulo por prefixo, chips de módulo, toggle `Já estudei hoje` e painel expansível para anotações/prova/número, mantendo foco para cadastro em lote.
   - **Agenda de Revisões (`#tab-estudo`):** Faixa semanal interativa de 7 dias com pontinhos de carga, anel semanal de progresso e lista cronológica (`Atrasadas`, `Hoje`, `Amanhã`, `Próximos dias`) com conclusão por colapso suave (`grid-template-rows: 1fr -> 0fr`) e `Desfazer` — sem saltos nem selos caricatos.
   - **Reordenação Fluida de Aulas no Módulo (`#tab-modulo-detail`):** Botão lápis `Ordem` ativa arrasto vertical por `PointerEvents` (`setPointerCapture` + troca em tempo real) e botões `↑`/`↓` com persistência imediata e `Desfazer`.
   - **Notas & Faltas (`#tab-notas`, Estilo 3 — Bento + Aba Faltas):** Substitui 100% a antiga aba Provas por duas sub-abas (`Notas & Metas` em grade Bento 2/3 colunas com anéis de nota + `Faltas` dedicada com steppers rápidos `−/+` e barras de limite) e modal fluido `<dialog id="modal-module-grades">` sem travamentos com suporte a Média Simples, Média Ponderada e Soma até 10, presets em 1 toque, metas ao vivo (`Excelente ≥ 9,0`, `Bom ≥ 7,0`, `Regular ≥ 5,0`) e simulador interativo “E se eu tirar…”.
   - **Virada de Semestre (`#modal-settings`):** Fluxo seguro de 1 toque que baixa automaticamente o backup `.json` completo (módulos, aulas, anotações, notas e faltas) antes de zerar o caderno para o próximo semestre, com confirmação e `Desfazer`.

---

## 2. Histórico de Versões Recentes (Git Log)
- **v4.2.0 (11/12/2026):** Substituição completa da 3ª aba por **Notas & Faltas** (Estilo 3 — Bento + sub-aba Faltas dedicada), modal fluido de configuração por módulo (`Média simples`, `Média ponderada`, `Soma até 10`, presets em 1 toque, metas automáticas de Excelente/Bom/Regular e simulador em barra sem perda de foco) e fluxo seguro de **Virada de Semestre** em Configurações (exporta backup JSON automaticamente antes de zerar o caderno, com `Desfazer`), preservando 100% de compatibilidade com dados `meu_estudo_data_v1`.
- **v4.1.0 (02/12/2026):** Correções ergonômicas e de cadastro no detalhe de módulos: numeração sequencial automática reconhecendo aulas já existentes (`Math.max(count, maxNum) + 1`) com feedback inline visível dentro do modal de cadastro (`Desfazer` + contador em `Pronto (N)`), área de toque 48×48px isolada para marcar estudada sem abrir o modal acidentalmente, botão direto de excluir aula na lista do módulo (com confirmação + `Desfazer`), e modo de reordenação sem toques acidentais (alça dedicada 6 pontos `⋮⋮` com `touch-action: none`, rolagem livre na lista, seletor nativo de posição direta, setas espaçadas `↑`/`↓`, FLIP suave com auto-scroll e `Desfazer` no topo).
- **v4.0.0 (30/11/2026):** Repaginação completa (fusão *Agenda Calma* + *Oceano Profundo*): dois temas alternáveis (**Oceano Claro** e **Oceano Escuro** com contraste reforçado), tipografia `Roboto` Light/Regular offline (remoção total de `JetBrains Mono`), ordem de abas `Módulos → Agenda → Provas`, cadastro rápido de aulas em 1 linha com detecção automática de módulo, agenda semanal interativa com colapso suave sem pulos, reordenação de aulas por arrasto e setas no detalhe do módulo, tela de Provas redesenhada com card destaque + anel de prontidão + checklist inline, mantendo 100% de leitura direta dos dados existentes (`meu_estudo_data_v1`).
- **v3.0.0 (11/11/2026):** Migração para arquitetura modular ES + Vite offline-first, 26 ícones anatômicos, `<dialog>` top-layer e provas multi-módulo.
- **v2.5.1 (23/10/2026):** Correção do loop no banner de atualização (`version.json`), limpeza agressiva de cache HTTP e botão de fechar (`✕`) no banner flutuante.
- **v2.5.0 (23/10/2026):** Ícone full-bleed adaptativo para Android One UI, transições laterais One UI a 120Hz no detalhe do módulo, física elástica com arrasto contínuo no Bottom Sheet (`#sheet-lesson`) e celebrações nas revisões.
- **v2.4.0 – v2.4.3 (08/10/2026):** Novo sistema de ícones 3D, visualização em Lista por padrão nos Módulos, botão único `+ Adicionar Aula`, correção da pilha de histórico 1-para-1 e redesenho do modal de aula.
- **v2.0.0 – v2.3.2 (04–08/10/2026):** Identidade Azul Marinho (`#162654`), busca rápida global, Toast com Desfazer (Undo), filtros por status, sincronização bidirecional Prova ↔ Aula e Smart Auto-Match.
- **v1.0.0 – v1.7.0 (25/09/2026):** Criação do PWA offline-first com revisões espaçadas `D+1`, `D+7`, `D+30`, backup JSON e suporte offline.

---

## 3. Skills Vinculadas & Diretrizes de Atuação
Sempre que o agente atuar no **Meu Estudo**, deve utilizar prioritariamente o pacote completo de engenharia e UX instalado (adaptado ao stack **ES Modular + Vite 8 + Vitest + PWA Offline**, **sem** introduzir React, Tailwind ou TypeScript):
- **Mapeamento & Economia de Contexto (`graphify`, `improve-codebase-architecture`):** Ler [`ARCHITECTURE_MAP.md`](ARCHITECTURE_MAP.md) (e/ou consultar `graphify-out/graph.json` via `graphify query` quando gerado) antes de navegar ou refatorar módulos em `src/domain/`, `src/ui/`, `src/icons/` e `src/pwa/`, mantendo o grafo/mapa atualizado após mudanças estruturais (`graphify update .` local offline, zero API paga).
- **Build & Tooling (`vite`):** Respeitar o pipeline Vite 8 (Rolldown/Oxc), módulos ES nativos, injeção de `__APP_VERSION__`/`__BUILD_TIME__` e geração de `PRECACHE_ASSETS` em `dist/sw.js`.
- **Qualidade, Testes & Depuração (`vitest`, `playwright-best-practices`, `systematic-debugging`):** Diagnosticar causas raiz antes de corrigir bugs de cache/SW ou estado, manter testes unitários robustos em `npm test` (`vitest run` + `jsdom`) e cobrir fluxos críticos (módulos, aulas, revisões `D+1`/`D+7`/`D+30`, swipe e dialogs `<dialog>`) na suíte E2E (`npm run test:e2e`).
- **UI/UX Editorial Mobile 120Hz & Ergonomia PWA (`mobile-native`, `design-taste-frontend`, `emil-design-eng`, `frontend-design`, `web-design-guidelines`, `vercel-react-view-transitions`):** Preservar a estética Editorial Minimalista Claro (`#F7F6F3`) + Azul Marinho (`#162654`), aplicar os ajustes finos de `mobile-native` no Samsung Galaxy A54 (`100dvh`/`svh`, `-webkit-tap-highlight-color: transparent`, `@media (hover: hover) and (pointer: fine)`, inputs `>= 16px` com `interactive-widget=resizes-content`, `touch-action: manipulation`, `overscroll-behavior`), física contínua por WAAPI (`attachSheetDrag`), CSS Scroll Snap e `document.startViewTransition` direcional nativo (conceitos de View Transitions sem React).
- **Conteúdo Médico (`karpathy-llm-wiki`):** Ao estruturar pílulas clínicas, marcadores e resumos de estudo, manter notas atômicas de alta retenção diagnóstica.
- **Deploy (`deploy-to-vercel`):** Validar `npm test`, `npm run build` (com injeção de `PRECACHE_ASSETS` em `dist/sw.js`) e `npm run test:e2e`, atualizar `public/version.json`, e em seguida fazer `git commit` + `git push` na branch `main` automaticamente ao finalizar atualizações para disparar o deploy na Vercel.
