// Correctif local uniquement. Pas de connexion, pas d'accès aux clés du site.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const {createHash,randomUUID} = require("node:crypto");
const {execFileSync} = require("node:child_process");
const entries = require("./manifest.json");

function selectFolder() {
  if (process.argv[2]) return process.argv[2];
  if (process.platform !== "win32") throw Error("Indique le dossier du projet en argument.");
  const selector = [
    "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
    "Add-Type -AssemblyName System.Windows.Forms",
    "$dialog = New-Object System.Windows.Forms.FolderBrowserDialog",
    "$dialog.Description = 'Selectionne le dossier eiforces-redesign qui contient package.json et src pour appliquer le LOT04.'",
    "$dialog.ShowNewFolderButton = $false",
    "if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($dialog.SelectedPath) }",
    "$dialog.Dispose()"
  ].join("\n");
  const ps = path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  return execFileSync(ps,["-NoProfile","-STA","-Command",selector],{encoding:"utf8"}).replace(/^\uFEFF/,"").trim();
}
const sha = data=>createHash("sha256").update(data).digest("hex");
const digest = data=>sha(data.toString("utf8").replace(/^\uFEFF/,"").replace(/\r\n/g,"\n"));
const stat = name=>fs.lstatSync(name,{throwIfNoEntry:false});
function checked(root,relative) {
  if (!/^(?:(?:src|supabase\/migrations|server|docs\/admin|tests|deploy)\/[A-Za-z0-9_.\/-]+|vite\.config\.ts|package\.json)$/.test(relative))
    throw Error("Chemin non reconnu dans le correctif.");
  let current=root;
  for(const part of relative.split("/")){
    if(!part || part==="." || part===".." || part.startsWith(".")) throw Error("Chemin non autorisé.");
    current=path.join(current,part);
    if(stat(current)?.isSymbolicLink())throw Error("Lien détecté. Vérifie "+relative);
  }
  const info=stat(current);
  if(info && !info.isFile()) throw Error("Fichier attendu à cet emplacement : "+relative);
  return current;
}
function replace(target,data){
  fs.mkdirSync(path.dirname(target),{recursive:true});
  const tmp=target+"."+randomUUID()+".tmp";
  try{
    fs.writeFileSync(tmp,data,{flag:"wx"});
    fs.renameSync(tmp,target);
  } finally {
    if(fs.existsSync(tmp)) fs.unlinkSync(tmp);
  }
}
function run() {
  const choice=selectFolder();
  if(!choice){console.log("Annulé. Aucun fichier modifié."); return;}
  const root=fs.realpathSync(choice);
  const pkg=checked(root,"package.json");
  if(!fs.existsSync(pkg)||JSON.parse(fs.readFileSync(pkg,"utf8").replace(/^\uFEFF/,"")).name!=="eiforces-redesign"||
     !fs.existsSync(checked(root,"src/content/mediaLibrary.ts"))||
     !fs.existsSync(checked(root,"supabase/migrations/20261229000000_lot02_gallery_usage.sql")))
    throw Error("Sélectionne la racine du projet EIFORCES avec le LOT02 déjà installé.");
  const pending=[], conflicts=[];
  const used=new Set();
  for(const {name,before,after} of entries){
    if (used.has(name) || name==="package.json") throw Error("Manifeste incohérent.");
    used.add(name);
    const target=checked(root,name);
    const original=fs.existsSync(target)?fs.readFileSync(target):null;
    const hash=original===null?null:digest(original);
    const next=after===null?null:fs.readFileSync(checked(path.join(__dirname,"fichiers"),name));
    if(next!==null && digest(next)!==after)throw Error("Archive incomplète ou modifiée. Vérifie "+name);
    if(hash===after)continue;
    if(hash!==null && !before.includes(hash)) {conflicts.push(name);continue;}
    pending.push({name,target,original,next});
  }
  if(conflicts.length) throw Error("Aucun changement. Ces fichiers diffèrent des versions connues, ils sont conservés :\n"+conflicts.join("\n"));
  if(!pending.length){console.log("LOT04 déjà installé. Aucun changement.");return;}
  const backup=fs.mkdtempSync(path.join(path.dirname(root),"EIFORCES_avant_LOT04_"+new Date().toISOString().replace(/\D/g,"").slice(0,14)+"_"));
  console.log("Sauvegarde locale : "+backup);
  for(const {name,original} of pending){
    if(original===null)continue;
    const saved=path.join(backup,name);
    fs.mkdirSync(path.dirname(saved),{recursive:true});
    fs.writeFileSync(saved,original,{flag:"wx"});
    if(!fs.readFileSync(saved).equals(original)) throw Error("Échec de sauvegarde. Projet inchangé.");
  }
  fs.writeFileSync(path.join(backup,"actions.json"),JSON.stringify(pending.map(x=>({fichier:x.name,action:x.original===null?"ajout":x.next===null?"retrait":"remplacement"})),null,2));
  const applied=[];
  try{
    for(const item of pending){
      const {name,target,original,next}=item;
      checked(root,name);
      if(original===null?stat(target)!==undefined:!fs.readFileSync(target).equals(original))
        throw Error("Modification simultanée de "+name);
      if(next===null) fs.unlinkSync(target);
      else replace(target,next);
      applied.push(item);
      if(next===null?fs.existsSync(target):!fs.readFileSync(target).equals(next))
        throw Error("Échec de vérification de "+name);
    }
  } catch(err){
    const failed=[];
    for (const {target,name,original} of applied.reverse()){
      try{
        if(original===null)fs.unlinkSync(target);
        else replace(target,original);
      }catch{failed.push(name);}
    }
    if(failed.length)throw Error("Restauration manuelle nécessaire depuis "+backup+" pour "+failed.join(", "));
    throw Error(err.message+"\nLes changements effectués ont été annulés.");
  }
  console.log("LOT04 installé et vérifié dans "+root);
  console.log("Tu peux relancer npm run dev dans ce dossier.");
}
try { run(); }
catch(err){ console.error("Installation arrêtée. "+err.message); process.exitCode=1; }
