#!/usr/bin/env python3
"""Builds the ScaryFixes site into ../site and the social images' HTML into ../.frames.
Run: python3 build.py   (then: node render.cjs for images and videos)"""
import html,json,shutil,pathlib,urllib.parse,zipfile
from email.utils import formatdate
import calendar
from guides import GUIDES
from art import svg
SITE="https://pnmerchants.com"      # change here if you ever move to another domain
EMAIL="hello@pnmerchants.com"
TAG="scaryfixes-20"
UPDATED="2026-12-31"
SRC=pathlib.Path(__file__).parent; OUT=SRC.parent/"site"; FR=SRC.parent/".frames"
e=html.escape
NICE="December 31, 2026"
DISC="As an Amazon Associate I earn from qualifying purchases."
def buy(x):
    if x["asin"]: return f'https://www.amazon.com/dp/{x["asin"]}?tag={TAG}'
    return "https://www.amazon.com/s?"+urllib.parse.urlencode({"k":x["search"],"tag":TAG})
def page(path,title,desc,body,img="/img/og.png",ld=None,kind="website",index=True):
    url=SITE+path
    head=f'<link rel="canonical" href="{url}">' if index else '<meta name="robots" content="noindex">'
    if ld: head+='<script type="application/ld+json">'+json.dumps(ld,ensure_ascii=False).replace("</","<\\/")+'</script>'
    doc=f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><meta name="description" content="{e(desc)}">{head}
<meta property="og:site_name" content="ScaryFixes"><meta property="og:type" content="{kind}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{SITE}{img}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/img/icon.png"><link rel="apple-touch-icon" href="/img/icon.png"><link rel="alternate" type="application/rss+xml" title="ScaryFixes" href="/feed.xml">
<link rel="stylesheet" href="/style.css"></head><body>
<div class="disc">{DISC}</div>
<header class="top"><div class="wrap"><a class="brand" href="/">Scary<b>Fixes</b></a><nav aria-label="Main"><a href="/">All fixes</a><a href="/about/">About</a><a href="/disclosure/">Disclosure</a></nav></div></header><div class="tape"></div>
<main class="wrap">{body}</main>
<footer><div class="wrap"><p>{DISC}</p><p><a href="/about/">About</a> · <a href="/disclosure/">Affiliate disclosure</a> · <a href="/privacy/">Privacy</a> · <a href="mailto:{EMAIL}">{EMAIL}</a></p><p>© 2026 ScaryFixes</p></div></footer>
</body></html>'''
    f=OUT/path.strip("/") if path.endswith(".html") else OUT/path.strip("/")/"index.html"
    f.parent.mkdir(parents=True,exist_ok=True); f.write_text(doc)
IDX={x["slug"]:i for i,x in enumerate(GUIDES)}
def card(x,h="h2"):
    return f'<li data-cat="{x["cat"]}" data-t="{e((x["title"]+" "+x["problem"]+" "+x["search"]).lower())}"><div class="card">{svg(IDX[x["slug"]])}<div><{h}><a href="/fixes/{x["slug"]}/">{e(x["title"])}</a></{h}><p>{e(x["excerpt"])}</p><p class="meta">{x["time"]} · {x["budget"]}</p></div></div></li>'
def build():
    keep=OUT/"img"; tmp=None
    if keep.exists(): tmp=SRC.parent/".img"; shutil.rmtree(tmp,ignore_errors=True); shutil.move(keep,tmp)
    shutil.rmtree(OUT,ignore_errors=True); OUT.mkdir()
    if tmp: shutil.move(tmp,keep)
    shutil.copytree(SRC/"fonts",OUT/"fonts"); shutil.copy(SRC/"style.css",OUT)
    cats=["All"]+list(dict.fromkeys(x["cat"] for x in GUIDES))
    btn="".join(f'<button type="button" data-c="{c}" aria-pressed="{"true" if c=="All" else "false"}">{c}</button>' for c in cats)
    page("/","ScaryFixes: Quick Fixes for Annoying Home and Car Problems","Short, clear guides that fix annoying problems in your house, kitchen and car. Beginner friendly, and most parts cost under $25.",
f'''<section class="hero"><h1>Small fixes for things that drive you nuts</h1><p>Short guides for the house, the kitchen and the car. You'll know what's wrong, how to fix it, and when to leave it alone.</p></section>
<div class="tools"><input id="q" type="search" aria-label="Search fixes" placeholder="What's bugging you? Try drain or door">{btn}</div>
<ul class="grid" id="g">{"".join(card(x) for x in GUIDES)}</ul><p id="none" hidden>Nothing matches yet. Try a simpler word, or <a href="mailto:{EMAIL}">tell us what's broken</a> and we may write it up.</p>
<script>(function(){{var c="All",q=document.getElementById("q"),L=[].slice.call(document.querySelectorAll("#g>li")),B=[].slice.call(document.querySelectorAll("[data-c]"));function f(){{var n=0,w=q.value.toLowerCase().trim().split(/\\s+/);L.forEach(function(l){{var s=(c=="All"||l.dataset.cat==c)&&w.every(function(t){{return l.dataset.t.indexOf(t)>-1}});l.hidden=!s;n+=s}});document.getElementById("none").hidden=n>0}}q.oninput=f;B.forEach(function(b){{b.onclick=function(){{c=b.dataset.c;B.forEach(function(x){{x.setAttribute("aria-pressed",x==b)}});f()}}}})}})()</script>''',
      ld={"@context":"https://schema.org","@type":"WebSite","name":"ScaryFixes","url":SITE+"/"})
    for i,x in enumerate(GUIDES):
        p=f'/fixes/{x["slug"]}/'
        body=f'''<article><p class="crumb"><a href="/">All fixes</a> / {x["cat"]}</p><h1>{e(x["title"])}</h1><p class="meta">{x["time"]} · {x["budget"]} · Updated {NICE}</p>
<div class="art">{svg(i)}</div><p>{e(x["problem"])}</p>
<h2>What you need</h2><ul>{"".join(f"<li>{e(n)}</li>" for n in x["need"])}</ul>
<h2>How to fix it</h2><ol class="steps">{"".join(f"<li><span>{e(s)}</span></li>" for s in x["steps"])}</ol>
<h2>When not to do this</h2><p>{e(x["skip"])}</p>
<div class="buy"><div class="tape"></div><div><h2>Before you order</h2><p>{e(x["tip"])}</p><a class="btn" href="{e(buy(x))}" target="_blank" rel="nofollow sponsored noopener">{e(x["cta"])} on Amazon (paid link)</a><small>{DISC} Prices and availability change, so check the listing.</small></div></div>
<section class="faq"><h2>Common questions</h2>{"".join(f"<h3>{e(q)}</h3><p>{e(a)}</p>" for q,a in x["faq"])}</section></article>
<section class="rel"><h2>Fix this next</h2><ul class="grid">{"".join(card(GUIDES[IDX[s]],"h3") for s in x["related"])}</ul></section>'''
        page(p,x["title"]+" | ScaryFixes",x["excerpt"],body,f'/img/pins/{x["slug"]}.png',kind="article",ld=[
          {"@context":"https://schema.org","@type":"Article","headline":x["title"],"description":x["excerpt"],"image":f'{SITE}/img/pins/{x["slug"]}.png',"datePublished":UPDATED,"dateModified":UPDATED,"mainEntityOfPage":SITE+p,"author":{"@type":"Organization","name":"ScaryFixes","url":SITE+"/about/"},"publisher":{"@type":"Organization","name":"ScaryFixes"}},
          {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"All fixes","item":SITE+"/"},{"@type":"ListItem","position":2,"name":x["title"],"item":SITE+p}]}])
    page("/about/","About ScaryFixes","Who we are and how our guides are made.",f'''<article><h1>About ScaryFixes</h1><p>Most home problems aren't hard. They're annoying, a little intimidating, and easy to put off. We write short guides for those: the slow drain, the hole in the wall, the phone that keeps falling between the seats.</p>
<h2>How we write</h2><p>Each guide covers the cause, the steps, what to check before you spend money, and when to stop and call someone. Our product links open Amazon so you can compare options yourself. We don't claim to have tested every product you'll find there, and nobody pays us to be mentioned.</p>
<h2>Contact</h2><p>Found a mistake or a broken link? Email <a href="mailto:{EMAIL}">{EMAIL}</a> and we'll fix it.</p></article>''')
    page("/disclosure/","Affiliate Disclosure | ScaryFixes","How ScaryFixes earns money.",f'''<article><h1>Affiliate disclosure</h1><p><strong>{DISC}</strong></p><p>ScaryFixes is a participant in the Amazon Services LLC Associates Program, an affiliate advertising program that lets sites earn fees by linking to Amazon.com.</p><p>Links marked “paid link” go to Amazon. If you buy something after clicking one, we may earn a small commission. It costs you nothing extra.</p><p>Prices, stock and product details change often. The Amazon listing is always the one to trust.</p></article>''')
    page("/privacy/","Privacy Policy | ScaryFixes","What information ScaryFixes handles.",f'''<article><h1>Privacy policy</h1><p class="meta">Effective {NICE}</p><h2>What we collect</h2><p>There are no accounts, forms or payments on this site, and we don't set cookies or run analytics. Our web host keeps standard server logs, such as IP address and browser type, for security.</p><p>If you email us, we use your address only to reply.</p>
<h2>Amazon links</h2><p>When you click through to Amazon, Amazon may set cookies to record that you came from us. Its own privacy notice covers what happens there.</p><h2>Other sites</h2><p>We're not responsible for the content or privacy practices of sites we link to.</p><h2>Changes and contact</h2><p>If this policy changes, we'll update the date above. Questions? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p></article>''')
    page("/404.html","Page not found | ScaryFixes","Page not found.",'<article><h1>This page is broken. We don\'t have a guide for that.</h1><p><a href="/">See all the fixes</a></p></article>',index=False)
    urls=["/"]+[f'/fixes/{x["slug"]}/' for x in GUIDES]+["/about/","/disclosure/","/privacy/"]
    (OUT/"sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+"".join(f"<url><loc>{SITE}{u}</loc><lastmod>{UPDATED}</lastmod></url>" for u in urls)+"</urlset>")
    (OUT/"robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n")
    base=calendar.timegm((2026,12,31,12,0,0))
    (OUT/"feed.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>ScaryFixes</title><link>{SITE}/</link><description>Quick fixes for home and car.</description>'+"".join(f'<item><title>{e(x["title"])}</title><link>{SITE}/fixes/{x["slug"]}/</link><guid>{SITE}/fixes/{x["slug"]}/</guid><description>{e(x["excerpt"])}</description><pubDate>{formatdate(base-i*3600)}</pubDate><media:content url="{SITE}/img/pins/{x["slug"]}.png" medium="image" type="image/png" width="1000" height="1500"/></item>' for i,x in enumerate(GUIDES))+"</channel></rss>")
    (OUT/".htaccess").write_text('''Options -Indexes
ErrorDocument 404 /404.html
RewriteEngine On
RewriteCond %{HTTP_HOST} ^www\\.(.+)$ [NC]
RewriteRule ^ https://%1%{REQUEST_URI} [R=301,L]
RewriteCond %{HTTPS} !=on
RewriteCond %{HTTP:X-Forwarded-Proto} !=https
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
<IfModule mod_expires.c>
ExpiresActive On
ExpiresByType font/woff2 "access plus 1 year"
ExpiresByType image/png "access plus 1 month"
ExpiresByType text/css "access plus 1 day"
</IfModule>
<IfModule mod_headers.c>
Header set X-Content-Type-Options nosniff
Header set Referrer-Policy strict-origin-when-cross-origin
</IfModule>
''')
    frames()
def frames():
    shutil.rmtree(FR,ignore_errors=True); FR.mkdir()
    css=(SRC/"style.css").read_text().replace("url(/fonts/",f"url(file://{SRC.resolve()}/fonts/")
    base=css+'''body{background:#eef1ef;width:var(--w);height:var(--h);overflow:hidden;display:flex;flex-direction:column}.tape{height:34px;flex:none;background:repeating-linear-gradient(-45deg,var(--orange) 0 40px,var(--ink) 40px 80px)}.a{flex:none}.a svg{width:100%;height:100%}.t{flex:1;padding:56px 64px;display:flex;flex-direction:column;justify-content:center}h1{font-size:var(--f)}.s{font-size:44px;line-height:1.3;margin:26px 0 0}.ft{font:800 46px BarlowC;padding:0 64px 48px;display:flex;justify-content:space-between}.ft b{color:var(--rust)}.n{font:800 260px/.8 BarlowC;color:var(--rust);margin-bottom:40px}.dark{background:#1b1d22;color:#fff}.dark .ft b,.dark .n{color:var(--orange)}'''
    def fr(name,w,h,f,inner,cls="",safe=0):
        (FR/f"{name}.html").write_text(f'<meta charset=utf-8><style>{base}</style><body class="{cls}" style="--w:{w}px;--h:{h}px;--f:{f}px;padding-bottom:{safe}px">{inner}'); jobs.append([name,w,h])
    jobs=[]; brand='<div class="ft"><span>Scary<b>Fixes</b></span><span>pnmerchants.com</span></div>'
    for i,x in enumerate(GUIDES):
        s=x["slug"]
        fr("pin__"+s,1000,1500,118,f'<div class="tape"></div><div class="a" style="height:750px">{svg(i)}</div><div class="t"><h1>{e(x["title"])}</h1><p class="s">{x["time"]} · {x["budget"]}</p></div>{brand}')
        # short-video frames keep the bottom 340px clear for app buttons and captions
        fr(f"v__{s}__0",1080,1920,150,f'<div class="tape" style="margin-top:130px"></div><div class="a" style="height:810px">{svg(i)}</div><div class="t"><h1>{e(x["hook"])}</h1></div>',safe=340)
        for k,t in enumerate(x["short"],1):
            fr(f"v__{s}__{k}",1080,1920,140,f'<div class="tape" style="margin-top:130px"></div><div class="a" style="height:560px">{svg(i)}</div><div class="t"><div class="n">{k}</div><h1>{e(t)}</h1></div>',safe=340)
        fr(f"v__{s}__5",1080,1920,150,f'<div class="tape" style="margin-top:130px"></div><div class="t"><h1>Full steps are free on our site</h1><p class="s">pnmerchants.com</p><p class="s">Link in bio. Follow for more quick fixes.</p></div>','dark',safe=340)
    fr("og",1200,630,96,f'<div class="tape"></div><div style="display:flex;flex:1"><div class="t"><h1>Small fixes for things that drive you nuts</h1></div><div class="a" style="width:520px">{svg(3)}</div></div>')
    fr("icon",512,512,300,'<div style="flex:1;display:grid;place-items:center"><h1>SF</h1></div><div class="tape" style="height:90px"></div>','dark')
    fr("profile",1000,1000,250,'<div style="flex:1;display:grid;place-items:center;text-align:center"><div><h1>Scary</h1><h1 style="color:var(--orange)">Fixes</h1><div class="tape" style="margin-top:40px"></div></div></div>','dark')
    for n,w,h in(("banner-youtube",2560,1440),("cover-facebook",1640,624),("cover-pinterest",1600,900)):
        fr(n,w,h,130 if w>2000 else 110,'<div style="flex:1;display:grid;place-items:center;text-align:center"><div><h1>Small fixes for things<br>that drive you nuts</h1><div class="tape" style="margin:30px auto 0;width:640px"></div><p class="s">pnmerchants.com</p></div></div>','dark')
    (FR/"jobs.json").write_text(json.dumps(jobs))
if __name__=="__main__": build(); print("site built:",len(list(OUT.rglob("index.html"))),"pages")
