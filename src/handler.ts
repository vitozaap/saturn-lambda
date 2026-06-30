import { S3Event } from "aws-lambda"
import { readFileSync } from "node:fs"
import { Pool } from "pg"
import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs"
import Redis from "ioredis"

// Module scope so they survive across warm invocations.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  ssl: {
    // RDS certs are signed by the Amazon RDS CA (not in Node's trust store).
    ca: readFileSync(`${process.env.LAMBDA_TASK_ROOT}/global-bundle.pem`, "utf-8"),
    rejectUnauthorized: true,
  },
})
const sqs = new SQSClient({})
// Pings the SSE layer that a compression changed. 
const redis = new Redis(process.env.REDIS_URL!, { lazyConnect: true, maxRetriesPerRequest: null })
redis.on("error", () => { })

export const handler = async (event: S3Event): Promise<void> => {
  for (const record of event.Records) {
    const bucket = record.s3.bucket.name
    // S3 keys are URL-encoded: spaces arrive as "+", other chars as %XX.
    const sourceKey = decodeURIComponent(
      record.s3.object.key.replace(/\+/g, " "),
    )
    const sourceSize = record.s3.object.size

    // Columns are camelCase + case-sensitive (Prisma maps
    // fields verbatim), so they must be double-quoted in raw SQL.
    const { rows } = await pool.query<{ id: string; contentType: string }>(
      `UPDATE compression
          SET status = 'QUEUED', "sourceSize" = $1
        WHERE "sourceKey" = $2 AND status = 'PENDING_UPLOAD'
        RETURNING id, "contentType"`,
      [sourceSize, sourceKey],
    )

    // 0 rows = already queued or unknown key
    if (rows.length === 0) continue

    await sqs.send(
      new SendMessageCommand({
        QueueUrl: process.env.QUEUE_URL,
        MessageBody: JSON.stringify({
          compressionId: rows[0].id,
          sourceKey,
          bucket,
          contentType: rows[0].contentType,
          sourceSize,
        }),
      }),
    )

    // Wake any open SSE stream watching this compression (PENDING_UPLOAD → QUEUED).
    await redis.publish(`compression:${rows[0].id}`, "queued").catch(() => { })
  }
}
