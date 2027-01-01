#!/usr/bin/env python3
"""Generate or verify Brand Here's public structured metadata from the canonical sitemap.
Do not use this to add unverified claims. The HTML remains the source of truth.
Run python scripts/geo-metadata.py --check before deploying.
"""
from pathlib import Path
import argparse
import json
import re
import html
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
HOST = "https://brandhere.co"
ORG = HOST + "/#organization"
SITE = HOST + "/#website"
NS = {"s":"http://www.sitemaps.org/schemas/sitemap/0.9","x":"http://www.w3.org/1999/xhtml"}
SERVICE_NAMES = {
    "market-brand":("Brand & Marketing","Thương hiệu & Marketing"),
    "adaptation":("Business Adaptation","Thích ứng doanh nghiệp"),
    "life-sciences":("Life Sciences Marketing and Commercial Operations","Marketing và vận hành thương mại ngành dược phẩm & y tế"),
    "education":("Education Marketing and Student Recruitment Communications","Marketing giáo dục và truyền thông tuyển sinh"),
}
TAG = re.compile(r'<script id="bh-geo-jsonld" type="application/ld\+json">.*?</script>',re.S)
LEGACY = re.compile(r'<script type="application/ld\+json">\{"@context":"https://schema.org","@type":"ProfessionalService".*?</script>',re.S)

class Info(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True); self.title=""; self.h1=""; self.cur=None; self.meta={}; self.canonical=[]; self.alternates={}; self.lang=""; self.urls=[]; self.ids=set()
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag in ("title","h1"): self.cur=tag
        if tag=="html":self.lang=a.get("lang","")
        if tag=="meta" and a.get("name"):self.meta[a["name"]]=a.get("content","")
        if tag=="link" and a.get("rel")=="canonical":self.canonical.append(a["href"])
        if tag=="link" and a.get("rel")=="alternate" and a.get("hreflang"):self.alternates[a["hreflang"]]=a["href"]
        if tag=="a" and a.get("href"):self.urls.append(a["href"])
        if a.get("id"):self.ids.add(a["id"])
    def handle_endtag(self,tag):
        if tag in ("title","h1"):self.cur=None
    def handle_data(self,text):
        if self.cur=="title":self.title+=text
        if self.cur=="h1":self.h1+=text

def clean(s):return re.sub(r"\s+"," ",html.unescape(re.sub(r"<[^>]+>"," ",s))).strip()
def parse(src): p=Info();p.feed(src);return p
def filepath(url):
    rel=url.removeprefix(HOST+"/")
    return ROOT/((rel+"index.html") if not rel or rel.endswith("/") else rel+".html")
def qna(src,url):
    section=re.search(r'<section\b[^>]* id="faq".*?</section>',src,re.S)
    if not section:raise ValueError("Visible FAQ missing: "+url)
    matches=re.findall(r'<article class="geo-entry" id="([^"]+)"><h3>(.*?)</h3><p>(.*?)</p>',section[0],re.S)
    if len(matches)!=6:raise ValueError("Expected six visible questions: "+url)
    return [{"@type":"Question","@id":url+"#"+id_,"name":clean(q),"acceptedAnswer":{"@type":"Answer","text":clean(a)}} for id_,q,a in matches]
def organization():
    return {"@type":"Organization","@id":ORG,"name":"Brand Here","url":HOST+"/","logo":{"@type":"ImageObject","url":HOST+"/images/homepage-2026/brand-here-master-color.svg"},"description":"Independent brand, marketing and business adaptation partner in Ho Chi Minh City, Vietnam.","foundingDate":"2015","email":"hello@brandhere.co","location":{"@type":"Place","address":{"@type":"PostalAddress","addressLocality":"Ho Chi Minh City","addressCountry":"VN"}}}
def generate(src,url,p):
    lang=p.lang; slug=url.rstrip("/").split("/")[-1]; home=url in (HOST+"/",HOST+"/vi/")
    page_id=url+"#webpage"
    kind="AboutPage" if slug=="company" else "ContactPage" if slug=="contact" else "CollectionPage" if slug in {"work","insights"} else "WebPage"
    page={"@type":kind,"@id":page_id,"url":url,"name":clean(p.title),"description":clean(p.meta["description"]),"inLanguage":lang,"publisher":{"@id":ORG},"isPartOf":{"@id":SITE},"about":{"@id":ORG}}
    website={"@type":"WebSite","@id":SITE,"url":HOST+"/","name":"Brand Here","inLanguage":["en","vi"],"publisher":{"@id":ORG}}
    entities=[organization(),website,page]
    if slug in SERVICE_NAMES:
        sid=url+"#service"; page["mainEntity"]={"@id":sid}
        entities.append({"@type":"Service","@id":sid,"name":SERVICE_NAMES[slug][lang=="vi"],"serviceType":SERVICE_NAMES[slug][lang=="vi"],"url":url,"description":clean(p.meta["description"]),"provider":{"@id":ORG},"areaServed":{"@type":"Country","name":"Vietnam"},"mainEntityOfPage":{"@id":page_id}})
    elif slug.startswith("case-"):
        cid=url+"#case";page["mainEntity"]={"@id":cid}
        entities.append({"@type":"CreativeWork","@id":cid,"name":clean(p.h1),"description":clean(p.meta["description"]),"url":url,"inLanguage":lang,"publisher":{"@id":ORG},"mainEntityOfPage":{"@id":page_id}})
    elif slug=="company":
        page["mainEntity"]={"@id":ORG}; page["hasPart"]={"@id":url+"#faq"}
        entities.append({"@type":"FAQPage","@id":url+"#faq","url":url+"#faq","inLanguage":lang,"isPartOf":{"@id":page_id},"mainEntity":qna(src,url)})
    elif home:
        page["mainEntity"]={"@id":ORG}
        page["significantLink"]=HOST+("/vi/company" if lang=="vi" else "/company")
    txt=json.dumps({"@context":"https://schema.org","@graph":entities},ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")
    return '<script id="bh-geo-jsonld" type="application/ld+json">'+txt+'</script>'
def normalize(src,url):
    previous=TAG.findall(src)
    if len(previous)>1:raise ValueError("Duplicate generated block: "+url)
    src=TAG.sub("",src)
    if url in (HOST+"/",HOST+"/vi/"):
        src=LEGACY.sub("",src)
    p=parse(src);meta=generate(src,url,p)
    # Idempotent placement. Do not reserialize page or alter CSS/JS/layout.
    if "</head>" not in src:raise ValueError("Missing head: "+url)
    return src.replace("</head>",meta+"</head>",1)
def validate(all_pages):
    errors=[]
    page_map={}
    for url in all_pages:
        path=filepath(url);src=path.read_text(encoding="utf8");p=parse(src);page_map[url]=p
        if p.canonical!=[url]:errors.append(f"{url}: canonical mismatch {p.canonical}")
        expected_lang="vi" if url.startswith(HOST+"/vi/") else "en"
        if p.lang!=expected_lang or "noindex" in p.meta.get("robots","").lower():errors.append(f"{url}: language/indexing")
        if not p.title.strip() or not p.h1.strip() or not p.meta.get("description","").strip():errors.append(f"{url}: missing title, h1 or description")
        if set(p.alternates)!={"en","vi","x-default"} or p.alternates.get(expected_lang)!=url or p.alternates.get("x-default")!=p.alternates.get("en"):errors.append(f"{url}: invalid hreflang")
        if any(v not in all_pages for v in p.alternates.values()):errors.append(f"{url}: alt not in sitemap")
        hub="/vi/company" if expected_lang=="vi" else "/company"
        if hub not in p.urls:errors.append(f"{url}: no visible company link")
        blocks=TAG.findall(src)
        if len(blocks)!=1:errors.append(f"{url}: generated blocks={len(blocks)}")
        else:
            j=json.loads(re.search(r'>(.*)</script>',blocks[0],re.S)[1]);nodes=j["@graph"]
            if len([n for n in nodes if n.get("@id")==ORG])!=1:errors.append(f"{url}: organization inconsistency")
            if nodes[2]["url"]!=url:errors.append(f"{url}: page URL mismatch")
    for url,p in page_map.items():
        for other in (p.alternates.get("en"),p.alternates.get("vi")):
            if other in page_map and p.alternates!=page_map[other].alternates:errors.append(f"{url}: non-reciprocal hreflang")
    # Confirm curated llms file only points to live canonical public pages, with real fragments.
    for link in re.findall(r'\]\((https://brandhere\.co/[^)]+)\)',(ROOT/"llms.txt").read_text()):
        u=urlsplit(link); base=u.scheme+"://"+u.netloc+u.path
        if base==HOST+"/sitemap.xml":continue
        if base not in page_map:errors.append(f"llms.txt: unlisted URL {base}")
        elif u.fragment and u.fragment not in page_map[base].ids:errors.append(f"llms.txt: missing fragment {link}")
    return errors

def main():
    ap=argparse.ArgumentParser();ap.add_argument("--check",action="store_true");args=ap.parse_args()
    xml=ET.parse(ROOT/"sitemap.xml")
    urls=[x.text for x in xml.findall(".//s:url/s:loc",NS)]
    if len(urls)!=len(set(urls)):raise ValueError("Duplicate sitemap URL")
    failures=[]
    for url in urls:
        path=filepath(url);old=path.read_text(encoding="utf8");new=normalize(old,url)
        if args.check and new!=old:failures.append(f"{url}: stale metadata")
        elif not args.check and new!=old:path.write_text(new,encoding="utf8")
    failures+=validate(set(urls))
    if failures:
        print("FAIL");print("\n".join(failures));return 1
    print(f"PASS {len(urls)} canonical pages: structured entities, visible content, reciprocal hreflang, company links and llms references")
    return 0
if __name__=="__main__":raise SystemExit(main())
