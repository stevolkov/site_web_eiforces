import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Le précontrôle inclut les pages, les documents publiés et les choix galerie", async t=>{
  const origin="https://local-test.supabase.co", prefix=origin+"/storage/v1/object/public/media/";
  process.env.SUPABASE_URL=origin;
  process.env.SUPABASE_SERVICE_ROLE_KEY="temporary-test";
  const checked=[];
  const tables={
    site_content:[{key:"texts",data:{hero_image:prefix+"hero.jpg"}},{key:"media_library",data:{hidden:prefix+"hidden.jpg"}}],
    media_assets:[{id:"a",current_version_id:"1",status:"active",show_in_public_gallery:true},
      {id:"b",current_version_id:"2",status:"archived",show_in_public_gallery:true}],
    media_versions:[{asset_id:"a",id:"1",storage_path:"visible.jpg",public_url:prefix+"visible.jpg"},
      {asset_id:"b",id:"2",storage_path:"archive.jpg",public_url:prefix+"archive.jpg"}],
    published_documents:[{is_published:true,pdf_storage_path:"revue.pdf"},{is_published:false,pdf_storage_path:"prive.pdf"}],
  };
  t.mock.method(globalThis,"fetch",async (request,options)=>{
    const url=new URL(request.url||request);
    if (url.origin===origin && url.pathname.startsWith("/rest/v1/")) {
      const rows=tables[url.pathname.split("/").at(-1)];
      assert.ok(rows);
      return Response.json(Number(url.searchParams.get("offset")) ? [] : rows);
    }
    assert.equal(options.method,"HEAD");
    if (url.origin===origin) return new Response(null,{status:200});
    assert.equal(url.origin,"http://127.0.0.1:8787");
    checked.push(url.searchParams.get("path"));
    return Response.redirect(origin+"/temporary",302);
  });
  await import("../server/check-media.mjs");
  const defaults=JSON.parse(readFileSync("server/editorial-paths.json","utf8"));
  assert.deepEqual(new Set(checked),new Set([...defaults,"hero.jpg","visible.jpg","revue.pdf"]));
});
