"""Parcours local facultatif. Le build doit utiliser les valeurs fictives du guide.
Toutes les requêtes sont interceptées. Aucun identifiant réel ou projet Supabase requis.
"""
import os
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
from pathlib import Path
import mimetypes,time,json,base64
def encode(d):return base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
host="https://app.test"
uid="11223344-1111-4222-8333-012345678901"
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('TEST_CHROMIUM'),headless=True)
 for role in ["editor","admin"]:
  page=browser.new_page(service_workers='block',viewport={"width":1280,"height":850})
  page.set_default_timeout(15000)
  errors=[]
  log=[]
  page.on("pageerror",lambda e:errors.append(str(e.stack)[:400]))
  page.on("console",lambda m: errors.append(m.text[:110]) if m.type=='error' and 'net::' not in m.text else None)
  factor={"id":"fake-factor","factor_type":"totp","status":"verified","friendly_name":"EIFORCES"}
  profile={"id":uid,"username":"test","email":"test@example.org","role":role,"created_at":"2026-12-24T10:00:00Z"}
  user={**profile,"aud":"authenticated","role":"authenticated","app_metadata":{},"user_metadata":{},"factors":[factor] if role=="admin" else []}
  token1=encode({"alg":"HS256"})+"."+encode({"sub":uid,"aal":"aal1","exp":int(time.time()+3600)})+".eA"
  token2=encode({"alg":"HS256"})+"."+encode({"sub":uid,"aal":"aal2","exp":int(time.time()+3600)})+".eA"
  def session(t):return {"user":user,"access_token":t,"expires_in":3600,"token_type":"bearer","refresh_token":"stub-refresh"}
  def route(r):
   u=urlparse(r.request.url)
   p=u.path
   if u.hostname=="app.test":
    if p.startswith('/api/'):
     log.append(('image',u.query[:52]))
     return r.fulfill(path='dist/logo.png',content_type='image/png')
    f=Path('dist')/p.lstrip('/')
    if not f.is_file():f=Path('dist/index.html')
    return r.fulfill(path=f,content_type=mimetypes.guess_type(f)[0] or 'text/plain')
   if u.hostname!="eiforces-test.supabase.co":return r.abort()
   headers={"Access-Control-Allow-Origin":host,"Access-Control-Allow-Methods":"POST,GET,HEAD,DELETE,OPTIONS,PATCH","Access-Control-Allow-Headers":r.request.headers.get("access-control-request-headers","*"),"Access-Control-Allow-Credentials":"true","Access-Control-Expose-Headers":"Content-Range"}
   if r.request.method=="OPTIONS":return r.fulfill(status=204,headers=headers)
   auth=r.request.headers.get('authorization')=="Bearer "+token2
   log.append((p,auth))
   v=[]
   if p.startswith("/storage/v1/object/sign/media/"):
    if r.request.method=="POST":
     assert auth
     v={"signedURL":"/object/sign/media/live.jpg?token=demo"}
    else:return r.fulfill(path="dist/logo.png",content_type="image/png",headers=headers)
   if p.endswith('/token'):v=session(token1)
   if p.endswith('/user'):v=user
   if p.endswith('/profiles'):v=[profile] if 'id=eq.' in u.query else [profile,{**profile,'id':'other','username':'other','role':'editor'}]
   if p.endswith('/factors'):v={"id":factor["id"],"type":"totp","totp":{"qr_code":'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>',"secret":"FAKE","uri":"otpauth://totp/test"}}
   if p.endswith('/challenge'):v={"id":"ch","type":"totp","expires_at":int(time.time()+60)}
   if p.endswith('/verify'):
    user["factors"]=[factor]
    v=session(token2)
   if '/rpc/' in p:v=auth
   if p.endswith('/site_content'):v=[{"key":"texts","data":{"hero_image":"https://eiforces-test.supabase.co/storage/v1/object/public/media/live.jpg","hero_title":"Titre d’essai"}}]
   if p.endswith('/media_assets') and not auth:v=[{"id":"asset","kind":"photo","title":"Choix volontaire","show_in_public_gallery":True,"status":"active","current_version_id":"ver","created_at":"2026-12-24T10:00:00Z","category":"image"}]
   if p.endswith('/media_versions') and not auth:v=[{"id":"ver","asset_id":"asset","storage_path":"live.jpg","public_url":"https://eiforces-test.supabase.co/storage/v1/object/public/media/live.jpg"}]
   return r.fulfill(json=v,headers=headers)
  page.route("**/*",route)
  try:
   page.goto(host+"/",wait_until='domcontentloaded')
   page.wait_for_selector('img[src*="path=live.jpg"]',state='attached')
   assert page.locator("img[src*='/storage/v1/object/public/media/']").count()==0
   page.goto(host+"/mediatheque")
   page.wait_for_selector('img[src*="path=live.jpg"]',state='attached')
   page.goto(host+"/admin/contenu")
   page.fill('#admin-email','test@example.org')
   page.fill('#admin-password','test-only')
   page.click('button[type=submit]')
   page.wait_for_selector('#admin-code')
   assert page.locator("img[alt*='QR']").count()==(1 if role=="editor" else 0)
   assert page.url.endswith('/admin/login')
   page.fill('#admin-code','123456')
   page.click('button[type=submit]')
   page.wait_for_url(host+'/admin')
   page.wait_for_selector("a[href='/admin/contenu']")
   page.goto(host+"/admin/contenu")
   page.wait_for_selector("text=Page à éditer")
   assert (page.get_by_text("Réinitialisation du site",exact=False).count()>0)==(role=='admin')
   page.wait_for_selector("img[src*='/object/sign/media/']",state="attached")
   page.goto(host+"/admin/utilisateurs")
   if role=="editor":page.wait_for_url(host+'/admin')
   else:
    page.wait_for_selector("text=Révoquer les sessions")
    assert page.get_by_text("Révoquer les sessions",exact=True).count()==1
   assert not errors,errors
   print(role,'navigation, galerie, MFA, droits OK',errors[:3])
  except Exception as e:
   print('Error',str(e)[:220],page.url,errors[:5],page.locator('body').inner_text()[:370],log[-10:]);raise
  page.close()
 browser.close()
