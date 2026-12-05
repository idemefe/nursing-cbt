"""One-off OCR of supplied answer-key photographs, never generates answers.
Run with bundled Python (pypdf/Pillow). Grid removal preserves original images.
"""
from pathlib import Path
from pypdf import PdfReader
from PIL import Image,ImageFilter,ImageMath
import re,subprocess,os,argparse
from concurrent.futures import ThreadPoolExecutor
ap=argparse.ArgumentParser();ap.add_argument('--first',type=int,default=553);ap.add_argument('--last',type=int,default=581);args=ap.parse_args()
root=Path(__file__).resolve().parents[3];out=root/'work/phase-2b/keys';out.mkdir(parents=True,exist_ok=True)
r=PdfReader('/home/eriline/Documents/Telegram/RICHARD Practice Questions.pdf');env={**os.environ,'OMP_THREAD_LIMIT':'1'}
def lines(im):
 w,h=im.size;b=im.tobytes();return Image.frombytes('L',(w,h),b''.join(re.sub(b'\x00{45,}',lambda m:b'\xff'*len(m[0]),b[y*w:(y+1)*w]) for y in range(h)))
def ocr(n,im):
 base=out/f'richard-{n}';im.save(str(base)+'-clean.png')
 for mode in [6,11]:
  target=str(base)+f'-psm{mode}'
  if Path(target+'.txt').exists():continue
  z=subprocess.run(['tesseract',str(base)+'-clean.png',target,'-l','eng','--psm',str(mode),'txt','tsv'],env=env,capture_output=True,timeout=90)
  if z.returncode:raise RuntimeError(z.stderr.decode())
 print(n,flush=True)
with ThreadPoolExecutor(max_workers=3) as pool:
 fs=[]
 for n in range(args.first,args.last+1):
  if (out/f'richard-{n}-psm11.txt').exists():continue
  im=max((x.image for x in r.pages[n-1].images),key=lambda x:x.width*x.height).convert('L');bg=im.filter(ImageFilter.GaussianBlur(30));im=ImageMath.unsafe_eval('convert(a*230/(b+1),"L")',a=im,b=bg);im=im.point(lambda v:255 if v>160 else 0)
  im=lines(lines(im).transpose(Image.Transpose.TRANSPOSE)).transpose(Image.Transpose.TRANSPOSE)
  fs.append(pool.submit(ocr,n,im))
 for f in fs:f.result()
