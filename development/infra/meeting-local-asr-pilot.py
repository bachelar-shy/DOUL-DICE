#!/usr/bin/env python3
"""Local MLX ASR adapter for the isolated synthetic meeting pilot.
No production audio collection or live service. The input and output paths must
be explicitly supplied and contained in the same private fixture root.
"""
import argparse, hashlib, json, os, pathlib, subprocess, time
os.environ['HF_HUB_OFFLINE']='1'
os.environ['TRANSFORMERS_OFFLINE']='1'
os.environ['HF_HUB_DISABLE_TELEMETRY']='1'
import mlx_whisper

def sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''): h.update(block)
    return h.hexdigest()

def inside(p,root):
    p=p.resolve(strict=True)
    if not p.is_relative_to(root): raise ValueError('Fixture path outside isolated root')
    return p

def stamp(v):
    ms=max(0,round(v*1000));s,ms=divmod(ms,1000);m,s=divmod(s,60);h,m=divmod(m,60)
    return f'{h:02d}:{m:02d}:{s:02d}.{ms:03d}'

def write_new(p,data):
    fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as f: f.write(data);f.flush();os.fsync(f.fileno())

def transcribe_fixture(root,model,manifest):
    if root.stat().st_mode & 0o077: raise ValueError('Private root required')
    spec=json.loads(inside(manifest,root).read_text())
    if spec.get('synthetic_only') is not True: raise ValueError('Synthetic fixtures only')
    if not model.is_dir() or not (model/'config.json').is_file() or not any((model/name).is_file() for name in ['weights.safetensors','weights.npz']): raise ValueError('Offline model missing')
    results=[]
    for item in spec['files']:
        src=inside(root/item['file'],root);digest=sha(src)
        if digest!=item['sha256']: raise ValueError('Fixture digest mismatch')
        lang=item['language']
        if lang not in ['en','ko','vi']: raise ValueError('Unsupported fixture language')
        duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(src)],text=True,timeout=15).strip())
        if not 0.3<=duration<=120: raise ValueError('Bounded synthetic fixture duration required')
        start=time.monotonic()
        result=mlx_whisper.transcribe(str(src),path_or_hf_repo=str(model),language=lang,task='transcribe',temperature=0.0,verbose=False,condition_on_previous_text=False)
        elapsed=time.monotonic()-start
        segments=[]
        for r in result['segments']:
            start_s=max(0,float(r['start']));end_s=min(duration,float(r['end']))
            text=str(r['text']).strip()
            if text and end_s>start_s:
                if segments and start_s<segments[-1]['end']: start_s=segments[-1]['end']
                if end_s>start_s:segments.append({'id':len(segments)+1,'start':round(start_s,3),'end':round(end_s,3),'text':text})
        if not segments:raise ValueError('No speech recognized')
        transcript={'synthetic_only':True,'model':'whisper-large-v3-turbo-mlx','source_sha256':digest,'language':lang,'duration_seconds':duration,'processing_seconds':round(elapsed,3),'segments':segments,'text':' '.join(x['text'] for x in segments)}
        write_new(root/(lang+'-transcript.json'),json.dumps(transcript,ensure_ascii=False,indent=2)+'\n')
        vtt='WEBVTT\n\n'+'\n\n'.join(f"{x['id']}\n{stamp(x['start'])} --> {stamp(x['end'])}\n{x['text'].replace('-->','→')}" for x in segments)+'\n'
        write_new(root/(lang+'-captions.vtt'),vtt)
        results.append({'language':lang,'duration_seconds':duration,'processing_seconds':round(elapsed,3),'segments':len(segments),'text':transcript['text']})
    write_new(root/'asr-report.json',json.dumps({'status':'pass','offline_model':True,'real_microphone':False,'results':results},ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--fixture-root',required=True,type=pathlib.Path);a.add_argument('--local-model',required=True,type=pathlib.Path);a.add_argument('--manifest',required=True,type=pathlib.Path);args=a.parse_args()
    transcribe_fixture(args.fixture_root.resolve(strict=True),args.local_model.resolve(strict=True),args.manifest)
