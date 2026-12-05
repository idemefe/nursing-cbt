"""One-off OCR preprocessing. Run with the bundled document Python runtime (pypdf/Pillow)."""
from pathlib import Path
from pypdf import PdfReader
from PIL import Image,ImageFilter,ImageMath
from concurrent.futures import ThreadPoolExecutor
import subprocess,os,time,json
import argparse
ap=argparse.ArgumentParser();ap.add_argument('--source',choices=['F22','F23'],default='F23');args=ap.parse_args()
root=Path(__file__).resolve().parents[3];out=root/'work/intake'/args.source/('normalized-native' if args.source=='F22' else 'normalized');out.mkdir(exist_ok=True)
reader=PdfReader('/home/eriline/Documents/Telegram/'+('RICHARD Practice Questions.pdf' if args.source=='F22' else 'Remar Quick Facts.pdf'))
env=dict(os.environ);env['OMP_THREAD_LIMIT']='1'
def ocr(n):
 base=out/f'page-{n:04}'
 z=subprocess.run(['tesseract',str(base.with_suffix('.png')),str(base),'-l','eng','--psm','6','txt','tsv'],capture_output=True,env=env,timeout=120)
 if z.returncode:raise RuntimeError(z.stderr.decode())
 base.with_suffix('.ok').write_text('ok');base.with_suffix('.png').unlink(missing_ok=True)
 return n,len(base.with_suffix('.txt').read_text())
start=time.time();futures=[]
with ThreadPoolExecutor(max_workers=4) as pool:
 for n,page in enumerate(reader.pages,1):
  base=out/f'page-{n:04}'
  if base.with_suffix('.ok').exists():continue
  images=list(page.images)
  im=max((x.image for x in images),key=lambda x:x.width*x.height).convert('L');im.thumbnail((1600,2400));bg=im.filter(ImageFilter.GaussianBlur(20));im=ImageMath.unsafe_eval('convert(a*220/(b+1),"L")',a=im,b=bg);im.save(base.with_suffix('.png'));futures.append(pool.submit(ocr,n))
  if n%20==0:print('prepared',n,round(time.time()-start),flush=True)
 for f in futures:f.result()
print('complete',len(list(out.glob('*.ok'))),round(time.time()-start),flush=True)
