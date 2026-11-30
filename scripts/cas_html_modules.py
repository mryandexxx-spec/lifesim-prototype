"""Parse module entry tags in both full and compact HTML without rewriting HTML."""
from html.parser import HTMLParser
from urllib.parse import urlsplit

class ModuleParser(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=False)
        self.html=html
        self.offsets=[0]
        for line in html.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1]+len(line))
        self.modules=[]
        self.current=None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag!='script': return
        attrs=dict(attrs)
        if (attrs.get('type') or '').strip().lower()!='module': return
        row,col=self.getpos()
        self.current={'offset':self.offsets[row-1]+col,'src':attrs.get('src'),'inline':''}
        self.modules.append(self.current)

    def handle_data(self, data):
        if self.current is not None: self.current['inline']+=data

    def handle_endtag(self, tag):
        if tag=='script': self.current=None

def module_entries(html):
    return ModuleParser(html).modules

def insert_before_module(html, filename, script):
    matches=[m for m in module_entries(html)
             if (m['src'] and urlsplit(m['src']).path.rsplit('/',1)[-1]==filename)
             or (not m['src'] and filename in m['inline'])]
    if len(matches)!=1:
        raise ValueError('Expected exactly one editor module entry: '+filename)
    at=matches[0]['offset']
    return html[:at]+script+'\n'+html[at:]

def test_html_modules():
    for html in [
        '<!doctype html><meta charset=utf-8><script type=module src=./browser_lab.mjs></script>',
        '<html><head><script type="importmap">{}</script></head><body>\n<script src="./browser_lab.mjs" type="module"></script></body></html>',
        "<script type='module'>import './browser_lab.mjs';</script>",
    ]:
        inserted=insert_before_module(html,'browser_lab.mjs','<script>diagnostic()</script>')
        entries=module_entries(inserted)
        assert len(entries)==1 and inserted.index('diagnostic()')<entries[0]['offset']
        assert inserted.replace('<script>diagnostic()</script>\n','',1)==html
    try: insert_before_module('<script type=module src=other.mjs></script>','browser_lab.mjs','x')
    except ValueError: pass
    else: raise AssertionError('missing module anchor accepted')
    print('CAS_HTML_MODULE_PARSER_SELF_TEST PASS',flush=True)
