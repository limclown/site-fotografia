# site-fotografia

Portfólio pessoal do Limclown, com seleção e entrega de fotos. O contato é pics@limclown.com.br.

## Prévia local

No Windows com Node 22 ou superior, abra `Abrir Limclown.cmd`. Também é possível executar `node dev.js` e acessar http://127.0.0.1:4173/. O painel local usa acesso direto e arquivos em `.local`. O servidor local só aceita conexões de loopback. Execute `node --test` para verificar as regras das galerias.

## Publicação

1. No projeto exclusivo do Limclown no Supabase, aplique os arquivos de `supabase/migrations` em ordem. Eles criam as galerias, fotos, seleções e o catálogo inicial. Crie o usuário do fotógrafo em Authentication com o endereço de contato e copie o UUID. Desative o cadastro público.
2. Importe este repositório na Vercel com a raiz do projeto no diretório principal. Defina as variáveis do servidor `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `OWNER_ID` (UUID do fotógrafo). O site usa arquivos de `public` e a função `api/gallery.js`.
3. Após publicar, vincule limclown.com.br e www.limclown.com.br. Verifique o login em /#painel e o acesso em outra sessão com uma galeria de teste.

As migrações são compatíveis com a versão anterior da API. A sincronização mantém os metadados das fotos e seleções em tabelas relacionadas. Alterações nas galerias devem ser feitas pelo painel.

## Uso

Em **Painel do fotógrafo**, crie uma galeria e escolha **Com seleção** ou **Entrega direta**. Adicione arquivos JPEG, PNG ou WebP de até 50 MB cada e compartilhe o link privado com o cliente.

Com seleção, o cliente escolhe as prévias no link. Confirme a escolha no painel e envie as versões finais, individualmente ou em lote pelo nome do arquivo, ou use os originais. Depois, libere a entrega no mesmo link. Na entrega direta, envie as fotos prontas e libere o link sem etapa de seleção. O cliente pode baixar fotos individuais ou todas em ZIP.

O painel permite editar o nome e apagar a galeria. A publicação no portfólio é independente e exibe as prévias. Ao revogar um link, URLs de imagens já emitidas podem continuar válidas por até uma hora.

A exibição escolhe automaticamente versões leves conforme a tela e a conexão. O visualizador usa prévias de até 1.280 pixels e evita baixar o original para exibição. No rodapé, **Economia de dados** mantém imagens menores. Os downloads mantêm os arquivos originais. Para galerias anteriores à geração das versões WebP, use **Otimizar exibição de fotos antigas** no painel.

As prévias de alta qualidade são geradas nas dimensões da imagem quando possível. Arquivos muito grandes ou navegadores sem suporte a WebP podem usar a prévia JPEG até a entrega. As variantes ocupam espaço adicional no armazenamento.

As miniaturas aparecem sem nomes ou legendas abaixo das fotos. Os downloads do cliente recebem nomes numerados.

Em **Painel do fotógrafo → Editar páginas do portfólio**, é possível alterar título, categoria, descrição, capa, ordem e visibilidade. O editor também cria páginas com fotos já publicadas. As galerias privadas permanecem independentes.

Em **Editar página → Enviar fotos do computador**, selecione uma ou várias fotos JPEG, PNG ou WebP de até 50 MB cada. Elas entram no editor da página. Use **Salvar página** para publicar. Os arquivos também ficam disponíveis no seletor de fotos do portfólio.

O botão **Excluir página** move qualquer página para a lixeira do portfólio. A página deixa de aparecer no site e pode ser restaurada pelo painel. As fotos e galerias de origem são preservadas.

As variantes do acervo estático estão em `public/fotos/responsivas`. Para regenerá-las após alterar os arquivos de `public/fotos`, instale o Playwright no ambiente de desenvolvimento e execute `node scripts/build-photo-variants.mjs`. No Windows, o script usa o Edge instalado.

O acervo inicial usa fotos do perfil [@limclown](https://www.instagram.com/limclown/). Galerias publicadas pelo painel aparecem junto à seleção inicial. Os critérios visuais, as fontes e as regras do sistema estão em [REGRAS.md](REGRAS.md).
