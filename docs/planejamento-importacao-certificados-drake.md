# Planejamento - Importacao de Certificados para Drake

Evolução de 06/11/2026: o plano da base local de documentos, carga inicial d7 HMG, incrementais e conferência de duplicidades está em [planejamento-base-documentos-drake.md](planejamento-base-documentos-drake.md). As decisões mais recentes desse documento prevalecem sobre hipóteses históricas de sessão/bulk deste planejamento inicial.

## Objetivo

Criar uma pagina para o setor de Treinamento importar uma planilha de certificados e sincronizar os documentos no Drake com rastreabilidade por lote e por linha.

O foco inicial nao e automatizar tudo de uma vez. O primeiro objetivo e permitir que o usuario veja claramente:

- o que foi lido da planilha;
- o que esta valido para envio;
- o que foi ignorado;
- o que deu erro;
- o que foi enviado ao Drake;
- o que foi confirmado depois.

## Escopo Inicial

- Upload de planilha `.xlsx`.
- Leitura da aba `Certificados`.
- Validacao das colunas obrigatorias.
- Criacao de lote de importacao.
- Criacao de itens por linha da planilha.
- Lista paginada de importacoes.
- Detalhe paginado dos itens de uma importacao.
- Visualizacao hierarquica: importacao -> linhas/certificados.
- Previa antes do envio ao Drake.
- Envio ao Drake com feedback individual por item.
- Acompanhamento do resultado por linha.
- Reprocessamento apenas dos itens com erro.
- Exportacao de relatorio do lote.

## Fora do Escopo Inicial

- Envio automatico sem revisao humana.
- Exclusao ou correcao automatica de documentos ja existentes no Drake.
- Tentativa de inferir qualificacao quando o nome nao bater.
- Upload de arquivo PDF do certificado.
- Alteracao em tarefas de remanejamento.
- Alteracao na matriz de treinamento.

## Arquivo de Entrada

Modelo analisado:

`Modelo de Template de importacao Drake.xlsx`

Aba esperada:

`Certificados`

Colunas esperadas:

- `Matricula`
- `Nome`
- `Certificadora`
- `Qualificacao`
- `Tipo Documento`
- `Emissao`
- `Validade`
- `Recebimento`

## Entendimento da Integracao

Cada linha da planilha representa um documento/certificado de uma qualificacao para um trabalhador.

Portanto, o caminho mais adequado e sincronizar como documento no Drake, usando:

- `SyncDocument` para envio unitario, se necessario;
- `SyncSession/AddDocumentBulk` para envio em lote.

Nao devemos tratar este fluxo como `SyncWorker`, pois `SyncWorker` e mais adequado para dados cadastrais do trabalhador.

## Modelo de Acompanhamento

### Lote de Importacao

Representa o arquivo enviado pelo usuario.

O lote deve ser a entidade principal da tela. A lista inicial mostra os lotes de importacao, e o usuario abre um lote para ver suas linhas/certificados.

Como os volumes podem ser grandes, a lista de lotes e a lista de itens dentro do lote devem ser paginadas no backend.

Campos conceituais:

- id;
- usuario que fez upload;
- nome do arquivo;
- hash do arquivo;
- status geral;
- total de linhas;
- total validas;
- total com erro de validacao;
- total duplicadas;
- total pendentes;
- total enviadas;
- total confirmadas;
- total com erro Drake;
- id da sessao Drake, quando houver;
- data de criacao;
- data de ultima atualizacao.

Status sugeridos:

- `ANALISANDO`
- `AGUARDANDO_CONFIRMACAO`
- `ENVIANDO`
- `PROCESSANDO_DRAKE`
- `CONCLUIDO`
- `CONCLUIDO_COM_ERROS`
- `FALHOU`
- `CANCELADO`

Rotulos de UX recomendados:

- `ANALISANDO` -> `Analisando arquivo`
- `AGUARDANDO_CONFIRMACAO` -> `Pronto para envio`
- `CONCLUIDO_COM_ERROS` -> `Requer revisao`
- `ENVIANDO` -> `Enviando ao Drake`
- `PROCESSANDO_DRAKE` -> `Processando no Drake`
- `CONCLUIDO` -> `Concluido`
- `FALHOU` -> `Falha na importacao`
- `CANCELADO` -> `Cancelado`

Regra de nomenclatura:

- usar `Processando` somente quando houver envio real, fila ativa ou retorno pendente do Drake;
- usar `Pronto para envio` quando o arquivo ja foi analisado localmente, mas ainda nao foi enviado ao Drake;
- usar `Requer revisao` quando existem linhas que impedem ou exigem avaliacao antes do envio.

### Item do Lote

Representa uma linha da planilha.

Campos conceituais:

- id;
- loteId;
- numero da linha na planilha;
- matricula;
- nome;
- certificadora;
- qualificacao;
- tipoDocumento;
- emissao;
- validade;
- recebimento;
- chave idempotente;
- status;
- motivo do erro;
- payload enviado;
- resposta Drake;
- tentativas;
- enviadoEm;
- confirmadoEm.

Status sugeridos:

- `VALIDO`
- `ERRO_VALIDACAO`
- `DUPLICADO_NO_ARQUIVO`
- `DUPLICADO_JA_PROCESSADO`
- `CONFLITO_ATUALIZACAO`
- `PENDENTE_ENVIO`
- `ENVIADO`
- `CONFIRMADO`
- `ERRO_DRAKE`
- `NAO_CONFIRMADO`
- `IGNORADO`

Rotulos de UX recomendados para itens:

- `PENDENTE_ENVIO` -> `Pronto para envio`
- `ERRO_VALIDACAO` -> `Corrigir dados`
- `DUPLICADO_NO_ARQUIVO` -> `Duplicado no arquivo`
- `DUPLICADO_JA_PROCESSADO` -> `Ja importado`
- `CONFLITO_ATUALIZACAO` -> `Conferir conflito`
- `ENVIADO` -> `Enviado ao Drake`
- `CONFIRMADO` -> `Confirmado no Drake`
- `ERRO_DRAKE` -> `Erro Drake`
- `NAO_CONFIRMADO` -> `Nao confirmado`
- `IGNORADO` -> `Ignorado`

### Tentativa de Envio

Representa cada tentativa de sincronizar um item com o Drake.

A tentativa deve existir para preservar auditoria e permitir entender o caminho de um item que falhou e depois foi reprocessado.

Campos conceituais:

- id;
- itemId;
- loteId;
- modoEnvio (`UNITARIO` ou `BULK`);
- status;
- payload;
- resposta;
- erro;
- httpStatus;
- sessionId, quando houver;
- numeroLoteBulk, quando houver;
- iniciadoEm;
- finalizadoEm;
- duracaoMs.

Observacao importante:

Mesmo que no futuro usemos bulk, o usuario deve continuar vendo o resultado por item. A tentativa e o item sao a camada que permite manter esta experiencia.

## Regras de Duplicidade

### Mesmo Arquivo

Ao receber o upload, calcular um hash do arquivo inteiro.

Se o hash ja existir:

- nao criar novo lote automaticamente;
- mostrar a importacao ja existente;
- permitir abrir o lote anterior.

### Mesmo Certificado

Criar uma chave idempotente por item:

`matricula_normalizada + qualificacao_normalizada + tipo_documento_normalizado + emissao`

Exemplo:

`FRI-01-11207|ACESSO POR CORDAS|CERTIFICADO|2026-06-12`

Regras:

- se a chave ja existe e o item anterior esta `CONFIRMADO` ou `ENVIADO`, marcar como `DUPLICADO_JA_PROCESSADO`;
- se a chave ja existe no mesmo arquivo, marcar como `DUPLICADO_NO_ARQUIVO`;
- se a chave ja existe, mas a validade ou recebimento sao diferentes, marcar como `CONFLITO_ATUALIZACAO`;
- se a mesma matricula e qualificacao aparecem com outra emissao, considerar novo certificado/renovacao;
- se item anterior esta com erro, permitir reprocessamento.

## Validacoes Antes do Envio

Validacoes obrigatorias:

- matricula preenchida;
- qualificacao preenchida;
- tipo documento preenchido;
- data de emissao preenchida e valida;
- data de validade preenchida e valida;
- data de recebimento preenchida e valida, se exigida;
- validade maior ou igual a emissao;
- recebimento maior ou igual a emissao, quando preenchido;
- trabalhador encontrado na base/Drake, se houver validacao previa disponivel;
- qualificacao mapeada para o Drake;
- tipo documento mapeado para o Drake.

Validacoes de alerta:

- nome da planilha diferente do nome do trabalhador encontrado;
- certificadora vazia;
- certificado vencido;
- validade muito distante;
- mesma qualificacao com muitas emissoes para o mesmo trabalhador.

## Mapeamentos Necessarios

### Qualificacao

Criar ou reutilizar uma tabela de mapeamento:

`nome_planilha -> identificador/nome Drake`

Exemplo:

`ACESSO POR CORDAS -> ACESSO POR CORDAS`

Se nao houver mapeamento, o item nao deve ser enviado automaticamente.

### Tipo Documento

Criar mapeamento:

`CERTIFICADO -> Certificate`

Validar o identificador correto com a documentacao/ambiente Drake antes da implementacao.

## Fluxo da Pagina

1. Usuario acessa a pagina de importacao.
2. Usuario escolhe ou arrasta a planilha para a area de upload.
3. Sistema faz upload e cria um lote em status `ANALISANDO`.
4. Sistema le as linhas e cria itens do lote.
5. Sistema valida cada item.
6. Sistema exibe a previa:
   - total de linhas;
   - validas;
   - erros de validacao;
   - duplicadas;
   - conflitos;
   - prontas para envio.
7. Usuario revisa os erros e duplicidades.
8. Usuario confirma envio.
9. Sistema envia itens validos de forma unitaria e controlada:
   - seleciona itens `PENDENTE_ENVIO`;
   - envia um item por chamada;
   - registra resposta tecnica por item;
   - respeita limite de concorrencia;
   - continua mesmo se um item falhar.
10. Sistema atualiza itens para `ENVIADO` ou `ERRO_DRAKE`.
11. Sistema consulta o status da sessao quando possivel.
12. Sistema marca itens como `CONFIRMADO` quando houver evidencia confiavel.
13. Usuario pode exportar relatorio do lote.
14. Usuario pode reprocessar apenas itens com erro.

## Tela Sugerida

### Lista de Importacoes

Tela inicial da funcionalidade.

Colunas:

- ID;
- arquivo;
- usuario;
- data;
- status;
- total;
- validas;
- enviadas;
- confirmadas;
- erros;
- acao para abrir.

Requisitos:

- paginacao server-side;
- filtro por status;
- filtro por usuario;
- busca por nome do arquivo;
- ordenacao por data de criacao;
- indicadores resumidos sem carregar todos os itens do lote.

### Detalhe da Importacao

Tela aberta ao clicar em uma importacao.

Deve ter uma hierarquia clara:

- cabecalho do lote;
- resumo da importacao;
- acoes do lote;
- tabela paginada dos itens/certificados.

Cards:

- total de linhas;
- prontas para envio;
- duplicadas;
- conflitos;
- erros de validacao;
- enviadas;
- confirmadas;
- erros Drake.

Filtros:

- todos;
- prontos para envio;
- erros de validacao;
- duplicados;
- conflitos;
- enviados;
- confirmados;
- erro Drake;
- nao confirmados.

Tabela:

- linha;
- matricula;
- nome;
- qualificacao;
- tipo;
- emissao;
- validade;
- recebimento;
- status;
- motivo;
- tentativas.

Requisitos:

- paginacao server-side das linhas;
- filtros por status;
- busca por matricula, nome ou qualificacao;
- carregamento sob demanda dos detalhes tecnicos;
- payload/resposta Drake apenas em expansao ou modal;
- nao carregar todas as linhas no primeiro render.

Acoes:

- enviar validos;
- reprocessar erros;
- exportar resultado;
- cancelar lote;
- abrir payload/resposta tecnica para administradores.

### Upload

Usar React Aria Components para manter acessibilidade e boa experiencia de upload:

- `DropZone` para arrastar e soltar a planilha;
- `FileTrigger` para abrir o seletor de arquivo;
- aceitar inicialmente apenas `.xlsx`;
- mostrar nome do arquivo selecionado;
- bloquear multiplos arquivos no primeiro momento;
- exibir erro claro para extensao invalida;
- nao iniciar envio ao Drake no ato do upload.

O upload apenas cria/analisara o lote. O envio ao Drake continua sendo uma acao separada e confirmada pelo usuario.

## Politica de Feedback ao Usuario

O usuario precisa conseguir responder tres perguntas:

1. O que eu subi?
2. O que foi aceito ou recusado?
3. O que precisa de acao minha?

Para isso:

- nao depender da tela ficar aberta;
- manter historico no banco;
- registrar motivo de erro por linha;
- permitir baixar relatorio;
- diferenciar `ENVIADO` de `CONFIRMADO`;
- exibir avisos claros para `NAO_CONFIRMADO`.

## Relatorio Exportavel

Gerar uma planilha com:

- linha original;
- matricula;
- nome;
- qualificacao;
- tipo documento;
- emissao;
- validade;
- recebimento;
- status;
- motivo do erro;
- enviadoEm;
- confirmadoEm;
- sessionId Drake;
- chave idempotente.

## Estrategia de Envio

Decisao inicial proposta:

- envio unitario por item como primeira estrategia;
- manter status individual imediatamente apos cada tentativa;
- nao depender de interpretar um resultado agregado do bulk para explicar erro por linha;
- limitar concorrencia para nao sobrecarregar o Drake;
- processar em background, sem depender da tela aberta;
- permitir pausar/reprocessar itens com erro.

Motivo:

- o usuario precisa saber exatamente qual certificado falhou;
- erros podem ocorrer por trabalhador, qualificacao, tipo de documento ou data;
- o feedback individual e mais importante que throughput nesta primeira versao;
- o volume de importacoes deve ser controlado pelo setor de Treinamento.

Arquitetura recomendada:

- a tela sempre trabalha por item;
- o banco guarda lote, item e tentativas;
- o motor de envio deve ser configuravel;
- a primeira implementacao usa `UNITARIO`;
- o modo `BULK` so deve ser ativado quando houver forma confiavel de reconciliar erros por item.

Motivo para cautela com bulk:

- o bulk melhora desempenho e reduz quantidade de requisicoes;
- porem, se o Drake retornar apenas erro agregado da sessao/lote, nao conseguimos dizer com seguranca qual certificado falhou;
- sem erro por item, o usuario perde a capacidade de corrigir apenas o registro problematico;
- neste caso, bulk deve ficar desabilitado para certificados, ou usado apenas quando todos os itens forem previamente muito confiaveis e houver rotina de confirmacao posterior.

Limites operacionais iniciais:

- fila por lote;
- envio sequencial ou com baixa concorrencia;
- limite configuravel de itens por execucao;
- intervalo pequeno entre chamadas se necessario;
- retry controlado por item;
- maximo de tentativas por item.

Evolucao possivel:

- manter a mesma estrutura de lote/item;
- trocar o motor de envio para `AddDocumentBulk` no futuro;
- continuar exibindo resultado por item somente se houver confirmacao ou erro reconciliavel por item;
- se o bulk nao informar erro por item, manter `BULK` fora do fluxo principal e priorizar envio unitario.

Regras comuns:

- limite operacional inicial configuravel;
- nao reenviar itens ja confirmados;
- reprocessar apenas itens em erro ou nao confirmados, quando autorizado.

Cuidados:

- HTTP 200/202 nao significa confirmacao de negocio;
- registrar protocolo/resposta de cada item;
- se for usado bulk futuramente, registrar sessionId;
- consultar detalhes/status quando possivel;
- se nao houver retorno item a item, manter `ENVIADO` ou `NAO_CONFIRMADO` ate haver evidencia.

## Perguntas em Aberto

- O Drake aceita seletor de qualificacao por nome ou precisa de identificador?
- Qual e o `WellKnownId` correto para tipo `CERTIFICADO`?
- A data de recebimento e obrigatoria ou opcional?
- Se um certificado ja existir no Drake com mesma chave, o Drake atualiza ou duplica?
- Teremos endpoint de consulta para confirmar documento por trabalhador/qualificacao/emissao?
- Devemos permitir enviar certificado vencido?
- Certificadora deve ser enviada ao Drake ou apenas guardada para auditoria?

## Checklist Antes de Implementar

- [ ] Confirmar contrato do endpoint `SyncDocument`.
- [ ] Confirmar payload do `AddDocumentBulk`.
- [ ] Confirmar seletor de trabalhador por `Registration`.
- [ ] Confirmar seletor de qualificacao.
- [ ] Confirmar seletor de tipo documento.
- [ ] Definir regra de idempotencia final.
- [ ] Definir statuses finais do lote e item.
- [ ] Definir se havera confirmacao item a item.
- [ ] Definir tabela de mapeamento de qualificacoes.
- [x] Acesso ao menu, página e APIs restrito à Administração e ao Treinamento (equipe legada, Editor ou Gestor). Visualizador, outros setores e equipes inativas não podem acessar as operações.
- [x] Definir paginacao da lista de importacoes.
- [x] Definir paginacao dos itens do lote.
- [x] Desenhar a tela de lista de lotes.
- [x] Desenhar a tela de detalhe do lote.
- [x] Validar uso de `DropZone` e `FileTrigger` do React Aria Components.
- [x] Definir limite de concorrencia do envio unitario: sequencial, com reserva no banco.
- [x] Definir politica de retry por item: sem retry automatico; resultado incerto exige conferencia.
- [x] Definir estrutura de tentativas por item, com autor e resultado.
- [ ] Confirmar se o bulk do Drake retorna erro por item ou apenas por lote/sessao.
- [ ] Manter bulk como evolucao opcional, nao como dependencia inicial.
- [ ] Planejar migracao com baixo risco.
- [ ] Planejar teste em HMG com 3 a 5 linhas.
- [ ] Planejar teste de duplicidade.
- [ ] Planejar teste de erro de qualificacao.
- [ ] Planejar teste de reprocessamento.
- [x] Exportacao de resultado, pendencias e aba de correcao XLSX.

## Caminho de Implementacao Sugerido

### Fase 1 - Analise Local

- Criar leitura da planilha.
- Validar colunas.
- Gerar preview em memoria ou arquivo temporario.
- Nao criar tabelas ainda.
- Nao enviar ao Drake.

### Fase 2 - Persistencia de Lote

- Criar tabelas de lote e item.
- Salvar upload e itens.
- Exibir lista e detalhe.
- Permitir exportar relatorio.

### Fase 3 - Simulacao de Payload

- Gerar payload Drake por item.
- Mostrar payload resumido.
- Validar duplicidades.
- Validar mapeamentos.

### Fase 4 - Envio HMG

- Enviar poucos itens para HMG.
- Validar se cria/atualiza documento corretamente.
- Validar duplicidade.
- Validar erro e reprocessamento.

Implementacao inicial para teste:

- envio manual por lote;
- botao `Enviar 5 ao HMG`;
- endpoint `POST /api/treinamento/importacoes-certificados/:id/enviar`;
- endpoint Drake configurado por `DRAKE_SYNC_DOCUMENT_PATH`;
- modo unitario para preservar feedback por item;
- registrar uma tentativa por certificado em `ImportacaoCertificadoDrakeTentativa`;
- atualizar item para `ENVIADO` ou `ERRO_DRAKE`;
- manter `CONFIRMADO` para uma etapa posterior, quando houver consulta confiavel de confirmacao no Drake.

### Fase 5 - Producao Controlada

- Ativar envio em producao apenas para usuarios autorizados.
- Comecar com limite pequeno.
- Monitorar logs, sessao e resultado.
- Aumentar volume gradualmente.

## Principios

- Validar antes de enviar.
- Guardar tudo que foi lido.
- Nao reenviar sucesso.
- Nao esconder erro.
- Permitir reprocessar somente o necessario.
- Separar aceite tecnico do Drake de confirmacao real.
- Manter o usuario ciente por lote, status e relatorio.

## Validacao HMG em 27/10/2026

- `SyncSession/Start` e `SyncSession/SetFinalized` responderam `HTTP 200` com o token de integracao HMG.
- A maquina local precisa priorizar IPv4 e limitar o Node a TLS 1.2 para evitar falhas intermitentes do handshake com o Azure Front Door.
- A tela, a API de lista e a API de detalhe da importacao responderam `HTTP 200` com sessao local valida.
- O `SyncDocument` recebeu o payload e retornou validacoes de negocio, comprovando conectividade e autenticacao.
- O seletor antigo `Name: CERTIFICADO` foi substituido por `WellKnownId: Certificate`.
- O campo `Title` foi removido porque nao existe no tipo documental selecionado.
- Certificados de qualificacao nao enviam `FitForWork`, `Apto` nem campos de ASO.
- O payload envia `OnlineTraining: false`, obrigatorio para o tipo conhecido `Certificate` conforme a documentacao oficial do `SyncDocument`.
- O payload efetivamente enviado contem trabalhador, qualificacao, tipo documental, modalidade online, emissao, validade e recebimento.
- A resposta `Campo Apto preenchido nao existe no tipo de documento` e tratada como inconsistencia interna do Drake, pois `Apto` nao existe no JSON enviado.
- Nao enviar os dois itens ainda pendentes antes de esclarecer qual campo do payload o Drake esta interpretando internamente como `Apto`.
