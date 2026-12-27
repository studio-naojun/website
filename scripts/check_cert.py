"""問題dataの機械検査。使い方: python scripts/check_cert.py [試験code ...]（省略時は全試験）

対象は claude-cert/data/<code>/ と cert/data/<code>/。meta.json の形に合わせて、件数・分野配分・
正解数・正解の位置と長さの偏り・重複・必須項目を調べる。1件でも違反があれば終了code 1。
内容の正しさは調べられない。docs/CERT-GUIDE.md の「解き直し」を必ず行うこと。
"""
import json
import re
import sys
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DIRS=[ROOT/'claude-cert'/'data',ROOT/'cert'/'data']
# 正解がいつも長い・短いと、内容を知らなくても解ける。単一選択でこの割合を超えたら不合格
MAX_LONGEST=0.40
# ルールを定める前に公開した試験。長さの偏りは警告に留める（直すときにこの一覧から外す）
LEGACY={'ccao-f','ccdv-f','ccdv-p','ccar-f','ccar-p'}
# ref（根拠の公式docs）を必須にする提供元と、認めるhost
REF_HOSTS={
 'microsoft':('https://learn.microsoft.com/',),
 'google':('https://docs.cloud.google.com/','https://cloud.google.com/','https://ai.google.dev/','https://support.google.com/',
           'https://workspace.google.com/','https://knowledge.workspace.google.com/','https://saif.google/','https://ai.google/',
           'https://developers.google.com/','https://deepmind.google/','https://blog.google/','https://gemini.google/'),
}
# 解説の長さの目安（字）。外れたら警告
LENGTHS={'why':(90,220),'notes':(40,110),'tip':(45,120)}
# 回をまたいで「問題文＋正解」がこれ以上似ていたら警告（同じ論点の繰り返し）
SIMILAR=0.6

def exams():
    return {p.name:p for d in DIRS if d.is_dir() for p in sorted(d.iterdir()) if (p/'meta.json').is_file()}

def check(code,path):
    errors=[];warns=[]
    meta=json.loads((path/'meta.json').read_text(encoding='utf-8'))
    domains={d['id']:d for d in meta['domains']}
    per_set=sum(d['count'] for d in meta['domains'])
    strict=code not in LEGACY
    seen_q={};points=[]
    if strict and meta['cases']*meta['perCase']!=per_set:
        errors.append(f'meta: cases×perCase={meta["cases"]*meta["perCase"]} と分野の合計 {per_set} が違う')
    for n in meta['sets']:
        f=path/f'set{n}.json';where=f'{code}/set{n}'
        if not f.is_file():
            errors.append(f'{where}: fileが無い');continue
        data=json.loads(f.read_text(encoding='utf-8'))
        cases=data['cases'];qs=data['questions']
        if data.get('set')!=n:errors.append(f'{where}: "set" が {n} でない')
        if [c['id'] for c in cases]!=list(range(1,meta['cases']+1)):errors.append(f'{where}: caseのidは1から{meta["cases"]}の連番')
        for c in cases:
            if not (c.get('title') and c.get('role') and c.get('context')):errors.append(f'{where} case{c.get("id")}: title/role/context が必要')
        if len(qs)!=per_set:errors.append(f'{where}: {len(qs)}問（{per_set}問のはず）')
        if [q['id'] for q in qs]!=list(range(1,len(qs)+1)):errors.append(f'{where}: 問のidは1からの連番')
        got=Counter(q['domain'] for q in qs)
        for d,info in domains.items():
            if got[d]!=info['count']:(errors if strict else warns).append(f'{where}: {d} が{got[d]}問（{info["count"]}問のはず）')
        per_case=Counter(q['case'] for q in qs)
        if meta.get('perCase') and any(per_case[c['id']]!=meta['perCase'] for c in cases):
            errors.append(f'{where}: caseごとの問数が{meta["perCase"]}でない {dict(per_case)}')
        multi=0;pos=Counter();longest=shortest=single=0
        for q in qs:
            at=f'{where} 問{q["id"]}'
            missing=[k for k in ['q','options','answer','why','notes','tip','domain','skill','case'] if not q.get(k) and q.get(k)!=0]
            if missing:errors.append(f'{at}: 項目が無い {missing}');continue
            if strict and q['domain'] in domains and q['skill'] not in domains[q['domain']]['skills']:errors.append(f'{at}: skill "{q["skill"]}" が {q["domain"]} に無い')
            a=q['answer'];o=q['options']
            if a!=sorted(set(a)) or not all(0<=i<len(o) for i in a):errors.append(f'{at}: answer が不正 {a}')
            if len(q['notes'])!=len(o):errors.append(f'{at}: notes の数が options と違う')
            if len(set(o))!=len(o):errors.append(f'{at}: 同じ選択肢がある')
            if len(a)==1:
                single+=1;pos[a[0]]+=1
                if len(o)!=4:errors.append(f'{at}: 単一選択は4択')
                lens=[len(x) for x in o]
                longest+=lens[a[0]]==max(lens) and lens.count(max(lens))==1
                shortest+=lens[a[0]]==min(lens) and lens.count(min(lens))==1
            else:
                multi+=1
                if len(a)!=2 or len(o)!=5:errors.append(f'{at}: 複数選択は5択で正解2つ')
                if '2つ' not in q['q']:errors.append(f'{at}: 問題文に「2つ選択」が無い')
            hosts=REF_HOSTS.get(meta.get('vendor'))
            if strict and hosts and not str(q.get('ref','')).startswith(hosts):
                errors.append(f'{at}: ref（公式docsのURL）が必要')
            if strict:
                for k,(low,high) in LENGTHS.items():
                    for text in (q[k] if isinstance(q[k],list) else [q[k]]):
                        if not low<=len(text)<=high:warns.append(f'{at}: {k} が{len(text)}字（目安 {low}〜{high}字）')
                point=q['q']+''.join(o[i] for i in a if i<len(o))
                for other,where_ in points:
                    m=SequenceMatcher(None,point,other,autojunk=False)
                    if m.quick_ratio()>SIMILAR and m.ratio()>SIMILAR:warns.append(f'{at}: {where_} と論点が似ている')
                points.append((point,at))
            key=re.sub(r'\s+','',q['q'])
            if key in seen_q:errors.append(f'{at}: 問題文が {seen_q[key]} と同じ')
            seen_q[key]=at
        if multi!=meta['multi']:errors.append(f'{where}: 複数選択が{multi}問（{meta["multi"]}問のはず）')
        if single:
            out=errors if strict else warns
            for i in range(4):
                if not single*0.15<=pos[i]<=single*0.35:out.append(f'{where}: 正解の位置 {"ABCD"[i]} が{pos[i]}/{single}で偏っている')
            if longest/single>MAX_LONGEST:out.append(f'{where}: 正解が最も長い問が{longest}/{single}')
            if shortest/single>MAX_LONGEST:out.append(f'{where}: 正解が最も短い問が{shortest}/{single}')
    return errors,warns

def main():
    found=exams();codes=sys.argv[1:] or list(found)
    bad=0
    for code in codes:
        if code not in found:
            print(f'{code}: dataが無い');bad+=1;continue
        errors,warns=check(code,found[code])
        for w in warns:print('warn ',w)
        for e in errors:print('ERROR',e)
        print(f'{code}: error {len(errors)} / warn {len(warns)}')
        bad+=len(errors)
    sys.exit(1 if bad else 0)

if __name__=='__main__':main()
