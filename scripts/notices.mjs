import fs from 'node:fs'
const lock=JSON.parse(fs.readFileSync('package-lock.json','utf8')).packages
const seen=new Set(),texts=[]
function visit(pkg){
 if(seen.has(pkg))return
 seen.add(pkg)
 const dir='node_modules/'+pkg
 const file=fs.readdirSync(dir).find(f=>/^licen[cs]e(\..*)?$/i.test(f))
 const meta=lock[dir]
 texts.push(pkg+' '+meta.version+' ('+meta.license+')\n'+(file?fs.readFileSync(dir+'/'+file,'utf8'):'https://www.npmjs.com/package/'+pkg))
 for(const name of Object.keys(meta.dependencies??{}))visit(name)
}
for(const name of ['react','react-dom','react-router-dom','@tanstack/react-query','lucide-react','@supabase/supabase-js','tailwindcss'])visit(name)
fs.writeFileSync('public/licenses/packages.txt',texts.join('\n\n'))
