# site-fotografia

Portfólio pessoal do Limclown, com seleção e entrega de fotos. O contato é pics@limclown.com.br.

O mapa do site é mantido localmente em `MAPA-DO-SITE.md`, fora do Git e da publicação. Revise-o a cada alteração. Depois execute `npm run mapa:atualizar` e `npm run mapa:verificar`. O build confere a impressão digital dos arquivos em `SITE-SOURCE.sha256` sem precisar do mapa.

## Forma de trabalho no Limclown

- Execute as tarefas com **gpt-6-luna** no nível Máximo (`max`). Verifique o resultado com **gpt-6.2-sol** no nível Médio (`medium`). Registre qualquer etapa que o ambiente impedir.
- Trabalhe em `D:\Sites\Site de fotos`, com os arquivos temporários em `.local`. Use apenas o repositório `limclown/site-fotografia` e os projetos exclusivos do Limclown.
- Teste o fluxo alterado, publique pela branch `main` e confira a versão no domínio do Limclown.
- Quando restar cerca de 2% do contexto ou da cota de tokens, registre em `RETOMAR.md` na raiz do projeto um prompt com o pedido, o estado local, a versão publicada, os testes, os bloqueios e o próximo passo. Omita credenciais, códigos e links privados. Pause até a cota retornar a 100%. Se o ambiente não mostrar os percentuais, informe a limitação e peça ao usuário que sinalize a renovação.

## Prévia local

No Windows com Node 22 ou superior, abra `Abrir Limclown.cmd`. Também é possível executar `node dev.js` e acessar http://127.0.0.1:4173/. O painel local usa acesso direto e arquivos em `.local`. O servidor local só aceita conexões de loopback. Execute `node --test` para verificar as regras das galerias.

## Publicação

1. No projeto exclusivo do Limclown no Supabase, aplique os arquivos de `supabase/migrations` em ordem. Eles criam as galerias, fotos, seleções e o catálogo inicial. Crie o usuário do fotógrafo em Authentication com o endereço de contato e copie o UUID. Desative o cadastro público.
2. Importe este repositório na Vercel com a raiz do projeto no diretório principal. Defina as variáveis do servidor `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `OWNER_ID` (UUID do fotógrafo). O site usa arquivos de `public` e a função `api/gallery.js`.
3. Após publicar, vincule limclown.com.br e www.limclown.com.br. Verifique o login em /#painel e o acesso em outra sessão com uma galeria de teste.

As migrações são compatíveis com a versão anterior da API. A sincronização mantém os metadados das fotos e seleções em tabelas relacionadas. Alterações nas galerias devem ser feitas pelo painel.

## Códigos por e-mail

O painel oferece acesso por senha ou por código de uso único. Após digitar o e-mail do fotógrafo, use **Receber código por e-mail**. O servidor verifica o proprietário e o endereço confirmado, pede o código ao Supabase e envia pela Zoho. O Supabase valida o código e controla a validade. A migração `20270101010000_login_email.sql` registra somente o horário do último pedido e limita o envio a um por minuto.

Ao criar uma galeria ou revogar o link, o site envia o código atual e o link privado para **pics@limclown.com.br**. **Reenviar código para mim** repete o envio preservando o link. Se a Zoho falhar, a galeria fica salva e o painel permite copiar o link. Os códigos de autenticação da conta Zoho são administrados pela própria Zoho.

## Conversa e comprovantes

O cliente e o fotógrafo podem anexar um PDF, JPG, PNG ou WebP de até 3 MB por envio. Quem tem o link privado pode ler a conversa e baixar os arquivos. Após o cancelamento, só o fotógrafo pode consultar o histórico. Os avisos de resposta por e-mail omitem o documento e o texto do chat.

A API cria o bucket privado `booking-receipts` com a credencial do servidor. Faça backup desse bucket junto com o banco e a chave. No simulador, os arquivos do chat existem apenas em memória.

O servidor cifra as novas mensagens e os documentos com AES-256-GCM, com chaves derivadas por pedido e finalidade. A compactação sem perdas só é usada se reduzir o tamanho. O SHA-256 fica no registro cifrado para verificar o original antes da entrega. A conversa guarda a sequência de envio e uma referência compacta. Textos que excedem a coluna depois da cifra ficam no mesmo armazenamento privado. Mensagens antigas continuam legíveis no formato anterior.

Configure `RECEIPT_ENCRYPTION_KEY` no servidor com pelo menos 32 bytes aleatórios codificados em base64 e guarde uma cópia segura. Na ausência dessa variável, a chave secreta do Supabase é usada como origem. Preserve a origem usada na primeira gravação. Antes de trocar a credencial do Supabase nessa configuração, fixe o valor anterior em `RECEIPT_ENCRYPTION_KEY`. Mudar a origem exige migrar os registros e arquivos existentes.

## Avisos da agenda

A migração `20270102060000_identificacao_contratante.sql` deve ser aplicada no projeto Supabase do Limclown antes da publicação desta versão. Após a confirmação da reserva, o cliente recebe um aviso por e-mail e pode informar ou corrigir CPF e endereço residencial no link privado. Os dados são cifrados com a mesma origem de chave descrita acima. O painel autenticado do fotógrafo permite consultá-los. Pedidos de acesso, correção ou exclusão devem ser tratados pelo contato pics@limclown.com.br, considerando as obrigações legais de retenção.

As regras de cobertura de eventos e baladas são aceitas ao marcar a caixa no formulário. O pedido guarda horário, versão e dados técnicos disponíveis do aceite. O fotógrafo pode consultar o registro no painel. Aceites antigos podem não ter dados técnicos. O fotógrafo informa o valor na confirmação, com entrada calculada em 30%. O cliente envia o comprovante e o fotógrafo verifica o pagamento antes de confirmar a data. As migrações `20270102020000_aceite_regras_agendamento.sql` e `20270102050000_evidencia_aceite.sql` devem ser aplicadas no Supabase antes de publicar esta versão.

Pelo link privado da conversa, o cliente pode cancelar um pedido pendente ou confirmado. O site solicita confirmação, encerra o acesso do cliente e avisa o fotógrafo por e-mail. O cancelamento libera a data automaticamente, preservando outras reservas e bloqueios manuais. Eventuais restituições são avaliadas pelo fotógrafo conforme as regras e a legislação.

Na agenda do fotógrafo, as abas **Ativos** e **Cancelados** separam os pedidos e mantêm o histórico acessível.

Use **Verificar e-mail** na agenda para testar a autenticação da Zoho sem enviar mensagens. Para confirmar a entrega, confira o recebimento dos avisos em um agendamento autorizado.

Em **Disponibilidade**, selecione dias em um ou mais meses e confirme o bloqueio em lote. Se um deles já estiver ocupado, o lote inteiro será recusado. O cliente solicita um dia por pedido.

Ao cancelar um pedido, o link do cliente perde o acesso. O fotógrafo pode ler o histórico no painel. A migração `20270102030000_liberar_datas_canceladas.sql` remove o bloqueio automático de cancelamento e libera bloqueios antigos identificados como gerados pelo cancelamento. **Liberar dia** continua disponível para bloqueios manuais.

Na Vercel, configure `ZOHO_SMTP_PASSWORD` como segredo de produção com a senha de aplicativo de `pics@limclown.com.br`. O servidor usa a porta 465 com TLS e o host `smtp.zoho.com`. Se o painel da conta indicar outro servidor, defina `ZOHO_SMTP_HOST` com o host informado pela Zoho. Publique novamente após salvar as variáveis.

O fotógrafo recebe o link do pedido e o cliente recebe o link privado da conversa. A cada resposta do fotógrafo, o cliente recebe um aviso para consultar a conversa. Se o envio falhar, a solicitação ou mensagem continua salva e o site avisa quem a enviou.

## Uso

Em **Painel do fotógrafo**, crie uma galeria e escolha **Com seleção** ou **Entrega direta**. Adicione arquivos JPEG, PNG ou WebP de até 50 MB cada e compartilhe o link privado com o cliente.

Com seleção, o cliente escolhe as prévias no link. Confirme a escolha no painel e envie as versões finais, individualmente ou em lote pelo nome do arquivo, ou use os originais. Depois, libere a entrega no mesmo link. Na entrega direta, envie as fotos prontas e libere o link sem etapa de seleção. O cliente pode baixar fotos individuais ou todas em ZIP.

O painel permite editar o nome e apagar a galeria. A publicação no portfólio é independente e exibe as prévias. Ao revogar um link, URLs de imagens já emitidas podem continuar válidas por até uma hora.

A exibição escolhe automaticamente versões leves conforme a tela, a conexão e a preferência de economia de dados do navegador. O visualizador usa prévias de até 1.280 pixels e evita baixar o original para exibição. Os downloads mantêm os arquivos originais. Para galerias anteriores à geração das versões WebP, use **Otimizar exibição de fotos antigas** no painel.

As prévias de alta qualidade são geradas nas dimensões da imagem quando possível. Arquivos muito grandes ou navegadores sem suporte a WebP podem usar a prévia JPEG até a entrega. As variantes ocupam espaço adicional no armazenamento.

As miniaturas aparecem sem nomes ou legendas abaixo das fotos. Os downloads do cliente recebem nomes numerados.

Em **Painel do fotógrafo → Editar páginas do portfólio**, é possível alterar título, categoria, descrição, capa, ordem e visibilidade. O editor também cria páginas com fotos já publicadas. As galerias privadas permanecem independentes.

Use **Enquadrar** em cada foto para selecionar a área exibida na capa do início. O visualizador permite arrastar a seleção, redimensioná-la e conferir a prévia em desktop e celular. Aplique o ajuste e salve a página. O portfólio, as miniaturas, as galerias e a ampliação continuam mostrando a foto inteira. **Restaurar imagem inteira** remove o recorte. O arquivo original permanece intacto.

Em **Editar página → Enviar fotos do computador**, selecione uma ou várias fotos JPEG, PNG ou WebP de até 50 MB cada. Elas entram no editor da página. Use **Salvar página** para publicar. Os arquivos também ficam disponíveis no seletor de fotos do portfólio.

O botão **Excluir página** move qualquer página para a lixeira do portfólio. A página deixa de aparecer no site e pode ser restaurada pelo painel. As fotos e galerias de origem são preservadas.

As variantes do acervo estático estão em `public/fotos/responsivas`. Para regenerá-las após alterar os arquivos de `public/fotos`, instale o Playwright no ambiente de desenvolvimento e execute `node scripts/build-photo-variants.mjs`. No Windows, o script usa o Edge instalado.

O acervo inicial usa fotos do perfil [@limclown](https://www.instagram.com/limclown/). Galerias publicadas pelo painel aparecem junto à seleção inicial. Os critérios visuais, as fontes e as regras do sistema estão em [REGRAS.md](REGRAS.md).
