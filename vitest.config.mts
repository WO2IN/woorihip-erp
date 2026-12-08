import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// 날짜 계산이 서버(Asia/Seoul)와 같게 나오도록 시간대를 고정한다.
process.env.TZ = 'Asia/Seoul'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./', import.meta.url)) } },
  test: { include: ['tests/**/*.test.ts'] },
})
