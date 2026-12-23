// Restricted Kthoom binder. Keep compressed images as blobs until visible.
import {BookBinder} from './book-binder.js'
import {config} from './config.js'
import {sortPages} from './comic-book-page-sorter.js'
config.lock()
class ClubBinder extends BookBinder {
 beforeStart_(){
 this.unarchiver.onExtract(({unarchivedFile:{filename,fileData}})=>{
 const type=filename.endsWith('.jpg')?'jpeg':filename.split('.').pop()
 this.pages.push({getPageName:()=>filename,blob:new Blob([fileData],{type:'image/'+type})})
 })
 this.unarchiver.onFinish(()=>this.resolve(this.pages.sort(sortPages).map(p=>p.blob)))
 this.unarchiver.addEventListener('error',()=>this.reject(Error('CBZ')))
 }
}
export function open(bytes,signal){
 return new Promise((resolve,reject)=>{
 const book=new ClubBinder('club.cbz',bytes,bytes.byteLength)
 const timer=setTimeout(()=>finish(),60000)
 function finish(result){
 clearTimeout(timer)
 signal.removeEventListener('abort',abort)
 if(book.unarchiver)book.stop()
 if(result)resolve(result)
 else reject(Error('Leitura interrompida'))
 }
 const abort=()=>finish()
 signal.addEventListener('abort',abort,{once:true})
 book.pages=[]
 book.resolve=finish
 book.reject=abort
 book.start().catch(abort)
 })
}
