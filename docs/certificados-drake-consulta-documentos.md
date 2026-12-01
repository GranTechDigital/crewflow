# Consulta de documentos antes da sincronização

Inspeção em 05/11/2026 dos contratos públicos de produção: [Swagger v1](https://drake.bz/api/docs/v1/swagger) e [Swagger v2](https://drake.bz/api/docs/v2/swagger). Não foram feitas chamadas autenticadas nem alterações no Drake nesta investigação.

## Candidato para conciliação

`GET /api/v2/ThirdPartyResponse/Request/FilterWorkerDocuments`

- `workerId`: string obrigatória, ID interno do trabalhador; não é a matrícula.
- `textSearch`: string opcional.
- `page`, `limit`: inteiros opcionais.
- Cabeçalhos: Authorization Bearer e X-SAPIENSIA-TenantId.
- Permissão declarada: Responder solicitações de serviço terceirizado - Ler.
- Retorno: PagedResult de WorkerDocumentModel, contendo Id, Worker, DocumentType, Qualification, IssuedDate, ValidUntil, ReceiptDate, Deleted e anexos. Id é do registro do documento; IDs de anexos não devem ser usados como IDs de certificados.

Exemplo de caminho para HMG, ainda sem validação autenticada:

```text
https://hmg.drake.bz/api/v2/ThirdPartyResponse/Request/FilterWorkerDocuments?workerId=<GUID>&page=1&limit=50
```

O contrato não comprova a abrangência dessa consulta fora do módulo de terceiros. Antes de adotar, validar permissões, paginação, documentos históricos/vencidos e possíveis restrições do módulo no tenant real. Resposta vazia ou acesso negado não autorizam concluir que o certificado não existe.

## Alternativas

- `GET /api/v1/BI/Document?workerId=<GUID>&page=1&limit=50&onlyValid=false`: permissão Widget de documentos - Ler; retorna DocumentModel com Id, Title, IssuedDate e ValidUntil. Não declara Qualification e DocumentType separados; tem menos informação para uma correspondência segura.
- `GET /api/v1/BI/Documents`: o plural retorna DocumentWidget; seu modelo não contém o Id do certificado. Documents representa arquivos/anexos, não é equivalente ao registro do certificado.
- `GET /api/v2/Integration/Customer/WorkerCompliance`: aceita workerId, cpf, rne ou sispat e exposeUris. Permissão Obter conformidade do trabalhador - Executar. Retorna trabalhador, requisitos e evidências, mas o modelo de evidência não declara ID do documento e a consulta não é garantia de histórico completo.
- `GET /api/v2/Integration/Customer/Workers`: integração permitida com permissão Obter trabalhadores - Executar; fornece Id, Cpf e Sispat. Não expõe filtro por matrícula no contrato.
- `GET /api/v2/Document/{id}`, Lookup/Workers e Queries/Query/Execute: descritos como não acessíveis por aplicação. Não assumir compatibilidade com token de integração.

## Fluxo proposto, ainda não implementado

Resolver o ID interno do trabalhador, consultar todas as páginas e comparar tipo, qualificação e emissão. Um único candidato permite preparar uma atualização por Selector.Id; mais de um deve bloquear para conferência. Criar por ExternalId apenas após consulta completa e confiável sem correspondência. Ainda é necessário validar atualização por Id e eventual associação do mapa externo no HMG, sem presumir que Payload.ExternalId crie esse vínculo.

## Implementação encontrada no Jornada

Código local conferido em `C:/Users/luanx/Desktop/Desenvolvimento/Jornada/apps/api/src/modules/expiring-requirements/services/drake-qualification-needs.client.ts`, método fetchPage: usa `GET /api/v2/Compliance/IndividualQualificationNeeds/GetAll`, filtro `[["workerId","=",workerId]]`, skip/take de 100, ordenação por expirationDate e select de id, qualificationName, qualificationNeedTypeName, expirationDate. O Swagger v2 declara permissão Necessidades de qualificação individuais - Ler.

Esse fluxo lista necessidades/vencimentos. O id consumido pelo Jornada é tratado como ID da necessidade, não há evidência no adapter de que seja ID do documento para SyncDocument. Não usar esse id em Selector.Id sem validar a relação com o documento.

O WorkerId é resolvido no client de Crew Rotation, método findWorkerByRegistration, por `GET /api/v2/CrewRotation/FilterWorkers`, filtro `["workerRegistration","=",registration]`, hideWorkersWithoutMovements=false e conferência exata da matrícula retornada. Esses achados são leitura do código local; nenhuma consulta ao Drake foi executada para esta comparação.

## Teste de leitura no HMG em 05/11/2026

Foi usado o token de integração já configurado no Crew, sem alterações de credenciais, para consultar somente o funcionário do item 8 (matrícula FRI-01-11174).

1. `GET /api/v2/CrewRotation/FilterWorkers`, seguindo os parâmetros do Jornada e filtro exato por workerRegistration: HTTP 403, corpo vazio. O Swagger informa permissão Programação Logística - Ler.
2. Como alternativa, `GET /api/v2/Integration/Customer/WorkerCompliance`, com o CPF obtido do cadastro local e exposeUris=false: HTTP 403, corpo vazio. O Swagger informa permissão Obter conformidade do trabalhador - Executar.

As respostas não forneceram WorkerId. Por isso, a consulta de documentos por workerId ainda não foi executada: não foi inventado um GUID nem realizada busca geral de colaboradores. Os resultados brutos dessas duas leituras ficaram em tmp, sem cabeçalhos de autenticação. CPF e credenciais não foram incluídos neste documento.

O token aceita SyncDocument conforme o teste anterior, mas essas consultas de leitura foram negadas. Validar as permissões da aplicação HMG para Programação Logística - Ler e para a consulta de documentos pretendida (Responder solicitações de serviço terceirizado - Ler ou Widget de documentos - Ler). A origem exata da negação deve ser conferida na configuração do Drake; HTTP 403, por si só, não distingue todas as regras de autorização.

Nenhum documento foi criado, atualizado ou excluído neste teste.

## Caminho confirmado com credenciais de produção do Jornada

Leitura em 05/11/2026, sem envio ou alteração de certificados. A busca exata de matrícula via CrewRotation/FilterWorkers retornou HTTP 200 e um funcionário. As rotas ThirdPartyResponse/Request/FilterWorkerDocuments e v1/BI/Document retornaram HTTP 403 também com essa credencial.

Foi confirmado um caminho alternativo de leitura:

1. `GET /api/v2/Compliance/IndividualQualificationNeeds/GetAll`, filtro por workerId conforme Jornada: HTTP 200. Retornou as necessidades com qualificationId e relationshipSetId.
2. `GET /api/v2/Compliance/IndividualQualificationNeeds/GetNeedsAttendances?workerId=<GUID>&qualificationId=<GUID>&relationshipSetId=<GUID>`: HTTP 200 para a qualificação alvo. Retornou `data[]` com `origemAtendimento`, `certificadoId`, `qualificacaoNome`, `emissao`, `recebimento`, `validade`, `tipoCertificado`, `documents` e `urls`.
3. `GET /api/v2/Compliance/IndividualQualificationNeeds/GetNeedsByContext` com os mesmos três parâmetros: HTTP 200; fornece contexto, emissão e validade, mas seus IDs de necessidade/calculatedCertificationId não devem ser confundidos com certificadoId.

A qualificação ACESSO POR CORDAS do funcionário do item 8 possui certificado em produção com emissão 24/06/2025 e validade 24/06/2028, iguais aos dados da importação. O relatório individual com o ID retornado foi salvo em Downloads, fora da documentação versionada. Esse documento de produção não deve ser confundido com o criado no piloto HMG.

A consulta de atendimentos trouxe um certificado nesse contexto. Isso não demonstra inventário completo de todos os documentos ou de versões históricas. O candidato a Selector.Id é o campo certificadoId; o uso dele no SyncDocument e o vínculo com ExternalId ainda não foram testados. Não foi executado POST ou sincronização em produção.

## DQL DocumentDefault observado na interface

O usuário identificou a consulta da tela: `POST /api/v2/DqlFilter/ExecuteFilter`, context=DocumentDefault, expressions de filtro, orderExpressions e paginação page/limit. O Swagger HMG foi novamente obtido em 05/11/2026 e declara expressamente: **Não pode ser acessado por uma aplicação.** O contrato público de produção consultado apresenta a mesma restrição.

Foram feitas duas chamadas de consulta (ExecuteFilter é uma operação de leitura apesar do método POST), com filtro de matrícula FRI-01-11174 e limite de um resultado: HMG com a credencial do Crew e produção com a credencial do Jornada. Ambas retornaram HTTP 401 e corpo vazio. Nenhuma alteração de documentos foi executada.

O teste não validou o nome da propriedade WorkerRegistration no contexto DQL: a autenticação foi negada, sem retorno que permita avaliar o filtro. O exemplo fornecido pelo usuário filtra somente o tipo de documento, sem restringir funcionário. O GUID do tipo exibido no HMG não deve ser copiado para produção sem resolução no respectivo ambiente.

A requisição capturada da interface pode funcionar sob uma sessão de usuário, enquanto tokens de aplicação são explicitamente vedados pelo contrato desse endpoint. Não adotar esta rota no backend atual com o token de integração. Para uso automatizado suportado, é necessário confirmar com a Sapiensia uma rota de leitura habilitada para aplicação ou a liberação de uma alternativa adequada; não foi tentado reaproveitar cookies de usuário.

## Verificação direta por ID — 06/11/2026

GET /api/v2/Document/{id} foi testado com o documento conhecido do piloto em HMG e o documento conhecido de produção. Ambos retornaram 401 com tokens de aplicação. Consulta de controle pela rota do Jornada (CrewRotation/FilterWorkers, matrícula exata) retornou 200 com um funcionário em produção. O Swagger da rota Document/{id} declara que não pode ser acessada por aplicação.

Não há verificação automática de exclusão habilitada. Falha de autenticação/autorização não é ausência/exclusão do documento. O usuário fará a correção diretamente no Drake; o Crew mantém alerta até uma evidência de reconciliação confiável. Integração de exclusão por ID fica apenas documentada para evolução posterior, sem chamada de escrita neste teste.

## Primeiro XLSX recebido pelo webhook — 06/11/2026

Download autorizado do arquivo informado pelo webhook, preservando o XLSX original em Downloads (`Drake-documentos-funcionarios-2026-11-06.xlsx`). Tamanho 473.382 bytes; SHA-256 6fad01134460da4412c9ed96b00253e7de850da4a95930cddd2763afa6c77f43. A URL temporária assinada não foi copiada para esta documentação.

Análise somente leitura, sem importação: uma aba, 5.912 documentos com GUIDs únicos, 3.258 matrículas. Há 2.095 Certificado / Certificate e 3.817 ASO / Occupational Health. Colunas: ID DO DOCUMENTO, DATA DE EMISSÃO DO DOCUMENTO, DATA DE VALIDADE DO DOCUMENTO, DIAS PARA VENCIMENTO DO DOCUMENTO, DOCUMENTO É TREINAMENTO ONLINE, NOME DA QUALIFICAÇÃO, SIGLA DA QUALIFICAÇÃO, TIPO DE DOCUMENTO, MATRICULA DO TRABALHADOR, NOME DO TRABALHADOR, DOCUMENTO ATUAL.

Todos têm ID, matrícula, qualificação e emissão; 602 não têm validade. Foram encontradas 28 combinações matrícula + tipo + qualificação + emissão com mais de um documento. O campo DOCUMENTO ATUAL é Não nas 5.912 linhas: confirmar significado/configuração do relatório antes de usá-lo como filtro. Foram encontradas 229 combinações matrícula + tipo + qualificação com mais de uma emissão, mas a abrangência integral do histórico não foi comprovada.

O documento de ACESSO POR CORDAS do item 8 foi encontrado na linha 507, com o mesmo ID e datas retornados pela consulta anterior de produção. Isso demonstra que o arquivo oferece uma referência útil para conciliação por documento; não autoriza atualizações automáticas nos grupos ambíguos. Nenhum dado foi gravado no banco do Crew ou no Drake.
