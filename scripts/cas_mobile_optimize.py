"""CAS mobile asset optimization. Pinned release inputs are never modified.
Only core glTF byte views are repacked; numerical geometry/rig/morph data
remain identical. Texture resolution changes are restricted to opaque color
maps and must pass a decoded-pixel comparison. Keep original otherwise.
"""
import io, json, math, struct
from functools import lru_cache
from PIL import Image, ImageChops, ImageStat, PngImagePlugin

def png_bytes(image,original,raw):
    info=PngImagePlugin.PngInfo()
    pos=8
    while raw[:8]==b'\x89PNG\r\n\x1a\n' and pos+12<=len(raw):
        size,kind=struct.unpack_from('>I4s',raw,pos)
        if kind in (b'gAMA',b'cHRM',b'sRGB',b'sBIT',b'pHYs'):
            info.add(kind,raw[pos+8:pos+8+size])
        pos+=size+12
    options={'format':'PNG','optimize':True,'pnginfo':info}
    if original.info.get('icc_profile'):options['icc_profile']=original.info['icc_profile']
    if image.mode==original.mode and 'transparency' in original.info:
        options['transparency']=original.info['transparency']
    dest=io.BytesIO();image.save(dest,**options);return dest.getvalue()

def decode(raw):
    with Image.open(io.BytesIO(raw)) as im:
        im.load();return im.copy()

def quality(original,candidate):
    a=original.convert('RGB');b=candidate.convert('RGB').resize(a.size,Image.Resampling.LANCZOS)
    diff=ImageChops.difference(a,b)
    rms=math.sqrt(sum(v*v for v in ImageStat.Stat(diff).rms)/3)
    hist=diff.histogram();n=a.width*a.height*3;cum=0;p99=255
    for v in range(256):
        cum+=sum(hist[k*256+v] for k in range(3))
        if cum>=n*.99:p99=v;break
    return (99. if rms==0 else 20*math.log10(255/rms),p99)

@lru_cache(maxsize=24)
def optimize_image(raw,mime,opaque_color):
    original=decode(raw);pixels=original.width*original.height
    best=raw;report={'width':original.width,'height':original.height,'pixelsBefore':pixels,'pixelsAfter':pixels,'before':len(raw),'after':len(raw),'method':'original'}
    if mime=='image/png':
        candidate=png_bytes(original,original,raw)
        # Compare actual decoded RGBA, including every alpha pixel.
        if len(candidate)<len(best) and decode(candidate).convert('RGBA').tobytes()==original.convert('RGBA').tobytes():
            best=candidate;report.update(method='lossless-png',after=len(best))
    # Do not downsample normal/data maps, transparent hair or cutouts.
    # Preserve the full opaque alpha channel and do not touch EXIF-oriented files.
    if not opaque_color or original.mode not in ('RGB','RGBA') or original.convert('RGBA').getchannel('A').getextrema()!=(255,255) or original.info.get('exif') or max(original.size)<=1024:return best,report
    for cap in (1024,2048):
        if max(original.size)<=cap:continue
        scale=cap/max(original.size);dims=tuple(max(1,round(v*scale)) for v in original.size)
        resized=original.resize(dims,Image.Resampling.LANCZOS)
        if mime=='image/png':candidate=png_bytes(resized,original,raw)
        elif mime=='image/jpeg':
            dest=io.BytesIO();opts={'format':'JPEG','quality':94,'subsampling':0,'optimize':True}
            if original.info.get('icc_profile'):opts['icc_profile']=original.info['icc_profile']
            resized.convert('RGB').save(dest,**opts);candidate=dest.getvalue()
        else:continue
        if len(candidate)>=len(best)*.95:continue
        actual=decode(candidate);psnr,p99=quality(original,actual)
        if psnr>=38 and p99<=24 and actual.convert('RGBA').getchannel('A').getextrema()==(255,255):
            best=candidate;report.update(method='opaque-color-resize',after=len(best),pixelsAfter=actual.width*actual.height,newWidth=actual.width,newHeight=actual.height,psnr=round(psnr,3),p99=p99)
            break
    return best,report

def parse(raw):
    if len(raw)<28 or raw[:4]!=b'glTF':raise ValueError('invalid GLB')
    _,version,length=struct.unpack_from('<III',raw)
    jlen,jtype=struct.unpack_from('<II',raw,12);pos=20+jlen
    blen,btype=struct.unpack_from('<II',raw,pos)
    if version!=2 or length!=len(raw) or jtype!=0x4e4f534a or btype!=0x004e4942 or pos+8+blen!=len(raw):raise ValueError('unsupported GLB chunks')
    return json.loads(raw[20:pos]),raw[pos+8:]

def serialize(j,binary):
    j['buffers'][0]['byteLength']=len(binary)
    js=json.dumps(j,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*((-len(js))%4)
    binary=bytes(binary)+b'\0'*((-len(binary))%4)
    return struct.pack('<III',0x46546c67,2,12+8+len(js)+8+len(binary))+struct.pack('<II',len(js),0x4e4f534a)+js+struct.pack('<II',len(binary),0x004e4942)+binary

def optimize_glb(raw):
    j,binary=parse(raw);views=j.get('bufferViews',[])
    report={'before':len(raw),'after':len(raw),'duplicateViewBytes':0,'geometryViewsChecked':0,'textures':[]}
    if len(j.get('buffers',[]))!=1 or j['buffers'][0].get('uri') or any(not x.startswith(('KHR_materials_','KHR_texture_transform','KHR_mesh_quantization')) for x in j.get('extensionsUsed',[])) or any(v.get('extensions') for v in views):
        report['skip']='unsupported extensions or buffers';return raw,report
    def view_bytes(v):
        start=v.get('byteOffset',0);end=start+v['byteLength']
        if v['buffer']!=0 or start<0 or end>len(binary):raise ValueError('invalid bufferView')
        return binary[start:end]
    # Protect every accessor, including sparse morph indices and values.
    protected=set()
    for a in j.get('accessors',[]):
        if 'bufferView' in a:protected.add(a['bufferView'])
        if 'sparse' in a:protected.update((a['sparse']['indices']['bufferView'],a['sparse']['values']['bufferView']))
    uses={}
    def scan(value,opaque):
        if isinstance(value,dict):
            for k,v in value.items():
                if k.endswith('Texture') and isinstance(v,dict) and isinstance(v.get('index'),int):
                    uses.setdefault(v['index'],[]).append(k=='baseColorTexture' and opaque)
                else:scan(v,opaque)
        elif isinstance(value,list):
            for v in value:scan(v,opaque)
    for m in j.get('materials',[]):scan(m,m.get('alphaMode','OPAQUE')=='OPAQUE')
    image_uses={}
    for i,t in enumerate(j.get('textures',[])):
        if 'source' in t:image_uses.setdefault(t['source'],[]).extend(uses.get(i,[False]))
    image_views={}
    for i,img in enumerate(j.get('images',[])):
        if 'bufferView' in img:image_views.setdefault(img['bufferView'],[]).append(i)
    optimized={}
    for index,ids in image_views.items():
        if index in protected or len(ids)!=1:continue
        i=ids[0];img=j['images'][i];mime=img.get('mimeType')
        if mime not in ('image/png','image/jpeg'):continue
        data=view_bytes(views[index]);color=bool(image_uses.get(i)) and all(image_uses[i])
        candidate,receipt=optimize_image(data,mime,color)
        report['textures'].append({'image':i,'name':img.get('name',''),'opaqueColor':color,**receipt})
        if candidate!=data:optimized[index]=candidate
    out=bytearray();offsets={};checks=[]
    for i,v in enumerate(views):
        data=view_bytes(v);payload=optimized.get(i,data)
        # Exact byte reuse, not geometry simplification. Keep view/attribute
        # indices, byteStride, component types and all node transforms.
        key=payload
        if key in offsets:
            offset=offsets[key];report['duplicateViewBytes']+=len(payload)
        else:
            out.extend(b'\0'*((-len(out))%4));offset=len(out);out.extend(payload);offsets[key]=offset
        v['byteOffset']=offset;v['byteLength']=len(payload)
        if i not in optimized:checks.append((offset,data))
    for offset,data in checks:
        if out[offset:offset+len(data)]!=data:raise ValueError('retained view changed')
    report['geometryViewsChecked']=len(protected)
    candidate=serialize(j,out)
    if len(candidate)>=len(raw):return raw,{**report,'after':len(raw),'discarded':True}
    report['after']=len(candidate);return candidate,report

def self_test():
    im=Image.new('RGBA',(2048,2048),(125,60,30,255));f=io.BytesIO();im.save(f,format='PNG');raw=f.getvalue()
    color,r=optimize_image(raw,'image/png',True);assert r['pixelsAfter']<r['pixelsBefore'] and r['psnr']>=38
    im.putpixel((0,0),(0,0,0,0));f=io.BytesIO();im.save(f,format='PNG');alpha=f.getvalue();a,r=optimize_image(alpha,'image/png',True)
    assert r['pixelsAfter']==r['pixelsBefore'] and decode(a).tobytes()==decode(alpha).tobytes()
    data=bytes(range(256))*8;buf=data+data
    j={'asset':{'version':'2.0'},'buffers':[{'byteLength':len(buf)}],'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':len(data)},{'buffer':0,'byteOffset':len(data),'byteLength':len(data)}],'accessors':[{'bufferView':0,'componentType':5121,'count':len(data),'type':'SCALAR'},{'bufferView':1,'componentType':5121,'count':len(data),'type':'SCALAR'}]}
    before=serialize(j,buf);after,receipt=optimize_glb(before);q,b=parse(after)
    assert receipt['duplicateViewBytes']==len(data) and len(after)<len(before)
    assert all(b[v['byteOffset']:v['byteOffset']+v['byteLength']]==data for v in q['bufferViews'])
    print('CAS_MOBILE_OPTIMIZER_SELF_TEST PASS',flush=True)
