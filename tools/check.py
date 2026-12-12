# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.15.0"]
# ///
"""Run uv run tools/check.py to verify the generated, crawlable site."""
from pathlib import Path
from urllib.parse import urljoin, urldefrag
import json
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup

root = Path(__file__).resolve().parents[1]
base = 'https://xn--hagisdner-57a.at/'
pages = {}
for loc in ET.parse(root / 'sitemap.xml').findall('.//{*}loc'):
    url = loc.text
    assert url.startswith(base) and url not in pages, url
    path = root / url.removeprefix(base)
    if path.is_dir():
        path /= 'index.html'
    pages[url] = BeautifulSoup(path.read_text(), 'html.parser')
assert len(pages) == 2 * len(list(root.glob('*.html')))
links = schemas = offers = 0
for url, doc in pages.items():
    lang = doc.html['lang']
    assert len(doc.select('h1')) == 1 and doc.title.text and doc.select_one('meta[name=description]')['content']
    assert 'noindex' not in doc.select_one('meta[name=robots]')['content']
    assert doc.select_one('link[rel=canonical]')['href'] == doc.select_one('meta[property="og:url"]')['content'] == url
    alts = {a['hreflang']: a['href'] for a in doc.select('link[hreflang]')}
    assert alts[lang] == url and alts['x-default'] == alts['de-AT']
    for code in ('de-AT', 'en'):
        other = pages[alts[code]]
        assert other.html['lang'] == code
        assert other.select_one(f'link[hreflang="{lang}"]')['href'] == url
    for a in doc.select('a[href]'):
        target, anchor = urldefrag(urljoin(url, a['href']))
        if not target.startswith(base):
            continue
        assert target in pages and (not anchor or pages[target].find(id=anchor)), (url, a)
        links += 1
    for tag in doc.select('img[src], script[src], link[rel=stylesheet], link[rel=icon], link[rel=preload]'):
        src = tag.get('src') or tag['href']
        assert (root / urljoin(url, src).removeprefix(base)).is_file(), src
    for script in doc.select('script[type="application/ld+json"]'):
        data = json.loads(script.string)
        schemas += 1
        if data['@type'] == 'Menu':
            items = [i for section in data['hasMenuSection'] for i in section['hasMenuItem']]
            for item, row in zip(items, doc.select('.menu-item'), strict=True):
                assert item['name'].startswith(row.select_one('.menu-item-name').text)
                assert item['offers']['price'] == row.select_one('.menu-item-price').text.strip(' €').replace(',', '.')
                offers += 1
        if data['@type'] == 'FAQPage':
            for question, row in zip(data['mainEntity'], doc.select('.blog-faq-item'), strict=True):
                assert question['name'] == row.summary.text
                assert question['acceptedAnswer']['text'] == ' '.join(row.p.text.split())
assert offers > 0
print(f'{len(pages)} pages, {links} internal links, {schemas} JSON-LD blocks, {offers} prices checked.')
