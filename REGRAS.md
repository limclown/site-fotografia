# Limclown Fotografia

Este documento registra as decisões e regras usadas para criar o site pessoal de fotografia Limclown.

## Identidade e escopo

- Domínio principal [limclown.com.br](https://limclown.com.br) e contato pics@limclown.com.br.
- Projeto independente do Ticketrix, com repositório, equipe Vercel e projeto Supabase próprios.
- Arquivos locais em `D:\Sites\Site de fotos`.
- O site atende ao portfólio, à seleção de fotos pelos clientes e à entrega de originais. A primeira versão não inclui venda de fotos ou gestão financeira.

## Aparência e fotografias

- A referência visual é o perfil [@limclown](https://www.instagram.com/limclown/). A seleção inicial reúne música ao vivo, dança, cenas urbanas de Blumenau e natureza.
- O fundo é liso e escuro. A interface ajusta seu tom à cor predominante das fotos exibidas. As fotos aparecem em quadros próprios, com miniaturas e imagens ampliadas.
- A capa, as miniaturas, o portfólio, as galerias e a visualização ampliada usam cantos arredondados.
- Na capa, a foto do guitarrista preenche o quadro com recorte proporcional, priorizando as mãos e a guitarra. Na visualização ampliada, a foto aparece inteira.
- Títulos usam fonte serifada. Navegação, controles e legendas usam fonte sem serifa. O destaque violeta acompanha a iluminação colorida de parte do acervo.
- A capa permite trocar de ensaio pelas setas, pelas miniaturas ou pelo teclado. O portfólio oferece filtros por categoria.
- No celular, título, fotografia e controles se reorganizam verticalmente. O site respeita a preferência de movimento reduzido.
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
- O navegador cria uma prévia JPEG de até 1.600 pixels no lado maior. O original é armazenado separadamente no bucket privado.
- O link privado contém um código aleatório. No modo com seleção, quem possui o link pode ver as prévias e enviar uma seleção. A última seleção salva substitui a anterior até a confirmação pelo fotógrafo.
- Após confirmar a seleção, o fotógrafo envia as versões finais de cada foto ou usa os originais. O envio em lote associa arquivos selecionados pelo nome sem a extensão. A entrega só pode ser liberada quando todas as fotos escolhidas tiverem uma versão final.
- No modo de entrega direta, o fotógrafo envia as fotos prontas e libera a entrega. Nos dois modos, o mesmo link do cliente oferece downloads individuais e um ZIP com todas as fotos entregues.
- O fotógrafo pode editar o nome ou apagar a galeria. A exclusão desativa o link e remove fotos, prévias e registros relacionados. Se a remoção falhar, o painel permite tentar novamente.
- O fotógrafo pode revogar o link e gerar outro. URLs assinadas já emitidas podem funcionar por até uma hora.
- Publicar uma galeria no portfólio é uma ação explícita do fotógrafo. O público recebe as prévias. As fotos iniciais de `public/fotos` são públicas.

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
