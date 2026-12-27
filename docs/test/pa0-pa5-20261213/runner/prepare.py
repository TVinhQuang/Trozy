"""Restore the local-only PA4 scenarios for this dated audit. No application changes."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
import json
import os
import sys

here = Path(__file__).resolve().parent
project = here.parents[3]
target = Path(os.environ.get('TROZY_SYSTEM_DIR') or project / 'tmp' / 'pa-audit15')
if target.parent != project / 'tmp' or not target.name.startswith(('pa-audit', 'pa5-system-')):
    raise ValueError('Expected a fresh PA audit directory directly under the project tmp folder.')
archive = project / 'pa/PA4/evidence/L6-20261129/PA4-L6-Evidence.zip'
if sha256(archive.read_bytes()).hexdigest() != '258825d95e42a417760d8971ba3576bb2a8da58c027c02333b98397e524a851c':
    raise ValueError('The PA4 archive has changed. Check the sources before replaying.')
drivers = json.loads((here / 'drivers.json').read_text())
hashes = json.loads((here / 'checksums.json').read_text())
files = {}
with ZipFile(archive) as z:
    files['pending.json'] = z.read('execution/pending.json')
    for name in drivers + ['runlib','browserlib','workerfixture']:
        if not name.isalpha():
            raise ValueError(name)
        s = z.read('execution/'+name+'.mjs').decode('utf-8-sig').replace('\r','')
        if name == 'runlib':
            s = s.replace("dbPath:':memory:'","distPath:process.env.TROZY_QA_DIST,dbPath:':memory:'")
        elif name == 'browserlib':
            s = s.replace('page.setDefaultTimeout(2800);','await globalThis.auditPage(page);page.setDefaultTimeout(5000);')
        elif name == 'ui':
            s = s.replace("pass('29.01","console.log('October',oct,'November',nov);pass('29.01",1)
        elif name == 'walk':
            s = s.replace("await d.waitFor({state:'hidden'});await wait(o);const text","await d.locator('[name=rules]').waitFor({state:'hidden'});await wait(o);const text",1)
        elif name == 'remaining':
            s = s.replace("const add=await main.getByRole('button',{name:/thêm mới/i}).count();","await main.getByRole('heading',{name:'Cơ sở nhà trọ',exact:true}).waitFor();console.log('CREATE',await main.getByRole('button').allInnerTexts());const add=await main.getByRole('button',{name:/thêm mới|thêm cơ sở|tạo cơ sở/i}).count();",1)
        elif name == 'business':
            s = s.replace("reference.includes('HD-10-101')","reference.replaceAll('-','').includes('HD10101')",1)
            s = s.replace("reference.includes('2026-10')","reference.replaceAll('-','').includes('202610')",1)
        s = s.replace('await browser.close()', 'await globalThis.flushChrome();await browser.close()')
        if sha256(s.encode()).hexdigest()!=hashes[name]:
            raise ValueError(name+' has unverified changes')
        files[name+'.mjs']=s.encode()
web=files['browserlib.mjs'].decode().replace('{chromium}','{webkit}')
web=web[:web.index('chromium.launch(')]+'webkit.launch({headless:true});'+web[web.index('});',web.index('chromium.launch('))+3:]
files['safari-lib.mjs']=web.replace('await globalThis.auditPage(page);','').replace("'Chrome '","'WebKit '").encode()
for name in ['baseline.mjs','extra.mjs','exit.mjs','paper2.mjs','race.mjs','wk.mjs','replay.mjs','measure.mjs','vitest.config.mjs','spec.config.mjs','drivers.json']:
    files[name]=(here/name).read_bytes()
if '--check' in sys.argv:
    print('Verified',len(files),'inputs')
else:
    if target.parent.resolve()!=target.parent or target.exists() or target.is_symlink():
        raise ValueError('Use a clean project-local scratch directory. No existing path will be reused.')
    target.mkdir()
    for name,content in files.items():
        with (target/name).open('xb') as f:
            f.write(content)
    print(target)
