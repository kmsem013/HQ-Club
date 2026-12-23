import {defineConfig} from '@playwright/test'
import fs from 'node:fs'
export default defineConfig({
 testDir:'tests',testMatch:'*.spec.ts',timeout:45000,workers:1,
 use:{baseURL:'http://127.0.0.1:4173/HQ-Club/',launchOptions:{executablePath:fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined}},
 webServer:{command:'vite build --outDir .e2e && vite preview --outDir .e2e --host 127.0.0.1 --port 4173 --strictPort',url:'http://127.0.0.1:4173/HQ-Club/',env:{VITE_SUPABASE_URL:'https://yywpudrjkmcduomnnesd.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test_only'}}
})
