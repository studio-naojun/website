"""Convert individually reviewed 2027 official public/national facts to planner records.

The source input is an explicitly reviewed school-by-school ledger, not an OCR
or third-party dataset. No prior-year projections or copied source documents.
The previously published private catalog is an immutable prefix.
"""
import argparse,json,pathlib,copy,urllib.parse
def convert(base,ledger):
    assert ledger['year']==2027
    out=copy.deepcopy(base)
    assert len(ledger['schools'])==35
    seen={s['id'] for s in base['schools']};rounds={r['id'] for r in base['rounds']};sources=ledger['sources']
    seen_names={(s['area'],s['name']) for s in base['schools']}
    def evidence(sid):
        src=sources[sid];u=urllib.parse.urlsplit(src['url']);assert u.scheme=='https' and u.hostname and not u.username and not u.password
        assert src['sha256'] and src['ok']
        return {'url':src['url'],'title':'2027年度学校・自治体の公式募集／実施要項','section':'対象校の応募資格・選抜日程・手続・別枠条件','checked':ledger['checked'],'level':'school'}
    def ev(k,l,a=None,b=None,amt=None,note=None,**x):
        return {'kind':k,'label':l,'start':a,'end':b,'amount':amt,'note':note,**x}
    for s in ledger['schools']:
        s=copy.deepcopy(s)
        if s['id']=='musashi' and s['type']=='public':
            s['id']='metro-musashi'
            for r in s['rounds']:r['id']='metro-'+r['id']
        assert s['id'] not in seen and (s['area'],s['name']) not in seen_names and s['type'] in ('public','national')
        seen.add(s['id']);seen_names.add((s['area'],s['name']))
        source=evidence(s['source']['id'])
        sc={'id':s['id'],'name':s['name'],'area':s['area'],'gender':s['gender'],'institution':s['type'],'source':source}
        if s['id'] in ('ynu-yokohama','ynu-kamakura'):
            sc['aliases']=[s['name'].replace('大学附属','大学教育学部附属')]
        out['schools'].append(sc)
        rule=s.get('coapplication_rule') or {}
        for r in s['rounds']:
            assert r['id'] not in rounds;rounds.add(r['id'])
            assert r['examDate'].startswith(('2027-01-','2027-02-0')) and r['slot'] in ('AM','PM','unknown')
            src=evidence(r.get('source_id') or s['source']['id'])
            label='入学検査料／出願登録' if s['type']=='public' else '検定料／出願登録'
            if r['id'] in ('hakuo-return','tachikawa-return'):
                apps=[ev('application','帰国枠出願窓口 第1日','2027-01-08T09:00','2027-01-08T15:00',r['examFee'],note='窓口持参。一般枠等併願は指定Web入力・書類一括持参。'),
                      ev('application','帰国枠出願窓口 最終日','2027-01-12T09:00','2027-01-12T12:00',r['examFee'],note='同じ選抜の選択可能な別受付日。二重納付ではない。')]
            else:
                apps=[ev('application',label,*r['application'],r['examFee'],note='出願料だけで完了とは限らない。別の必須提出書類・資格確認を参照。')]
            pay=r['admissionDeadline'];amt=r['admissionAmount'];x=[]
            if r['id'] in ('kudan-a','kudan-b'):x.append(ev('payment','入学金納付',None,pay,amt))
            elif amt==0:
                x.append(ev('payment','中学入学金不要',None,None,0,note='別の入学書類・来校期限あり。',optional=True))
            else:
                x.append(ev('payment','入学料・入学時納入額／納付期限',None,None,amt,note='学校が示した費用・専用納付期限を個別確認。書類の期限は別項目。'))
            extra=[]
            for e in copy.deepcopy(r['extra']):
                # Official lunch closures are two distinct reception intervals;
                # earlier window is an option, not an additional submission.
                if e['kind']=='document' and '12–13時' in (e.get('note') or '') and e.get('start') and e.get('end') and e['start'][:10]==e['end'][:10] and e['start'][-5:]<'12:00' and e['end'][-5:]>'13:00':
                    day=e['start'][:10];label=e['label'];morning=copy.deepcopy(e)
                    morning.update(label=label+'（午前受付候補）',end=day+'T12:00',optional=True,note='午前・午後の受付のいずれかで提出。12–13時は閉鎖。')
                    e.update(label=label+'（午後受付・未済の場合）',start=day+'T13:00',note=(e.get('note') or '')+' 午前に提出済みなら再提出不要。')
                    extra.extend([morning,e])
                else:extra.append(e)
            for e in extra:
                if e['kind']=='document':
                    if '一次結果' in e['label'] or '第1次結果' in e['label'] or '抽選有無' in e['label']:
                        e['optional']=True;e['note']=(e.get('note') or '')+' 中間結果の情報。'
                    if e['start'] and not e['end'] and ('説明会' in e['label'] or '保護者会' in e['label'] or '入学手続' in e['label']):
                        e['appointment']=True
            if pay and r['id'] not in ('kudan-a','kudan-b') and not any(e['kind']=='document' and e['end']==pay for e in extra):
                x.append(ev('document','入学手続・書類提出の最終期限',None,pay,note='具体の手続窓口・条件は別項目と原典を確認。'))
            rr={'id':r['id'],'schoolId':s['id'],'year':2027,'name':r['name'],'examDate':r['examDate'],'slot':r['slot'],'arrival':r['arrival'],'finish':r['finish'],'venue':None,'source':src,'status':'official','institution':s['type'],
                'notes':r['notes'] or '学校・自治体の最新募集要項と各指定時刻を確認。','requirements':' '.join(x for x in (s['eligibility'],r.get('requirements')) if x),'events':apps+[ev('result','最終合格発表',r['result'],r.get('resultEnd'),approximate=r['approximate'])]+x+extra}
            if r.get('dayBlock'):rr['dayBlock']=True
            if rule.get('kind')=='prohibits_other_public':rr['publicRestriction']='all-public'
            if rule.get('kind')=='one_of_group':rr['publicRestriction']='metro-group'
            if rule.get('kind')=='conditional_second_stage':rr['secondStageGroup']=rule['group']
            if rule.get('kind')=='same_school_mode_exclusive' or s['id']=='kudan':rr['exclusive']=s['id']+'-mode'
            if r['id'].endswith(('-special','-return')) and s['type']=='public':
                rr['noLaterAfterPass']=True
            if r.get('requirements') and '一次' in r['requirements'] and ('通過者のみ' in r['requirements'] or '候補に決定済' in r['requirements'] or '一次合格者のみ' in r['requirements']):
                rr['prerequisite']='2026年12月の一次選考を通過し、2027年1月の二次検査を受検できることを本人が確認済み。'
            out['rounds'].append(rr)
    assert len([s for s in out['schools'] if s.get('institution')=='public'])==23 and len([s for s in out['schools'] if s.get('institution')=='national'])==12
    assert out['schools'][:len(base['schools'])]==base['schools'] and out['rounds'][:len(base['rounds'])]==base['rounds']
    out['coverage']['publicNational']={'year':2027,'basis':'2027年度 首都圏4都県の公立中高一貫23校・国立附属等12校（外部募集確認）。私立分母とは別。','public':23,'national':12,'conditionalOnly':4}
    return out
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('base',type=pathlib.Path);p.add_argument('ledger',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);a=p.parse_args();out=convert(json.loads(a.base.read_text()),json.loads(a.ledger.read_text()));a.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(len(out['schools']),len(out['rounds']))
