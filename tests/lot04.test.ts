import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyFileFormat } from "../src/security/fileFormat.ts";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

test("Images, vidéos et PDF transférables directement", async () => {
  await verifyFileFormat(new File([new Uint8Array([255,216,255,224])],"photo.JPEG",{type:"image/jpeg"}),"covers");
  await verifyFileFormat(new File(["%PDF-1.7\n1 0 obj\nendobj\n%%EOF"],"revue.pdf",{type:"application/pdf"}),"pdf");
  await verifyFileFormat(new File(["0000ftypisom"],"film.mp4",{type:"video/mp4"}),"library");
});
test("Les fichiers vides, incohérents ou mal renommés sont refusés",async () => {
  await assert.rejects(verifyFileFormat(new File([],"vide.png"),"library"));
  await assert.rejects(verifyFileFormat(new File(["essai"],"photo.png",{type:"image/png"}),"library"));
  await assert.rejects(verifyFileFormat(new File(["GIF89a"],"photo.jpg",{type:"image/gif"}),"library"));
  await assert.rejects(verifyFileFormat(new File(["%PDF-1.7"],"revue.pdf",{type:"application/pdf"}),"pdf"));
  await assert.rejects(verifyFileFormat(new File(["%PDF-1.7\n%%EOF"],"revue.pdf"),"covers"));
});
test("Le site et les formulaires ne dépendent d’aucun service du LOT03", () => {
  for (const name of readdirSync("src",{ recursive:true })) {
    if (typeof name !== "string" || !/\.tsx?$/.test(name)) continue;
    const code = readFileSync(join("src",name),"utf8");
    assert.doesNotMatch(code,/\/api\/eiforces\/media|open_staff_session|touch_staff_session|end_staff_session|revoke_staff_access|send_public_form|reset_editorial_content|scannedUpload/,name);
  }
  assert.equal(readdirSync("supabase/migrations").some(f=>f.includes("lot03")),false);
});
