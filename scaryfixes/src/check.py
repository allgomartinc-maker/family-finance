"""Checks the built site: links, Amazon tags, disclosures, no private email. Run after build + render."""
import re,pathlib,json
import xml.dom.minidom as m
S=pathlib.Path(__file__).resolve().parent.parent/"site"; bad=[]; n=0
for f in S.rglob("*.html"):
    t=f.read_text(); r=f.relative_to(S)
    if "gmail" in t.lower(): bad.append(f"{r}: private email")
    if t.count("As an Amazon Associate I earn from qualifying purchases.")<2: bad.append(f"{r}: disclosure")
    if len(re.findall("<h1",t))!=1: bad.append(f"{r}: h1 count")
    if f.name=="index.html" and f'href="https://pnmerchants.com/{"" if str(r.parent)=="." else str(r.parent)+"/"}"' not in t: bad.append(f"{r}: canonical")
    for j in re.findall(r'ld\+json">(.*?)</script>',t): json.loads(j)
    for u in re.findall(r'(?:href|src|content)="((?:https://pnmerchants\.com)?/[^"]*)"',t):
        p=u.replace("https://pnmerchants.com",""); q=S/p.lstrip("/"); n+=1
        if not (q/"index.html" if p.endswith("/") else q).exists() : bad.append(f"{r}: missing {p}")
    for a in re.findall(r'<a[^>]*amazon\.com[^>]*>.*?</a>',t):
        if "tag=scaryfixes-20" not in a or "sponsored" not in a or "paid link" not in a: bad.append(f"{r}: amazon link")
for x in("sitemap.xml","feed.xml"): m.parse(str(S/x))
print(n,"links checked;",bad or "all good"); raise SystemExit(bool(bad))
