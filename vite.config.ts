import { defineConfig } from 'vite'

export default defineConfig({
  base: '/interative-world/',
  worker: { format: 'es' },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /node_modules\/three\/build\/three\.core\.js$/, priority: 20 },
            { name: 'three-renderer', test: /node_modules\/three\//, priority: 10 },
            { name: 'react-runtime', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 10 },
          ],
        },
      },
    },
  },
})
