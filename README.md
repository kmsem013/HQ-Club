# HQ Club · The Hickman Collection

Clube de leitura de histórias em quadrinhos para Kaio, Caroline e Nayra. A aplicação usa React, Vite e Supabase privado. Este repositório contém código e metadados. As edições e fotos ficam fora do Git.

## Desenvolvimento

Use Node 24.12+ ou 26, npm, libarchive com bsdtar, Poppler com pdfinfo e pdftoppm e Chromium. Em Ubuntu, instale libarchive-tools e poppler-utils. Em Arch, instale libarchive e poppler. O importador usa a saída longa de bsdtar em C.UTF-8. Rode os comandos na raiz em Linux.

```sh
npm ci
cp -n .env.example .env.local
npm run dev
```

## Verificação

```sh
npm run lint
npm run typecheck
npm run comics:validate
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

O Playwright usa Chromium do sistema quando presente. A build isolada .e2e utiliza respostas HTTP de teste e arquivos sintéticos. A build de entrega sai em dist. Com inventário privado já preparado, CHECK_LOCAL_BOOK=yes npm run test:e2e também lê a primeira edição local. Não use a opção com arquivos sem autorização. Para o teste real de API local, veja [implantação](docs/DEPLOYMENT.md).

## Operação do acervo

Mantenha os originais em ambiente privado. Reconhecimento automático apenas para a convenção exata de pastas e nomes da coleção, como Novos Vingadores/Novos_Vingadores_01.cbr. O importador lê a assinatura, ignora a extensão para escolher o decodificador e preserva a ordem natural. Para outros nomes, use comics-local/map.json. O campo cover é um índice a partir de zero, após ordenação. Sem ele, usa FrontCover do ComicInfo.xml ou a primeira imagem. Uma associação explícita prevalece sobre a pasta. Escolha apenas arquivos locais confiáveis.

```json
{"new-avengers-2013-001":{"file":"comics-local/edicao-1.pdf","cover":0}}
```

```sh
npm run comics:scan
npm run comics:capacity
npm run comics:import -- --dry-run
npm run comics:sync -- --dry-run --acts=1,2 --free-eligible
```

scan e as simulações leem e convertem sem gravação ou rede. capacity prepara derivados e inventory.json ignorados pelo Git e atualiza [STORAGE_REPORT](docs/STORAGE_REPORT.md). O uso remoto é opcional com --remote --authorized. A simulação considera Free vazio. --free-eligible exclui objetos maiores que 50 MB, sem recompressão. Não garante espaço. O importador processa um livro por vez. Qualquer erro bloqueia a publicação do lote. Os ausentes permanecem pendentes. As séries têm IDs permanentes e o seed é repetível.

Para enviar, confirme direitos e orçamento. Use uma sessão de terminal privada e injete SUPABASE_SERVICE_ROLE_KEY apenas no processo local de administração. Informe STORAGE_BYTES, OBJECT_BYTES, ORG_USED_BYTES e EGRESS_LEFT_BYTES em bytes inteiros, considerando todos os projetos da organização, o menor limite aplicável por arquivo e a franquia não cacheada ainda livre. Não inclua esses valores em arquivos rastreados. Para operações de escrita, use somente um operador por vez. Confira o destino e as cotas antes de remover --dry-run.

```sh
npm run comics:capacity -- --remote --authorized
npm run comics:import -- --authorized --acts=1,2 --free-eligible
npm run comics:sync -- --authorized --ids=new-avengers-2013-001 --replace
```

O upload usa os mesmos controles para import e sync. Omitir --acts e --ids seleciona todas as edições encontradas. Mesma versão íntegra por metadados e tamanho é ignorada. Arquivo diferente exige --replace. Mudanças na contagem também exigem --confirm-page-map e comics-local/pages.json, por exemplo {"new-avengers-2013-001":[1,3,4]} para migrar três páginas antigas para quatro novas. Cada posição antiga recebe a página nova, começando em 1, em ordem não decrescente. A transação recusa colisão de marcadores e preserva o livro ativo em caso de erro. A leitura do objeto enviado para verificar o hash consome tráfego.

Para rodar a coleção, guarde backup e use comics:sync com --authorized --ids=ID --retire para retirar a disponibilidade, preservando o histórico. Depois de revisar os objetos, execute separadamente com --authorized --ids=ID --clean para apagar derivados órfãos daquele ID nos buckets. A limpeza é irreversível. Os originais devem continuar presentes localmente. Reimporte para reativar. Nunca remova os registros do catálogo.

## Guias

- [Arquitetura, limites e segurança](docs/ARCHITECTURE.md)
- [Ordem editorial](docs/READING_ORDER.md)
- [Publicação, contas, backup e solução de problemas](docs/DEPLOYMENT.md)
- [Critérios, testes e pendências](docs/IMPLEMENTATION_STATUS.md)
- [Licenças](THIRD_PARTY_NOTICES.md)

### Atalhos e cache do leitor

Toque nos quartos laterais para virar a página ou no centro para alternar os controles. Com zoom acima de 100%, use as setas para navegar e arraste para ler. Duplo toque alterna o zoom. Espaço avança, Shift+Espaço volta, Home e End vão aos extremos, F alterna tela cheia quando disponível e B alterna o marcador. Clique no contador para escolher a página. Em paisagem e modo duplo, ajuste o deslocamento em Preferências. O ajuste vale para a edição aberta.

Em Notas ou Clube, alterne entre diário e conversa da página. O contador soma curtidas de outros leitores em comentários liberados da edição. O pré-carregamento manual aparece a partir de 80% quando existe outra edição disponível. Ele consome tráfego e pode ser cancelado. A primeira leitura em cada dispositivo continua exigindo download.

### WebP opcional

```sh
npm run comics:scan -- --optimize-webp --max-height 1800 --quality 82
npm run comics:import -- --dry-run --optimize-webp --max-height 1800 --quality 82
```

Sem a opção, o conteúdo das imagens segue o fluxo original. A conversão é com perdas, preserva a proporção e não amplia páginas pequenas. Confira letras pequenas e páginas duplas antes de substituir edições. A simulação estima o lote com armazenamento vazio. Para migrar um acervo ocupado, confira espaço livre e tráfego, substitua em pequenos lotes e só remova versões antigas depois de validar as novas. Repita os parâmetros em cada operação. Não use a capacidade final como estimativa de espaço durante a troca.
