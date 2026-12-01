# Base de documentos Drake e conferência antes do envio

Planejamento de 06/11/2026. Implementação ainda pendente. Complementa o fluxo de importação de certificados existente, sem alterar SISPAT, remanejamentos ou o Jornada.

## Decisões e evidências

- Fonte inicial atualizada: `C:/Users/luanx/Downloads/7_Certificados dos Funcionários_06_11_2026 11_22_28.xlsx`, substituindo o `d7.xlsx` anterior pela versão com última alteração. Manter a origem **HMG** confirmada para esta carga. Carga no banco local do Crew; não autoriza carga ou escrita em produção.
- Na versão nova foram examinados metadados, cabeçalho e uma amostra de três linhas de datas: 19.137.451 bytes, uma aba `Nome da planilha`, dimensão declarada A1:W167453. Dimensão não é contagem validada de documentos; registros completos não foram processados.
- Colunas essenciais presentes: ID do documento, emissão, validade, qualificação, sigla, tipo, matrícula, nome, criação do documento e treinamento online. Há colunas adicionais de certificadora e dados funcionais.
- A nova versão declara `ÚLTIMA ALTERAÇÃO DO DOCUMENTO` (coluna U), além dos responsáveis pela alteração e criação (V e W). A última alteração será o controle de versão do documento; criação não substitui alteração. Nas três linhas amostradas, criação/alteração são valores numéricos Excel com fração de dia: o parser deve preservar horário e tratar o fuso da origem explicitamente, sem confundir com datas civis de emissão.
- Webhook real observado: objeto com `name`, `url` e `validUntil`. A data de expiração do link não é a data de geração do relatório.
- A chave de identidade será origem/tenant + ambiente + ID do documento. Nunca usar hash da linha, matrícula ou qualificação como identidade do documento.
- IDs diferentes com informações equivalentes permanecem como documentos distintos e geram alerta. Não haverá fusão ou exclusão automática.
- A carga da referência não gera envio ao Drake nem libera automaticamente lotes já analisados.

## Resultado esperado

O usuário importa sua planilha de certificados. O Crew valida os dados, compara com a referência local do mesmo ambiente e separa novos, já processados, possíveis duplicidades, conflitos e inválidos. Somente itens liberados podem ser selecionados para envio. Possíveis duplicidades são apresentadas para conferência; a resolução atual é manual no Drake. Não implementar escolha de documento, liberação forçada, atualização ou exclusão na tela nesta fase.

## Modelo de dados proposto

Usar tabelas próprias no PostgreSQL já utilizado pelo Crew, com migração aditiva. Não criar outro servidor/banco nem instalar uma fila externa.

### Origem da referência

`DrakeDocumentoOrigem`: ambiente, tenant, escopo esperado, versão da base, situação (sem carga, carregando, pronta, desatualizada, erro), carga inicial concluída, data de geração da fonte quando disponível e última atualização bem-sucedida. Exigir carga inicial validada para liberar comparação automática. Disponibilidade e frescor devem ser apresentados separadamente.

### Documento de referência

`DrakeDocumentoReferencia`: origem, ID Drake, matrícula original e normalizada, nome mínimo necessário, tipo original e normalizado, qualificação original e normalizada, sigla, emissão, validade opcional, criação e alteração na fonte quando disponíveis, modalidade online quando informada, hash dos campos de negócio, primeiro/último recebimento e carga responsável pela última versão.

- Unique em origem + ID Drake; índice composto em origem + matrícula + tipo + qualificação + emissão.
- Datas civis preservadas como datas, sem deslocar emissão por conversão de fuso. Criação/alteração mantêm semântica de instante e fuso do relatório.
- Não usar validade, nome do trabalhador ou nome da certificadora como parte da chave de duplicidade.
- Não associar obrigatoriamente a Funcionario: o relatório pode conter pessoas ainda não cadastradas no Crew. Matrícula continua disponível para conferência.
- Não persistir no modelo operacional funções de folha/operação, admissão ou demissão apenas porque existem no arquivo. Preservar o arquivo original em armazenamento privado com retenção definida.
- Os nomes dos responsáveis pela criação/alteração são metadados opcionais da fonte, não os usuários responsáveis por ações no Crew. Não são necessários à identificação/deduplicação e não devem ampliar a exposição de dados pessoais na interface.
- Manter evidência de revisões alteradas, ligada à carga, para auditoria e recuperação da referência. Não reescrever tentativas de envio existentes.

### Recebimento e processamento

`DrakeDocumentoCarga`: origem, modo (inicial/incremental/completa), nome, hash do arquivo, data de geração quando informada, janela e filtros declarados, validade do link, armazenamento privado, status, progresso, contadores, erro seguro e início/fim.

Unique de arquivo processado por origem + hash + versão do parser; reentregas devem ser registradas sem repetir aplicação. Carga com falha pode ser retomada/reexecutada explicitamente. Guardar resumo e amostra limitada dos erros por linha, com paginação.

Usar staging associado à carga. Dados parcialmente lidos não são referência ativa. Uma falha não substitui a última base válida. Evitar uma tabela de controle por linha apenas para contar registros sem alteração; o staging pode ser limpo após a retenção operacional.

### Conferência dos itens de importação

Guardar por item: situação da conferência, versão da referência consultada, candidato(s), quantidade e data da análise. Separar essa situação do status de transporte ENVIADO/ERRO_DRAKE/NAO_CONFIRMADO. A escolha e correção de documentos permanecem fora do Crew nesta fase.

Não fabricar tentativas HTTP para consultas de referência. Ações destrutivas futuras exigirão autorização, conferência do ID, justificativa e auditoria próprias; não estão habilitadas nesta entrega.

## Carga inicial com d7.xlsx

1. Usar a nova versão com última alteração como carga inicial, confirmar checksum e origem HMG, guardar cópia privada intacta e registrar a carga. O arquivo d7 anterior permanece referência histórica, sem carga cumulativa dos dois arquivos.
2. Usar um importador de referência separado do upload de certificados, cujo limite e finalidade são diferentes. Não aumentar indiscriminadamente o limite de upload do app.
3. Ler XLSX em fluxo, com recursos existentes no projeto; gravar staging em lotes, sem montar o arquivo inteiro como JSON em memória. CSV com delimitador `|` e aspas `"` também deve usar parser de registros, nunca split por linha/separador.
4. Resolver colunas pelo cabeçalho, aceitando ordem diferente e colunas extras. Identificar aba sem ambiguidade. Validar GUID, matrícula, tipo, qualificação e emissão. Validade vazia é válida para documento sem expiração; não converter em data fictícia.
5. Mesmo ID repetido com conteúdo igual: contar e desconsiderar repetição. Mesmo ID repetido com conteúdo conflitante: bloquear a carga para correção, sem escolher a última linha silenciosamente.
6. Linhas malformadas, datas impossíveis, fórmulas em campos obrigatórios e colunas ambíguas geram erro. A carga inicial só fica pronta após validação integral; erros não devem produzir falsa ausência de documentos.
7. Apresentar totais reconciliados de linhas, IDs distintos, válidos, repetidos e inválidos, sem despejar conteúdo no terminal/chat.
8. Aplicar a referência validada de forma transacional e publicar a versão concluída. Rede, download e leitura do arquivo ficam fora da transação. Preservar a versão anterior para recuperação da referência.
9. Conferir amostras conhecidas (incluindo a matrícula do item 8), contagens e ambiguidade. Reexecutar o mesmo arquivo deve inserir zero novos documentos.

## Incrementais diários: janela de três dias

- A janela de três dias é do relatório agendado no Drake; não restringir novamente pelos campos de emissão no Crew. Definir fuso America/Sao_Paulo e documentar limites da janela.
- Preferir registros criados **ou alterados** na janela. Se o Drake só oferecer criação, declarar cobertura parcial: alterações de documentos antigos não serão detectadas. Não anunciar essa limitação como resolvida.
- A coluna de última alteração está confirmada no novo XLSX. Configurar também o filtro do relatório agendado para incluir alterações nos últimos três dias; a presença da coluna, por si só, não muda o filtro da exportação. Preservar criação como alternativa no filtro para documentos novos cuja alteração possa vir vazia.
- Exigir as mesmas colunas essenciais e origem. Evoluções do layout precisam de versão/validação, não de inferência silenciosa.
- Primeiro recebimento durante carga inicial permanece na fila. Aplicar inicial antes dos incrementais, em ordem controlada.
- Atualização por ID: inserir novo, atualizar alterado, desconsiderar igual. Campos opcionais ausentes da versão do layout não equivalem a apagar valores existentes. Campo presente e vazio exige a semântica definida no contrato.
- Não deixar callback antigo sobrescrever informação nova. Preferir ultimaAlteracaoFonte; na ausência, solicitar data de geração no contrato do relatório e serializar a origem. Horário de recebimento sozinho não prova frescor. Recebimentos de ordem indeterminada ficam para conferência/reexportação, sem sobrescrita automática insegura.
- Para um ID já conhecido: última alteração maior permite atualizar; menor é desconsiderada como versão antiga; igual com hash igual é repetição; igual com conteúdo diferente gera conflito para conferência. Não resolver igualdade por ordem de chegada. Última alteração ausente/inválida precisa de tratamento explícito, sem sobrescrever uma versão conhecida mais recente.
- Um erro de processamento não marca o lote como aplicado. Exibir última carga concluída, janela e falhas. Janela sobreposta reduz perdas recentes, mas não recupera automaticamente falhas mais antigas que três dias.
- O webhook atual não informa geração, janela ou tenant de forma comprovada. Vincular origem por configuração/credencial do endpoint; pedir esses metadados ao relatório quando possível. Não inferir ambiente pelo nome do arquivo ou pelo host do armazenamento.

## Receptor definitivo e download

O script da porta 3110 e o túnel do VS Code são somente diagnóstico. Para rotina diária, usar rota dedicada no backend e armazenamento persistente, sem depender do computador/túnel.

Contrato inicial: `POST /api/integracoes/drake/documentos/webhook`, Bearer próprio por origem, body com name/url/validUntil e metadados opcionais versionados. Responder 202 somente após persistir o recebimento. Processar download/parser fora da requisição, por worker do próprio projeto, com reserva/heartbeat, uma execução por origem e recuperação de interrupção. Rejeitar credencial ausente/incorreta; não aceitar sessão comum do usuário como credencial do remetente.

Download: HTTPS, domínios explicitamente permitidos por ambiente, bloqueio a destinos privados/locais e redirecionamentos não validados, tempo/tamanho máximos e validação do formato real. Não encaminhar token do webhook ou token Drake para a URL de arquivo. Nome remoto não determina caminho de gravação. URLs assinadas, cookies e tokens não entram em logs ou respostas da interface.

Repetir apenas downloads com falha transitória, com limite e antes da expiração. Link expirado exige novo relatório. Não copiar a política de retry para envios de certificados, que continuam sem repetição automática após resposta ambígua.

### Correção controlada de ano de emissão — 30/11/2026

Quando uma data recebida começar com ano `00`, o importador pode trocar apenas esse prefixo por `20` se — e somente se — os dois últimos dígitos forem iguais aos do ano corrente. A correção fica registrada no resumo da carga, com as linhas normalizadas. Qualquer outro ano iniciado em `00`, data impossível ou formato diferente continua inválido e bloqueia a carga completa com alerta.

## Regras antes de enviar certificados

Ordem de validação:

1. Validar linha e duplicidades dentro do próprio arquivo; preservar bloqueios atuais.
2. Verificar origem, carga inicial completa e frescor. Limite inicial proposto: 48 horas para rotina diária, configurável. Base ausente/desatualizada ou escopo não confirmado impede classificar ausência como novo; sem liberação em massa por exceção.
3. Consultar histórico de envio do Crew, incluindo outros lotes: em andamento ou não confirmado bloqueia; enviado sem alteração é desconsiderado, mesmo antes do próximo relatório Drake.
4. Comparar referência por funcionário + tipo + qualificação + emissão. Nome é normalizado apenas para comparação (acentos/espaços/caixa), sem correspondência aproximada. Siglas/aliases só com mapeamento validado; não substituir identidade por nome de pessoa.
5. Zero candidatos, base adequada e sem envio anterior: novo, pronto para envio.
6. Um ou mais IDs diferentes correspondentes: possível duplicidade, bloqueada para envio em lote, ainda que dados pareçam iguais. Apresentar diferenças e candidatos paginados.
7. Conferência unitária somente leitura: mostrar IDs, qualificação, emissão e validade para o usuário resolver no Drake. Não habilitar sobrescrita, exclusão, fusão ou liberação forçada de duplicidade no Crew nesta fase.
8. Criação liberada continua usando ExternalId estável. A possível integração futura de atualização/exclusão por Selector.Id fica documentada, sem habilitar endpoint de escrita ou botão agora.
9. Revalidar referência, candidatos e bloqueios ao reservar cada envio; a análise no upload pode ter ficado antiga. Serializar reserva com mecanismo já existente e impedir decisão vencida de passar.

Qualquer integração futura de atualização ou exclusão por ID precisa de escopo explícito e piloto autorizado em HMG antes de disponibilização. Não executar o piloto só porque o contrato foi documentado.

## Após o envio

- Preservar payload e resposta reais por tentativa, usuário e duração. ENVIADO continua distinto de CONFIRMADO.
- Inserted/Updated/AlreadyUpToDate não fornecem necessariamente documentId. Guardar o envio local pendente de conciliação para impedir nova criação, sem inventar GUID ou marcar referência como confirmada.
- Conciliar com relatório posterior por dados suficientes e identidade/ExternalId quando disponível; ambiguidade exige conferência. Esse bloqueio local é indispensável entre atualizações diárias.
- Não marcar tentativa manual do Postman como envio feito pelo app. Não modificar tentativas antigas para acomodar a nova base.

## Duplicidades, exclusões e interface

- Listar grupos de possíveis duplicidades com paginação no backend, filtros por matrícula/qualificação/tipo e IDs individuais. Não impor unique à chave de negócio: os dados duplicados são justamente o objeto de análise.
- Tela de importação mostra separado: novos, já processados, possíveis duplicidades, referência indisponível e erros. Detalhe individual exibe candidato(s), diferenças e versão da base para conferência, sem ações de resolução no Crew nesta fase.
- Mostrar origem HMG/produção, última geração conhecida, última carga concluída e escopo. Não expor URLs assinadas, tenant, tokens ou arquivos brutos em tabela pública.
- Acesso humano: Administração e Treinamento Editor/Gestor, preservando a regra existente; Visualizador continua sem acesso ao fluxo. Credencial do webhook não autoriza APIs humanas.
- Ausência em incremental nunca significa exclusão. Exportação completa periódica, por exemplo semanal, só gera candidatos a ausentes após validar mesma origem/escopo e integridade. Não excluir documentos no Drake; conferência de ausentes é melhoria posterior.
- Carga diária atualiza a referência automaticamente; envio de certificados pelo usuário continua manual e confirmado.

## Entrega em etapas e verificações essenciais

1. Migração aditiva, importador em fluxo e relatório seco do d7; depois carga inicial local HMG e conferência. Sem endpoints de escrita Drake nesta etapa.
2. Receptor persistente, worker, download seguro, CSV/XLSX, idempotência e histórico paginado; manter receptor temporário até validar entrega real ponta a ponta.
3. Comparação no upload, novos bloqueios e revalidação no envio; incluir envios anteriores ainda não conciliados.
4. Conferência unitária somente leitura e atualização segura da referência após correções externas no Drake. Escritas de resolução de duplicidade ficam para evolução futura expressamente solicitada.
5. Validar incremental real repetido, recuperação após interrupção, estado da referência e roteiro operacional. Produção exige configuração separada e validação específica; não é liberada por esta carga HMG.

Checks essenciais, sem imagens ou baterias redundantes: reimportação idêntica sem novos registros; mesmo ID atualizado; duplicidade de IDs distintos bloqueada; ambientes separados; arquivo inválido não publica base; entrega antiga não regride dados; ausência em incremental não exclui; acesso negado corretamente; análise vencida revalidada; envio ambíguo não reenviado; arquivo grande processado com memória limitada. Usar simulação local do contrato HTTP para falhas e piloto mínimo autorizado para comprovação real.

## Fora do escopo e pontos a confirmar

- Não remover documentos automaticamente, não mudar regra SISPAT e não fazer sincronização irrestrita em produção.
- Não instalar infraestrutura adicional sem necessidade comprovada.
- Última alteração confirmada no novo XLSX. Ainda confirmar o fuso/precisão da exportação, cobertura de valores vazios e filtro por alteração no agendamento. A data de geração do relatório continua pendente; validUntil não serve para essa finalidade.
- Confirmar que o d7 representa o escopo completo desejado em HMG; dimensão de planilha não comprova abrangência.
- Definir retenção dos arquivos privados e revisões, host de armazenamento permitido por ambiente e agenda do relatório antes da rotina permanente.
- Registrar a preferência por CSV incremental (`|`, aspas `"`, UTF-8) e manter XLSX para a carga inicial existente.

## Estado ao encerrar o planejamento

Plano e novo cabeçalho conferidos. Nenhuma migração nova, carga de registros, envio ao Drake ou implantação foi executada nesta etapa. Próxima execução: implementar a etapa 1 e popular a referência **local HMG** a partir da nova versão XLSX com última alteração, sem processar outros arquivos ou enviar certificados.

## Execução da etapa 1 — 06/11/2026

Etapa implementada e validada no banco local HMG: cinco tabelas novas, importador XLSX em fluxo, staging, publicação transacional, revisão de alterações e idempotência por origem/hash/versão do parser. A carga inicial contém 167.450 documentos válidos (158.041 certificados e 9.409 ASOs), 6.203 matrículas e 140 grupos de possíveis duplicidades, preservados integralmente. Reexecução do arquivo inseriu e atualizou zero documentos. Nenhum envio Drake ou alteração em produção.

Detalhes de backup, testes, operação, limitações e arquivos segregados em [certificados-drake-entrega-base-referencia.md](certificados-drake-entrega-base-referencia.md). O restante deste plano continua pendente: CSV incremental, webhook persistente/worker, conferência no upload, decisões unitárias e revalidação no envio. A nova referência ainda não muda a seleção/envio do app.

## Conferência no upload e antes do envio — 06/11/2026

Comparação com a referência implementada e validada, com bloqueios POSSIVEL_DUPLICIDADE/REFERENCIA_INDISPONIVEL, snapshot de versão por item, reconferência de lotes antigos sem reenviar, filtros e candidatos paginados. O item 7 do lote local conhecido foi bloqueado corretamente após a reconferência; item 8 e as 16 tentativas anteriores foram preservados. Sem chamadas de escrita Drake.

Essa entrega antecipa a etapa 3 enquanto a referência inicial já está disponível. A automação do receptor/incrementais (etapa 2) continua pendente. A etapa 4 passa a cobrir somente conferência e reconciliação após correção externa, conforme revisão de escopo abaixo. A interface não oferece liberação irrestrita nem ações de escrita para resolver duplicidades. Detalhes e verificação no relatório de entrega.

## Revisão de escopo: resolução externa e consulta por ID — 06/11/2026

Decisão do usuário: o Crew identifica, bloqueia e apresenta os documentos; o usuário resolve duplicidades diretamente no Drake. Ações unitárias de escrita deixam de ser pendência obrigatória da etapa 4. Exclusão por integração permanece somente como possibilidade futura, sem implementação ou execução nesta etapa.

Consulta investigada: GET /api/v2/Document/{id}. Swagger descreve "Não pode ser acessado por uma aplicação". Os testes de leitura com IDs conhecidos retornaram 401 em HMG e produção. A consulta de controle CrewRotation/FilterWorkers retornou 200 com a credencial do Jornada em produção, indicando que essa credencial continua válida para uma rota permitida.

Não interpretar 401/403, timeout ou ausência na consulta de necessidades como documento excluído. Uma futura verificação por ID deve distinguir documento ativo, exclusão comprovada e resultado inconclusivo. Mesmo 404 precisa de semântica/permissões validadas antes de remover o bloqueio. Enquanto não houver consulta suportada, manter a referência e reconciliar por exportação completa validada ou relatório que informe exclusões de forma explícita.

Contrato de exclusão reservado para estudo futuro: SyncDocument com Selector.Id, Header.Deleted=true, OnDelete=Execute e OnInsert/OnUpdate=Ignore. Não gerar nem enviar esses comandos agora. O sucesso HTTP deverá ser seguido de verificação de negócio e atualização auditada da referência, nunca de remoção silenciosa de histórico.

## Evolução autorizada: exclusão e Desfazer

O usuário autorizou posteriormente as ações de exclusão por ID e Desfazer, substituindo a decisão anterior de somente leitura para essas ações. Implementação local HMG descrita no relatório de entrega: confirmação por clique após mostrar detalhes (sem digitar GUID), estado de processamento, confirmação técnica após retorno HTTP e aviso explícito de que HTTP 200 não garante execução bem-sucedida no Drake. Desfazer recria campos preservados por uma chave externa estável; não restaura ID original/anexos e exige confirmação independente. Auditoria e proteção contra reenvio em respostas incertas para ambos. Nenhuma operação destrutiva real foi executada pela implementação/testes.
