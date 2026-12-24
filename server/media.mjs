// Node 24. Lancer séparément de Vite avec des variables réservées au serveur.
import { createServer } from "node:http";
import { createReadStream } from "node:fs";
import { mkdtemp, open, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const formats = new Map(Object.entries({
  jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", gif:"image/gif",
  webp:"image/webp", mp4:"video/mp4", webm:"video/webm", pdf:"application/pdf",
}));
const bytes = (buffer, hex) => buffer.subarray(0,hex.length/2).equals(Buffer.from(hex,"hex"));
function validSignature(mime, head, tail) {
  const s = head.toString("latin1");
  switch (mime) {
    case "image/jpeg": return bytes(head,"ffd8ff") && tail.includes(Buffer.from([0xff,0xd9]));
    case "image/png": return bytes(head,"89504e470d0a1a0a0000000d49484452") && tail.includes("IEND");
    case "image/gif": return /^GIF8[79]a/.test(s) && tail.at(-1)===59;
    case "image/webp": return s.startsWith("RIFF") && s.slice(8,15)==="WEBPVP8";
    case "application/pdf": return /^%PDF-\d\.\d/.test(s) && tail.includes("%%EOF");
    case "video/mp4": return s.slice(4,8)==="ftyp" && /^(isom|iso[2-9]|mp4[12]|avc1|M4V |dash|MSNV)/.test(s.slice(8));
    case "video/webm": return bytes(head,"1a45dfa3") && s.includes("webm");
    default: return false;
  }
}
function validPath(path) {
  return path && path.length <= 1024 && path.split("/").every(
    part=>/^[A-Za-z0-9_.-]+$/.test(part) && part!=="." && part!==".."
  );
}

export async function scanFile(path) {
  try {
    const { stdout, stderr } = await promisify(execFile)("clamscan",[
      "--no-summary","--max-filesize=201M","--max-scansize=512M",
      "--alert-exceeds-max=yes","--alert-encrypted=yes",path,
    ], { timeout: 180000, windowsHide: true, env: {
      PATH:process.env.PATH, SystemRoot:process.env.SystemRoot, TEMP:tmpdir(), TMP:tmpdir(), LC_ALL:"C"
    } });
    if (stderr.trim() || stdout.trim() !== path + ": OK") throw new Error("Analyse incomplète");
    return true;
  } catch (err) {
    if (err.code===1) return false;
    throw new Error("Analyse antivirus indisponible");
  }
}

export function mediaServer({admin, isStaff, defaults=new Set(), scanner=scanFile}) {
  const bucket = admin.storage.from("media");
  const canonical = path => bucket.getPublicUrl(path).data.publicUrl;
  let inFlight = 0;
  return createServer({ requestTimeout: 300000, headersTimeout: 15000 }, async (req,res) => {
    res.setHeader("Cache-Control","private, no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Content-Type-Options","nosniff");
    const send = (status,json={}) => {
      res.writeHead(status, {"Content-Type":"application/json; charset=utf-8"});
      res.end(JSON.stringify(json));
    };
    let dir, acquired=false;
    try {
      const url = new URL(req.url,"http://localhost");
      if (url.pathname!=="/api/eiforces/media") return send(404);
      const get = key => url.searchParams.get(key);
      if (req.method==="GET" || req.method==="HEAD") {
        const path=get("path");
        if (!validPath(path)) return send(404);
        const gate=await admin.rpc("lot03_visible",{
          p_path:path,p_canonical:canonical(path),p_default:defaults.has(path),
        });
        if (gate.error) return send(503);
        if (gate.data!==true) return send(404);
        const signed=await bucket.createSignedUrl(path,300);
        if (signed.error || !signed.data?.signedUrl) return send(404);
        res.writeHead(302,{Location:signed.data.signedUrl});
        return res.end();
      }
      if (req.method!=="POST") return send(405);
      const token=req.headers.authorization?.match(/^Bearer ([a-zA-Z0-9._-]+)$/)?.[1];
      if (!token || !await isStaff(token)) return send(403);
      const purpose=get("purpose"), ext=get("ext"), mime=formats.get(ext);
      if (!mime || mime!==req.headers["content-type"] || req.headers["content-encoding"]) return send(415);
      let limit;
      if (purpose==="library") limit=mime.startsWith("video/") ? 200 : 20;
      else if (purpose==="pdf" && ext==="pdf") limit=50;
      else if (purpose==="covers" && ["image/jpeg","image/png","image/webp"].includes(mime)) limit=10;
      else return send(415);
      const length=Number(req.headers["content-length"]);
      if (!Number.isSafeInteger(length) || length<=0) return send(411);
      if (length>limit*1024*1024) return send(413);
      if (inFlight>=3) return send(429);
      inFlight++; acquired=true;
      dir=await mkdtemp(join(tmpdir(),"eiforces-"));
      const path=join(dir,"upload."+ext);
      const file=await open(path,"wx+",0o600);
      try {
        let received=0;
        for await (const chunk of req) {
          received+=chunk.length;
          if (received>length) return send(413);
          await file.writeFile(chunk);
        }
        if (!req.complete || received!==length || (await file.stat()).size!==length) return send(400);
        const head=Buffer.alloc(Math.min(1024,length)),tail=Buffer.alloc(Math.min(4096,length));
        await file.read(head,0,head.length,0);
        await file.read(tail,0,tail.length,length-tail.length);
        if (!validSignature(mime,head,tail)) return send(415);
      } finally { await file.close(); }
      if (await scanner(path)!==true) return send(422);
      if (!await isStaff(token)) return send(403);
      const storagePath=`${purpose}/${new Date().toISOString().slice(0,10)}/${randomUUID()}.${ext}`;
      const stream=createReadStream(path);
      try {
        const result=await bucket.upload(storagePath,stream,{contentType:mime,duplex:"half",cacheControl:"0",upsert:false});
        if (result.error) return send(502);
      } finally { stream.destroy(); }
      send(201,{storagePath,publicUrl:canonical(storagePath)});
    } catch {
      if (!res.headersSent) send(503);
    } finally {
      if (acquired) inFlight--;
      if (dir) await rm(dir,{recursive:true,force:true,maxRetries:3}).catch(()=>console.error("Nettoyage temporaire incomplet"));
    }
  });
}

if (import.meta.main) {
  const { SUPABASE_URL:url, SUPABASE_ANON_KEY:anon, SUPABASE_SERVICE_ROLE_KEY:secret }=process.env;
  if (!url || !anon || !secret || anon===secret || !/^https:\/\/[^/?#@]+\/?$/.test(url)) {
    throw new Error("Configurer séparément SUPABASE_URL (HTTPS), SUPABASE_ANON_KEY et SUPABASE_SERVICE_ROLE_KEY.");
  }
  const auth={ persistSession:false,autoRefreshToken:false,detectSessionInUrl:false };
  const admin=createClient(url,secret,{auth});
  const defaults=new Set(JSON.parse(await readFile(new URL("./editorial-paths.json",import.meta.url),"utf8")));
  const isStaff=async token=>{
    const client=createClient(url,anon,{ auth,global:{headers:{Authorization:"Bearer "+token}} });
    const {data,error}=await client.rpc("is_staff");
    return !error && data===true;
  };
  mediaServer({admin,isStaff,defaults}).listen(8787,"127.0.0.1",()=>console.log("Relais média EIFORCES sur 127.0.0.1:8787"));
}
