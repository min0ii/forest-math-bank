#!/usr/bin/env python3
"""해설지 쪽 묶기 + 의심 기준 → 넣기 계획(JSON)

사용법 (forest-math-bank 폴더에서):
  python3 scripts/plan-haeseol.py <읽기1.jsonl> <읽기2.tsv> <다시읽기.json> <쪽 사진 폴더> \
      <원본 PDF 이름> <보관함 앞머리> <계획.json>

- 읽기1: Mac 글자 인식 결과 (쪽마다 줄 단위 글자·위치)
- 읽기2: 직접 읽은 결과. 한 줄 = 쪽 \t 머리 \t 답
    머리: '25-6-12(가)' / '-' (앞 문항에 이어짐) / 'sol2'·'sol3' (같은 문항의 다른 풀이 시작) / '(빈 쪽)' 등 괄호 = 건너뜀
    답: 객관식은 원문자 그대로(①~⑤), 주관식은 숫자 그대로, 없으면 '?'
- 다시읽기: 읽기1이 못 읽은 답·머리를 크게 잘라 다시 인식한 결과

의심 기준 (docs/해설지_분석.md):
 1 머리를 읽지 못함 / 번호 없음   2 있을 수 없는 값   3 같은 머리가 여러 번 나오는데 답이 다름
 4 번호와 답 모양 불일치            5 두 번 읽은 결과가 다름   6 답을 못 읽음
같은 머리가 여러 번 나오고 답이 모두 같으면 → 한 문항의 해설 1·2…로 합친다 (사진이 완전히 같은 쪽은 하나만).
"""
import hashlib
import json
import re
import sys

ocr_path, reads_path, extra_path, img_dir, source_file, prefix, out_path = sys.argv[1:8]

EXAM = {'6': '6월', '9': '9월', '수': '수능', '예': '예비'}
# 시험지 표기 → 기록 이름 (0003): 가·B·자연 = 이과, 나·A·인문 = 문과
SEC = {'가': '이과', 'B': '이과', '자': '이과', '나': '문과', 'A': '문과', '인': '문과'}
CIRC = {'①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5'}
CIRC_OUT = '①②③④⑤'

# ── 읽기 1 ──
extra = json.load(open(extra_path, encoding='utf-8'))
ocr = {}
for line in open(ocr_path, encoding='utf-8'):
    d = json.loads(line)
    p = int(re.search(r'\d+', d['file']).group())
    L = d['lines']
    top = sorted([x for x in L if x['y'] < 0.06], key=lambda x: x['x'])
    ans = [x['t'] for x in L if x['t'].strip().startswith('답') or re.search(r'답\s*[:;.]', x['t'])]
    ocr[p] = {'head': top[0]['t'] if top else '', 'ans': ans[-1] if ans else ''}
for p, v in extra.get('answers', {}).items():
    ocr[int(p)]['ans'] = v
for p, v in extra.get('heads', {}).items():
    ocr[int(p)]['head2'] = v


def ans_norm(t):
    # 앞의 '답' 자리(답·단·담·딥 등으로 읽히는 한 글자)와 쌍점을 떼고, 숫자 사이의 ( | ) l I 는 1로
    # 결과: 원문자는 그대로(①), 주관식은 숫자
    t = t.strip()
    if ':' in t:   # '5:②' → '②' (쌍점 뒤가 비면 앞을 쓴다: '①:' → '①')
        t = t.rsplit(':', 1)[1].strip() or t.rsplit(':', 1)[0]
    t = re.sub(r'^\s*[가-힣ㄱ-ㅎㅏ-ㅣ]?\s*[:;.,]?\s*', '', t).strip(': ')
    if re.fullmatch(r'[\d(|)lI]{1,3}', t) and re.search(r'\d', t):
        t = re.sub(r'[(|)lI]', '1', t)
    if t in CIRC:
        return t
    return t if re.fullmatch(r'\d{1,3}', t) else None


def head_norm(t):
    # 손글씨 인식에서 흔한 헷갈림만 고친다: | ) . l I → 1, O o → 0, 여 → 예
    t = t.replace(' ', '')
    m = re.match(r'^(.{1,3}?)-(.{1,2}?)-([\d|)lI.]{1,3})(\((가|나|A|B|인|자|4|L|8)\))?', t)
    if not m:
        return None
    fix = lambda s: re.sub(r'[|()．.lI]', '1', s).replace('O', '0').replace('o', '0')
    y, e, n = fix(m.group(1)), m.group(2).replace('여', '예'), fix(m.group(3))
    sec = {'4': '나', 'L': '나', '8': 'B'}.get(m.group(5), m.group(5))
    if not re.fullmatch(r'\d\d', y) or e not in EXAM or not re.fullmatch(r'\d{1,2}', n):
        return None
    return f'{y}-{e}-{int(n)}' + (f'({sec})' if sec else '')


def md5(p):
    return hashlib.md5(open(f'{img_dir}/p{p:03d}.png', 'rb').read()).hexdigest()


# ── 읽기 2로 쪽 묶기 ──
groups, cur = [], None
for line in open(reads_path, encoding='utf-8'):
    p, h, a = line.rstrip('\n').split('\t')
    p = int(p)
    if h.startswith('('):
        cur = None
        continue
    if h == '-' or re.fullmatch(r'sol\d', h):
        if cur is None:
            raise SystemExit(f'{p}쪽: 앞에 문항이 없는데 이어지는 쪽')
        if h != '-':
            cur['sols'].append([])
        cur['sols'][-1].append(p)
        cur['pa'][p] = a
    else:
        cur = {'head': h.split(' ')[0], 'sols': [[p]], 'pa': {p: a}, 'reasons': []}
        groups.append(cur)

# ── 묶음마다 검사 ──
for g in groups:
    r, h = g['reasons'], g['head']
    pages = [p for s in g['sols'] for p in s]
    g['pages'] = pages
    m = re.fullmatch(r'(\d\d)-(6|9|수|예)-(.+)', h)
    g['parsed'] = None
    # 번호 부분: '13' / '13(가)' / 이과·문과 같이 나온 문제 '10(가),28(나)' · '(가)13(나)23'
    tail = m.group(3) if m else ''
    single = re.fullmatch(r'(\d+)(?:\((가|나|A|B|인|자)\))?', tail)
    items = ([(n, s) for s, n in re.findall(r'\((가|나|A|B|인|자)\)(\d+)', tail)] if tail.startswith('(')
             else re.findall(r'(\d+)\((가|나|A|B|인|자)\)', tail))
    both = not single and len(items) == 2 and {SEC[s] for _, s in items} == {'이과', '문과'}
    if single:
        n, s = single.group(1), single.group(2)
    elif both:
        n, s = next((n, s) for n, s in items if SEC[s] == '이과')   # 이과 번호로 기록
    if not m or not (single or both):
        r.append('머리 형식이 특이함')
    else:
        yy, e = m.group(1), m.group(2)
        y, n = (1900 if int(yy) >= 90 else 2000) + int(yy), int(n)
        g['both'] = both
        sec = SEC[s] if s else ('공통' if y >= 2022 else None)
        if sec is None:
            r.append('구역 표시 없음')
        if y >= 2022 and s:
            r.append('2022학년도 이후인데 구역 표시가 있음')
        # 시대에 맞는 구역 표시인지: ~2004 인·자 / 2005~2013, 2017~2021 가·나 / 2014~2016 A·B
        era = {'인', '자'} if y <= 2004 else {'A', 'B'} if 2014 <= y <= 2016 else {'가', '나'} if y <= 2021 else set()
        if s and s not in era:
            r.append(f'시대에 맞지 않는 구역 표시 ({s})')
        if n > 30:
            r.append('번호가 30보다 큼')
        g['parsed'] = dict(year=y, exam=EXAM[e], section=sec, number=n)
    # 머리 두 번 읽기 (첫 쪽)
    oh = head_norm(ocr[pages[0]]['head']) or head_norm(ocr[pages[0]].get('head2', ''))
    if oh is None:
        r.append('머리를 두 번째로 읽지 못함')
    elif oh != h:
        r.append(f'머리를 두 번 읽은 결과가 다름 ({h} / {oh})')
    # 답 두 번 읽기 (쪽마다)
    answers = set()
    for p in pages:
        mine = g['pa'][p]
        oa = ans_norm(ocr[p]['ans']) if ocr[p]['ans'] else None
        if mine == '?':
            if oa:
                r.append(f'{p}쪽 답을 한쪽만 읽음')
            continue
        answers.add(mine)
        if oa is None:
            r.append(f'{p}쪽 답을 두 번째로 읽지 못함')
        elif oa != mine:
            r.append(f'{p}쪽 답을 두 번 읽은 결과가 다름 ({mine} / {oa})')
    if not answers:
        r.append('답을 찾지 못함')
    if len(answers) > 1:
        r.append(f'풀이마다 답이 다름 {sorted(answers)}')
    raw = next(iter(answers)) if len(answers) == 1 else None
    g['answer_raw'] = raw
    g['answer'] = CIRC.get(raw, raw) if raw else None   # DB에는 객관식도 '1'~'5'
    # 번호와 답 모양 (규칙이 확실한 시대만). 읽기2에서 1~5 = 원문자(객관식)
    P, a = g['parsed'], g['answer']
    g['format'] = None
    if P and a:
        y, n, mc = P['year'], P['number'], None
        # 2014~2021 (A·B형, 가·나형): 1~21 객관식, 22~30 단답형. 그 전 시험은 규칙을 확실히 몰라 적용 안 함
        if 2014 <= y <= 2021 and P['section'] in ('이과', '문과') and P['exam'] != '예비' and n <= 30:
            mc = n <= 21
        elif 2022 <= y <= 2027 and P['section'] == '공통' and (P['exam'] != '예비' or y == 2022):
            mc = n <= 15
        looks_mc = g['answer_raw'] in CIRC
        if mc is not None and mc != looks_mc:
            r.append('이과·문과 공통 문제: 이과 번호로 기록, 이과 번호의 답(보기 번호 등) 확인 필요'
                     if g.get('both') else '번호와 답 모양이 맞지 않음')
        g['format'] = 'multiple_choice' if (mc if mc is not None else looks_mc) else 'short_answer'

# ── 같은 머리: 답이 모두 같으면 해설 1·2…로 합치고, 아니면 모두 대기함 ──
by_head = {}
for g in groups:
    by_head.setdefault(g['head'], []).append(g)
problems, pending, merged = [], [], []
for h, gs in by_head.items():
    if len(gs) > 1:
        clean = all(not g['reasons'] for g in gs)
        same = len({(g['answer'], g['format']) for g in gs}) == 1
        if not (clean and same):
            for g in gs:
                g['reasons'].append('같은 머리가 다른 쪽에도 있는데 답이 다름' if clean else '같은 머리가 다른 쪽에도 있음')
            pending += gs
            continue
        sols, seen = [], set()
        for g in gs:
            for s in g['sols']:
                key = tuple(md5(p) for p in s)
                if key in seen:
                    continue
                seen.add(key)
                sols.append(s)
        merged.append((h, [g['pages'] for g in gs], len(sols)))
        g0 = gs[0]
        problems.append({**g0['parsed'], 'answer_format': g0['format'], 'answers': [g0['answer']], 'solutions': sols})
        continue
    g = gs[0]
    if g['reasons']:
        pending.append(g)
    else:
        problems.append({**g['parsed'], 'answer_format': g['format'], 'answers': [g['answer']], 'solutions': g['sols']})

plan = {'source_file': source_file, 'storage_prefix': prefix, 'problems': problems, 'pending': []}
for g in sorted(pending, key=lambda g: g['pages'][0]):
    raw = g['answer_raw']
    plan['pending'].append({
        'pages': g['pages'], 'raw_header': g['head'], 'raw_answer': raw,
        'guess': g['parsed'] or {'year': None, 'exam': None, 'section': None, 'number': None},
        'reasons': g['reasons'],
    })
json.dump(plan, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

print(f'문항 {len(problems) + len(pending)} · 자동 {len(problems)} (해설 {sum(len(p["solutions"]) for p in problems)}) · 대기함 {len(pending)}')
for h, pg, n in merged:
    print(f'  합침: {h} {pg} → 해설 {n}개')
for g in plan['pending']:
    print(f'  대기함: {g["raw_header"]} {g["pages"]} → {" / ".join(g["reasons"])}')
