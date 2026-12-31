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

O acervo inicial usa fotos do perfil [@limclown](https://www.instagram.com/limclown/). Galerias publicadas pelo painel aparecem junto à seleção inicial. Os critérios visuais, as fontes e as regras do sistema estão em [REGRAS.md](REGRAS.md).
