# Correções e versões dos carregamentos de certificados

## Fluxo para o usuário

Na versão atual de um arquivo, **Importar planilha corrigida** recebe uma nova versão completa. O arquivo anterior não é apagado: fica identificado como substituído, disponível no seletor de versões e sem novos envios, correções, exclusões ou recriações. A listagem inicial mostra as versões atuais por padrão; o filtro de versões substituídas permite consultar os arquivos anteriores. Linhas omitidas na nova planilha permanecem somente no histórico da versão anterior, portanto o modal orienta enviar a planilha completa.

O **Comentário do carregamento** é um único texto compartilhado por toda a sequência de versões. Não é um comentário por certificado e não é enviado ao Drake. Pode ser salvo separadamente; alterações pendentes são salvas antes de confirmar o processamento completo ou usar Salvar e enviar. A edição do comentário também protege contra sobrescrita concorrente. O relatório XLSX inclui o comentário no resumo.

Em **Revisar → Editar dados**, o usuário corrige matrícula, nome informado na planilha, certificadora, qualificação, tipo e datas. **Salvar** apenas revalida e grava no Crew. **Salvar e enviar ao HMG** salva primeiro e solicita um único envio somente se o registro ficar apto. Duplicidades, referência indisponível e conflitos ficam bloqueados, mesmo após clicar em Salvar e enviar. Nome e certificadora mantêm as semânticas já existentes da importação; esta melhoria não altera o contrato de campos do Drake.

Registros enviados, confirmados, em processamento ou com resultado incerto não podem ser editados. As tentativas anteriores e os dados originais da planilha permanecem preservados. O histórico de correções registra autor, horário, valores anteriores e novos. A interface mostra os últimos cinco eventos por item; a auditoria completa permanece no banco. Ao exportar um item editado para correção, os valores atuais prevalecem sobre os dados originais.

## Contratos adicionais

- POST `/api/treinamento/importacoes-certificados`: multipart opcional `substituiImportacaoId`, além de file e ambiente. Apenas a versão atual HMG, sem execução ativa, pode receber uma nova versão. Um arquivo idêntico ou já pertencente a outro carregamento não é vinculado. Criação da nova versão e arquivamento da anterior são atômicos.
- GET `/api/treinamento/importacoes-certificados/[id]`: adiciona `historico` com raizId, atualId, versões e o comentário único; cada item inclui updatedAt e os últimos eventos de correção.
- PATCH `/api/treinamento/importacoes-certificados/[id]/comentario`: `{texto, atualizadoEm}`; atualizadoEm é null no primeiro salvamento ou a data retornada na leitura. Limite de 4.000 caracteres. Não faz chamada ao Drake.
- PATCH `/api/treinamento/importacoes-certificados/[id]/itens/[itemId]`: `{dados, atualizadoEm, enviar?, confirmar?}`. Dados contêm os oito campos editáveis; datas no formato ISO de data ou recebimento vazio. Enviar exige confirmar=true. Salvo e envio são resultados separados; uma falha no envio não desfaz a correção já salva.

Acesso, origem HTTP, vínculo item/arquivo, ambiente HMG, versão atual, estado do registro, tentativa incerta e versão de edição são conferidos no servidor. A reserva do ambiente é compartilhada com o envio, evitando edição ou substituição durante processamento. Cada item corrigido é reanalisado por matrícula, tipo, qualificação e emissão, com conferência na referência Drake. Nenhum mecanismo permite marcar manualmente um conflito como apto.

## Banco e verificação

Migração aditiva `20261106210000_certificados_versions_edits`: DrakeCertificadoVersao, DrakeCertificadoCarregamentoNota e DrakeCertificadoItemEdicao. A cadeia exige IDs crescentes e um único sucessor por versão, impedindo ciclos e ramificações. Consultas parametrizadas permitem usar as novas tabelas sem regenerar o client compartilhado entre worktrees.

Aplicada somente no desenvolvimento local, com backup validado `backups/certificados_versions_local_1793991298604.dump`. Sem migração ou envio em produção, stage, commit ou deploy.

Validação: PostgreSQL em schema isolado para versões, arquivamento, comentário compartilhado/concorrente, correção auditada, dados originais, datas inválidas, registro enviado/incerto e duplicidade; testes das APIs para Salvar, Salvar e enviar, ausência de envio em bloqueios e preservação da correção quando o envio falha; matriz de acesso, testes existentes de importação, TypeScript, lint e validação do schema. Navegador: edição e retorno de salvamento com PATCH simulado, modal de versão corrigida e layout estreito. Nenhum documento real foi enviado, excluído ou recriado durante essa validação.


## Descrição obrigatória e desfechos — atualização de 06/11/2026

A antiga área de comentário passa a representar a **descrição curta do carregamento**, de 1 a 200 caracteres. É obrigatória no novo upload, persistida na mesma transação da importação, editável depois e compartilhada pelas versões. Aparece como título na lista e no arquivo; a busca também encontra descrições. Arquivos legados sem descrição continuam consultáveis pelo nome do XLSX; para subir uma atualização, primeiro é necessário definir a descrição. A tela inicial oferece Nova importação; dentro de um arquivo esse botão fica oculto e a ação é somente Subir atualização.

O progresso é de **registros tratados no Crew**, e não uma confirmação de negócio do Drake. Enviados/confirmados, atendidos em outro carregamento e cancelados encerram a pendência. Aptos aguardando, erros, duplicidades ainda não decididas e resultados incertos permanecem abertos. O percentual não arredonda para 100% enquanto existir registro aberto. Ícones, cores por desfecho e um indicador de conclusão com troféu destacam o resultado sem misturar cancelamento com envio.

Depois de um aceite de envio, o servidor concilia pendências equivalentes de outros arquivos do mesmo ambiente pela chave normalizada de matrícula, tipo, qualificação e emissão. Exige que o aceite seja posterior à última alteração da pendência. O registro recebe RESOLVIDO_OUTRO_ARQUIVO com vínculo auditado ao item/carregamento que o atendeu; dados originais não são apagados. Não concilia resultados incertos, tentativas já aceitas ou correções mais recentes. A gravação do aceite, a conciliação e seus históricos usam a mesma transação. Conferir base e o cancelamento também conciliam evidências anteriores antes da decisão.

**Cancelar este envio**, no registro, ou **Encerrar sem enviar**, no arquivo, exige motivo de 3 a 1.000 caracteres e confirmação. API: POST /api/treinamento/importacoes-certificados/[id]/cancelar com {confirmar:true,motivo,itemId?}. Cancela apenas itens elegíveis, sem execução ativa e sem tentativa aceita/incerta. Não exclui nem faz chamada ao Drake. Todas as decisões têm autor e horário. Um cancelado pode ser reaberto em Editar dados e passa novamente pelas validações. Resultados incertos exigem conferência e não podem ser encerrados apenas para aumentar o progresso.

Não houve nova alteração de schema: as novas decisões reutilizam o histórico aditivo criado na etapa anterior e os estados textuais dos itens. Testes em schema PostgreSQL isolado cobriram a descrição obrigatória, conciliação posterior, origem auditada, proteção de tentativas incertas/correções mais recentes, cancelamento e recuperação de pendência já atendida durante a decisão. Regressões de envio sequencial, concorrência e falhas HTTP passaram com mock local. Na UI foram verificados o bloqueio sem descrição, o botão único dentro do arquivo, o motivo obrigatório e o gráfico de 100% com fixture explícita. Nenhum envio ou cancelamento real foi executado durante a verificação.
