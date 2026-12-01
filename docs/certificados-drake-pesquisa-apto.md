# Pesquisa: erro de Apto no SyncDocument

Consulta em 05/11/2026. Pesquisa pública e leitura de contrato, sem novos envios ao Drake.

## Conclusão

Não foi localizada uma solução pública confirmada para `Campo Apto preenchido não existe no tipo de documento`. O contrato documentado permite omitir `FitForWork` quando esse campo não é exigido pelo tipo. Por isso, acrescentar estratégias `Replace` aos demais campos não explica nem comprova a correção desse erro.

## Evidências externas

- A [documentação de SyncDocument](https://sapiensia.atlassian.net/wiki/spaces/SIA/pages/3333947403/SyncDocument) descreve `FitForWork` como aptidão para trabalho, normalmente de ASO; sua obrigatoriedade depende do tipo de documento. Ela permite selecionar o tipo por `Id`, `ExternalId`, `Name`, `WellKnownId` ou `OwnerType`, incluindo `WellKnownId: Certificate`.
- A [documentação geral de sincronização](https://sapiensia.atlassian.net/wiki/spaces/SIA/pages/3321397279/API+de+Sincroniza+o+de+Dados) estabelece que campo opcional ausente equivale a `Ignore`; `Replace` já é a estratégia padrão de valores simples. Logo, a ausência de `FitForWork` no JSON é compatível com o contrato descrito, desde que ele seja opcional no tipo efetivamente resolvido.
- A [FAQ oficial](https://sapiensia.atlassian.net/wiki/spaces/SIA/pages/3411083312/FAQ) informa que inaptidão de qualificações não pode ser integrada por SyncDocument. Essa limitação é distinta da mensagem sobre o campo Apto e não deve ser apresentada como diagnóstico deste caso.
- O [Swagger público de HMG](https://hmg.drake.bz/api/docs/v2/swagger), versão de tipos `2026.11.2.0`, representa `SyncDocumentPayload.FitForWork` como um campo de sincronização com valor booleano anulável no nome do tipo .NET. Já `CreateDocument.FitForWork` aparece como booleano simples. Essa diferença de modelos permite levantar uma hipótese de preenchimento padrão durante a criação; o esquema público não revela o código que converte os modelos e não comprova essa hipótese.
- A busca pela mensagem exata e pelos termos `FitForWork`, `SyncDocument` e `Certificate` não encontrou um workaround público confirmado. As páginas públicas de [changelog](https://sapiensia.atlassian.net/wiki/spaces/SIA/pages/2487255041/Changelog+-+Hist+rico+de+Mudan+as) consultadas não documentam uma correção específica para essa mensagem. Isso não exclui incidentes ou correções internas não publicados.

## Evidências do caso, relatadas no atendimento

- Um documento existente retornou `Updated` sem `FitForWork`.
- A tentativa de outro certificado retornou o erro de Apto tanto no app quanto no Postman.
- A variante com `FitForWork.SyncStrategy` em `Ignore` também falhou.
- Um exemplo de inclusão bem-sucedida fornecido pelo usuário usa `Certificate` e não inclui `FitForWork`, mas contém trabalhador, qualificação e outros valores diferentes. Portanto, ele demonstra que a inclusão é possível em algum contexto; não isola a causa da falha neste registro.

## Próxima investigação que realmente diferencia hipóteses

1. Conferir, em leitura, o ID do tipo de documento efetivamente resolvido para o certificado com falha e compará-lo ao tipo exibido na tela de configuração. Usar o ID exato em eventual teste controlado elimina a ambiguidade de seleção, mas não constitui correção já validada.
2. Comparar o detalhe completo da sincronização que criou o documento com sucesso: endpoint, versão, tipo resolvido, mesmo tenant e aplicação autenticada, caminho direto ou sessão/lote, e valores normalizados. Conferir também a identidade da qualificação: o exemplo bem-sucedido usa sigla e o caso com falha usa nome; só se deve trocar o seletor após confirmar que ambos apontam para a qualificação correta. O payload isolado não identifica essas diferenças.
3. Se o tipo correto estiver confirmado, encaminhar à Sapiensia um caso mínimo sem credenciais: endpoint, versão `2026.11.2.0`, JSON sem `FitForWork`, resposta integral e IDs internos do tipo e do registro sob falha. Pergunta técnica: em qual etapa um campo opcional ausente passa a ser considerado preenchido na inclusão?

Não há evidência suficiente para afirmar que enviar `true`, `false`, `null`, trocar matrícula por CPF, mudar a modalidade do treinamento ou incluir o campo Apto no tipo seja a solução. Não alterar dados de negócio para contornar a validação.

## Atualização após teste manual e reteste no app

O usuário informou `Inserted` para o item 8 após adicionar conjuntamente `Payload.ExternalId` e `Attachments.Value: []`. O reteste autorizado pela API local do app retornou HTTP 200 e `AlreadyUpToDate` na tentativa 16, preservando o erro anterior. O contrato validado empiricamente foi adotado no normalizador. Não foi isolado qual dos dois campos alterou o comportamento; essa evidência substitui a conclusão anterior de ausência de um payload funcional para este caso, sem estabelecer a causa interna do erro.
