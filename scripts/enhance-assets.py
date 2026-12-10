"""Local, resumable Real-ESRGAN inference from original JPG crops; review before --publish.
No network calls or inference occur in the browser. Originals are never modified.
"""
import argparse, hashlib, json, shutil, subprocess, time
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'artifacts/enhancement'
TOOL = WORK / 'tools/realesrgan'
OUT = WORK / 'release'
L = Image.Resampling.LANCZOS

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def cpu_inference(source, dest, weights):
    # SRVGGNetCompact architecture from Real-ESRGAN (BSD-3-Clause).
    import numpy as np
    import torch
    from torch import nn
    class Compact(nn.Module):
        def __init__(self):
            super().__init__()
            layers = [nn.Conv2d(3,64,3,1,1),nn.PReLU(64)]
            for _ in range(16): layers += [nn.Conv2d(64,64,3,1,1),nn.PReLU(64)]
            layers += [nn.Conv2d(64,48,3,1,1)]
            self.body = nn.ModuleList(layers)
        def forward(self,x):
            y=x
            for layer in self.body: y=layer(y)
            return torch.nn.functional.pixel_shuffle(y,4)+torch.nn.functional.interpolate(x,scale_factor=4,mode='nearest')
    torch.set_num_threads(4)
    model=Compact().eval()
    state=torch.load(weights,map_location='cpu',weights_only=True)
    model.load_state_dict(state.get('params_ema',state.get('params',state)),strict=True)
    arr=np.array(Image.open(source).convert('RGB')).copy()  # Pillow is already RGB
    tensor=torch.from_numpy(arr).permute(2,0,1).float().unsqueeze(0)/255
    _,_,h,w=tensor.shape
    result=torch.zeros((1,3,h*4,w*4))
    with torch.inference_mode():
        for y in range(0,h,128):
            for x in range(0,w,128):
                x0=max(0,x-20);y0=max(0,y-20);x1=min(w,x+128+20);y1=min(h,y+128+20)
                tile=model(tensor[:,:,y0:y1,x0:x1])
                th=min(128,h-y);tw=min(128,w-x)
                result[:,:,y*4:(y+th)*4,x*4:(x+tw)*4]=tile[:,:,(y-y0)*4:(y-y0+th)*4,(x-x0)*4:(x-x0+tw)*4]
    rgb=(result.squeeze().clamp(0,1).permute(1,2,0).numpy()*255).round().astype('uint8')
    Image.fromarray(rgb).save(dest)

def save_variant(im, relative, edge, quality):
    size=(max(1,round(im.width*edge/max(im.size))),max(1,round(im.height*edge/max(im.size))))
    result=im.resize(size,L)
    target=OUT/relative;target.parent.mkdir(parents=True,exist_ok=True)
    result.save(target,'WEBP',quality=quality,method=6,exact=True)
    return {'path':'/assets/enhanced/'+relative,'width':result.width,'height':result.height,'bytes':target.stat().st_size,'sha256':digest(target)}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--backend',choices=['vulkan','cpu'],default='vulkan')
    ap.add_argument('--limit',type=int);ap.add_argument('--publish',action='store_true');args=ap.parse_args()
    if args.publish:
        assert not args.limit,'Publish the complete collection only'
        records=json.loads((WORK/'manifest.json').read_text(encoding='utf-8'))
        index=json.loads((WORK/'index.json').read_text(encoding='utf-8'))
        reviews=json.loads((WORK/'review.json').read_text(encoding='utf-8'))
        assert len(records)==125 and len(index)==156
        for r in records:
            assert digest(ROOT/'source-assets'/r['source'])==r['source_sha256'],'Original changed since inference'
            for v in r['variants']:
                path=OUT/v['path'].removeprefix('/assets/enhanced/')
                actual=digest(path)
                assert v.get('sha256',actual)==actual,'Staged variant changed'
                v['sha256']=actual
                v['resize_after_ai']=round(v['width']/(r['native_size'][0]*r['ai_scale']),4)
            outputs_hash=hashlib.sha256(''.join(v['sha256'] for v in r['variants']).encode()).hexdigest()
            assert reviews.get(r['key'])=={'status':'accepted','inference_sha256':r['inference_sha256'],'outputs_sha256':outputs_hash},'Exact inference and rendered variants not reviewed'
            r['character_id']=int(r['key'].split('-')[1]) if r['kind']!='tree' else None
            r['room_number']=int(r['key'].split('-')[2]) if r['kind']=='room' else None
            if r['backend']=='vulkan':
                name=r['model']+(f'-x{r["ai_scale"]}' if r['model']=='realesr-animevideov3' else '')
                r['weights_sha256']=digest(TOOL/'models'/(name+'.bin'))
                r['architecture_sha256']=digest(TOOL/'models'/(name+'.param'))
                r['runtime_sha256']=digest(TOOL/'realesrgan-ncnn-vulkan.exe')
            r['review']='accepted-after-visual-comparison'
        shutil.copytree(OUT,ROOT/'public/assets/enhanced',dirs_exist_ok=True)
        (ROOT/'src/data/enhanced-assets.json').write_text(json.dumps(index,indent=2),encoding='utf-8')
        (ROOT/'docs/enhancement-manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
        status_path=ROOT/'src/data/asset-status.json'
        status=json.loads(status_path.read_text(encoding='utf-8'))
        status['enhancement']={'ready':True,'originals':125,'responsiveVariants':sum(len(r['variants']) for r in records),'manifest':'docs/enhancement-manifest.json','offlineOnly':True}
        status_path.write_text(json.dumps(status,indent=2),encoding='utf-8')
        print('Published 125 reviewed assets; original paths and files retained.')
        return
    crops=json.loads((ROOT/'scripts/asset-crops.json').read_text(encoding='utf-8'))
    catalog=json.loads((ROOT/'scripts/character-catalog.json').read_text(encoding='utf-8'))
    jobs=[('character',e,catalog[e['day']-1]['portrait']) for e in crops['characters']]
    jobs += [('room',e,e['output']) for e in crops['rooms']]
    jobs += [('tree',crops['tree'],'/assets/backgrounds/christmas-tree.webp')]
    if args.limit: jobs=jobs[:args.limit]
    records=[];index={}
    for n,(kind,e,canonical) in enumerate(jobs):
        start=time.time();key=f"{kind}-{e.get('day',0):02}-{e.get('number',0)}"
        native=Image.open(ROOT/'source-assets'/e['source']).convert('RGB')
        if 'box' in e:native=native.crop(e['box'])
        inputs=WORK/'inputs';inputs.mkdir(parents=True,exist_ok=True)
        source=inputs/(key+'.png');previous_input=digest(source) if source.exists() else None;native.save(source)
        ai=WORK/'inference'/args.backend/(key+'.png');ai.parent.mkdir(parents=True,exist_ok=True)
        if previous_input and previous_input!=digest(source) and ai.exists():ai.unlink()
        scale=4 if kind=='character' else 2
        model='realesrgan-x4plus-anime' if kind=='character' else 'realesr-animevideov3'
        if args.backend=='cpu':model='realesr-animevideov3';scale=4
        model_file=(TOOL/'models'/(model+(f'-x{scale}' if model=='realesr-animevideov3' else '')+'.bin')) if args.backend=='vulkan' else WORK/'tools/realesr-animevideov3.pth'
        signature={'input_sha256':digest(source),'model':model,'scale':scale,'weights_sha256':digest(model_file)}
        stamp=ai.with_suffix('.signature.json')
        if ai.exists() and (not stamp.exists() or json.loads(stamp.read_text())!=signature):ai.unlink()
        if not ai.exists():
            if args.backend=='cpu':cpu_inference(source,ai,WORK/'tools/realesr-animevideov3.pth')
            else:
                command=[str(TOOL/'realesrgan-ncnn-vulkan.exe'),'-i',str(source),'-o',str(ai),'-m',str(TOOL/'models'),'-n',model,'-s',str(scale),'-t','128','-j','1:1:1']
                proc=subprocess.run(command,capture_output=True,timeout=600)
                (ai.with_suffix('.log')).write_bytes(proc.stdout+proc.stderr)
                if proc.returncode:raise RuntimeError(f'Inference failed: {key}; see {ai.with_suffix(".log")}')
            stamp.write_text(json.dumps(signature),encoding='utf-8')
        enhanced=Image.open(ai).convert('RGB')
        assert enhanced.size==(native.width*scale,native.height*scale),(key,enhanced.size)
        # Conservative fidelity blend; no sharpening, face restoration or generative edits.
        strength=.55 if kind=='character' else .45
        enhanced=Image.blend(native.resize(enhanced.size,L),enhanced,strength)
        variants=[]
        if kind=='character':
            slug=catalog[e['day']-1]['slug'];prefix=f'characters/{e["day"]:02}-{slug}'
            for edge in [128,256,768]:variants.append(save_variant(enhanced,f'{prefix}-{edge}.webp',edge,92))
            index[canonical]={'src':variants[0]['path'],'srcSet':', '.join(f'{v["path"]} {v["width"]}w' for v in variants),'sizes':'80px'}
            # Carry reviewed, detail-preserving alpha. It is resampled, not AI invented.
            old=ROOT/f'public/assets/characters/transparent/{e["day"]:02}-{slug}.webp'
            mask=Image.open(old).getchannel('A').resize(enhanced.size,L)
            sprite=enhanced.convert('RGBA');sprite.putalpha(mask)
            sv=[save_variant(sprite,f'{prefix}-sprite-{edge}.webp',edge,94) for edge in [384,768,1024] if edge<=max(768,max(enhanced.size))]
            index[f'/assets/characters/transparent/{e["day"]:02}-{slug}.webp']={'src':sv[0]['path'],'srcSet':', '.join(f'{v["path"]} {v["width"]}w' for v in sv),'sizes':'(max-width: 600px) 45vw, 400px'}
            variants+=sv
        else:
            if kind=='room':
                alpha=Image.new('L',enhanced.size,0);ImageDraw.Draw(alpha).ellipse((0,0,enhanced.width-1,enhanced.height-1),fill=255)
                enhanced=enhanced.convert('RGBA');enhanced.putalpha(alpha)
                prefix=f'rooms/{e["day"]:02}/room-{e["number"]}';edges=[640,1024,min(2048,max(enhanced.size))]
            else:prefix='tree/christmas-tree';edges=[960,1600,2560]
            for edge in sorted(set(edges)):variants.append(save_variant(enhanced,f'{prefix}-{edge}.webp',edge,92))
            index[canonical]={'src':variants[0]['path'],'srcSet':', '.join(f'{v["path"]} {v["width"]}w' for v in variants),'sizes':'(max-width: 600px) 100vw, 900px'}
        record={'key':key,'kind':kind,'source':e['source'],'crop':e.get('box'),'source_sha256':digest(ROOT/'source-assets'/e['source']),'native_size':list(native.size),'model':model,'backend':args.backend,'ai_scale':scale,'ai_strength':strength,'inference_sha256':digest(ai),'variants':variants,'review':'pending'}
        records.append(record)
        # Identically sized comparison: ordinary interpolation is explicitly the baseline.
        before=native.resize((320,round(native.height*320/native.width)),L);after=enhanced.copy();after.thumbnail(before.size,L)
        panel=Image.new('RGB',(660,max(before.height,after.height)+30),'#193643');panel.paste(before,(0,30));panel.paste(after,(340,30),after if after.mode=='RGBA' else None)
        draw=ImageDraw.Draw(panel);draw.text((8,8),'SOURCE (Lanczos baseline)',fill='white');draw.text((348,8),'AI + conservative blend',fill='white')
        comparisons=WORK/'comparisons';comparisons.mkdir(exist_ok=True);panel.save(comparisons/(key+'.webp'),quality=92)
        print(f'{n+1}/{len(jobs)} {key} {time.time()-start:.1f}s',flush=True)
    (WORK/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf-8')
    (WORK/'index.json').write_text(json.dumps(index,indent=2),encoding='utf-8')

if __name__=='__main__':main()
