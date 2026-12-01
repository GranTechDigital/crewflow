# Entrega: carga inicial da referência de documentos

06/11/2026. Somente etapa 1 do planejamento; executada no PostgreSQL **local** do Crew, origem Drake **HMG**. Nenhuma chamada ao Drake, implantação, commit ou alteração em produção nesta etapa.

## Resultado confirmado

- Arquivo original: `7_Certificados dos Funcionários_06_11_2026 11_22_28.xlsx`, 19.137.451 bytes.
- SHA-256: `e89c3992ff7dad196e3d7d3569bf560535d1629728064c64b41b948f66077256`.
- 167.450 linhas de documentos válidas; 167.450 IDs distintos; zero erros e zero IDs repetidos no arquivo.
- 158.041 certificados e 9.409 ASOs, de 6.203 matrículas.
- 140 grupos de possível duplicidade por matrícula + tipo + qualificação + emissão, envolvendo 307 documentos. Preservados todos os IDs; nenhuma exclusão/mesclagem realizada.
- A matrícula do item 8 contém os dois certificados ACESSO POR CORDAS conhecidos, com a mesma emissão e validade. Isso confirma a utilidade da referência para a futura conferência; não foi reenviado nenhum dos dois.
- Origem PRONTA, versão 1, sem carga ativa; staging limpo após publicação transacional.
- Reexecução do arquivo: ARQUIVO_JA_APLICADO, zero novos e zero atualizados, sem incrementar a versão.
- Permaneceram intactos: 7.411 funcionários, 8 itens do fluxo antigo e 16 tentativas de envio.
- Memória residente observada na carga: aproximadamente 207–300 MB, com lotes de 500 e sem reter todas as linhas em memória. O ExcelJS mantém o cache de strings/estilos necessário à leitura.

## Implementação

Cinco tabelas novas, sem alterar tabelas anteriores: DrakeDocumentoOrigem, DrakeDocumentoCarga, DrakeDocumentoStaging, DrakeDocumentoReferencia e DrakeDocumentoRevisao. SQL parametrizado pelo Prisma, sem depender de regenerar o cliente compartilhado por worktrees nesta etapa. A geração normal do cliente deve acontecer na entrega integrada, após conciliar o schema com a main; o comando de carga funciona com o cliente atual.

Identidade: ambiente/tenant na origem e ID do documento. Índice separado para conferir possíveis duplicidades de negócio. Atualização somente quando a data de alteração na fonte for maior; igualdade com conteúdo diferente bloqueia publicação. Versões anteriores são desconsideradas. Alterações aplicadas geram revisão de antes/depois.

A leitura normaliza o empacotamento ZIP em um arquivo temporário, usando as dependências ZIP já fornecidas pelo ExcelJS, pois a exportação do Drake apresentou incompatibilidade com o leitor ZIP sequencial. Os XMLs e o arquivo original não são modificados. Temporário removido ao terminar; cópia original privada preservada em backups/drake-documentos pelo hash.

O parser ignora os dados de função/admissão/demissão/responsáveis. Guarda apenas identificação, dados do documento, datas e modalidade. Datas civis não mudam com o fuso; timestamps XLSX sem offset são interpretados explicitamente em America/Sao_Paulo, respeitando o horário de verão histórico.

## Operação local

Validar sem gravar no banco:

```powershell
node scripts/import-drake-document-reference.cjs --file "C:/Users/luanx/Downloads/7_Certificados dos Funcionários_06_11_2026 11_22_28.xlsx" --ambiente hmg --source-time-zone America/Sao_Paulo
```

Aplicar após as migrações locais:

```powershell
node scripts/import-drake-document-reference.cjs --file "C:/Users/luanx/Downloads/7_Certificados dos Funcionários_06_11_2026 11_22_28.xlsx" --env-file .env.dev --ambiente hmg --source-time-zone America/Sao_Paulo --execute
```

O comando rejeita ambiente de produção e banco remoto. --retry permite reprocessar uma carga falha, após corrigir sua causa. Para processo interrompido: primeiro verificar/encerrar o processo antigo; após pelo menos 20 minutos sem heartbeat, recuperar explicitamente com --recover-load ID --execute, mantendo os argumentos de ambiente/fuso/env-file. Depois reexecutar com --retry. Não iniciar recuperação enquanto o processo anterior puder continuar: esta etapa não é um worker automático com retomada concorrente.

Relatórios locais em tmp/drake-document-reference; arquivo original privado em backups/drake-documentos. Ambos fora do Git. As tabelas de referência ainda não são consultadas pelo upload/envio existente.

## Migração e backup

Migração aplicada: `20261106150000_add_drake_document_reference`. Antes da execução, foi verificado que era a única pendente e criado/validado o dump local `backups/drake_reference_local_1793975938434.dump`. A migração é aditiva e não altera dados existentes. Não restaurar o dump completo automaticamente sobre trabalho posterior; preservar diagnóstico e decidir recuperação conforme o escopo afetado.

## Verificação essencial

- Schema validado pelo Prisma.
- Teste de parser em fluxo: identidade, datas civis, fuso atual/histórico, rejeição de fórmulas e datas impossíveis.
- PostgreSQL em schema isolado: repetição de carga, IDs equivalentes preservados, repetição de ID igual, atualização mais recente, revisão, versão antiga ignorada, conflito atômico sem inserção parcial, bloqueio de carga concorrente e separação HMG/produção.
- Carga real local completa e reexecução idempotente; conferência dos IDs conhecidos e das contagens anteriores.
- Conferência de sintaxe dos três módulos CJS.

## Separação dos arquivos aguardando commit

Arquivos desta entrega:

- Novo bloco DrakeDocumento* em prisma/schema.prisma.
- prisma/migrations/20261106150000_add_drake_document_reference/migration.sql.
- scripts/import-drake-document-reference.cjs.
- scripts/lib/drake-document-reference.cjs.
- scripts/lib/drake-document-reference-db.cjs.
- tests/drake-document-reference.test.cjs.
- Este relatório e atualização do planejamento-base-documentos-drake.md.

O snapshot de hashes anterior à implementação está em tmp/qualificacoes-antes-base-documentos.json. Antes de atualizar a documentação, a comparação confirmou que o único arquivo pendente anterior alterado nesta etapa foi prisma/schema.prisma, que recebeu apenas os modelos novos. Os arquivos .env.example, docker-compose.dev.yml, package.json/package-lock.json, Sidebar, drakeClient e demais pendências foram preservados. Alguns pertencem à evolução anterior de certificados, outros precisam de revisão separada; não foram incluídos automaticamente em stage ou commit.

Não adicionar tmp, backups, planilhas, tokens ou capturas à entrega. A branch continua feature/importacao-certificados-drake; nenhuma integração da main ou publicação foi executada.

## Próximo passo

Implementar receptor persistente e processamento dos incrementais, ou a conferência de referência no upload, seguindo o planejamento. A base inicial está pronta, mas isso ainda não altera o comportamento de bloqueio/envio do app. Receptor de diagnóstico da porta 3110 continua independente.

## Conferência da referência no app — 06/11/2026

Implementada a comparação no upload e uma nova conferência imediatamente antes da reserva de cada envio. Correspondência exata por matrícula normalizada + tipo canônico + qualificação normalizada + emissão; os nomes Certificado/Certificate/Certificado / Certificate são equivalentes apenas para comparar o tipo. Não há correspondência aproximada de qualificações.

- Um ou mais documentos encontrados: POSSIVEL_DUPLICIDADE, sem envio em lote.
- Sem carga inicial, origem diferente/não configurada ou base vencida: REFERENCIA_INDISPONIVEL. Validade padrão de 48 horas, configurável entre 1 e 168 por DRAKE_REFERENCE_MAX_AGE_HOURS.
- Nenhuma correspondência com referência válida: mantém PENDENTE_ENVIO, sujeito aos bloqueios já existentes de histórico, conflito e concorrência.
- A conferência fica registrada em DrakeDocumentoConferencia com versão, horário, quantidade e amostra limitada de candidatos. Não gera tentativas de envio.
- Reserva de envio lê a origem com lock compartilhado; publicação de nova referência não cruza essa conferência dentro da transação. Não existe chamada externa na transação.

A interface mantém o tema claro e o layout existente, com os novos estados/filtros, situação da base, ação Conferir referência e documentos correspondentes consultados sob demanda, com paginação no backend. Pendências XLSX incluem os novos bloqueios. GET /api/treinamento/importacoes-certificados/[id]/referencia exige o mesmo acesso do fluxo, valida o vínculo item/lote HMG e retorna somente os dados mínimos do documento. POST da rota enviar com action=reference somente refaz a conferência; não envia ao Drake e não interfere nos itens já enviados/com erro de transporte.

Migração local aditiva: 20261106170000_add_drake_document_check. Backup validado antes da aplicação: backups/drake_reference_check_local_1793976796957.dump. Nenhuma alteração em produção ou regeneração do cliente compartilhado foi necessária.

Validação: testes básicos e de acesso/API passaram; novo teste com PostgreSQL isolado confirmou classificação do upload, paginação, tenant ausente, base vencida e documento incluído na referência depois da análise, todos bloqueados antes do transporte quando aplicável. A regressão de envio em PostgreSQL e simulação Postman local passou, incluindo seleção, concorrência, erro, timeout, ausência de retry e auditoria. TypeScript do escopo e lint passaram. Não houve geração de screenshots.

Conferência real pela API autenticada local da porta 3108: lote 1 teve somente o item 7 reanalisado, ficou POSSIVEL_DUPLICIDADE com um candidato na referência v1 e zero tentativas. Item 8 permaneceu ENVIADO com duas tentativas. A contagem global de tentativas permaneceu 16. A prévia local antiga precisou ser reiniciada porque não respondia nem à página de login; não havia espera ativa no banco. Somente os processos confirmados como pertencentes à prévia de certificados 3108 foram encerrados.

Além dos arquivos da etapa 1, esta etapa altera somente: modelo de conferência no schema, nova migração, certificadosDrakeReference.ts, importação/envio/resumo/exportação de certificados, APIs desse fluxo, página de importações e testes de certificados. As pendências anteriores de .env.example, Docker, package.json/lockfile, Sidebar e drakeClient continuam fora desta alteração; não houve stage, commit, merge ou deploy.

Ainda pendente: webhook/worker persistente e CSV incremental automático. Pela revisão de escopo do usuário, a resolução de duplicidades será manual no Drake; ações unitárias de atualizar/criar/excluir deixam de ser entregas obrigatórias desta fase. A consulta de candidatos é somente leitura; nenhum botão libera duplicidade ou altera documento existente. A base completa permanece com 167.450 documentos. A consulta direta por ID foi investigada em leitura e retornou 401 com as credenciais de aplicação; não será usada para presumir exclusões.

## Exclusão individual e Desfazer autorizados — 06/11/2026

Após a revisão de escopo anterior, o usuário pediu expressamente a implementação da exclusão por SyncDocument e do Desfazer por recriação. Esta seção prevalece sobre as notas anteriores que mantinham ações de escrita fora do escopo. O recurso continua restrito a HMG.

Fluxo: clicar em Solicitar exclusão no HMG, conferir funcionário, qualificação, emissão, validade e ID no modal e confirmar. Não exige digitar o GUID; justificativa é opcional. Modal acessível com componentes React Aria já instalados, tema claro, foco controlado e botões bloqueados enquanto processa. Nenhuma dependência instalada.

Enquanto a requisição está em andamento, mostra Processando exclusão… Aguardando o retorno do Drake. A confirmação técnica é exibida somente após receber o retorno. HTTP 200 com Deleted registra EXCLUSAO_ACEITA e informa expressamente que o aceite não garante execução bem-sucedida da ordem; exige conferência no Drake. Ignored, HTTP 202, sucesso não reconhecido, timeout, 408, 5xx ou falha de auditoria não são tratados como exclusão confirmada.

Backend valida acesso e origem HTTP, HMG/destino, vínculo item/lote, status de possível duplicidade, referência recente e versão, além da correspondência exata do ID ao funcionário/tipo/qualificação/emissão. Reserva por origem/documento antes da chamada externa, com índice único parcial para solicitações em andamento/aceitas/incertas. Sem retry automático. Rejeições 4xx podem receber nova tentativa somente após nova confirmação manual; cada tentativa é preservada.

Payload de exclusão: Header.Deleted=true, OnInsert=Ignore, OnUpdate=Ignore, OnDelete=Execute; Selector.Id; Payload vazio. Auditoria preserva usuário, justificativa, versão, cópia dos dados de referência, payload, HTTP, resposta, erro e horários. Fonte do contrato: https://sapiensia.atlassian.net/wiki/spaces/SIA/pages/3321397279/API+de+Sincroniza+o+de+Dados .

Desfazer aparece para exclusão com retorno explícito Deleted e cópia suficiente de certificado. Exige nova confirmação em modal; não digita ID. Recria somente os campos preservados com um ExternalId estável por exclusão, OnInsert=Execute e OnUpdate/OnDelete=Ignore. Não recupera o ID original, anexos, nem outros campos ausentes do relatório (por exemplo recebimento/emissor quando não preservados). A limitação é exibida antes de confirmar. Cópia insuficiente ou tipo não suportado bloqueia recriação. Retorno Inserted registra RECRIACAO_ACEITA, com nova auditoria ligada à exclusão; retornos incertos bloqueiam repetição. Não há liberação automática dos itens nem exclusão física da referência.

APIs POST: /api/treinamento/importacoes-certificados/[id]/referencia/excluir e /desfazer. Acesso igual ao fluxo de certificados: Administração e Treinamento com edição; Visualizador sem acesso. A consulta de candidatos informa a última situação da exclusão e eventual recriação, para continuidade após atualizar a página.

Migrações locais, com backup validado antes de cada uma: 20261106190000_add_drake_document_delete e 20261106200000_add_drake_document_restore. Dumps: backups/drake_document_delete_local_1793983658251.dump e backups/drake_document_restore_local_1793984125452.dump. Sem implantação ou migração em produção.

Verificação local: contrato destrutivo exato, confirmação, ID fora do contexto, versão alterada, restrição a produção, concorrência, resposta Deleted, rejeição 4xx, retorno Ignored, 5xx, timeout, falha de auditoria, recriação por chave estável, proibição de recriar exclusão incerta, cópia insuficiente e bloqueio de repetição de recriação foram exercitados com PostgreSQL isolado e mock Postman. Tipo/lint e controle de acesso passaram. Os retornos simulados não comprovam comportamento real de exclusão/recriação no Drake; piloto real continua não executado.

Na base local de trabalho: 0 exclusões e 0 recriações solicitadas; referência com 167.450 documentos e 16 tentativas anteriores de envio preservadas. Não foram disparadas exclusões/recriações reais, e as pendências de outros escopos continuam sem alteração.


## Redesenho da interface — 06/11/2026

A página de certificados foi reorganizada em tema claro com os componentes React Aria e ícones Lucide já instalados. A tabela é a área principal; histórico e nova importação ficam em modais separados. O modelo XLSX continua no modal de importação. As situações têm filtros rápidos, busca, exportação, seleção explícita de até 50 certificados e confirmação com a lista exata antes de enviar.

O botão Revisar abre um painel lateral com os dados do certificado, motivo do bloqueio e tentativas anteriores. Possíveis duplicidades mostram os documentos correspondentes nesse painel; exclusão e recriação mantêm a confirmação individual, indicação de processamento e distinção entre aceite HTTP e execução efetiva no Drake. Nenhuma ação destrutiva ocorre ao abrir ou fechar esses componentes.

Foram removidos os cartões redundantes e expansões dentro das linhas. Tabela com cabeçalho fixo, rolagem contida e paginação. O layout externo remove a caixa adicional e a largura mínima somente nesta rota; a barra superior tem apresentação compacta opcional somente aqui. Nenhuma biblioteca, regra de acesso, API ou estrutura do banco foi alterada nesta etapa.

Verificação: TypeScript do escopo e ESLint dos arquivos de interface aprovados. Navegação real local em 1440 e 390 px; histórico, troca de lote, filtro de prontos, seleção por teclado, confirmação de envio cancelada, revisão de duplicidade e confirmação de exclusão cancelada. Paginação 1 → 2 → 1 validada. Modelo respondeu HTTP 200, MIME XLSX e assinatura ZIP esperada. Nenhum envio, exclusão ou recriação real foi executado durante esta verificação; rotas de escrita no Drake foram bloqueadas no navegador de QA. Sem commit, deploy ou migração de produção.


## Confirmação de todos os aptos no modal — 06/11/2026

O upload permanece no modal enquanto carrega e analisa. Em seguida apresenta totais de aptos, itens para revisão, duplicados desconsiderados e já enviados/confirmados, com prévia filtrada e paginada. Uma única confirmação autoriza todos os aptos do arquivo, independentemente da página exibida; não é mais necessário selecionar linhas ou confirmar grupos de 50. A ação Processar aptos reabre a mesma conferência para lotes anteriores.

Contrato adicional do POST /api/treinamento/importacoes-certificados/[id]/enviar: { confirmar: true, todosPendentes: true, totalEsperado: N }, com N entre 1 e 20.000 e sem limit/itemIds. Sob a reserva do lote, captura somente os IDs PENDENTE_ENVIO e compara a quantidade com a prévia; se mudou, retorna conflito antes de qualquer envio. A seleção individual anterior permanece compatível na API, até 50, mas não é mais exigida pela interface. O modo completo limita a lista resumida da resposta a 50 resultados; todos os resultados detalhados continuam preservados no banco e disponíveis na tabela/exportação.

O servidor usa o mesmo envio sequencial por SyncDocument, rechecando cada certificado antes de reservá-lo. Erros de validação, possíveis duplicidades e demais bloqueios não são enviados. Resultados incertos interrompem a execução para conferência, sem repetição automática. O modal bloqueia fechamento durante upload/envio e apresenta progresso e resumo final; os detalhes continuam paginados na tela. Sem alteração de schema, migração ou produção.


## Visão inicial por arquivo — 06/11/2026

A entrada da página agora lista as planilhas importadas, com busca, filtro e paginação. Cada arquivo mostra nome, responsável, status, última atualização e barra segmentada: enviados/confirmados em verde, aptos aguardando em azul, revisão em amarelo e duplicados desconsiderados em cinza. O percentual é explicitamente de enviados ao Drake sobre o total do arquivo, sem presumir confirmação de negócio. Ao abrir um arquivo, a tabela e o resumo gráfico ficam disponíveis; o histórico deixou de ser um modal separado redundante.

Evidências desta etapa: tipo/lint do escopo; teste de API e controle de acesso; PostgreSQL em schema isolado com mock HTTP local, incluindo envio de 51 aptos por uma confirmação, preservação de bloqueados, rejeição de quantidade alterada, concorrência e interrupção em resultado incerto. Navegador com fixtures: upload com fechamento bloqueado, resumo com prévia paginada e 51 aptos/2 bloqueados, uma única chamada de confirmação independente da página, processamento com fechamento bloqueado e resumo 51/51. As fixtures de interface e HTTP não alteraram os documentos do Drake real. Nenhum envio externo real, commit, deploy ou migração desta etapa.


## Versões corrigidas, edição e comentário compartilhado — 06/11/2026

Implementados Importar planilha corrigida (versão completa vinculada ao histórico anterior), consulta de versões substituídas sem novos envios, edição individual com Salvar ou Salvar e enviar e um comentário único por carregamento, compartilhado entre todas as versões e somente no Crew. Correções preservam dados originais e tentativas e passam novamente por validação, consulta de funcionário e bloqueios de duplicidade. Registros já enviados ou incertos permanecem sem edição. Há controle de concorrência e auditoria de alterações. Detalhes e contratos: docs/certificados-drake-correcoes-versoes.md.

Migração 20261106210000_certificados_versions_edits aplicada apenas no banco local após backup validado. Sem regeneração do client compartilhado e sem alterações em produção. Testes de correção/versões em schema isolado e testes de API/acesso aprovados; nenhuma operação de envio/exclusão/recriação real foi executada nesta verificação.


## Descrição, conciliação entre arquivos e cancelamento — 06/11/2026

Descrição curta obrigatória e atômica no novo upload, identificando o carregamento na lista e na busca; editável e compartilhada pelas versões. Na visão interna permanece somente Subir atualização. Pendências de outros arquivos são encerradas como resolvidas quando há envio posterior de certificado com a mesma identidade, preservando origem, valores e histórico. Cancelamento por registro ou por pendências do arquivo exige motivo e confirmação; é somente no Crew. O progresso distingue enviados, resolvidos e cancelados, com 100% somente após todos os registros terem desfecho. Incertos e correções mais recentes não são ocultados. Sem migração adicional, dependências novas, alteração de produção ou envio real nesta etapa. Contratos, limites e validações em docs/certificados-drake-correcoes-versoes.md.
