# AGENTS.md — Instruções para o Codex

## Missão
Implementar o HQ Club conforme SPECIFICATION.md, fonte normativa de produto. Este arquivo define o processo de engenharia. Leia ambos integralmente antes de editar. Preserve as decisões: Kaio, Caroline e Nayra; Magic Link; GitHub Pages; Supabase privado; 93 edições principais; tema escuro; sem calendário. Não substituir tecnologias ou reduzir escopo silenciosamente.

## Modo de trabalho
1. Inspecione o repositório existente, git status e dependências; preserve alterações do usuário. Registre plano e decisões em docs/IMPLEMENTATION_STATUS.md, com tarefas, evidências e bloqueios. Não descarte código existente sem justificar.
2. Execute spikes e validações antes de comprometer arquitetura: ordem editorial, Kthoom exclusivo e conversão local de PDF/CBR incompatível, licenças, workers, subpath Pages e fluxo Magic Link. Registre versões/commits e fontes efetivamente consultadas. Se uma decisão falhar, documente alternativa compatível; peça aprovação para mudanças de escopo, provedor ou custo.
3. Implemente em incrementos funcionais, sem parar apenas em scaffolding ou protótipos. Use dados fictícios somente em testes/demo explicitamente identificados; produção usa Supabase. Não crie botões inertes, TODOs em fluxos essenciais ou simulações apresentadas como reais.
4. Execute verificações a cada etapa, corrija regressões e atualize documentação. Não declare sucesso de comandos não executados. Não publique, aplique migrations em produção ou faça uploads pagos sem autorização.

## Etapas e gates
| Etapa | Entrega | Gate |
|---|---|---|
| 0 | Inventário, catálogo, spikes, licenças | Ordem revisada, fixtures de todos os formatos, riscos registrados |
| 1 | Vite/React/TS, design system, navegação, migrations, auth | Build, login e testes RLS |
| 2 | Catálogo, importador, capas, jornada, biblioteca | 93 IDs, importação idempotente, filtros e arquivos pendentes |
| 3 | ReaderAdapter, StorageProvider, leitor e progresso | Todos os formatos, modos, retomada, conflitos e memória |
| 4 | Clube, comentários, notas, spoilers, avaliações, favoritos, marcadores | Isolamento por autor, interseção correta, sincronização |
| 5 | Responsividade, acessibilidade, CI, deploy e documentação | Todos AC01–AC28 comprovados ou bloqueios externos explícitos |

## Engenharia
TypeScript strict; componentes pequenos e acessíveis; lógica de domínio separada de UI; adaptadores de reader/storage independentes; TanStack Query para estado remoto, estado local para controles; tipos Supabase gerados a partir do schema. Evite any, duplicação de regras, dependências desnecessárias e abstrações sem uso. Use tokens visuais, textos pt-BR e estados loading/empty/error/success. HashRouter com base Vite correta; callback auth tratado antes das rotas. Não hardcode contagens por arco nem progresso. Teste com 360px, tablet e desktop. Não use imagens de quadrinhos externas como substituto de capas importadas em produção.

## Segurança obrigatória
Nunca commitar HQs, capas protegidas, e-mails reais, tokens, service_role ou .env local. .env.example apenas placeholders VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (ou anon compatível); credenciais administrativas apenas ambiente local de scripts. Não imprimir segredos. Signup desativado, shouldCreateUser:false, allowlist de UUIDs ativos. RLS e grants em todas as tabelas/buckets; guard de rota não é segurança. Testar com usuário anônimo, autenticado não membro, e os três membros. Testar SELECT/INSERT/UPDATE/DELETE e tentativa de trocar user_id; notas privadas e storage devem falhar para terceiros não autorizados. Nenhuma service_role em frontend/teste de cliente. Sanitizar conteúdo e limitar uploads/extração. Não alterar dados de produção para testar. Usar Supabase local ou projeto de teste isolado. Não executar arquivos importados. Não contornar direitos autorais ou controles de acesso.

## Comandos esperados
```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm run test
npm run build
npm run test:e2e
npm run comics:scan
npm run comics:validate
npm run comics:import -- --dry-run
npm run comics:sync -- --dry-run
```
Defina scripts reais em package.json. Documente dependências externas do importador, instalação Supabase CLI, migrations e seed, execução dos testes de integração e configuração do GitHub Pages. Lockfile obrigatório. Use fixtures próprias/sintéticas licenciadas, inclusive RAR4/RAR5 e PDF; não baixe HQs comerciais para testes.

## Testes mínimos
Unitários: expansão/validação de catálogo, ordenação natural, cálculo de interseção (conjuntos diferentes com contagens iguais), porcentagem, status, spoilers, revisão de progresso, parsing de metadados. Integração: RLS por operação, buckets privados, magic link e membro revogado, importação repetida/replace, conflitos de progresso, comentários/respostas e notas privadas. E2E: login, jornada, filtros, leitura dos três formatos, modos/zoom, retomada, conclusão explícita, avaliação, diário, discussão, logout, recarga de rota e mobile. Testar falhas de rede, URL expirada, arquivo inválido, arquivo grande, cancelamento e liberação de recursos. CI deve falhar quando testes obrigatórios falham; testes dependentes de credenciais externas podem ficar em job de homologação explícito, nunca fingir aprovação.

## Definition of done
Código completo, build estático reproduzível, migrations e políticas verificadas, catálogo validado, fixtures e testes, README de instalação e operação, docs/ARCHITECTURE.md, docs/READING_ORDER.md, docs/DEPLOYMENT.md, docs/IMPLEMENTATION_STATUS.md e THIRD_PARTY_NOTICES.md. Entregar relatório final com arquivos alterados, comandos e resultados, critérios AC01–AC28 (passou/falhou/bloqueado), decisões tomadas, riscos e passos manuais restantes. Se faltarem e-mails, fotos, acesso Supabase, arquivos autorizados ou acesso GitHub, deixar configuração pronta e indicar precisamente o bloqueio; não inventar valores nem afirmar deploy. Não trocar Supabase Storage por outro serviço sem aprovação. Não acrescentar calendário, senha, cadastro público ou tie-ins à v1.


## Atualização vinculante v2
Usar exclusivamente os projetos existentes kmsem013/HQ-Club e yywpudrjkmcduomnnesd. Ler seção 13 da especificação antes de implementar. Kthoom é o único leitor web; PDF e CBR incompatível são convertidos localmente para CBZ. Não introduzir leitor alternativo. Fixar commit e testar integração real. Sem perfil visitante. Criar ParticipantAvatar e aplicar em toda ocorrência de nome; fotos privadas fornecidas posteriormente, sem EXIF e sem Git. Implementar conquistas e exportação social PNG Stories/Feed com Web Share API e fallback manual, sem publicação automática nem dados privados. Executar testes AC23–AC28. Implementar comics:capacity e relatório STORAGE_REPORT.md com arquivos pós-conversão e uso remoto autorizado; bloquear upload acima da cota e solicitar aprovação antes de custo. Não afirmar que o plano atual ou espaço real foi verificado sem acesso e arquivos. Não aplicar migrations, publicar ou alterar os projetos remotos sem autorização.
