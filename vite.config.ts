import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// GitHub Pages 배포 경로: https://yeonggyulim.github.io/trip-split/
export default defineConfig({
  base: '/trip-split/',
  plugins: [react()],
  // 샌드박스에서 localhost 이름 해석이 막혀 있어도 테스트/프리뷰가 뜨도록 IP로 고정
  server: { host: '127.0.0.1' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
