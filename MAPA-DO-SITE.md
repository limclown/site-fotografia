# Mapa do site Limclown

Este mapa descreve as páginas, os caminhos do fotógrafo e do cliente e a comunicação com a API. As rotas usam fragmentos após o endereço principal. Os valores entre sinais de menor e maior representam identificadores privados.

<!-- site-source-sha256: 245f1c55656070d0e0f6bd466b9a06937c45781fe3a68394e74975524409f887 -->

## Navegação

Em todas as telas, inclusive no visualizador e no painel, o site cancela a abertura do menu de contexto do navegador. Os botões de download continuam disponíveis nas entregas liberadas.

| Rota | Acesso e finalidade |
| --- | --- |
| `#inicio` ou endereço sem fragmento | Público, capa e destaques |
| `#portfolio` | Público, páginas e filtros do portfólio |
| `#ensaio`/identificador | Público, fotos do ensaio; aceita também índices antigos |
| `#contato` | Público, calendário e pedido de agendamento |
| `#termos-de-contratacao` | Leitura dos termos e aceite do agendamento ou de pedido pendente |
| `#conversa`/acesso | Cliente, conversa privada do pedido |
| `#conversa` | Entrada manual para o link privado |
| `#cliente` | Entrada do código de uma galeria |
| `#galeria`/código | Cliente, seleção ou entrega da galeria |
| `#painel` | Fotógrafo, acesso e gestão das galerias |
| `#editar-galeria/ID` | Fotógrafo, ordenação das fotos de uma galeria em largura total |
| `#novo` | Fotógrafo, criação de galeria |
| `#portfolio-editor` | Fotógrafo, edição e organização do portfólio |
| `#agenda` | Fotógrafo, pedidos e disponibilidade |
| `#pedido`/id | Fotógrafo, detalhes e conversa do pedido |

Uma rota desconhecida abre a entrada de código do cliente. Os dados privados exigem autorização na API mesmo quando a rota é aberta diretamente.

```mermaid
flowchart TD
  Home["Início"] --> Portfolio["Portfólio"]
  Portfolio --> Essay["Ensaio"]
  Home --> Contact["Contato"]
  Home --> Client["Área do cliente"]
  Client --> Gallery["Galeria por código"]
  Contact --> Request["Pedido de agendamento"]
  Request --> Conversation["Conversa privada"]
  Home --> Panel["Painel do fotógrafo"]
  Panel --> New["Nova galeria"]
  Panel --> Editor["Editor do portfólio"]
  Panel --> Calendar["Agenda"]
  Calendar --> Order["Pedido e conversa"]
```

## Acesso do fotógrafo

```mermaid
flowchart TD
  A["Abrir painel"] --> B{"Sessão válida?"}
  B -->|Sim| C["Gestão do fotógrafo"]
  B -->|Não| D{"Forma de acesso"}
  D -->|Senha| E["Validar acesso ao proprietário"]
  D -->|Código por e-mail| F["Verificar endereço do fotógrafo"]
  F -->|Autorizado| G["Solicitar código ao Supabase e enviar pela Zoho"]
  F -->|Recusado| K["Registrar tentativa e avisar o fotógrafo"]
  G --> H["Informar código recebido"]
  H --> I["Validar código no Supabase"]
  E --> J["Validar proprietário"]
  I --> J
  J -->|Autorizado| C
  J -->|Recusado| K
  K --> D
```

O código de login é enviado ao endereço do fotógrafo, com limite de um por minuto. Pedidos de acesso recusados recebem uma confirmação pública uniforme. Somente uma sessão válida do proprietário abre o painel. As recusas e falhas operacionais são registradas no banco sem senhas ou códigos. O fotógrafo recebe avisos de recusas no endereço cadastrado, limitados a um a cada cinco minutos. A verificação de e-mail do painel testa a autenticação SMTP sem enviar mensagem.

Os e-mails de acesso, galeria, agendamento e resposta usam o modelo de `lib/email-layout.js`. Cada envio inclui HTML e texto simples. O cabeçalho usa a marca em texto. As mensagens exibem a data, o código ou o botão de acesso em HTML, sem fotos nem imagens externas. O fotógrafo acessa o pedido no painel e o cliente recebe o link privado da conversa. O aviso de resposta orienta o cliente a abrir o primeiro e-mail.

## Galerias de seleção e entrega

```mermaid
flowchart TD
  A["Fotógrafo cria galeria privada"] --> B{"Modo escolhido"}
  B -->|Com seleção| C["Enviar prévias"]
  C --> D["Cliente abre link e escolhe fotos"]
  D --> E["Cliente salva seleção"]
  E --> F["Fotógrafo confirma"]
  F --> G["Enviar finais ou usar originais"]
  G --> H["Liberar entrega"]
  B -->|Entrega direta| I["Enviar fotos prontas"]
  C --> M["Editar galeria"]
  I --> M
  H --> M
  M --> N["Arrastar as fotos ou usar setas"]
  N --> O{"Salvar ordem com a lista atual?"}
  O -->|Sim| P["Atualizar a ordem do cliente e da entrega"]
  O -->|Galeria alterada| Q["Recarregar e revisar fotos"]
  Q --> M
  I --> H
  H --> J["Mesmo link permite baixar fotos e ZIP"]
  A --> K["Enviar código e link ao fotógrafo"]
  K -->|Falha de e-mail| L["Galeria permanece salva e link pode ser copiado"]
```

Em **Editar galeria**, o fotógrafo vê uma galeria por vez e pode ampliar cada foto. **Salvar ordem** exige a lista completa e mantém as seleções e as fotos finais vinculadas aos originais. A entrega numera os arquivos do ZIP na ordem salva. Uma página do portfólio com edição própria conserva a sequência definida pelo fotógrafo.

O fotógrafo pode alterar nome e categoria, revogar o link, reenviar o código e apagar a galeria. A revogação gera outro código. A exclusão desativa o acesso e remove os arquivos relacionados. A publicação no portfólio exige uma ação explícita.

## Fotos e economia de dados

```mermaid
flowchart TD
  A["Selecionar JPEG PNG ou WebP"] --> B["Preparar original e versões de exibição"]
  B --> C["Enviar ao armazenamento privado"]
  C --> D["Registrar foto na galeria ou no portfólio"]
  D --> E["API autoriza prévias"]
  E --> F{"Tela e conexão"}
  F -->|Menor consumo| G["Versão pequena"]
  F -->|Tela ou conexão adequada| H["Versão maior"]
  G --> I["Exibir sob demanda"]
  H --> I
  I --> J["Download autorizado usa original"]
```

As fotos têm bordas arredondadas e não exibem nomes nas miniaturas. O navegador escolhe versões conforme a tela e os sinais de conexão disponíveis. URLs assinadas expiram em até uma hora. O ZIP consulta a entrega autorizada e transmite os arquivos originais.

## Editor do portfólio

```mermaid
flowchart TD
  A["Painel do fotógrafo"] --> B["Editar páginas do portfólio"]
  B --> C["Criar ou editar página"]
  C --> D["Escolher fotos disponíveis ou enviar novas"]
  D --> E["Ordenar fotos na grade de largura total por arraste ou setas e escolher capa"]
  E --> F["Editar título categoria e descrição"]
  F --> G["Salvar página"]
  G --> H["Página visível aparece no site"]
  B --> I["Arrastar capas ou usar setas"]
  I --> L["Salvar ordem"]
  L --> B
  B --> J["Excluir para a lixeira"]
  J --> K["Restaurar página"]
```

Fotos iniciais, galerias publicadas e envios do editor compõem o catálogo disponível. Páginas ocultas ou na lixeira não aparecem para o público. O editor permite restaurar a edição de uma página de origem e preserva os arquivos das galerias.

## Agendamento do cliente

```mermaid
flowchart TD
  A["Contato"] --> B["Consultar datas ocupadas"]
  B --> C["Escolher dia disponível"]
  C --> D["Preencher a solicitação"]
  D --> A1["Ler a página de termos"]
  A1 --> D
  D --> A2["Marcar a caixa de aceite"]
  A2 --> A3["Servidor emite recibo do aceite com dados técnicos"]
  A3 --> E["Validar dia e salvar pedido com evidência do aceite"]
  E --> F["Avisar fotógrafo por e-mail"]
  E --> G["Enviar link privado ao cliente"]
  G --> H["Abrir conversa e enviar mensagem"]
    E --> Q["Fotógrafo informa apenas o valor ao confirmar a data"]
    Q --> R["Sistema calcula entrada de 30% e saldo"]
    R --> S["Cliente consulta o valor informado"]
    S --> T["Cliente combina pagamento e envia comprovante na conversa"]
    T --> U["Fotógrafo verifica a entrada e confirma a data"]
    U --> W["Cliente recebe aviso e informa CPF e endereço pelo link privado"]
    W --> X["Servidor cifra os dados e o fotógrafo consulta no painel"]
    Q --> V["Alterar valor recalcula entrada e saldo"]
    V --> R
  E --> I["Se e-mail falhar, pedido continua salvo"]
```

O calendário utiliza o horário de Brasília. O cliente solicita um dia por pedido. O servidor verifica a disponibilidade novamente. O código da conversa é aleatório e o banco guarda apenas seu resumo criptográfico.

A agenda aproveita a largura disponível da tela, com as margens do cabeçalho. O calendário e o formulário ficam lado a lado em telas maiores e empilhados em telas menores. O formulário preserva os dados e a data selecionada ao abrir os termos. Os campos de contato e as seções dos termos se ajustam à largura da tela. A leitura fica na página de termos de contratação. O cliente marca a caixa de aceite no formulário. O servidor emite um recibo protegido com horário, versão, IP recebido, navegador, sistema, dispositivo e informações de idioma e fuso disponíveis. Ao enviar o pedido, o servidor vincula a evidência ao registro. O fotógrafo pode consultar os dados no pedido. Informações do navegador podem ser alteradas pelo cliente. O fotógrafo informa o valor individual ao confirmar. O saldo corresponde ao total menos a entrada arredondada em centavos. A confirmação exige aceite das regras e verificação manual da entrada. Pedidos antigos pendentes podem aceitar os termos pela página de termos. Reservas já confirmadas permanecem válidas.

Após a confirmação, o cliente é solicitado a informar CPF e endereço residencial na conversa privada. O servidor valida os dados, registra o aviso de uso e os cifra antes de gravar. O cliente pode corrigir os dados sem receber o conteúdo anterior pelo link. Somente o fotógrafo autenticado pode consultá-los. A versão 3 dos termos acrescenta as cláusulas de proteção dos dados e segurança no evento. Reservas confirmadas em versões anteriores mantêm seus termos originais.

A página dos termos usa as margens do cabeçalho e distribui as cláusulas em uma a quatro colunas conforme a largura da tela. As últimas cláusulas se distribuem pela linha disponível.

## Agenda do fotógrafo e mensagens

```mermaid
flowchart TD
  A["Agenda do fotógrafo"] --> B["Abrir pedido"]
    A --> TABS["Abas Ativos e Cancelados"]
  B --> C{"Decisão"}
  C -->|Confirmar| D["Dia ocupado no calendário público"]
  C -->|Cancelar| E["Cliente perde acesso à conversa"]
    L1["Cliente confirma cancelamento no link privado"] --> E
    L1 --> L2["Avisar fotógrafo por e-mail"]
  E --> F["Histórico legível no painel"]
  D --> G["Responder na conversa"]
  G --> H["Salvar mensagem e avisar cliente por e-mail"]
  G --> L["Mensagem ou comprovante com legenda opcional"]
  L --> M["API valida pedido e protege o arquivo no armazenamento privado"]
  M --> N["Registro cifrado em ordem de envio"]
  N --> O["Download após autorização e verificação no servidor"]
  A --> I["Selecionar várias datas e bloquear"]
  I --> D
  F --> J["Data disponível se não houver outra reserva ou bloqueio manual"]
  I --> J
  J --> K["Dia disponível para novos pedidos"]
```

O chat do pedido e o painel compartilham o mesmo formulário. A conversa carrega apenas as novidades após a última mensagem recebida. O cliente usa seu link privado e o fotógrafo usa a sessão do painel.

O bloqueio em lote aceita datas de meses diferentes. As abas do fotógrafo separam pedidos ativos, pendentes ou confirmados, dos cancelados. O cliente pode cancelar um pedido pendente ou confirmado pelo link privado, após confirmar a ação. O fotógrafo recebe aviso por e-mail quando o envio está disponível. O cancelamento libera automaticamente a data, preservando outras reservas confirmadas e bloqueios manuais. O link privado deixa de funcionar para o cliente após cancelamento. O histórico permanece no painel. Eventuais restituições seguem o contrato e a legislação, com análise manual.

## Serviços e publicação

```mermaid
flowchart LR
  Browser["Navegador"] --> Vercel["Interface e API na Vercel"]
  Vercel --> Auth["Supabase Auth"]
  Vercel --> DB["PostgreSQL com RLS"]
  Vercel --> Storage["Storage privado e URLs assinadas"]
  Vercel --> Comprovantes["Comprovantes privados via API, sem URL de Storage"]
  Vercel --> Mail["Zoho SMTP"]
  Git["GitHub main"] --> Build["Build da Vercel"]
  Build --> Check["Verificar mapa atualizado"]
  Check -->|Aprovado| Deploy["Publicação"]
```

As credenciais permanecem nas variáveis de ambiente. A API valida o proprietário nas operações administrativas. O projeto e seus serviços são exclusivos do Limclown. A verificação do mapa impede o build quando os arquivos monitorados mudam sem revisão do documento.

## Inventário das ações da API

Todas as ações abaixo chegam à API de galerias. O acesso administrativo exige sessão do proprietário.

| Grupo | Ações |
| --- | --- |
| Autenticação | `login`, `requestLoginCode`, `verifyLoginCode`, `verifyEmail` |
| Consulta pública | `catalog`, `portfolio`, `open`, `select`, `download` |
| Galerias | `list`, `galleryEditor`, `orderGalleryPhotos`, `create`, `rename`, `rotate`, `resendGalleryCode`, `settings`, `confirmSelection`, `useOriginal`, `delete` |
| Arquivos | `prepare`, `prepareFinal`, `attach`, `attachFinal`, `prepareDisplay` |
| Portfólio | `portfolioEditor`, `orderPages`, `previewPortfolioPhoto`, `savePortfolioPage`, `removePortfolioPage`, `deletePortfolioPage`, `restorePortfolioPage`, `preparePortfolioUpload`, `attachPortfolioUpload` |
  | Agenda | `availability`, `termsReceipt`, `book`, `inbox`, `thread`, `message`, `receipt`, `blockDate`, `blockDates`, `bookingStatus`, `setQuote`, `acceptRules`, `cancelBooking`, `contractorIdentity` |

O endpoint separado de arquivo em lote valida o código e a entrega antes de transmitir o ZIP. Os detalhes das regras estão em [REGRAS.md](REGRAS.md).

## Manutenção obrigatória

Ao alterar qualquer página, fluxo, API, migração, configuração ou regra do site, revise este mapa e os fluxogramas. Depois execute `npm run mapa:atualizar` para registrar a revisão e `npm run mapa:verificar` para conferir a cobertura. Execute os testes e publique pela branch principal. O build verifica a assinatura dos arquivos monitorados.
