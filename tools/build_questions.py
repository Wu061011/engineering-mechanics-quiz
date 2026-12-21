import json, re
from pathlib import Path
from PIL import Image, ImageDraw

BASE = Path('/Users/wuzijun/Documents/engineering-mechanics-quiz')
SRC = Path('/Users/wuzijun/Downloads')
OUT = BASE / 'assets' / 'questions'
OUT.mkdir(parents=True, exist_ok=True)

raw = (BASE / 'tools' / 'vision_ocr.jsonl').read_text()
dec = json.JSONDecoder(); idx = 0; recs = []
while idx < len(raw):
    while idx < len(raw) and raw[idx].isspace(): idx += 1
    if idx >= len(raw): break
    obj, end = dec.raw_decode(raw, idx); recs.append(obj); idx = end
by_name = {Path(r['file']).name: r for r in recs}

# Question groups: each question keeps all screenshots for answer reading; the first screenshot supplies the question crop.
sets = [
    (1, 'A', 14, {
        1: [3002], 2: [3003], 3: [3004], 4: [3005], 5: [3006, 3007], 6: [3008, 3009], 7: [3010, 3011],
        8: [3012], 9: [3013], 10: [3014], 11: [3015, 3016], 12: [3017], 13: [3018, 3019], 14: [3020, 3021],
    }),
    (2, 'B', 15, {
        1: [3022, 3023], 2: [3024, 3025], 3: [3026], 4: [3027], 5: [3028], 6: [3029], 7: [3030],
        8: [3031], 9: [3032, 3033], 10: [3034], 11: [3035, 3036], 12: [3037, 3038], 13: [3039],
        14: [3040], 15: [3041, 3042],
    }),
    (3, 'C', 19, {
        1: [3043], 2: [3044], 3: [3045], 4: [3046], 5: [3047, 3048], 6: [3049, 3050], 7: [3051, 3052],
        8: [3053], 9: [3054], 10: [3055], 11: [3056], 12: [3057], 13: [3058, 3059],
        14: [3060, 3061], 15: [3062], 16: [3063], 17: [3064], 18: [3065], 19: [3066],
    }),
    (4, 'D', 15, {
        1: [3067], 2: [3068], 3: [3069], 4: [3070, 3071], 5: [3072], 6: [3073], 7: [3074],
        8: [3075], 9: [3076, 3077], 10: [3079], 11: [3080], 12: [3081], 13: [3082], 14: [3083], 15: [3084],
    }),
    (5, 'E', 10, {
        1: [3085], 2: [3086], 3: [3087, 3088], 4: [3089], 5: [3090, 3091], 6: [3092],
        7: [3093], 8: [3094], 9: [3095], 10: [3096],
    }),
]

# Types: 1 = 单选, 2 = 判断
TYPE_RANGES = {
    1: {1: 'judge', 2: 'judge', 3: 'judge', 4: 'judge'},
    2: {},
    3: {15: 'judge', 16: 'judge', 17: 'judge', 18: 'judge', 19: 'judge'},
    4: {11: 'judge', 12: 'judge', 13: 'judge', 14: 'judge', 15: 'judge'},
    5: {6: 'judge', 7: 'judge', 8: 'judge', 9: 'judge', 10: 'judge'},
}

questions = []
for set_no, letter, count, mapping in sets:
    for qno in range(1, count + 1):
        nums = mapping[qno]
        names = [f'IMG_{n}.PNG' for n in nums]
        last = by_name[names[-1]]

        # Extract correct answer from the last screenshot.
        lines = last['lines']
        answer = None
        for l in lines:
            if '正确答案' in l['text']:
                y0 = l['y']; x0 = l['x']
                cand = [l['text']]
                for o in lines:
                    if o is not l and abs(o['y'] - y0) < 0.025 and o['x'] > x0:
                        cand.append(o['text'])
                for o in lines:
                    if o is not l and 0 < o['y'] - y0 < 0.075 and abs(o['x'] - x0) < 0.3:
                        cand.append(o['text'])
                s = ' '.join(cand)
                s = s.replace('AI讲解', '').replace('Al讲解', '').replace('AI', '').replace('Al', '')
                m = re.search(r'[对錯错]', s)
                if m:
                    answer = '对' if m.group(0) == '对' else '错'
                else:
                    m = re.search(r'[A-D]', s)
                    if m:
                        answer = m.group(0)
                break
        if not answer:
            raise RuntimeError(f'no answer for set {set_no} q{qno}: {names}')

        # Crop the question from the first screenshot (the later screenshots only show the answer area).
        first = by_name[names[0]]
        flines = first['lines']
        h = 2622
        stops = []
        for l in flines:
            t = l['text'].strip()
            if '我的答案' in t or '本题得分' in t or ('正确答案' in t):
                stops.append(int(l['y'] * h))
        end = (min(stops) - 70) if stops else (h - 8)
        end = min(end, 2460)
        candidates = []
        for l in flines:
            y = int(l['y'] * h)
            t = l['text'].strip()
            if y < 400 or y > end - 20:
                continue
            if t in ('<', '查看详情', '答题卡') or re.fullmatch(r'\d+\s*/\s*\d+.*', t):
                continue
            candidates.append((y, t))
        header = [y for y, t in candidates if re.match(r'^\d+\s*[.．、]', t)]
        if header:
            start = max(300, min(header) - 14)
        elif candidates:
            start = max(300, min(y for y, _ in candidates) - 18)
        else:
            start = 300
        if start >= end - 80:
            start = 300
        box = (0, start, 1206, end)
        im = Image.open(SRC / names[0]).convert('RGB').crop(box)
        p = OUT / f'q{len(questions)+1:03d}_1.jpg'
        im.save(p, quality=90, optimize=True)

        # Crop answer/explanation panel from the last screenshot, starting at 正确答案.
        ans_line = next((l for l in lines if '正确答案' in l['text']), None)
        answer_image = None
        if ans_line:
            ay = max(0, int(ans_line['y'] * h) - 8)
            aim = Image.open(SRC / names[-1]).convert('RGB')
            ap = OUT / f'q{len(questions)+1:03d}_answer.jpg'
            aim.crop((0, ay, 1206, aim.height)).save(ap, quality=90, optimize=True)
            answer_image = f'assets/questions/{ap.name}'

        qtype = TYPE_RANGES[set_no].get(qno, 'single')
        if qtype == 'judge' and answer not in ('对', '错'):
            raise RuntimeError(f'judge answer invalid set {set_no} q{qno}: {answer}')
        if qtype == 'single' and answer not in ('A', 'B', 'C', 'D'):
            raise RuntimeError(f'single answer invalid set {set_no} q{qno}: {answer}')
        questions.append({
            'id': len(questions) + 1,
            'set': set_no,
            'no': qno,
            'type': qtype,
            'answer': answer,
            'images': [f'assets/questions/{p.name}'],
            'answerImage': answer_image,
        })

assert len(questions) == 73, len(questions)
(BASE / 'data' / 'questions.js').write_text(
    'window.QUIZ_META = ' + json.dumps({
        'count': len(questions), 'photos': 94, 'title': '工程力学刷题',
        'single': sum(1 for q in questions if q['type'] == 'single'),
        'judge': sum(1 for q in questions if q['type'] == 'judge'),
    }, ensure_ascii=False) + ';\n' +
    'window.QUESTIONS = ' + json.dumps(questions, ensure_ascii=False, indent=2) + ';\n',
    encoding='utf-8'
)
print('questions', len(questions), 'single', sum(1 for q in questions if q['type'] == 'single'), 'judge', sum(1 for q in questions if q['type'] == 'judge'))
for q in questions:
    print(f"set{q['set']}-{q['no']:02d} id{q['id']:02d} {q['type']:6} ans={q['answer']} imgs={len(q['images'])}")
print('assets', len(list(OUT.glob('*.jpg'))))
