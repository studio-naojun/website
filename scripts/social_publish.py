"""Owned Bluesky broadcasts: persistent identity, bounded delivery, hourly recovery.

No replies, mentions, follows, likes, paid APIs, or third-party credentials.
The PDS record is the durable publication receipt; a lost response never
causes an unkeyed second post. Human traffic is not inferred from post counts.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from release_gate import Gate, GitRepo, PendingLive, SITE_ONLY, valid_url, page_path, page_fingerprint

ROOT = Path(__file__).resolve().parents[1]
PDS = 'https://bsky.social'
OWNER_DID = 'did:plc:i7bmtrkfyadjjakfdsqdjwqv'
COLLECTION = 'app.bsky.feed.post'
JST = timezone(timedelta(hours=9))
MAX_DAILY = 3
MIN_GAP_HOURS = 4


class RecordMissing(Exception):
    pass


class PublicationUncertain(Exception):
    pass


def dt(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=JST)


def canonical(url: str) -> str:
    parts = urllib.parse.urlsplit(url.rstrip('.,);'))
    path=parts.path or '/'
    scheme=parts.scheme.lower()
    if scheme in ('http','https') and parts.netloc.lower()=='naojun.jp':
        scheme='https'
        if path.endswith('/index.html'):path=path.removesuffix('index.html')
        elif '.' not in path.split('/')[-1] and not path.endswith('/'):path+='/'
    return urllib.parse.urlunsplit((scheme, parts.netloc.lower(), path, '', ''))


def anchor_hint(item):
    date_hint=item.get('not_before') or item.get('published_at')
    if not date_hint:
        match=re.search(r'(20\d{2})-?(\d{2})-?(\d{2})',str(item['id']))
        date_hint='-'.join(match.groups()) if match else '2026-10-30'
    return str(date_hint)


def record_key(item: dict, *, anchor=None) -> str:
    # Preserve legacy TIDs: exact canonical+ID, and the original introduction
    # anchor from Git history. Changing a reservation time changes eligibility
    # only, not deterministic record identity.
    identity = str(item['id']) + '\n' + canonical(item['url'])
    seed = int.from_bytes(hashlib.sha256(identity.encode('utf-8')).digest()[:8], 'big')
    date_hint=anchor if anchor is not None else (item.get('_record_anchor') or anchor_hint(item))
    anchor_dt=dt(str(date_hint))
    micros = int(anchor_dt.timestamp() * 1_000_000) + ((seed >> 10) % 1_000_000)
    value = (micros << 10) | (seed & 1023)
    alphabet = '234567abcdefghijklmnopqrstuvwxyz'
    return ''.join(alphabet[(value >> shift) & 31] for shift in range(60, -1, -5))


def valid_item(item: dict) -> bool:
    try:
        url = urllib.parse.urlsplit(item['url'])
        text = str(item['text']).strip()
        return bool(isinstance(item['id'],str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,120}',item['id']) and isinstance(item.get('title'),str) and item['title'].strip() and isinstance(item['text'],str) and text and
                    url.scheme == 'https' and url.netloc == 'naojun.jp' and
                    not url.username and item['url']==canonical(item['url']) and valid_url(canonical(item['url'])) and canonical(item['url']) not in SITE_ONLY and
                    not excluded_issue(item) and item.get('kind') not in ('minor','technical') and
                    not re.search(r'@[\w.-]+', text) and
                    '\ufffd' not in text and '????' not in text and
                    len(str(item['id'])) <= 120)
    except (KeyError, TypeError, ValueError):
        return False


def history_values(records: list[dict]) -> list[dict]:
    return [r.get('value', r) for r in records]


def publication_slot(history: list[dict], now: datetime, maximum=MAX_DAILY, gap=MIN_GAP_HOURS) -> bool:
    times = []
    for value in history_values(history):
        try:
            times.append(dt(value['createdAt']))
        except (KeyError, TypeError, ValueError) as exc:
            raise PublicationUncertain('history receipt timestamp invalid; do not blindly post') from exc
    today = now.astimezone(JST).date()
    daily = sum(t.astimezone(JST).date() == today for t in times)
    return daily < maximum and (not times or now - max(times) >= timedelta(hours=gap))


def select_pending(items: list[dict], records: list[dict], now: datetime) -> list[dict]:
    seen_urls, seen_keys = set(), set()
    for row in records:
        seen_keys.add(str(row.get('uri', '')).rsplit('/', 1)[-1])
        value = row.get('value', row)
        urls = re.findall(r'https?://[^\s<>]+', str(value.get('text', '')))
        external = value.get('embed', {}).get('external', {})
        if external.get('uri'):
            urls.append(external['uri'])
        for facet in value.get('facets', []):
            urls.extend(f.get('uri', '') for f in facet.get('features', []) if f.get('uri'))
        seen_urls.update(canonical(url) for url in urls)
    pending, ids = [], set()
    for item in items:
        if not valid_item(item) or item['id'] in ids:
            continue
        try:
            if item.get('published_at') and dt(item['published_at']) > now:
                continue
            if item.get('not_before') and dt(item['not_before']) > now:
                continue
            if item.get('expires_at') and dt(item['expires_at']) <= now:
                continue
        except ValueError:
            continue
        if record_key(item) in seen_keys or any(record_key(item,anchor=a) in seen_keys for a in item.get('_legacy_anchors',[])) or canonical(item['url']) in seen_urls:
            continue
        ids.add(item['id'])
        pending.append(item)
    ordered=sorted(pending, key=lambda x: (int(x.get('priority', 50)), x.get('published_at', '')), reverse=True)
    distinct=[];targets=set()
    for item in ordered:
        target=canonical(item['url'])
        if target not in targets:distinct.append(item);targets.add(target)
    return distinct


def make_record(item: dict, now: datetime) -> dict:
    if not valid_item(item):
        raise ValueError('invalid owned publication item')
    parts = urllib.parse.urlsplit(canonical(item['url']))
    query = urllib.parse.urlencode({'utm_source': 'bluesky', 'utm_medium': 'organic_social', 'utm_campaign': item['id']})
    url = urllib.parse.urlunsplit(parts._replace(query=query))
    room = 300 - len(url) - 2
    if room < 30:
        raise ValueError('campaign URL leaves insufficient room')
    copy = str(item['text']).strip()
    if len(copy) > room:
        copy = copy[:room - 1].rstrip() + '\u2026'
    text = copy + '\n\n' + url
    start = len((copy + '\n\n').encode('utf-8'))
    return {'$type': COLLECTION, 'text': text, 'langs': ['ja'],
            'facets': [{'index': {'byteStart': start, 'byteEnd': len(text.encode('utf-8'))},
                        'features': [{'$type': 'app.bsky.richtext.facet#link', 'uri': url}]}],
            'embed': {'$type': 'app.bsky.embed.external', 'external': {'uri': url, 'title': item['title'], 'description': copy}},
            'createdAt': now.astimezone(timezone.utc).isoformat().replace('+00:00', 'Z')}


def request_json(url: str, payload=None, token=None) -> dict:
    headers = {'User-Agent': 'NAOJUN-Publisher/2.0', 'Accept': 'application/json'}
    data = None
    if payload is not None:
        headers['Content-Type'] = 'application/json'
        data = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(url, data=data, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            return json.loads(response.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        body = exc.read(2048)
        try:
            api_code = json.loads(body).get('error', '')
            if isinstance(api_code, str) and re.fullmatch(r'[A-Za-z0-9_]{1,64}', api_code):
                exc.api_error = api_code
        except (ValueError, AttributeError):
            pass
        if 'getRecord?' in url and exc.code in (400, 404):
            try:
                error = json.loads(body).get('error')
            except (ValueError, AttributeError):
                error = None
            if error in ('RecordNotFound', 'NotFound'):
                raise RecordMissing() from None
        raise


class Client:
    def __init__(self, pds=PDS, request=request_json):
        self.pds, self.request = pds, request

    def get_record(self, did, key, token):
        query = urllib.parse.urlencode({'repo': did, 'collection': COLLECTION, 'rkey': key})
        return self.request(self.pds + '/xrpc/com.atproto.repo.getRecord?' + query, token=token)

    def history(self, did, token):
        rows, cursor, seen = [], None, set()
        for _ in range(20):
            params = {'repo': did, 'collection': COLLECTION, 'limit': 100}
            if cursor:
                params['cursor'] = cursor
            result = self.request(self.pds + '/xrpc/com.atproto.repo.listRecords?' + urllib.parse.urlencode(params), token=token)
            batch=result.get('records')
            if not isinstance(batch,list) or any(not isinstance(r,dict) or not isinstance(r.get('value'),dict) or not str(r.get('uri','')).startswith('at://'+did+'/'+COLLECTION+'/') for r in batch):
                raise PublicationUncertain('publication history incomplete or malformed')
            rows.extend(batch)
            cursor = result.get('cursor')
            if not cursor:
                return rows
            if cursor in seen:
                raise RuntimeError('history cursor cycle')
            seen.add(cursor)
        raise RuntimeError('publication history incomplete; do not blindly repost')


def receipt(status, item, response, did, key=None):
    uri = response.get('uri','')
    key = key or record_key(item)
    if uri!='at://'+did+'/'+COLLECTION+'/'+key:
        raise PublicationUncertain('receipt identity does not match deterministic record')
    value=response.get('value',{})
    urls=re.findall(r'https?://[^\s<>]+',str(value.get('text','')))
    external=value.get('embed',{}).get('external',{}).get('uri')
    if external:urls.append(external)
    if canonical(item['url']) not in {canonical(url) for url in urls}:
        raise PublicationUncertain('receipt target does not match owned canonical URL')
    return {'status': status, 'campaign': item['id'], 'uri': uri,
            'post_url': 'https://bsky.app/profile/naojun.jp/post/' + key,
            'landing_url': canonical(item['url'])}


def publish_one(client, token, did, item, now, sleeper=time.sleep, *, prewrite=lambda:None):
    key = record_key(item)
    # Before a new POST, reconcile any previous mutable-schedule TID from
    # the existing implementation. New writes always use the original key.
    keys=[key]+[record_key(item,anchor=a) for a in item.get('_legacy_anchors',[])]
    for prior in dict.fromkeys(keys):
        try:
            return receipt('already_published', item, client.get_record(did, prior, token),did,prior)
        except RecordMissing:
            continue
    record = make_record(item, now)
    payload = {'repo': did, 'collection': COLLECTION, 'rkey': key, 'record': record}
    uncertain = False
    prewrite()  # Fresh trusted main immediately before the only possible POST.
    try:
        client.request(client.pds + '/xrpc/com.atproto.repo.createRecord', payload, token)
    except urllib.error.HTTPError as exc:
        if 400 <= exc.code < 500 and exc.code != 409:
            raise
        uncertain = True
    except (urllib.error.URLError, TimeoutError, ConnectionError):
        uncertain = True
    # A GET proves delivery; no blind reissue of a timed-out POST.
    for wait in (0, 2, 5):
        sleeper(wait)
        try:
            result = client.get_record(did, key, token)
            if result.get('value', {}).get('text') != record['text']:
                raise PublicationUncertain('stored record does not match the submitted text')
            return receipt('reconciled' if uncertain else 'published', item, result,did)
        except (RecordMissing, urllib.error.URLError, TimeoutError, ConnectionError):
            continue
    raise PublicationUncertain('post outcome unknown; next run reconciles the same deterministic record key')


def excluded_issue(row):
    if (row.get('web_only') is True or row.get('correction') is True or row.get('hiatus') is True
            or row.get('kind') in ('correction','hiatus','private') or row.get('status') in ('draft','hiatus','private','withdrawn')):
        return True
    # Date-only first publication + timestamped updated_at is normal on the
    # initial AI-dev publisher. Correction is proven against first Git revision.
    return False


def standing_issue(section,row,relative):
    patterns={'ai-dev':r'daily/(\d{4}-\d{2}-\d{2})','admissions':r'weekly/(\d{4}-\d{2}-\d{2})','investment':r'(?:weekly/\d{4}-\d{2}-\d{2}|monthly/\d{4}-\d{2})'}
    if not re.fullmatch(patterns[section],relative):return False
    identity=relative.replace('/','-')
    if row.get('id')!=identity or (row.get('source_cycle') is not None and row['source_cycle']!=section+'-'+identity):return False
    try:dt(relative.split('/',1)[1]+('-01' if relative.startswith('monthly/') else ''))
    except (ValueError,TypeError):return False
    return True


class PublicationHistory:
    """Trusted Git first-parent identity/first-edition evidence, not time fields."""
    def __init__(self,repo,commit):
        self.repo=repo;self.commit=commit;self.held=[];self.excluded=[]
    def row(self,commit,path,identity):
        raw=self.repo.blob(commit,path)
        if raw is None:return None
        try:
            rows=json.loads(raw)['items' if path=='content/social.json' else 'entries']
            if not isinstance(rows,list) or any(not isinstance(row,dict) for row in rows):raise ValueError
            matches=[row for row in rows if row.get('id')==identity]
            if len(matches)>1:raise ValueError
            return matches[0] if matches else None
        except (KeyError,ValueError,TypeError) as exc:raise PublicationUncertain('historical feed or approved queue is ambiguous') from exc
    def introduction(self,path,identity):
        if not self.repo.history_complete():raise PublicationUncertain('Git history is incomplete')
        traces=self.repo.identity_changes(self.commit,path,identity)
        if not traces:raise PublicationUncertain('original campaign identity not found')
        first=traces[-1]
        original=self.row(first,path,identity)
        parent=self.repo.parent(first)
        if original is None or (parent is not None and self.row(parent,path,identity) is not None):
            raise PublicationUncertain('first campaign introduction cannot be proven')
        return first,original
    def explicit(self,item):
        path='content/social.json';identity=item['id']
        first,original=self.introduction(path,identity)
        versions=[first,*reversed(self.repo.historical_changes(first,self.commit,path))]
        anchors=[]
        for commit in versions:
            row=self.row(commit,path,identity)
            if row is None or row.get('url')!=item.get('url') or row.get('url')!=canonical(row.get('url','')):
                raise PublicationUncertain('same campaign ID removed, reintroduced or changed canonical URL')
            hint=anchor_hint(row);dt(hint);anchors.append(hint)
        if self.row(self.commit,path,identity)!={k:v for k,v in item.items() if not k.startswith('_')}:raise PublicationUncertain('current approved queue payload differs')
        if len(set(anchors))>20:raise PublicationUncertain('too many historical reservation keys to reconcile safely')
        return {**item,'_record_anchor':anchors[0],'_legacy_anchors':list(dict.fromkeys(anchors[1:]))}
    @staticmethod
    def material(row):
        return {k:row.get(k) for k in ('id','type','path','title','summary','published_at','source_cycle')} | {'first':row.get('first_published_at',row.get('published_at'))}
    def standing(self,section,row,url):
        path=section+'/feed.json';identity=row['id']
        first,original=self.introduction(path,identity)
        if self.row(self.commit,path,identity)!=row:raise PublicationUncertain('current standing feed evidence differs')
        original_artifact=self.repo.blob(first,page_path(url))
        if original_artifact is None:raise PublicationUncertain('initial public article unavailable')
        initial_signature=page_fingerprint(self.repo,first,url,original_artifact)
        versions=[first,*reversed(self.repo.historical_changes(first,self.commit,path,page_path(url)))]
        for commit in versions:
            previous=self.row(commit,path,identity)
            if previous is None:raise PublicationUncertain('standing ID removed or reintroduced')
            artifact=self.repo.blob(commit,page_path(url))
            if artifact is None:raise PublicationUncertain('historical standing article missing')
            if excluded_issue(previous) or self.material(previous)!=self.material(original) or page_fingerprint(self.repo,commit,url,artifact)!=initial_signature:
                return None
        current=self.repo.blob(self.commit,page_path(url))
        if current is None or page_fingerprint(self.repo,self.commit,url,current)!=initial_signature:return None
        published=original.get('first_published_at',original.get('published_at'))
        return {'_record_anchor':str(published),'_legacy_anchors':[]}



def load_candidates(root, now, *, history=None):
    queue = root / 'content/social.json'
    # Explicit approved queue, not arbitrary discovered HTML. The existing
    # publication rules require Jun authorization before adding queue entries.
    items = [{**{k:v for k,v in row.items() if not k.startswith('_')},'_source_path':'content/social.json'} for row in json.loads(queue.read_text(encoding='utf-8')).get('items', []) if isinstance(row,dict)] if queue.exists() else []
    excluded=set(SITE_ONLY)
    explicit=[]
    for item in items:
        if not valid_item(item):continue
        if history is not None:
            try:item=history.explicit(item)
            except (PublicationUncertain,PendingLive,ValueError,TypeError,KeyError):
                history.held.append(item['id']);continue
        explicit.append(item)
    items=explicit
    explicit_urls={canonical(item['url']) for item in items}
    for section in ('admissions', 'investment', 'ai-dev'):
        path = root / section / 'feed.json'
        if not path.exists():
            continue
        entries = json.loads(path.read_text(encoding='utf-8')).get('entries', [])
        for row in entries:
            if not isinstance(row,dict):continue
            relative = str(row.get('path', '')).strip('/')
            if not relative or '..' in relative.split('/'):continue
            url='https://naojun.jp/' + section + '/' + relative + '/'
            if not valid_url(url):continue
            if excluded_issue(row):
                excluded.add(url)
                continue
            if not standing_issue(section,row,relative):continue
            published = row.get('first_published_at', row.get('published_at', ''))
            try:recent=now-dt(published)<=timedelta(days=7) and dt(published)<=now
            except (ValueError,TypeError,AttributeError):continue
            revision={}
            if history is not None and (recent or url in explicit_urls):
                try:revision=history.standing(section,row,url)
                except (PublicationUncertain,PendingLive,ValueError,TypeError,KeyError):
                    history.held.append(section+'-'+row['id']);excluded.add(url);continue
                if revision is None:
                    history.excluded.append(section+'-'+row['id']);excluded.add(url);continue
            if not recent:continue
            title, summary = str(row.get('title', '')).strip(), str(row.get('summary', '')).strip()
            items.append({'id': section + '-' + str(row.get('id', relative.replace('/', '-'))),
                          'url': url, 'title': title, 'text': title + '\n' + summary, 'topic': section,
                          'published_at': published, 'priority': 70,'_source_path':section+'/feed.json',**revision})
    by_id={}
    for item in items:by_id.setdefault(item['id'],set()).add(canonical(item['url']))
    ambiguous={identity for identity,targets in by_id.items() if len(targets)>1}
    if history is not None:history.held.extend(sorted(ambiguous))
    return [item for item in items if item['id'] not in ambiguous and canonical(str(item.get('url', ''))) not in excluded]


def write_result(result):
    path = Path(os.environ.get('NAOJUN_SOCIAL_RECEIPT', '/tmp/naojun-social-result.json'))
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary=path.with_name(path.name+'.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    temporary.replace(path)
    print(json.dumps(result, ensure_ascii=False))
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf-8') as handle:
            handle.write('## NAOJUN distribution\n\n```json\n' + json.dumps(result, ensure_ascii=False, indent=2) + '\n```\n')


def main(argv=None, *, environ=None, root=ROOT, now=None):
    parser = argparse.ArgumentParser()
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args(argv)
    env = os.environ if environ is None else environ
    now = now or datetime.now(timezone.utc)
    result = {'observed_at': now.isoformat(), 'goal': '100 estimated real visitors per JST day', 'published': [], 'traffic_effect': 'not_inferred'}
    try:
        if args.dry_run:
            items=load_candidates(root,now)
            result.update(status='dry_run', candidates=[{'id': i['id'], 'record': make_record(i, now)} for i in select_pending(items, [], now)])
            write_result(result)
            return 0
        handle, password = env.get('BSKY_HANDLE', ''), env.get('BSKY_APP_PASSWORD', '')
        if not handle or not password:
            result.update(status='needs_auth', reason='existing Bluesky credentials unavailable')
            write_result(result)
            return 2
        gate=Gate.open(GitRepo(root),env)
        revisions=PublicationHistory(gate.repo,gate.main_sha)
        items=load_candidates(root,now,history=revisions)
        result['history_pending']=revisions.held;result['corrections_excluded']=revisions.excluded
        client = Client()
        session = client.request(PDS + '/xrpc/com.atproto.server.createSession', {'identifier': handle, 'password': password})
        if session.get('did') != OWNER_DID:
            raise ValueError('authenticated account is not the verified NAOJUN account')
        token = session['accessJwt']
        records = client.history(OWNER_DID, token)
        pending = select_pending(items, records, now)
        if not pending:
            result.update(status='pending_authority' if revisions.held else 'up_to_date', pending=0)
        elif not 7 <= now.astimezone(JST).hour < 23 or not publication_slot(records, now):
            result.update(status='next_slot', pending=len(pending), maximum_daily=MAX_DAILY, minimum_gap_hours=MIN_GAP_HOURS)
        else:
            unavailable = []
            deadline=time.monotonic()+90
            for item in pending:
                if time.monotonic()>deadline:break
                try:
                    if item.get('_source_path') not in ('content/social.json','admissions/feed.json','investment/feed.json','ai-dev/feed.json'):
                        raise PendingLive('missing approved queue or standing feed evidence')
                    proof=gate.verify_page(canonical(item['url']),source_path=item['_source_path'],include_card=True)
                    gate.ensure_current()
                except (PendingLive,urllib.error.URLError, TimeoutError):
                    unavailable.append(item['id']); continue
                result['published'].append(publish_one(client, token, OWNER_DID, item, now,prewrite=gate.ensure_current))
                result['live_proof']=proof
                break
            result.update(status=('already_published' if result['published'] and result['published'][0]['status']=='already_published' else 'published') if result['published'] else 'pending_live', pending=len(pending), unavailable=unavailable)
        write_result(result)
        return 0
    except PendingLive as exc:
        result.update(status='pending_live',reason=str(exc))
        write_result(result)
        return 0
    except Exception as exc:
        result.update(status='delivery_pending', error_type=type(exc).__name__)
        if isinstance(exc,PublicationUncertain):result['reason']=str(exc)
        if isinstance(exc, urllib.error.HTTPError):
            result['http_status'] = exc.code
            result['api_error'] = getattr(exc, 'api_error', 'unknown')
        write_result(result)
        return 2 if isinstance(exc, urllib.error.HTTPError) and 400 <= exc.code < 500 else 1


if __name__ == '__main__':
    raise SystemExit(main())
