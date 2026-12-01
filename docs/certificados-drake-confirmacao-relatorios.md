# Confirmação dos envios pelo relatório do Drake

Implementado e ativado no ambiente local HMG em 09/11/2026. O recebimento atualiza os documentos da referência e concilia os envios na mesma transação. O estado importado e o histórico HTTP não substituem os dados observados no Drake.

## Regras

- Cada documento mantém o ID Drake, os dados recebidos, a última alteração na fonte, a carga e a data em que foi observado. Linhas repetidas e inalteradas também renovam a observação quando efetivamente presentes em um relatório recente. Um relatório incremental não renova a observação individual de documentos ausentes nele.
- O envio guarda o tenant na tentativa, antes da chamada externa. A confirmação exige o mesmo ambiente e tenant. Tentativas legadas sem tenant não são adotadas automaticamente.
- São elegíveis envios aceitos ou de resultado incerto, com tentativa finalizada, sem envio ativo no carregamento e sem comando de exclusão aceito, ativo ou incerto. A observação deve ser posterior à tentativa.
- A primeira vinculação exige um único documento correspondente por matrícula, tipo, qualificação e emissão; compara também validade e modalidade online. O ID vinculado fica preservado nas evidências e é conferido nos relatórios seguintes. Mudanças de identificação no documento vinculado não são ignoradas.
- Correspondência única e dados iguais: `CONFIRMADO`. Divergência, modalidade ausente ou múltiplos candidatos: `NAO_CONFIRMADO`, com motivo e evidência para revisão. Ausência em um relatório incremental significa aguardar; não prova falha nem exclusão.
- O retorno e o status originais da tentativa HTTP permanecem intactos. Cada conferência registra uma evidência com a carga, o documento, os valores esperados e observados e o horário da referência. Reprocessar a mesma observação não cria eventos duplicados.
- O detalhe da página mostra o ID e a data do relatório. Resumos e contagens usam a mesma regra no app e no worker. Nenhuma dessas operações chama SyncDocument ou reenvia certificados.

O relatório disponível não comprova recebimento, anexos ou comentários. Esses campos não entram na confirmação automática. A confirmação comprova a existência e correspondência dos campos conferidos naquele momento; não comprova todos os campos possíveis do documento nem sua existência futura.

## Resultado local

Backup validado antes da migração: `backups/certificados_confirmation_local_1794229859178.dump`. Migração `20261109130000_drake_document_confirmation` aplicada somente localmente. Sem regenerar o Prisma Client compartilhado.

Após prévia com rollback, foram associados ao tenant HMG atual os 50 envios históricos aceitos identificados nesta investigação. O procedimento e os IDs das tentativas foram registrados em `tmp/drake-webhook/confirmation-backfill-audit.json`. Resultado: **49 confirmados e um registro antigo ambíguo**, mantido para revisão. A referência permaneceu com 167.499 documentos; nenhum certificado foi criado ou excluído no Drake.

Verificações: PostgreSQL isolado para confirmação, resultado incerto comprovado posteriormente, divergência, ambiguidade, observação anterior, isolamento de tenant, idempotência, alteração posterior e prévia com rollback; regressões de envio/acesso/API; TypeScript, lint e schema. Navegador local confirmou a exibição da evidência real de um dos 49 documentos.

## Limite de um espelho incremental

A referência copia os campos fornecidos pelo relatório, atualizando por ID e preservando revisões. Dados originais enviados pelo usuário são históricos e não devem ser sobrescritos pelos valores do Drake; uma divergência é apresentada explicitamente.

Documentos removidos no Drake não aparecem em um relatório dos últimos três dias. Portanto, esse fluxo sozinho não garante uma cópia integral idêntica. Para detectar exclusões é necessário receber periodicamente uma exportação **completa**, com escopo e completude comprovados, ou uma fonte confiável de eventos de exclusão. Não apagar nem marcar como excluído um documento somente porque ele não veio em um relatório incremental. Essa reconciliação de exclusões por snapshot completo ainda não está implementada.
