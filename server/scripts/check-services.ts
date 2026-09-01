/**
 * Preflight for the two external dependencies.
 *
 *   npm run check:services
 *
 * Reports whether the Image table exists in Postgres and whether the Supabase
 * bucket can be both read and written. The write check round-trips a throwaway
 * object; nothing else is modified.
 */
import { config } from '../src/config'
import { prisma } from '../src/lib/prisma'
import { checkStorage, checkStorageWrite } from '../src/lib/storage'

async function main() {
  console.log(`Database host : ${new URL(config.databaseUrl).host}`)
  console.log(`Supabase URL  : ${config.supabase.url}`)
  console.log(`Bucket        : ${config.supabase.bucket}`)
  console.log(
    `Storage key   : ${process.env.SUPABASE_SERVICE_ROLE_KEY ? 'service role' : 'anon'}`,
  )
  console.log('')

  try {
    const count = await prisma.image.count()
    console.log(`[db]      OK - Image table reachable, ${count} row(s)`)
  } catch (error) {
    const detail =
      error instanceof Error
        ? (error.message.split('\n').find((line) => line.trim()) ?? error.message)
        : String(error)
    console.log(`[db]      FAIL - ${detail.trim()}`)
    console.log('          Run: npm run db:push')
  }

  const read = await checkStorage()
  console.log(
    read.ok ? '[read]    OK - bucket listable' : `[read]    FAIL - ${read.error}`,
  )

  const write = await checkStorageWrite()
  if (write.ok) {
    console.log('[write]   OK - bucket accepts uploads')
  } else {
    console.log(`[write]   FAIL - ${write.error}`)
    console.log(
      '          Set SUPABASE_SERVICE_ROLE_KEY in .env, or add an insert',
    )
    console.log('          policy for the anon role on this bucket.')
  }

  await prisma.$disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
