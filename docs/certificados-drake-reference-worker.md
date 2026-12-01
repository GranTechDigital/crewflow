# Referência de certificados: recebimento persistente

Implementação restrita a HMG. Receptor persistente e worker ativados localmente na porta 3110. Não implantados em produção. A entrega pública depende do encaminhamento do VS Code. Entrega real de 09/11/2026 às 09:50 validada: 49 documentos recebidos e aplicados.

O endpoint `POST /api/integracoes/drake/documentos/webhook` autentica uma credencial exclusiva, valida e persiste o recebimento antes de responder 202. Esse retorno confirma recebimento, não processamento. Um worker separado baixa e valida o arquivo e aplica a referência em transação. Nenhum desses componentes chama SyncDocument, envia certificados ou exclui documentos.

## Configuração

Usar um arquivo de ambiente privado, fora do Git, disponível ao app e ao worker:

```dotenv
DATABASE_URL=<conexao-do-banco-hmg>
DRAKE_ENVIRONMENT=hmg
DRAKE_TENANT_ID=<uuid-do-tenant-hmg>
DRAKE_DOCUMENT_WEBHOOK_TOKEN=<segredo-exclusivo-com-pelo-menos-32-caracteres>
DRAKE_DOCUMENT_URL_KEY=<chave-aleatoria-de-32-bytes-em-base64>
DRAKE_DOCUMENT_ALLOWED_HOSTS=<hostname-exato-do-armazenamento-do-drake>
DRAKE_DOCUMENT_STORAGE_DIR=<diretorio-privado-persistente-absoluto>
```

A chave cifra links assinados com AES-256-GCM. Preservá-la junto à configuração segura; perdê-la impede processar os links guardados. Não usar a credencial da API Drake como token do receptor. Na configuração Bearer do Drake, preencher somente o segredo; o remetente deve gerar `Authorization: Bearer <segredo>`.

Permitir somente os hostnames de armazenamento confirmados. Não são aceitos HTTP, IP literal, rede privada, credenciais na URL ou redirecionamento para host não autorizado. Cada destino é resolvido e validado novamente, com IP fixado para a conexão TLS. A credencial do webhook não é encaminhada no download.

O diretório precisa de persistência, acesso exclusivo à conta do serviço e política de retenção operacional. Em Linux os arquivos recebem modo 600; em Windows configurar também as ACLs da pasta. Não colocá-lo em `public`. Links cifrados, relatórios e banco contêm dados pessoais.

## Contrato do relatório incremental

```json
{
  "name": "certificados.csv",
  "url": "https://armazenamento-autorizado/relatorio-assinado",
  "validUntil": "2026-11-09T18:00:00-03:00",
  "generatedAt": "2026-11-09T12:00:00-03:00",
  "windowStart": "2026-11-06T12:00:00-03:00",
  "windowEnd": "2026-11-09T12:00:00-03:00",
  "scope": "certificates"
}
```

Datas do exemplo são ilustrativas. A janela deve filtrar a **data de atualização** dos documentos, cobrir 48 a 96 horas e terminar junto da geração (tolerância de uma hora). A geração deve ter no máximo 48 horas. Não derivar essas datas da chegada do webhook ou da validade do link. Confirmar o contrato efetivo do remetente antes de ativar.

O formato observado do Drake contém somente `name`, `url` e `validUntil`. Após confirmação do usuário de que o relatório está filtrado pela data de atualização dos últimos três dias, foi adicionado um perfil explícito no receptor:

```dotenv
DRAKE_DOCUMENT_REPORT_NAME="7 - Certificados dos Funcionários.csv"
DRAKE_DOCUMENT_REPORT_WINDOW_HOURS=72
```

Somente esse nome exato pode entrar na fila sem os metadados adicionais. O worker exige `Last-Modified` na resposta HTTPS do armazenamento autorizado, registra essa data e a janela de 72 horas, e continua recusando datas antigas, futuras ou lacunas em relação à base anterior. Não usa horário de chegada nem validade do link como data do relatório. A data HTTP informa alteração do arquivo; a correspondência com o período depende do filtro confirmado e da geração correta do relatório no Drake. Se o relatório for reutilizado ou o filtro mudar, rever esse perfil. Sem esse perfil, o formato simples continua em `AGUARDANDO_METADADOS`.

O cabeçalho e o conteúdo da entrega nova de 09/11 foram validados pelo processamento real. O link antigo retornou 404 na verificação e não foi reaproveitado como evidência de funcionamento atual.

Os relatórios também conciliam os envios do Crew: [regras, evidências e limites da confirmação](certificados-drake-confirmacao-relatorios.md).

Aceita XLSX ou CSV com separador `|`, aspas `"` e os mesmos cabeçalhos de identificação e data de atualização da carga inicial. Limites: JSON 64 KiB, download 100 MiB, timeout de download de 60 segundos por destino, até três redirecionamentos e conteúdo XLSX descompactado limitado. Arquivos inválidos ou IDs com dados conflitantes são recusados sem aplicação parcial.

É obrigatória uma carga inicial validada no mesmo ambiente e tenant. O incremental faz upsert por ID do documento, preserva revisões e só substitui dados com atualização posterior. Não deduz exclusão de um documento ausente no relatório. Um relatório mais antigo não substitui a referência atual. A repetição do mesmo arquivo não duplica documentos; um novo relatório comprovadamente recente com conteúdo idêntico pode atualizar a data da referência sem criar nova versão de dados.

A janela também precisa cobrir a última atualização válida da base. Se houver uma interrupção maior que a janela recebida, o worker recusa a carga: é necessário um relatório que cubra o intervalo perdido ou uma nova carga completa validada. Receber apenas os últimos três dias depois de vários dias sem atualização não torna a base completa.

## Operação

No computador local, a configuração privada está em `tmp/drake-webhook/runtime.local.env`, ignorada pelo Git e com ACL restrita. O token anterior foi preservado; a chave de cifragem está preservada também em `tmp/drake-webhook/url-key.local`. Logs não exibem segredos nem links assinados. Para iniciar novamente após desligar o computador:

```powershell
node scripts/serve-drake-document-deliveries.cjs --env-file tmp/drake-webhook/runtime.local.env --worker
```

Encaminhar **3110** como porta pública no VS Code. Rota preferida: `/api/integracoes/drake/documentos/webhook`; `/` e `/api/intake/events` são aliases autenticados de compatibilidade com a configuração anterior. Saúde: `/healthz`. O serviço escuta somente em loopback; apenas essa porta dedicada precisa do túnel, sem expor a página administrativa do Crew. Não iniciar o receptor de diagnóstico antigo na mesma porta. Sem um supervisor/autostart do sistema, é necessário iniciar o comando novamente após reiniciar o computador.

Antes da implantação, incluir a migração `20261109100000_drake_document_delivery` no procedimento normal de migração, com backup validado. App e worker devem usar o mesmo banco, tenant, chave e armazenamento. Disponibilizar `scripts/lib`, o CLI e suas dependências existentes no runtime; não presumir que o bundle standalone do Next contenha o CLI.

```powershell
# Consulta: não processa arquivos.
node scripts/process-drake-document-deliveries.cjs --env-file <arquivo-privado>

# Processa no máximo um recebimento elegível.
node scripts/process-drake-document-deliveries.cjs --env-file <arquivo-privado> --execute --once

# Serviço contínuo; usar o supervisor já adotado pelo ambiente.
node scripts/process-drake-document-deliveries.cjs --env-file <arquivo-privado> --execute

# Recuperação explícita após inspeção e 20 minutos sem heartbeat.
node scripts/process-drake-document-deliveries.cjs --env-file <arquivo-privado> --execute --recover <uuid>
```

Estados: `AGUARDANDO_METADADOS`, `PENDENTE`, `PROCESSANDO`, `REPETIR_DOWNLOAD`, `CONCLUIDO`, `ERRO` e `EXPIRADO`. Falhas transitórias de download têm até três tentativas com intervalo de 60 segundos, enquanto o link for válido. Erros de conteúdo exigem correção do relatório. Reservas e heartbeat impedem workers concorrentes; recuperação de processo interrompido é explícita e auditável pelos estados persistidos. Não há repetição automática de comandos de certificados.

## Validação realizada

Migração aplicada somente no banco local após dump validado. Testes em schemas PostgreSQL isolados cobriram autenticação, cifragem, bloqueio de destinos privados, CSV, recebimento repetido, aplicação incremental, conteúdo repetido, relatório antigo, ausência de metadados e falha transitória. Nenhum relatório externo foi baixado por esse fluxo e nenhum comando real foi enviado ao Drake nesta etapa. A ativação exige confirmar o payload real e fazer um piloto pequeno de recebimento, com conferência da referência resultante.
