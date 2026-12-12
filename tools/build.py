# /// script
# requires-python = ">=3.10"
# dependencies = ["beautifulsoup4==4.15.0"]
# ///
"""Run uv run tools/build.py after editing German HTML or tools/english.json.
Rebuild metadata, structured data, static English pages and sitemap without a production runtime.
"""
import json
import re
from html import escape
from pathlib import Path
from bs4 import BeautifulSoup, Comment

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://xn--hagisdner-57a.at/'
EN = json.loads((ROOT / 'tools/english.json').read_text())
RESTAURANT = BASE + '#restaurant'
META = {
    'index': ('Hagis Pizzeria | Pizza & Döner in Innsbruck',
              'Pizza und Döner in Innsbruck, Innstraße 3. Margherita um 8,60 €, Döner-Sandwich um 5,90 €. Ab 11:30 Uhr, mittwochs Ruhetag. Abholung möglich.'),
    'menu': ('Speisekarte & Preise | Hagis Pizza & Döner Innsbruck',
             'Die Speisekarte von Hagis in Innsbruck mit Preisen für 22 Pizzen, Döner, Dürüm, Falafel und Burger. Zur Abholung in der Innstraße 3 anrufen.')
}


def translate(text):
    key = ' '.join(text.split())
    if key == 'zu.':
        return '.'
    return text.replace(text.strip(), EN[key]) if key in EN else text


def english_body(body):
    doc = BeautifulSoup(body, 'html.parser')
    for node in doc.find_all(string=True):
        if not isinstance(node, Comment) and node.parent.name not in ['script', 'style']:
            node.replace_with(translate(str(node)))
    for tag in doc.find_all(True):
        for attr in ['title', 'alt', 'placeholder', 'aria-label']:
            if attr in tag.attrs:
                tag[attr] = translate(tag[attr])
    for link in doc.select('a[href^="/#"]'):
        link['href'] = '/en' + link['href']
    del doc.select_one('.language [lang=de]')['aria-current']
    doc.select_one('.language [lang=en]')['aria-current'] = 'true'
    return str(doc)


def menu_data(doc, url, lang):
    sections = []
    for group in doc.select('.menu-category'):
        items = []
        for row in group.select('.menu-item'):
            name = row.select_one('.menu-item-name').get_text(strip=True)
            size = row.find_parent(class_='menu-subcategory')
            if size:
                name += ' (' + size.h3.get_text(strip=True) + ')'
            price = row.select_one('.menu-item-price').text.strip(' €').replace(',', '.')
            assert re.fullmatch(r'\d+\.\d{2}', price), name
            item = {'@type': 'MenuItem', 'name': name,
                    'offers': {'@type': 'Offer', 'price': price, 'priceCurrency': 'EUR'}}
            desc = row.select_one('.menu-item-desc')
            if desc:
                item['description'] = desc.get_text(strip=True)
            items.append(item)
        sections.append({'@type': 'MenuSection', 'name': group.h2.text,
                         'url': url + '#' + group['id'], 'hasMenuItem': items})
    return {'@type': 'Menu', '@id': url + '#menu', 'name': doc.title.text,
            'url': url, 'inLanguage': lang, 'provider': {'@id': RESTAURANT},
            'hasMenuSection': sections}


def localized(value):
    if isinstance(value, dict):
        return {key: localized(v) for key, v in value.items()}
    if isinstance(value, list):
        return [localized(v) for v in value]
    if isinstance(value, str):
        if value == 'de-AT':
            return 'en'
        if value.startswith(BASE) and (value == BASE or '.html' in value):
            return value.replace(BASE, BASE + 'en/')
        return translate(value)
    return value


def schema(doc, slug, url, english, description):
    lang = doc.html['lang']
    nodes = []
    if slug == 'menu':
        nodes.append(menu_data(doc, url, lang))
    for script in doc.select('script[type="application/ld+json"]'):
        data = json.loads(script.string)
        kind = data['@type']
        if kind in ['FAQPage', 'Menu', 'WebPage']:
            continue
        if english:
            data = localized(data)
        if kind == 'Restaurant':
            hours = json.loads((ROOT / 'site-info.json').read_text())['hours']
            slots = {}
            for day, interval in hours.items():
                if interval != 'closed':
                    slots.setdefault(interval, []).append(day.capitalize())
            data['openingHoursSpecification'] = [
                {'@type': 'OpeningHoursSpecification', 'dayOfWeek': days,
                 'opens': interval.split('-')[0], 'closes': interval.split('-')[1]}
                for interval, days in slots.items()
            ]
            data['@id'] = RESTAURANT
            data['url'] = BASE
            data['description'] = doc.select_one('#about p').get_text(strip=True)
            data['image'] = [BASE + 'images/doener.webp', BASE + 'images/hero-bg.webp']
            data['hasMenu'] = BASE + ('en/' if english else '') + 'menu.html'
        elif kind == 'WebSite':
            data.update({'url': BASE, '@id': BASE + '#website', 'inLanguage': ['de-AT', 'en']})
        elif kind == 'BlogPosting':
            data.update({'headline': doc.h1.get_text(strip=True), 'description': description})
        nodes.append(data)
    if slug in ['index', 'impressum', 'datenschutz']:
        nodes.append({'@type': 'WebPage', '@id': url + '#page', 'url': url,
                      'name': doc.title.text, 'inLanguage': lang, 'about': {'@id': RESTAURANT},
                      'isPartOf': {'@id': BASE + '#website'}})
    if doc.select('details.blog-faq-item'):
        questions = [{'@type': 'Question', 'name': faq.summary.text,
                      'acceptedAnswer': {'@type': 'Answer', 'text': ' '.join(faq.p.text.split())}}
                     for faq in doc.select('details.blog-faq-item')]
        nodes.append({'@type': 'FAQPage', '@id': url + '#faq', 'inLanguage': lang, 'mainEntity': questions})
    for node in nodes:
        data = json.dumps({'@context': 'https://schema.org', **node}, ensure_ascii=False, indent=2)
        yield '<script type="application/ld+json">\n' + data + '\n    </script>'


def render(source, slug, page, english):
    head, body = source.split('<body', 1)
    if english:
        head = head.replace('lang="de-AT"', 'lang="en"')
        body = english_body('<body' + body.split('</html>')[0]) + '</html>\n'
    else:
        body = '<body' + body
    doc = BeautifulSoup(head + body, 'html.parser')
    title, desc = META.get(slug, (doc.title.text, doc.select_one('meta[name=description]')['content']))
    if english:
        title, desc = EN.get(title, title), EN[desc]
    doc.title.string = title
    de, en = BASE + page, BASE + 'en/' + page
    url = en if english else de
    meta = [f'<title>{escape(title)}</title>', f'<meta name="description" content="{escape(desc)}">',
            f'<link rel="canonical" href="{url}">']
    for lang, href in [('de-AT', de), ('en', en), ('x-default', de)]:
        meta.append(f'<link rel="alternate" hreflang="{lang}" href="{href}">')
    meta.append('<meta name="robots" content="index, follow, max-image-preview:large">')
    for key, value in {'site_name': 'Hagis Pizza & Döner', 'type': 'article' if slug.startswith('blog-') else 'website',
                       'locale': 'en_GB' if english else 'de_AT', 'title': title,
                       'description': desc, 'url': url, 'image': BASE + 'og-image.jpg'}.items():
        meta.append(f'<meta property="og:{key}" content="{escape(value)}">')
    meta.extend(str(t) for t in doc.select('meta[property^="article:"]'))
    for key, value in {'card': 'summary_large_image', 'title': title, 'description': desc,
                       'image': BASE + 'og-image.jpg'}.items():
        meta.append(f'<meta name="twitter:{key}" content="{escape(value)}">')
    meta.extend(schema(doc, slug, url, english, desc))
    start = head.index('<title>')
    end = head.index('<!-- Cookies')
    return head[:start] + '\n    '.join(meta) + '\n    ' + head[end:] + body


(ROOT / 'en').mkdir(exist_ok=True)
urls = []
for path in sorted(ROOT.glob('*.html')):
    page = '' if path.stem == 'index' else path.name
    source = path.read_text()
    for english in [False, True]:
        target = ROOT / 'en' / path.name if english else path
        target.write_text(render(source, path.stem, page, english))
        urls.append(BASE + ('en/' if english else '') + page)
entries = ''.join(f'  <url><loc>{url}</loc></url>\n' for url in urls)
(ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries + '</urlset>\n')
