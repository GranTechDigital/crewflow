# Receptor temporário de JSON do Drake

Receptor de diagnóstico independente do app, sem dependências adicionais, sem banco e sem envio ao Drake. Baseado no caminho `/api/intake/events` já usado pelo projeto jornada-intake-api; não altera aquele projeto.

## Iniciar

```powershell
node scripts/receive-drake-documents.cjs
```

Endereço local: `http://127.0.0.1:3110/api/intake/events`.

O processo precisa permanecer em execução. Para encerrar no terminal em que foi iniciado, usar Ctrl+C. A porta pode ser alterada pela variável DRAKE_CAPTURE_PORT.

## Configurar no Drake

- Método: POST.
- URL: URL HTTPS da porta 3110 encaminhada no VS Code, acrescentando `/api/intake/events`.
- Content-Type: application/json.
- Authorization: Bearer seguido do valor de token em `tmp/drake-webhook/config.local.json`.

A porta encaminhada precisa permitir acesso externo sem login do VS Code; a rota continua exigindo seu próprio token. Não colocar o token na URL. O token local é reutilizado após reiniciar o receptor e não é incluído em logs ou nos recebimentos.

## Dados recebidos

Cada chamada válida é salva em um JSON separado em `tmp/drake-webhook/`, com ID, horário UTC, tamanho, objeto recebido e corpo textual original. Essa pasta é ignorada pelo Git. O retorno é HTTP 200 com received=true e id, somente depois de salvar o arquivo.

Não há listagem pública nem download dos recebimentos por HTTP. Não salva cabeçalhos de autenticação ou cookies. Não segue links, não baixa XLSX e não processa certificados. Reentregas são guardadas separadamente para diagnóstico, sem efeitos no banco.

Limite por chamada: 2 MB de JSON sem compressão. O endpoint aceita objeto ou array JSON. GET /healthz apenas informa se o processo está disponível.

## Verificação em 06/11/2026

Teste exclusivamente local: sem token retornou 401; JSON inválido autenticado retornou 400; JSON válido autenticado retornou 200 e o arquivo persistido foi comparado ao conteúdo enviado. O primeiro recebimento com tipo teste-local é uma simulação identificada, não um evento do Drake. Entrega externa real ainda depende do encaminhamento da porta e do disparo pelo Drake.
