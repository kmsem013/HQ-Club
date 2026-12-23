# Implantação e operação

## Homologação

Instale Docker com acesso ao daemon e a [CLI Supabase](https://supabase.com/docs/guides/local-development/cli/getting-started) via npm como dependência de desenvolvimento local ou binário oficial. Use supabase start na raiz em ambiente descartável. O arquivo supabase/config.toml é só para desenvolvimento local. O workflow manual local-api.yml prepara uma pilha nova, aplica migrations e seed locais, cria quatro contas fictícias e usa o Mailpit local para verificar os links. O cliente de testes recebe somente a chave pública. Para repetir localmente, siga os comandos de local-api.yml em uma pilha vazia. Não aponte os testes para produção. Acesso ao socket Docker é necessário. Se o Mailpit estiver em outra porta, ajuste tests/api.ts. Nunca publique a saída com chaves da CLI.

## Supabase de produção

O projeto já recebeu as migrations e o seed pelo SQL Editor. Os itens de inicialização abaixo servem para referência. Antes de novas migrations, confira e concilie o histórico da CLI com a estrutura implantada. Nunca reaplique os scripts de criação em um banco já configurado.

1. Abra exclusivamente [yywpudrjkmcduomnnesd](https://supabase.com/dashboard/project/yywpudrjkmcduomnnesd). Confira tabelas e políticas preexistentes, faça backup e verifique cotas. O script espera nomes e buckets novos. Investigue conflitos antes de qualquer aplicação. Políticas permissivas anteriores em storage.objects podem abrir o acesso.
2. Após autorização, aplique em ordem os arquivos de supabase/migrations e depois supabase/seed.sql pelo SQL Editor no projeto confirmado. Alternativamente use supabase link --project-ref yywpudrjkmcduomnnesd, confira supabase db push --dry-run e aplique supabase db push --include-seed somente depois de revisar a prévia. Não há migração remota no CI.
3. Mantenha somente o provedor de e-mail, desative cadastro, acesso anônimo e demais provedores. Use SMTP próprio com remetente validado. Configure Site URL https://kmsem013.github.io/HQ-Club/ e redirects exatos para essa mesma URL e http://localhost:5173/HQ-Club/. Não use curingas.
4. No template Magic Link configure o link abaixo. O token é consumido por verifyOtp antes das rotas. Use o template com token_hash para abrir em outro navegador. O fallback com code PKCE depende do navegador que iniciou a solicitação. Verifique no celular e no desktop, inclusive token usado e expirado. A URL de callback é limpa antes das consultas. Evite encaminhar mensagens, URLs de callback e logs. Consulte a [documentação Auth](https://supabase.com/docs/guides/auth/auth-email-passwordless).

```html
<a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">Entrar no HQ Club</a>
```

5. Crie as três contas confirmadas manualmente no Auth com e-mails reais fora do Git. Copie os UUIDs correspondentes e substitua os marcadores no editor SQL privado. Os nomes de associação são fixos e independentes do nome de exibição.

```sql
insert into public.club_members(user_id,participant) values
 ('<UUID_KAIO>', 'Kaio'),
 ('<UUID_CAROLINE>', 'Caroline'),
 ('<UUID_NAYRA>', 'Nayra');
```

6. Teste envio e abertura nos três endereços. Em Perfil, cada pessoa pode escolher ou remover sua própria foto. As fotos preparadas, se disponíveis localmente, ficam em comics-local/Kaio.webp e comics-local/Caroline.webp. O script node scripts/photos.ts recria esses arquivos a partir de Downloads. Nayra usa inicial até escolher uma foto. Não exponha os e-mails em profiles.
7. Confira [preços e cotas](https://supabase.com/pricing), [limite por objeto](https://supabase.com/docs/guides/storage/uploads/file-limits) e [egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress). Meça o uso real e siga o README. O plano Free de referência tem 1 GB, limite de 50 MB e franquias separadas de 5 GB com e sem cache. Não habilite cobrança automaticamente. Para objeto maior é necessário limite compatível ou otimização expressamente aprovada.
8. Confira que buckets e catálogo estão privados, o usuário sem associação não lê dados, links assinados expiram e o progresso converge em duas sessões. Teste a opção de compartilhar em Android e iOS. A escolha do aplicativo de destino é do sistema operacional.

## GitHub Pages

Use [kmsem013/HQ-Club](https://github.com/kmsem013/HQ-Club). Em Settings → Pages selecione GitHub Actions. Em Settings → Secrets and variables → Actions → Variables configure VITE_SUPABASE_PUBLISHABLE_KEY com a chave pública sb_publishable_. A URL é fixa no workflow. Faça revisão do diff, confirme a ausência de arquivos privados com git status --short -uall e publique na main apenas com autorização. O pipeline executa a suíte e envia somente dist. A homologação local-api é manual e deve ser executada antes do lançamento. Confirme a recarga de https://kmsem013.github.io/HQ-Club/#/journey, worker, login e logout. Em caso de regressão do site, publique novamente o último commit estável.

## Backup e recuperação

Guarde dump criptografado do schema e dados, cópia separada dos três buckets e dos originais, mapa de associações protegido e inventário dos hashes. O backup do banco não recupera os binários. Teste recuperação em ambiente local isolado, restaurando UUIDs Auth antes das referências, migrations, dados, objetos e políticas. Confira SHA-256 e contagens antes de liberar acesso. Desative club_members.active e revogue sessões para retirar acesso. URLs já emitidas podem valer pelo tempo restante, e cópias já baixadas não podem ser revogadas.

Se a tela de entrada indicar configuração pendente, revise a variável e refaça a build. Se o e-mail não chegar, confira SMTP, limites, endereço confirmado e redirects. Para arquivo indisponível, confira o inventário, disponibilidade e caminhos privados. Em conflito de revisão, o progresso remoto prevalece. Para problemas em RAR ou PDF, confirme libarchive e Poppler atualizados e integridade do arquivo. Não contorne proteção por senha.
