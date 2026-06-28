# Testes que valeria a pena ter — handler de enqueue

Comportamentos do contrato (slice 1). Implemente como preferir.

## Caminho feliz
- [ ] 1 row vira QUEUED → publica no SQS. Conferir o `MessageBody`: `{ compressionId, sourceKey, bucket, contentType, sourceSize }` e o `QueueUrl`.
- [ ] `sourceSize` do evento S3 (`object.size`) é o que vai no `UPDATE` (param $1) e na mensagem.
- [ ] `contentType` vem do `RETURNING` da query (não do evento S3) e entra na mensagem.
, m
## Idempotência / drop
- [ ] 0 rows (já QUEUED ou key inexistente) → **não** publica e **não** dá throw.

## Key URL-encoded
- [ ] Key com `+` e `%XX` (ex. `my+holiday%20clip.mp4`) é decodificada antes da query e na mensagem.

## Propagação de erro (retry → DLQ)
- [ ] Query rejeita → handler rejeita (e não publica).
- [ ] SQS `send` rejeita → handler rejeita.

## Loop de Records
- [ ] Evento com 2+ records processa todos.

---

## Gotcha pra testar o handler real
O `Pool` é criado no escopo do módulo e lê o CA com `readFileSync(.../global-bundle.pem)` no import. Pra não bater em disco/conectar, mocke os módulos: `node:fs` (readFileSync), `pg` (Pool com um `query` falso) e `@aws-sdk/client-sqs` (SQSClient com `send` falso). Mocks de `new` precisam ser `class`, não arrow.
