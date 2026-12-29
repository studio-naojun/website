"""Append reviewed facts; never import OCR/third-party tables automatically.
Usage: python scripts/admission_catalog/extend_catalog.py BASE REVIEWED OUT
The reviewed JSON is a list of individual school additions with explicit source per
round. Existing IDs/records remain immutable. Verify a school-specific latest
notice before promoting a municipal lead to school-level evidence.
"""
import argparse,json,pathlib,datetime,urllib.parse
AREAS={'東京':180,'神奈川':56,'埼玉':32,'千葉':26}
GOV={'東京':'https://www.metro.tokyo.lg.jp/ja/information/press/2026/10/2026100712','神奈川':'https://www.pref.kanagawa.jp/docs/v3e/prs/r3416067.html','埼玉':'https://www.pref.saitama.lg.jp/a0204/nyuusiyoukou.html','千葉':'https://www.pref.chiba.lg.jp/gakuji/press/2026/r9boshuuyoukou.html'}
def exact_date(v):
 try: return datetime.date.fromisoformat(v)
 except (ValueError,TypeError): raise ValueError(f'invalid date {v!r}')
def require(p,msg):
 if not p: raise ValueError(msg)
def check_source(s):
 u=urllib.parse.urlsplit(s['url']);require(u.scheme=='https' and u.hostname and not u.username and not u.password,'HTTPS evidence required');require(s.get('level') in ('school','prefecture') and s.get('section') and exact_date(s['checked']),'explicit evidence scope required')
def extend(base, reviewed, outside_window=None):
 out=json.loads(json.dumps(base));schools={s['id'] for s in out['schools']};rounds={r['id'] for r in out['rounds']};names={(s['area'],s['name']) for s in out['schools']}
 for entry in reviewed:
  s=entry['school'];check_source(s['source']);require(s['area'] in AREAS and s['gender'] in ('girls','boys','coed'),'invalid school');require(s['id'] not in schools and (s['area'],s['name']) not in names,'duplicate school '+s['id']);schools.add(s['id']);names.add((s['area'],s['name']));out['schools'].append(s)
  require(entry['rounds'],'school without a reviewed round')
  for r in entry['rounds']:
   check_source(r['source']);d=exact_date(r['examDate']);require(d.year==2027 and (d.month==1 or d.month==2 and d.day<=5) and r['year']==2027,'unverified year/date');require(r['schoolId']==s['id'] and r['id'] not in rounds and r['slot'] in ('AM','PM','unknown') and r['status']=='official','invalid or duplicate round '+r['id']);rounds.add(r['id'])
   require(r['source']['level']==s['source']['level'],'evidence scope mismatch');require({e['kind'] for e in r['events']} >= {'application','result','payment'},'unknowns must be explicit')
   if r['source']['level']=='prefecture':require(not r.get('arrival') and not r.get('finish') and not r.get('venue') and all(e.get('amount') is None for e in r['events']),'municipal partial records must not infer time, venue or fees')
   for e in r['events']:
    for k in ('start','end'):
     if e[k]:exact_date(e[k][:10]);require(r['source']['level']!='prefecture' or len(e[k])==10,'municipal records require date precision')
    if e['start'] and e['end']:require(e['start'][:10]<=e['end'][:10],'reversed event '+r['id'])
   out['rounds'].append(r)
 outside=base.get('coverage',{}).get('outsideWindow',[]) if outside_window is None else outside_window
 seen=set()
 for s in outside:
  check_source(s['source']);d=exact_date(s['examDate']);require(s['area'] in AREAS and s['year']==2027 and d>=datetime.date(2026,9,1) and d<=datetime.date(2027,4,30) and not (d.year==2027 and (d.month==1 or d.month==2 and d.day<=5)),'invalid outside-window evidence')
  require(s['source']['level']=='school' and s['id'] not in schools and (s['area'],s['name']) not in names and s['id'] not in seen and bool(s['reason']),'outside-window record must be distinctly source-confirmed');seen.add(s['id'])
 out['checked']=max(s['source']['checked'] for s in out['schools']);out['coverage']={'year':2027,'basis':'2027年度私立外部募集校（自治体公表時点。国公立・募集停止・内部のみ等は別）','regions':[{'area':a,'schools':sum(s['area']==a and s.get('institution') not in ('public','national') for s in out['schools']),'schoolSource':sum(s['area']==a and s.get('institution') not in ('public','national') and s['source'].get('level','school')=='school' for s in out['schools']),'denominator':n,'url':GOV[a]} for a,n in AREAS.items()]}
 out['coverage']['outsideWindow']=outside
 if 'publicNational' in base.get('coverage',{}):out['coverage']['publicNational']=base['coverage']['publicNational']
 return out
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('base',type=pathlib.Path);p.add_argument('reviewed',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);p.add_argument('--outside-window',type=pathlib.Path);a=p.parse_args();base=json.loads(a.base.read_text());r=json.loads(a.reviewed.read_text());out=extend(base,r,json.loads(a.outside_window.read_text()) if a.outside_window else None);a.out.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(f'{len(out["schools"])} schools, {len(out["rounds"])} options')
