# Validação local da importação de certificados

## Validade não informada — 09/11/2026

Validade vazia ou `-` é opcional: fica `null` no banco e `ExpirationDate.Value: null` no comando Drake. A edição permite deixar a data vazia; a listagem mostra “Não informado”. Datas preenchidas mas inválidas continuam bloqueadas. A regra também foi implementada para leitura dos relatórios de referência e recriação de certificado sem vencimento.

Revalidados localmente os 104 registros cujo único erro anterior era validade obrigatória e cujo original era `-`. Todos ficaram `PENDENTE_ENVIO`, sem envio externo. Dados originais preservados, auditoria de edição e backup prévio em `backups/certificados-validade-1794231668552.json`. Sem migração adicional. Testes de importação/payload, datas inválidas, edição e leitura da referência passaram.

A reinicialização do receptor para carregar o parser atualizado foi bloqueada pela aprovação automática (`blocked by policy`). O processo anterior permanece ativo; reiniciar manualmente o serviço para aplicar esse ajuste aos relatórios futuros. O app em desenvolvimento já carrega o código atualizado.

## Robustez adicional — 09/11/2026

- Envio só é aceito com HTTP 200 e tipo explícito `Inserted`, `Updated` ou `AlreadyUpToDate`. `Ignored`, resposta vazia/desconhecida e HTTP 202 ficam não confirmados; erro de negócio fica registrado como erro. Esses retornos não conciliam outros arquivos. O aceite continua diferente de confirmação externa do documento.
- Edição, cancelamento, nova versão, reanálise e envio verificam também exclusões/recriações em execução, sob o bloqueio compartilhado. Uma operação com resultado perdido continua exigindo conferência; não é liberada por simples expiração para repetir o comando.
- As regras de histórico e validação foram centralizadas. Interface separada em controlador, visão de arquivos, modal de importação e apresentação. A descrição não salva permanece ao filtrar/paginar o mesmo carregamento; respostas de listagem antigas são ignoradas.
- Recebimento persistente e worker da referência implementados com autenticação exclusiva, URLs cifradas, destinos restritos, limites de download, reservas e aplicação transacional. Configuração e ativação externa ainda pendentes: [operação do worker](certificados-drake-reference-worker.md).

Verificação: TypeScript e ESLint do escopo, schema Prisma válido, testes de acesso/API, edição/versões/cancelamento, referência, envio e exclusão em schemas PostgreSQL isolados com transporte local simulado. Teste de navegador confirmou preservação da descrição ao filtrar e ausência de rolagem horizontal na largura exercitada. Sem novas dependências, commit, deploy ou comandos reais ao Drake.

Migração `20261109100000_drake_document_delivery` aplicada somente no banco local, após backup validado em `backups/certificados_delivery_local_1794225332337.dump`. A prévia continua na porta 3108. Alterações preexistentes de outros módulos foram preservadas.

Prévia: `http://localhost:3108/treinamento/importacoes-certificados`.
Trabalho na branch `feature/importacao-certificados-drake`; ainda não publicado. A homologação do payload e a confirmação externa no Drake continuam como próxima etapa.

## Comportamento implementado

- Administração e Treinamento Editor/Gestor podem acessar menu, página, leitura, downloads e operações. Equipes inativas e Visualizador são bloqueados. Mutações verificam a origem da requisição.
- Modelo XLSX vazio com Matricula, Nome, Certificadora, Qualificacao, Tipo Documento, Emissao, Validade e Recebimento. O download valida HTTP, tipo de conteúdo e assinatura; erros não viram arquivos XLSX.
- Leitura pelos cabeçalhos, em qualquer ordem, nas primeiras 20 linhas. Prefere Certificados ou Corrigir e importar; recusa ambiguidades e cabeçalhos repetidos. Colunas extras são ignoradas.
- Limites: 5 MB por arquivo, 20.000 registros e 40 MB declarados no diretório do ZIP. Requisição multipart limitada durante a leitura, mesmo sem Content-Length. Fórmulas e células com erro são bloqueadas nas colunas obrigatórias.
- Datas impossíveis são recusadas, recebimento inválido não vira campo vazio e todas as linhas de uma duplicidade ficam bloqueadas. Os campos originais são guardados por item para correção/auditoria.
- Lote e duplicidades são separados por ambiente. A importação e o envio atuais permitem somente HMG; o serviço verifica o ambiente, a origem HTTPS exata hmg.drake.bz e o endpoint SyncDocument antes de reservar ou enviar itens.
- Envio manual de 1 a 50 itens, padrão 5, com confirmação. A seleção por linha envia exatamente os IDs escolhidos, sem incluir os demais pendentes; IDs fora do lote ou já processados bloqueiam a execução. Reservas no PostgreSQL impedem execuções concorrentes do mesmo lote e envio do mesmo certificado por lotes diferentes. Transações curtas não incluem a chamada HTTP.
- O timeout de documentos é limitado a 60 segundos, independentemente de timeouts maiores usados por outras integrações. `DRAKE_CERTIFICADOS_TIMEOUT_MS` permite configurá-lo entre 1 e 60.000 ms sem alterar o timeout global.
- Cada tentativa é gravada antes da chamada, com autor, payload e horário. O resultado e o estado do item são finalizados juntos. Aceite HTTP fica ENVIADO, sem promover a CONFIRMADO.
- Sem retry automático do SyncDocument. Timeout, falha de transporte e HTTP 5xx/408 ficam NAO_CONFIRMADO e interrompem a execução; os restantes continuam pendentes. Respostas HTTP de rejeição ficam ERRO_DRAKE, sem reenvio automático.
- Se houver queda do processo ou falha ao gravar auditoria, a execução fica reservada. Após 5 minutos sem heartbeat, Recuperar execução interrompida marca itens em voo como NAO_CONFIRMADO e libera somente os ainda não enviados. A recuperação também é auditável; não faz chamadas ao Drake.
- Progresso NDJSON por item, resumo final e consultas paginadas. Desconectar o navegador não autoriza uma nova execução nem apaga a auditoria. O histórico permite recuperar o estado após recarregar.
- Resultado e Pendências são exportados em XLSX com resumo, situações, motivos e autor da última tentativa. A aba Corrigir e importar inclui erros locais de validação, duplicidade e conflito; itens com erro externo ou resultado incerto não são automaticamente preparados para reenvio.

## Banco e isolamento

A migração `20261105123000_harden_certificados_drake` foi aplicada apenas no PostgreSQL local, após backup validado em `backups/`. Ela acrescenta reserva/heartbeat, dados originais e autor das tentativas, e troca a unicidade do hash por `(ambiente, hashArquivo)`. Não altera funcionários ou os payloads dos certificados existentes.

O teste de envio usa um schema aleatório `cert_test_<uuid>` e valida esse namespace antes da preparação e remoção. Não usa o lote de homologação existente. O transporte aponta exclusivamente ao mock HTTP em loopback, com credenciais fictícias.

Antes de publicar: integrar a main que contém SISPAT, revisar conflitos de schema/menu, revisar apenas os arquivos de certificados e executar suas migrações. `.playwright-mcp/`, `outputs/`, backups e scripts temporários são artefatos locais e não entram na entrega. Ajustes operacionais do Docker ou de token devem ser revisados separadamente.

## Verificação essencial

```powershell
node --test tests/certificados-drake-core.test.cjs tests/certificados-drake-access.test.cjs tests/certificados-drake-api.test.cjs

# Em outro terminal, simulação apenas local, sem publicação no Postman:
postman simulation run postman/simulations/certificados/certificados.sim.yaml --port 4198 --output ndjson --no-history
$env:CERTIFICADO_TEST_ENV_FILE = '.env.dev'
$env:CERTIFICADO_MOCK_URL = 'http://127.0.0.1:4198/drake'
node --test tests/certificados-drake-postgres.test.cjs
Remove-Item Env:CERTIFICADO_TEST_ENV_FILE, Env:CERTIFICADO_MOCK_URL
```

A simulação verifica o comportamento do Crew sob aceite HTTP, rejeição, concorrência e resposta ambígua; não valida seletores, campos ou criação do documento no Drake. Os testes automatizados não usam o Drake real.

## Piloto HMG autorizado em 05/11/2026

- O usuário escolheu exclusivamente o item 8, matrícula FRI-01-11174, ACESSO POR CORDAS, após relatar 200 Updated no teste manual do item 7 pelo Postman.
- Foi acrescentada seleção por ID no app e na API, validada contra o lote e o estado pendente. O timeout global local de 3.000.000 ms bloqueou a preparação inicial antes de qualquer chamada. O fluxo de certificados passou a limitar somente seu timeout a 60 segundos.
- Pela interface da porta 3108, uma chamada real do item 8 retornou HTTP 400: `Campo Apto preenchido não existe no tipo de documento`.
- A tentativa 15 guarda payload, usuário autenticado, HTTP, mensagem e duração de 4.272 ms. O item 8 ficou ERRO_DRAKE com uma tentativa; o item 7 continuou PENDENTE_ENVIO com zero tentativas pelo app.
- Os payloads persistidos dos itens 7 e 8 têm a mesma estrutura, tipo Certificate, qualificação e campos. As diferenças estão na matrícula e nas datas. Nenhum deles contém Apto ou FitForWork.
- Ainda falta confirmar se o Body que recebeu Updated no Postman foi mantido exatamente como exportado e conferir a situação do documento no HMG. Não foi realizado outro envio nem marcado qualquer certificado como CONFIRMADO.

## Payload com estratégias explícitas

Após a confirmação de um exemplo com retorno Inserted no HMG, os campos enviados passaram a declarar `SyncStrategy: { OnInsert: Replace, OnUpdate: Replace }`. As referências Worker, Qualification e DocumentType declaram `OnError: Fail`.

Matrícula, qualificação, datas, modalidade, Header e Selector principal são preservados. O Summary somente leitura e os dados do trabalhador/curso do exemplo não são copiados. FitForWork não é acrescentado ao certificado.

Novas importações e a reserva de cada novo envio aplicam a mesma normalização. No banco local, apenas os payloads preparados dos itens 7 e 8 foram atualizados, com cópia anterior em tmp; estados e tentativas não foram alterados. O item 8 continua ERRO_DRAKE e não é automaticamente recolocado para envio. As tentativas guardam o payload exato de cada chamada.

O JSON do item 8 foi atualizado em Downloads e também disponibilizado como `Drake-Certificado-HMG-item-8-explicito.payload.json`. A validação dessa variação ainda depende do retorno do HMG; nenhum novo envio foi feito para aplicar o ajuste.

## Reteste do item 8 pelo app em 05/11/2026

Após o usuário informar `Inserted` no Postman, o normalizador passou a incluir `Payload.ExternalId.Value` igual ao `Selector.ExternalId` e `Attachments.Value: []` quando anexos não foram informados. IDs existentes são mantidos; itens antigos recebem o mesmo identificador estável gerado pela chave de idempotência. Listas de anexos fornecidas são preservadas.

Com autorização para testar no app, somente o item 8 foi recolocado em PENDENTE_ENVIO no banco local, com cópia anterior em `tmp/certificado8-antes-reteste-1793895498579.json`. O payload preparado foi comparado integralmente ao JSON validado no Postman antes do envio. Nenhum outro item foi selecionado.

A API autenticada local da porta 3108 enviou uma única requisição ao HMG. Tentativa 16: HTTP 200, resposta `{"type":"AlreadyUpToDate"}`, duração 4.203 ms; item 8 ficou ENVIADO, com duas tentativas. A tentativa 15 (HTTP 400, erro Apto) permanece intacta. Não foi marcado CONFIRMADO sem conferência externa do documento.

Este teste comprova reconhecimento e aceite do documento existente pelo fluxo do app; a criação pelo app de outro certificado ainda não foi testada. Como ExternalId e Attachments foram acrescentados juntos no teste manual, a causa isolada do erro Apto permanece indeterminada.

Verificação local: sete testes do núcleo passaram e a checagem TypeScript do escopo passou. Sem deploy, migração ou alteração em produção.
