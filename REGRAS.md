# Limclown Fotografia

Este documento registra as decisões e regras usadas para criar o site pessoal de fotografia Limclown.

## Publicação e rollback

- O usuário autoriza o deploy das alterações deste projeto sem nova solicitação de permissão. Após revisar o mapa e passar pelas verificações e testes, publique pela branch `main` e confira a versão no domínio do Limclown.
- Preserve os deployments anteriores na Vercel para permitir rollback. O usuário informará quando quiser um rollback. Não reverta uma publicação por iniciativa própria.

## Manutenção do mapa

- A cada alteração no site, revise o arquivo local `MAPA-DO-SITE.md`, incluindo os fluxogramas, rotas e ações afetados. O mapa permanece fora do Git e da publicação.
- Após revisar, execute `npm run mapa:atualizar` e `npm run mapa:verificar`. O build da Vercel verifica a impressão digital dos arquivos monitorados e bloqueia a publicação quando ela estiver desatualizada.

## Identidade e escopo

- Domínio principal [limclown.com.br](https://limclown.com.br) e contato pics@limclown.com.br.
- O ícone próprio do Limclown usa um L claro e um ponto violeta sobre fundo escuro. O SVG, o favicon e o ícone de atalho pertencem a este projeto.
- Projeto independente do Ticketrix, com repositório, equipe Vercel e projeto Supabase próprios.
- Arquivos locais em `D:\Sites\Site de fotos`.
- O site atende ao portfólio, à seleção de fotos pelos clientes e à entrega de originais. A primeira versão não inclui venda de fotos ou gestão financeira.

## Aparência e fotografias

- A referência visual é o perfil [@limclown](https://www.instagram.com/limclown/). A seleção inicial reúne música ao vivo, dança, cenas urbanas de Blumenau e natureza.
- O fundo é liso e escuro. A interface ajusta seu tom à cor predominante das fotos exibidas. As fotos aparecem em quadros próprios, com miniaturas e imagens ampliadas.
- A capa, as miniaturas e os quadros do portfólio usam cantos arredondados. Os quadros da capa, do portfólio, das galerias e das miniaturas abaixo da capa acompanham a proporção da imagem, sem faixas internas laterais, superiores ou inferiores. A visualização ampliada preserva todos os cantos da imagem.
- A capa mostra a foto inteira por padrão. O fotógrafo pode escolher um recorte para o início no visualizador de enquadramento. O portfólio, as miniaturas, as galerias e a ampliação mostram a foto inteira.
- Títulos usam fonte serifada. Navegação, controles e legendas usam fonte sem serifa. O destaque violeta acompanha a iluminação colorida de parte do acervo.
- A capa permite trocar de ensaio pelas setas, pelas miniaturas ou pelo teclado. O portfólio oferece filtros por categoria.
- O fotógrafo pode arrastar as capas ou usar as setas em Editar páginas do portfólio e publicar com Salvar ordem. Páginas ocultas continuam no painel e as excluídas ficam na lixeira.

### Agenda e atendimento

- O cliente aceita todas as regras ao solicitar a data, incluindo a condição de não devolução da entrada em caso de cancelamento pelo contratante, preservados os direitos legais e a proporcionalidade. O fotógrafo informa apenas o valor ao confirmar. A entrada é de 30% e o saldo vence até o início da cobertura. O fotógrafo verifica o pagamento antes de confirmar a data.
- As regras exibidas e a versão dos termos ficam em `public/contract.js`. Ao revisar os termos, preserve a versão anterior para os contratos já aceitos.

- Em Contato, o cliente escolhe o dia e informa nome, e-mail obrigatório, telefone opcional e detalhes do ensaio. O calendário considera o horário de Brasília.
- Depois de salvar o pedido, envie ao fotógrafo o link do painel e ao cliente o link privado da conversa. Avise o cliente por e-mail quando o fotógrafo enviar uma mensagem. O texto da conversa fica no site.
- O pedido fica pendente até o fotógrafo confirmar o dia em Agenda e mensagens. Dias confirmados ou bloqueados ficam cinza, riscados e indisponíveis. O cancelamento retira o acesso do cliente e libera a data automaticamente, preservando outras reservas e bloqueios manuais.
- O cliente pode cancelar seu pedido pendente ou confirmado pelo link privado, após confirmar a ação. O fotógrafo recebe aviso por e-mail quando disponível e avalia a liberação da data e eventuais restituições conforme as regras legais.
- O painel separa pedidos ativos e cancelados em abas, preservando o histórico dos cancelamentos para o fotógrafo.
- O chat aceita um comprovante por envio, com legenda opcional. A API protege os arquivos e as novas mensagens, confere a integridade antes da entrega e restringe o acesso ao pedido. A interface exibe tipo e tamanho. O fotógrafo confere o pagamento separadamente.
- A resposta é enviada na conversa interna. O cliente guarda o link privado para acompanhar o pedido. O banco guarda apenas o resumo criptográfico do código de acesso. A agenda pública exibe somente as datas ocupadas.
- No celular, título, fotografia e controles se reorganizam verticalmente. O site respeita a preferência de movimento reduzido.
- A exibição escolhe versões WebP de até 640 ou 1.280 pixels conforme a tela, a conexão e a preferência de economia de dados do navegador. O visualizador usa prévias e não solicita o original automaticamente.
- Quando o navegador informa a conexão, a interface considera a velocidade e a economia de dados. Sem essa informação, escolhe a prévia pelo tamanho da tela. As fotos fora da área visível carregam sob demanda. A interface evita baixar uma segunda versão de uma foto já exibida.
- O arquivo enviado é preservado para download. Para prévias, o site gera versões WebP quando o navegador consegue processá-las. O painel oferece otimização das fotos antigas.
- As fotos aparecem sem nomes ou legendas abaixo das miniaturas. As descrições acessíveis ficam nos atributos das imagens. Os downloads individuais e o ZIP usam nomes numerados. Os nomes originais ficam disponíveis apenas para o processamento interno do fotógrafo.
- As fotos iniciais são arquivos locais em `public/fotos`. As galerias apresentam descrições e links para os posts de origem disponíveis.

### Fontes da seleção inicial

| Arquivo | Post de origem |
| --- | --- |
| guitarra.jpg | Print fornecido pelo usuário, recortado para retirar os controles do Instagram |
| palco.jpg | [DXh6E-hjhpt](https://www.instagram.com/limclown/p/DXh6E-hjhpt/) |
| box.webp | [DOKOc9hjlCC](https://www.instagram.com/limclown/p/DOKOc9hjlCC/) |
| danca.jpg | [DQpRqtDjtmw](https://www.instagram.com/limclown/p/DQpRqtDjtmw/) |
| blumenau.jpg | [DXhv5kADzre](https://www.instagram.com/limclown/p/DXhv5kADzre/) |
| flores.webp | [DLkatP-OmEw](https://www.instagram.com/limclown/p/DLkatP-OmEw/) |

## Galerias e clientes

- O fotógrafo entra em `/#painel` com a conta cadastrada no Supabase Auth. O servidor valida o UID configurado em `OWNER_ID`.
- Uma nova galeria começa privada. O fotógrafo informa título e categoria, escolhe entre seleção e entrega direta e envia JPEG, PNG ou WebP de até 50 MB por arquivo.
- O navegador cria uma prévia JPEG de até 1.600 pixels no lado maior e versões WebP para exibição. O original é armazenado separadamente no bucket privado. Fotos muito grandes ou navegadores sem suporte à geração WebP podem ficar apenas com a prévia JPEG até a entrega.
- O link privado contém um código aleatório. No modo com seleção, quem possui o link pode ver as prévias e enviar uma seleção. A última seleção salva substitui a anterior até a confirmação pelo fotógrafo.
- Após confirmar a seleção, o fotógrafo envia as versões finais de cada foto ou usa os originais. O envio em lote associa arquivos selecionados pelo nome sem a extensão. A entrega só pode ser liberada quando todas as fotos escolhidas tiverem uma versão final.
- No modo de entrega direta, o fotógrafo envia as fotos prontas e libera a entrega. Nos dois modos, o mesmo link do cliente oferece downloads individuais e um ZIP com todas as fotos entregues.
- O fotógrafo pode editar o nome ou apagar a galeria. A exclusão desativa o link e remove fotos, prévias e registros relacionados. Se a remoção falhar, o painel permite tentar novamente.
- O fotógrafo pode revogar o link e gerar outro. URLs assinadas já emitidas podem funcionar por até uma hora.
- Publicar uma galeria no portfólio é uma ação explícita do fotógrafo. O público recebe as prévias. As fotos iniciais de `public/fotos` são públicas.

## Edição do portfólio

- O fotógrafo acessa **Editar páginas do portfólio** no painel. Pode alterar título, categoria, descrição, ordem e visibilidade, criar páginas e escolher fotos já disponíveis no portfólio.
- O fotógrafo organiza as fotos de cada página arrastando as miniaturas ou usando as setas. Ao definir a capa, ela passa à posição 1 e as demais mantêm sua ordem relativa. A capa escolhida permanece em primeiro lugar até a seleção de outra. Na ausência de escolha, a primeira foto serve de capa. A descrição acessível é usada por leitores de tela. Miniaturas não exibem legendas abaixo.
- O editor mostra a prévia de cada foto. Quando faltam versões reduzidas, o painel pode usar o original como último recurso, com carregamento sob demanda.
- Em **Enquadrar**, o fotógrafo seleciona a área da capa, confere a prévia no desktop ou celular e aplica o ajuste. **Salvar página** publica o recorte para aquela foto naquela página. **Restaurar imagem inteira** remove o recorte. Os arquivos originais permanecem intactos.
- O fotógrafo pode enviar fotos diretamente ao editor de uma página, em JPEG, PNG ou WebP de até 50 MB cada. O original é preservado e as versões de exibição são geradas no envio. A foto só aparece ao público depois que a página é salva e está visível.
- A edição do portfólio preserva os arquivos e as galerias privadas. Se uma galeria deixar de ser pública, suas fotos deixam de aparecer nas páginas que as referenciam.
- O fotógrafo pode restaurar a versão original de uma página de origem.
- Qualquer página pode ser movida para a lixeira do portfólio e restaurada pelo painel. A exclusão retira a página pública e preserva suas fotos e galerias de origem.

## Banco e segurança

- O banco PostgreSQL e o armazenamento usam o projeto Supabase `limclown-fotos`. As migrações estão em `supabase/migrations` e devem ser aplicadas em ordem.
- `portfolio_albums` e `portfolio_photos` guardam os títulos, a ordem, as descrições e as referências aos arquivos públicos do acervo inicial.
- `galleries` guarda os dados das galerias privadas. `gallery_photos`, `gallery_selections` e `gallery_finals` registram fotos, escolhas e versões finais. Uma função sincroniza fotos e escolhas com os campos JSON da galeria para manter versões anteriores compatíveis.
- As tabelas usam RLS e bloqueiam acesso direto dos papéis anônimo e autenticado. A API do servidor executa as operações autorizadas. Use o painel do fotógrafo para alterar galerias e seleções.
- O bucket `pics` é privado. A API emite URLs assinadas para prévias e originais conforme a operação.
- A chave de servidor fica em `SUPABASE_SECRET_KEY` na Vercel. A URL fica em `SUPABASE_URL` e o UID em `OWNER_ID`. Nenhuma chave ou senha deve entrar no Git.
- O contato do site abre o cliente de e-mail com o endereço pics@limclown.com.br. O domínio preserva os registros de e-mail da Zoho.

## Desenvolvimento e publicação

- `public/` contém a interface e as fotos públicas. `api/gallery.js` integra a API ao Supabase. `lib/gallery.js` contém as regras de acesso e operações das galerias. `api/archive.js` disponibiliza o ZIP das fotos entregues.
- `dev.js` oferece um simulador local em `127.0.0.1:4173`. Dados de demonstração ficam em `.local/` e são ignorados pelo Git.
- No Windows, abra `Abrir Limclown.cmd` para iniciar a prévia. Execute `node --test` para testar as regras de acesso.
- A Vercel publica a branch `main` do [repositório](https://github.com/limclown/site-fotografia). Após publicar, confira HTTPS, carregamento das fotos, login e acesso à galeria em outra sessão.
