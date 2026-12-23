import {defineConfig} from 'vite'
import tailwind from '@tailwindcss/vite'
export default defineConfig({
 base:'/HQ-Club/',
 plugins:[tailwind()],
 server:{fs:{deny:['**/.env*','**/.git/**','**/*.{cbz,cbr,pdf,webp,jpg,jpeg,png}','**/comics-local/**']}},
 build:{
  rolldownOptions:{
   output:{codeSplitting:{groups:[
    {name:'supabase',test:/node_modules\/@supabase/},
    {name:'react',test:/node_modules\/(react|react-dom|scheduler)\//},
   ]}},
  },
 },
})
