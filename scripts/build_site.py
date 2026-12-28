"""Package a static release while retaining editable source JSON in dist."""
from pathlib import Path
import gzip,json,os,shutil,re,hashlib
repo=Path(__file__).resolve().parents[1]; source=repo/'dist'
output=Path(os.environ.get('NINEFOLD_BUILD_DIR',repo.parent/'working/site-build')).absolute()
if output.name not in {'site-build','ninefold-site'} or output.is_symlink() or output.resolve().is_relative_to(repo):
    raise ValueError('Build output must be a dedicated site-build or ninefold-site directory outside the app checkout')
output.mkdir(parents=True,exist_ok=True)
inventory=json.loads((source/'data/prepared-documents.json').read_text())
local_audio={recording['url'] for document in inventory.values() for recording in document['recordings'].values() if recording['url'].startswith('audio/')}
# Fingerprint local shell references, including dynamic imports. Never rewrite
# source documents, third-party bundles or URLs from the Court.
version = hashlib.sha256()
for item in sorted([*source.glob('*.js'), *source.glob('*.css'), source/'data/content-base-version.json', source/'vendor/firebase-client.js']):
    version.update(item.read_bytes())
stamp = version.hexdigest()[:16]
def stamp_shell(text, html=False):
    if html:
        return re.sub(r'((?:href|src)="[A-Za-z0-9./-]+\.(?:css|js|webmanifest|svg|ico))(?:\?[^"]*)?"', r'\1?v='+stamp+'"', text)
    return re.sub(r"""((?:from\s*|import\s*\(\s*)['"]\./[\w./-]+\.js)(?=['"])""",r'\1?v='+stamp,text)
expected=set()
for file in source.rglob('*'):
    if not file.is_file():continue
    relative=file.relative_to(source);dest=output/relative
    if relative.parts[0]=='audio' and file.suffix=='.mp3' and relative.as_posix() not in local_audio:continue
    packed=(relative.parts[:2] in [('data','docs'),('data','current-docs'),('data','statutes'),('data','reader-assets'),('data','prepared-text')]
            or relative.as_posix() in {'data/reading-layout.json','data/catalog.json','data/current-term.json','data/argument-alignment.json','data/reader-structure.json','data/brief-precedent-summaries.json','data/precedent-index.json','data/statute-index.json','data/cited-opinions.json','data/rules-index.json'}) and file.suffix=='.json'
    if packed:dest=dest.with_suffix('.json.gz')
    expected.add(dest.resolve());dest.parent.mkdir(parents=True,exist_ok=True)
    if packed:dest.write_bytes(gzip.compress(file.read_bytes(),compresslevel=6,mtime=0))
    elif relative.as_posix()=='index.html':
        html=file.read_text(encoding='utf-8').replace('<html lang="en">','<html lang="en" data-packed-text="true">')
        dest.write_text(stamp_shell(html, True), encoding='utf-8', newline='\n')
    elif len(relative.parts)==1 and file.suffix=='.js':
        dest.write_text(stamp_shell(file.read_text(encoding='utf-8')), encoding='utf-8', newline='\n')
    else:shutil.copy2(file,dest)
# Remove only stale generated files inside this project's verified output directory.
for old in output.rglob('*'):
    if old.is_file() and old.resolve().is_relative_to(output.resolve()) and old.resolve() not in expected:old.unlink()
print(f'Packaged {len(expected)} files, {sum(p.stat().st_size for p in expected)/1024/1024:.1f} MiB expanded.')

(output/'.nojekyll').touch()
