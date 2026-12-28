# Plano e evidências
0. Pasta sem checkout Git utilizável, remoto kmsem013/HQ-Club com README. Documentos v2 em Downloads. 33 ZIP, 44 RAR4. Teste prévio Chromium em /HQ-Club/ extraiu 1.jpg com BookBinder + worker após config.lock(). bsdtar leu Infinito e pdftoppm renderizou PDF sintético. Usar CBZ normalizado para evitar depender de variantes RAR. Callback token_hash antes do router conforme https://supabase.com/docs/guides/auth/auth-email-passwordless.
1. Gerar catálogo e seed, medir importação local, proteger dados com RLS e revisão transacional.
2. Implementar sessão, shell responsivo e consultas do clube.
3. Integrar leitura, retomada e preferências.
4. Integrar diário, discussões, perfil, conquistas e PNG.
5. Verificar SQL isolado, build, Playwright, operação e entrega Pages. Sem mutações remotas. Docker indisponível, sem credenciais Supabase.

## Produção

[Site publicado](https://kmsem013.github.io/HQ-Club/) via [GitHub Actions](https://github.com/kmsem013/HQ-Club/actions/runs/51330682863). A recarga de uma rota protegida sem sessão apresentou somente a entrada em 360 e 1366 px. Aplicação, módulo do leitor, worker e manifesto retornaram HTTP 200.

No projeto yywpudrjkmcduomnnesd, a verificação inicial encontrou zero tabelas públicas, políticas de Storage e buckets. As duas migrations e o seed foram aplicados em uma transação pelo editor SQL. O histórico de migrations da CLI não foi preenchido por essa via. Não repetir o db push sem conciliação. Foram confirmados 93 registros, 12 tabelas com RLS, três buckets privados, quatro políticas de Storage e zero grants de tabela para anon. O cadastro público e o acesso anônimo estão desativados. Foram salvos os redirects exatos de produção e desenvolvimento.

O Security Advisor indica dois avisos sobre execução autenticada de is_club_member e progress. As funções exigem identificação por auth.uid(), têm search_path fixo e execução revogada para anon. A publicação de versões não é acessível pelo papel authenticated. A entrega de e-mails externos depende de SMTP próprio. O template padrão usa o fluxo PKCE no navegador que iniciou o login.

A importação conferiu 35 edições, 20 do ato I e 15 do ato II, e as respectivas capas. Os 58 registros restantes continuam no catálogo como indisponíveis. Veja STORAGE_REPORT.md. Não há contas provisionadas até o fornecimento dos endereços dos participantes.

## Histórico da entrega local

A pasta foi vinculada à main existente de kmsem013/HQ-Club, preservando os originais. Sem push, publicação, alteração de contas, aplicação remota de SQL ou envio de objetos. A aplicação lê Supabase em produção. O build local sem chave mostra o aviso de configuração. Não há sessão de visitante.

- Interface em src/app, src/features, src/components e src/styles. Marca geométrica, biblioteca, jornada, histórico, discussões, perfil, exportações, conquistas e leitor.
- Banco em supabase/migrations e supabase/seed.sql. Tipos gerados em src/types/db.ts. Domínio e sincronização em src/lib.
- Importação em scripts, catálogo em catalog, módulo Kthoom sob public/kthoom. Licenças em THIRD_PARTY_NOTICES.md e public/licenses. CI e Pages em .github/workflows.
- Guias em README, ARCHITECTURE, READING_ORDER, STORAGE_REPORT e DEPLOYMENT. Arquivos privados em comics-local ignorados, incluindo fotos reprocessadas e derivados de leitura.

## Evidências

Node 26.13.1, Chromium 159.0.8154.112, libarchive 3.8.11, pdftoppm 26.05.0. Kthoom fixado em 8534eba1a4e6de395a7e03a59ca9ed8904523111. As versões npm estão no lockfile. O primeiro teste do binder mostrou a necessidade de travar config antes de iniciar o worker. A primeira simulação do importador revelou uma dependência circular corrigida. O mock de Storage foi corrigido para responder distintamente a assinatura, download e upload. A identificação de comentários usa o campo de spoiler, inclusive nas respostas. As verificações abaixo refletem a execução após correções.

| Comando | Resultado |
|---|---|
| npm ci --offline | 100 pacotes instalados do cache |
| npm run lint e npm run typecheck | Passaram |
| npm run comics:validate | 93 IDs e sequência iguais ao catálogo |
| npm run comics:scan | 77 válidos, 16 ausentes, zero erros |
| npm run comics:capacity | 77 derivados, 2.446.385.109 bytes, capas com 4.272.404 bytes |
| npm run comics:import -- --dry-run e npm run comics:sync -- --dry-run | Lote completo bloqueado no cenário Free vazio. Simulações integrais anteriores à separação do extra de Infinito. A medição final ainda excede a cota |
| npm run comics:import -- --dry-run --acts=1,2 --free-eligible | 35 incluídas, 5 ausentes, uma acima do limite, zero erros. Cabe apenas sob as premissas simuladas |
| npm test | 5 de 5, incluindo SQL no PGlite e fixtures próprias |
| npm run build | Passou. Avisos não fatais de diretivas use client de dependências. Verificação de dist sem binários do acervo ou fotos |
| CHECK_LOCAL_BOOK=yes npm run test:e2e | 14 de 14 em Chromium. 13 testes independentes do acervo e um com Novos Vingadores #1 real. HTTP e WebSocket interceptados apenas nos testes |
| Homologação local-api | Passou em ambiente descartável no Actions com Supabase CLI 3.8.0. Quatro logins via Mailpit, cadastro bloqueado, RLS e API de Storage |

## Aceite

Passou indica verificação local, em homologação ou em produção do critério descrito. Bloqueado indica que uma parte necessária ainda depende de ambiente ou acesso externo. Não há certificação de produção.

| AC | Estado | Evidência e pendência |
|---|---|---|
| 01 | Passou | Anônimo e não membro em homologação, revogação em SQL isolado, anônimo bloqueado em produção |
| 02 | Bloqueado | Três associações permitidas e signup desativado na configuração local. Faltam UUIDs, SMTP e Magic Links reais |
| 03 | Bloqueado | Progresso dos três no PostgreSQL e telas disponíveis. Falta sincronização entre três contas reais |
| 04 | Passou | SQL e PostgREST isolado recusaram alteração de terceiros e troca de autoria |
| 05 | Passou | ZIP, RAR4, RAR5 e PDF sintéticos normalizados e abertos pelo Kthoom. Uma edição real também aberta |
| 06 | Passou | 77 capas locais, primeira imagem, metadados, carregamento sob demanda e exibição real |
| 07 | Bloqueado | Conflito e releitura no SQL, retomada após recarga no navegador. Falta segundo dispositivo real |
| 08 | Passou | Conferência dos dois guias, teste de expansão, IDs e atos |
| 09 | Passou | Interseção com conjuntos distintos e reversão |
| 10 | Passou | Notas privadas isoladas em PGlite e na API de homologação |
| 11 | Bloqueado | Escrita por terceiros bloqueada em SQL e conversa testada no navegador. Notas verificadas pela API, falta repetir o cenário de comentários na API |
| 12 | Passou | Recolhimento e revelação explícita, inclusive spoiler marcado |
| 13 | Passou | Jornada, filtro e acesso em 360, 820 e 1366, setas no leitor. Falta inspeção manual completa com leitor de tela e gestos em aparelhos |
| 14 | Passou | Sem calendário ou prazos. Ano editorial permitido |
| 15 | Passou | Build estático, worker e recarga de rota sob /HQ-Club/. Publicação verificada |
| 16 | Passou | Somente chave pública no build. Nenhuma credencial administrativa no cliente |
| 17 | Passou | Em produção, assinatura anônima recusada nos buckets de capas e HQs. URL de capa de cinco segundos retornou 200 e depois 400 ao expirar |
| 18 | Bloqueado | Seed duplo, detecção de versão e migração transacional testados. Falta repetir uploads no Storage real |
| 19 | Passou | Fluxos locais de nota, avaliação, favorito e exportação implementados. Marcadores testados no SQL e no navegador. Downloads Markdown e JSON conferidos pelo conteúdo |
| 20 | Bloqueado | Falha de rede, retry, tamanho, checksum e cancelamento tratados. Falta medir pico de memória em aparelhos de menor capacidade |
| 21 | Passou | Logout no navegador e limpeza de cache e pendências por código |
| 22 | Passou | Instalação limpa, lint, tipos, testes e build documentados. Workflows executados com sucesso |
| 23 | Passou | Somente Kthoom com BitJS no navegador. PDF e RAR convertidos localmente |
| 24 | Passou | ParticipantAvatar e iniciais. Upload de teste em Chromium e duas imagens privadas locais 512 × 512 sem EXIF |
| 25 | Passou | Conquistas derivadas, limiares e reversão em testes unitários |
| 26 | Bloqueado | PNG 1080 × 1920 e 1080 × 1350 baixados e medidos. Falta Web Share nativo Android/iOS |
| 27 | Passou | Painel Free com 0 de 1 GB de Storage e 0 de 5 GB de egress antes do envio. Inventário conferido |
| 28 | Passou | Projetos de origem confirmados. Pages e Auth conferidos sem visitante |

## Limites operacionais

A leitura no navegador usa exclusivamente os derivados CBZ. O original local de Infinito inclui conteúdo extra, separado pelo checksum conforme READING_ORDER. Sem reamostragem das imagens de HQ em ZIP/RAR. Não foram contratados serviços. A homologação em dispositivos físicos permanece pendente. Para os próximos passos, consulte DEPLOYMENT e README. Para a operação, valide direitos, backups, limites e revogação e teste o app em ao menos dois dispositivos.

## Melhorias de leitura
Plano de validação local — medir WebP 1800/82 sem sincronizar, verificar LRU e saída da sessão, navegação e comentários por página com spoilers. Preservar acervo remoto até decisão sobre qualidade e capacidade.

Implementadas as quatro melhorias. WebP é opt-in e dispensa rotação para os arquivos medidos se houver migração em lotes. AC21 verificado em navegador com limpeza após saída e acesso negado mesmo com cache. Lint, TypeScript, build, 6 testes unitários e 17 de navegador passaram, incluindo CHECK_LOCAL_BOOK=yes, LRU, toque, deslocamento, comentários e contador protegido. Supabase simulado nos testes de navegador. A qualidade visual da recompressão exige avaliação humana antes da substituição. Sem alteração de produção.

### Zoom focal e Lupa Instantânea mobile (Estratégia A + B)
- Câmera GPU (`translate3d + scale`) em `src/features/reader/viewport.ts` e `src/features/reader/Reader.tsx` com zoom ancorado no ponto focal na pinça com 2 dedos e no duplo toque (`1× → 2,4× → 3,4× → 1×` no celular), pan 2D com inércia, edge-swipe com feedback visual na borda para virar página ampliada e pílula de reset rápido `1×` sem disparos de refetch no Supabase durante gestos.
- Lupa Instantânea em `src/features/reader/Loupe.tsx` ativada ao segurar o dedo (long-press de 320 ms) ou travada pelo botão `Lupa` (e atalho `L`), com lente panorâmica deslocada acima do polegar (invertendo abaixo no topo da tela) e níveis `2,2× / 2,8× / 3,6×`.
- Preferências locais por dispositivo em `src/features/reader/mobilePrefs.ts` (`hq:reader-mobile-prefs`, limpas automaticamente no logout): ajuste automático à largura em celular na horizontal, reset de zoom ao virar página, ativação da lupa por long-press e intensidade da lupa.
- Evidências: Biome lint, `tsc --noEmit`, 7 de 7 testes unitários (`tests/unit.test.ts`), `vite build` e 17 de 17 testes E2E no Chromium (`tests/browser.spec.ts`), incluindo suíte dedicada de zoom focal, pílula `1×`, modo paisagem, lupa e ausência de `PATCH` em `reader_preferences` durante gestos. Sem mutação em produção.
