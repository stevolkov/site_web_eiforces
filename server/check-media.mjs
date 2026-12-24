// Lecture seule. À lancer sur le serveur avant et après la fermeture du bucket.
// Ne journalise ni mot de passe, ni jeton, ni URL signée.
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL:url, SUPABASE_SERVICE_ROLE_KEY:key }=process.env;
if (!url || !key || !/^https:\/\/[^/?#@]+\/?$/.test(url)) throw new Error("Configuration serveur manquante");
const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const prefix=new URL(url).origin+"/storage/v1/object/public/media/";
const paths=new Set(JSON.parse(await readFile(new URL("./editorial-paths.json",import.meta.url),"utf8")));
let errors=0;
function problem(message) { errors++;console.error(message); }
async function each(table,columns,field,processItem) {
  const batch=100;
  for(let offset=0;;) {
    const {data,error}=await client.from(table).select(columns).order(field).range(offset,offset+batch-1);
    if(error) throw new Error("Lecture impossible de "+table);
    if(!data.length) break;
    for(const item of data) processItem(item);
    offset+=data.length;
  }
}
function collect(value) {
  if (typeof value==="string" && value.startsWith(prefix)) {
    try {paths.add(decodeURIComponent(value.slice(prefix.length).split(/[?#]/)[0]));}
    catch {problem("Chemin mal encodé dans le contenu.");}
  } else if (value && typeof value==="object") Object.values(value).forEach(collect);
}
await each("site_content","key,data","key",s=>{if(s.key!=="media_library") collect(s.data)});
await each("published_documents","id,is_published,pdf_storage_path,cover_storage_path,cover_image_url,pdf_url","id",d=>{
  if (!d.is_published) return;
  paths.add(d.pdf_storage_path);
  if (d.cover_storage_path) paths.add(d.cover_storage_path);
  collect(d.cover_image_url);collect(d.pdf_url);
});
const selected=new Map();
await each("media_assets","id,status,show_in_public_gallery,current_version_id","id",a=>{
  if (a.status==="active" && a.show_in_public_gallery) selected.set(a.id,a.current_version_id);
});
await each("media_versions","id,asset_id,storage_path,public_url","id",v=>{
  if (selected.get(v.asset_id)===v.id) {
    selected.delete(v.asset_id);
    paths.add(v.storage_path);
    if (v.public_url!==prefix+v.storage_path) problem("URL à vérifier pour la version "+v.id);
  }
});
for(const id of selected.keys()) problem("Version sélectionnée manquante pour "+id);
for(const path of paths) {
  const res=await fetch("http://127.0.0.1:8787/api/eiforces/media?path="+encodeURIComponent(path),{
    method:"HEAD", redirect:"manual", signal:AbortSignal.timeout(20000)
  });
  const target=res.headers.get("location");
  if (res.status!==302 || !target || new URL(target).origin!==new URL(url).origin) {
    problem("Lien refusé ou absent ("+res.status+") : "+path);
    continue;
  }
  const file=await fetch(target,{method:"HEAD",redirect:"manual",signal:AbortSignal.timeout(20000)});
  if (!file.ok) problem("Objet inaccessible ("+file.status+") : "+path);
}
console.log("Chemins vérifiés : "+paths.size+" · Anomalies : "+errors);
if (errors) process.exitCode=1;
