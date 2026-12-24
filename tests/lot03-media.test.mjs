import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { mediaServer } from "../server/media.mjs";
import { buffer } from "node:stream/consumers";

test("Relais HTTP local avec doubles du stockage, de l’identité et de l’antivirus",async t=>{
  let access=true,selected=false,mode="ok",count=0;
  const pdf=Buffer.from("%PDF-1.7\ncontenu de test\n%%EOF\n");
  const admin={
    rpc:async(name,p)=>{
      assert.equal(name,"lot03_visible");
      assert.equal(p.p_canonical,"https://bucket.test/"+p.p_path);
      return {data:selected || p.p_default};
    },
    storage:{from:name=>{
      assert.equal(name,"media");
      return {
        getPublicUrl:path=>({ data:{publicUrl:"https://bucket.test/"+path} }),
        createSignedUrl:async(path,ttl)=>{
          assert.equal(ttl,300);
          return {data:{signedUrl:"https://bucket.test/temporary/"+path}};
        },
        upload: async(path,file,options)=>{
          assert.match(path,/^pdf\/\d{4}-\d\d-\d\d\/[a-f0-9-]+\.pdf$/);
          assert.equal(options.upsert,false);
          assert.deepEqual(await buffer(file),pdf);
          count++;
          return {error:null};
        },
      };
    }},
  };
  const server=mediaServer({admin,isStaff:async token=>token==="staff" && access,
    defaults:new Set(["migrated/a.jpg"]),
    scanner:async path=>{
      assert.deepEqual(await readFile(path),pdf);
      if (mode==="unavailable") throw new Error("Indisponible");
      if (mode==="revoke") access=false;
      return mode!=="refuse";
    },
  });
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>{server.close(); server.closeAllConnections()});
  const url=`http://127.0.0.1:${server.address().port}/api/eiforces/media?`;
  const get=path=>fetch(url+"path="+encodeURIComponent(path),{redirect:"manual"});
  const send=(body=pdf,token="staff",mime="application/pdf",params="purpose=pdf&ext=pdf")=>
    fetch(url+params,{method:"POST",headers:{"Content-Type":mime,Authorization:"Bearer "+token},body});
  await t.test("lien temporaire uniquement pour une sélection ou un défaut autorisé",async()=>{
    assert.equal((await get("secret.jpg")).status,404);
    assert.equal((await get("migrated/a.jpg")).status,302);
    assert.equal((await get("migrated/b.jpg")).status,404);
    selected=true;
    assert.equal((await get("../fichier")).status,404);
    const response=await get("selected.jpg");
    assert.equal(response.status,302);
    assert.equal(response.headers.get("location"),"https://bucket.test/temporary/selected.jpg");
    assert.match(response.headers.get("cache-control"),/no-store/);
    selected=false;
    assert.equal((await get("selected.jpg")).status,404);
  });
  await t.test("session, MIME, signature et taille vérifiés avant stockage",async()=>{
    assert.equal((await send(pdf,"viewer")).status,403);
    assert.equal((await send(pdf,"staff","text/html")).status,415);
    assert.equal((await send(Buffer.from("pas un PDF"))).status,415);
    assert.equal((await send(Buffer.alloc(10*1024*1024+1),"staff","image/png","purpose=covers&ext=png")).status,413);
    assert.equal(count,0);
  });
  await t.test("antivirus négatif ou indisponible, puis révocation pendant le contrôle",async()=>{
    mode="refuse";assert.equal((await send()).status,422);
    mode="unavailable";assert.equal((await send()).status,503);
    mode="revoke";assert.equal((await send()).status,403);
    assert.equal(count,0);
  });
  await t.test("le fichier validé est transmis exactement une fois",async()=>{
    mode="ok";access=true;
    const response=await send();
    assert.equal(response.status,201);
    const result=await response.json();
    assert.equal(result.publicUrl,"https://bucket.test/"+result.storagePath);
    assert.equal(count,1);
  });
});
