import contextlib, io, json, os, sys, tempfile, unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'scripts'))
import brands as X
import build_data as B
import match as M


def shop(name, kind, branch='', big='음식', sgg='세종특별자치시', dong='어진동', road='도움8로', no='91', lng=127.26, lat=36.5):
    return M.Shop(name, branch, big, kind, '세종특별자치시', sgg, dong, dong, road, f'세종특별자치시 {road} {no}', lng, lat)


class Match(unittest.TestCase):
    def test_branch_is_not_cut_into_another_shop(self):
        idx = M.Index([shop('이도', '백반/한정식')])
        self.assertIsNone(M.match('이도커피 세종호탄점', 'cafe', idx))
        self.assertIsNone(M.match('이도커피 세종호탄점', 'dining', idx))

    def test_kind_must_fit_question(self):
        idx = M.Index([shop('이도커피', '백반/한정식')])
        self.assertIsNone(M.match('이도커피 세종호탄점', 'cafe', idx))
        idx = M.Index([shop('이도커피', '카페')])
        self.assertEqual(M.match('이도커피 세종호탄점', 'cafe', idx).name, '이도커피')
        self.assertIsNone(M.match('이도커피', 'dining', idx))

    def test_spacing(self):
        idx = M.Index([shop('가마치통닭', '치킨')])
        self.assertEqual(M.match('가마치 통닭', 'dining', idx).name, '가마치통닭')

    def test_same_name_twice(self):
        idx = M.Index([shop('파도', '카페'), shop('파도', '카페', lng=127.3)])
        self.assertIsNone(M.match('파도', 'cafe', idx))
        idx = M.Index([shop('파도', '카페'), shop('파도', '카페')])  # 같은 자리에 두 번 등록
        self.assertIsNotNone(M.match('파도', 'cafe', idx))

    def test_other_branch(self):
        idx = M.Index([shop('솥돈', '요리 주점', '영등포점')])
        self.assertIsNotNone(M.match('솥돈 영등포점', 'dining', idx))
        self.assertIsNone(M.match('솥돈 강남점', 'dining', idx))

    def test_florist_is_gone(self):
        self.assertEqual(B.CATS, ('cafe', 'dining', 'visit'))
        self.assertNotIn('florist', json.dumps([B.F.LEAF, B.F.VISIT, list(B.MENUS)]))
        self.assertFalse(M.allowed('dining', '소매', '꽃집') or M.allowed('cafe', '소매', '꽃집'))

    def test_cuisine_breaks_a_tie_only_with_address(self):
        idx = M.Index([shop('향원', '중국집'), shop('향원', '백반/한정식', dong='나성동', lng=127.3)])
        self.assertEqual(M.explain('향원', 'dining', idx, '어진동 중식당', {'chinese'})[0].kind, '중국집')
        self.assertIsNone(M.explain('향원', 'dining', idx, '', {'chinese'})[0])
        self.assertIsNone(M.explain('향원', 'dining', idx, '어진동 중식당')[0])

    def test_cuisine_mismatch_is_not_dropped(self):
        idx = M.Index([shop('타비지', '백반/한정식')])
        self.assertIsNotNone(M.explain('타비지', 'dining', idx, '', {'japanese'})[0])

    def test_branch_town(self):
        idx = M.Index([shop('믹스레스토랑', '경양식'), shop('딴집', '경양식', dong='가경동', lng=127.3)])
        self.assertIsNone(M.match('믹스레스토랑 가경본점', 'dining', idx))
        self.assertIsNotNone(M.match('믹스레스토랑 어진점', 'dining', idx))

    def test_address_in_answer(self):
        other = shop('다른집', '카페', dong='나성동', road='한누리대로', lng=127.3)
        idx = M.Index([shop('숲카페', '카페'), other])
        self.assertIsNotNone(M.match('숲카페', 'cafe', idx, '어진동에 있어요'))
        self.assertIsNotNone(M.match('숲카페', 'cafe', idx, '주소는 도움8로 91, 1층입니다'))
        self.assertIsNone(M.match('숲카페', 'cafe', idx, '(나성동): 조용해요'))
        self.assertIsNone(M.match('숲카페', 'cafe', idx, '주소는 한누리대로 12, 2층'))

    def test_common_name_needs_address(self):
        idx = M.Index([shop('행복식당', '백반/한정식')], common={('dining', '행복식당')})
        self.assertIsNone(M.match('행복식당', 'dining', idx))
        self.assertIsNotNone(M.match('행복식당', 'dining', idx, '어진동의 백반집'))

    def test_gwangju_is_not_jeonnam(self):
        self.assertTrue(M.in_region('gwangju', '광주광역시', 'sido', '전남광주통합특별시', '북구'))
        self.assertFalse(M.in_region('gwangju', '광주광역시', 'sido', '전남광주통합특별시', '순천시'))
        self.assertFalse(M.in_region('seoul-jung', '중구', 'sigungu', '대구광역시', '중구'))


class Text(unittest.TestCase):
    names = {'숲카페', '바다빵집'}

    def menus(self, text):
        return B.menus_in([p for ps in B.own_text(text, '숲카페', self.names) for p in ps], '숲카페', 'cafe')

    def test_menu_from_own_item_only(self):
        self.assertEqual(self.menus('- **숲카페**: 소금빵이 유명해요.\n- **바다빵집**: 티라미수가 좋아요.'), ['소금빵'])
        self.assertEqual(self.menus('| 숲카페 | 소금 빵과 말차라떼 |\n| 바다빵집 | 마카롱 |'), ['소금빵', '말차라떼'])
        self.assertEqual(self.menus('### 숲카페\n- [숲카페](https://a.b/c)\n\n**크로플**을 팔아요.\n\n### 바다빵집\n마카롱'), ['크로플'])

    def test_mixed_text_is_dropped(self):
        self.assertEqual(self.menus('- 숲카페, 바다빵집: 소금빵이 유명해요.'), [])
        self.assertEqual(self.menus('- 숲카페: 바다빵집의 소금빵과 견줄 만해요.'), [])
        self.assertEqual(self.menus('소금빵은 바다빵집, 커피는 숲카페가 좋아요.'), [])

    def test_negated_menu(self):
        self.assertEqual(self.menus('- 숲카페: 소금빵은 없어요.'), [])

    def test_quote(self):
        q = B.pick_quote(['평일 10:00에 열어요. 아메리카노 4,500원입니다. 소금빵이 바삭해서 산책길에 들르기 좋아요. '], '숲카페', ['소금빵'])
        self.assertEqual(q, '소금빵이 바삭해서 산책길에 들르기 좋아요.')
        self.assertLessEqual(len(B.pick_quote(['아주 ' * 60 + '좋아요.'], '숲카페', [])), 80)


class Count(unittest.TestCase):
    def test_menu_ai_counts_each_service_once(self):
        e = [dict(id='i1', slug='s', name='숲카페')]
        q = dict(answers=[('A', '- 숲카페: 소금빵, 소금빵 세트', e), ('B', '- 숲카페: 소금빵', e), ('C', '- 숲카페: 조용해요', e)])
        got = B.collect(q)['i1']
        self.assertEqual(B.menu_counts(got['texts'], '숲카페', 'cafe'), [{'name': '소금빵', 'ai': 2}])
        self.assertEqual(len(got['models']), 3)


def asked(slug, names, weeks, say=(), i='i1'):
    """(질문, 언급). say 에 든 AI 만 인용할 말이 있다."""
    w = {'Claude': 0.13, 'ChatGPT': 0.18, '네이버 AI 브리핑': 0.33}
    q = dict(slug=slug, weight=w, cells={i: weeks})
    return q, dict(id=i, name='숲카페', slug='s', models=list(names), texts=[(ai, [f'{slug} 에서 {ai} 말로는 들르기 좋아요.']) for ai in say])


class Best(unittest.TestCase):
    def best(self, *a):
        return B.pick_best(list(a), '숲카페', [])

    def test_quote_is_from_the_same_ai(self):
        got = self.best(asked('q1', ['Claude', 'ChatGPT'], {'Claude': 2, 'ChatGPT': 4}, ['Claude', 'ChatGPT']))
        self.assertEqual(got, ({'ai': 'ChatGPT', 'weeks': 4, 'quote': 'q1 에서 ChatGPT 말로는 들르기 좋아요.'}, 'q1'))

    def test_quotes_that_go_stale_are_skipped(self):
        for t in ('2026년 12월 27일 일요일 종료라 서두르세요.', '특선 정식은 3만 1천 원이라 부담이 적어요.', '설치작품을 직접 걸어 다니며 볼 수 있어요.', 'AI 답변으로 정확하지 않은 정보가 포함될 수 있어요.'):
            self.assertEqual(B.pick_quote([t], '숲카페', []), '', t)
        self.assertTrue(B.pick_quote(['조용해서 책을 읽으며 쉬기 좋아요.'], '숲카페', []))

    def test_no_borrowed_quote(self):
        got = self.best(asked('q1', ['Claude', 'ChatGPT'], {'Claude': 2, 'ChatGPT': 4}, ['Claude']))
        self.assertEqual(got[0], {'ai': 'ChatGPT', 'weeks': 4, 'quote': ''})

    def test_ai_silent_this_week_is_not_picked(self):
        got = self.best(asked('q1', ['Claude'], {'Claude': 1, 'ChatGPT': 3}, ['Claude']))[0]
        self.assertEqual((got['ai'], got['weeks']), ('Claude', 1))

    def test_tie_prefers_quote_then_weight(self):
        three = {'Claude': 3, 'ChatGPT': 3, '네이버 AI 브리핑': 3}
        self.assertEqual(self.best(asked('q1', three, three, ['Claude']))[0]['ai'], 'Claude')
        self.assertEqual(self.best(asked('q1', three, three, ['Claude', 'ChatGPT']))[0]['ai'], 'ChatGPT')
        self.assertEqual(self.best(asked('q1', three, three))[0]['ai'], '네이버 AI 브리핑')

    def test_merge_keeps_question_ai_and_quote_together(self):
        a = asked('all', ['Claude'], {'Claude': 2, 'ChatGPT': 1}, ['Claude'])
        b = asked('korean', ['Claude', 'ChatGPT'], {'Claude': 3, 'ChatGPT': 1}, ['Claude', 'ChatGPT'])
        want = ({'ai': 'Claude', 'weeks': 3, 'quote': 'korean 에서 Claude 말로는 들르기 좋아요.'}, 'korean')
        self.assertEqual(self.best(a, b), want)
        self.assertEqual(self.best(b, a), want)
        p = B.make_place(dict(id='i1', name='숲카페', slug='s', asked=[a, b]), 'dining', {}, [a[0], b[0]], {})
        self.assertEqual((p['named'], p['ai'], p['sum']), (['Claude', 'ChatGPT'], 2, 4))  # 3 + 4 가 아니라 큰 쪽 4
        self.assertTrue(p['questionUrl'].endswith('/q/korean'))

    def test_ai_names(self):
        self.assertEqual([B.ai_name(m) for m in ('anthropic/claude-haiku-5.5', 'google/gemini-3.5-flash-lite', 'openai/gpt-6-luna',
                                                 'serpapi/google-ai-overview', 'serpapi/naver-ai-mode', 'serpapi/naver-ai-overview')],
                         ['Claude', 'Gemini', 'ChatGPT', '구글 AI 개요', '네이버 AI탭', '네이버 AI 브리핑'])
        with self.assertRaises(SystemExit):
            B.ai_name('new/model')


class Weeks(unittest.TestCase):
    old = dict(week='2026-12-20', prevWeek='2026-12-13', now={'q': ['b']}, prev={'q': ['a']})

    def test_fresh(self):
        place = lambda i, n: dict(id=i, name=n)
        prev = B.marks([[place('aaaaaaaa-1', '성심당'), place('bbbbbbbb-1', '숲카페')]])
        self.assertTrue(B.is_fresh(place('cccccccc-1', '바다빵집'), prev))
        self.assertFalse(B.is_fresh(place('bbbbbbbb-1', '이름이 바뀐 곳'), prev))
        self.assertFalse(B.is_fresh(place('dddddddd-1', '성심당 본점'), prev))  # 번호만 다른 같은 집
        self.assertFalse(B.is_fresh(place('cccccccc-1', '바다빵집'), None))  # 지난주에 없던 질문

    def test_fresh_needs_a_known_previous_week(self):
        old, new = asked('all', ['Claude'], {'Claude': 1}), asked('korean', ['Claude'], {'Claude': 1})
        e = lambda *a: dict(id='i1', name='숲카페', slug='s', asked=list(a))
        qs, prev = [old[0], new[0]], {'all': ['zzzzzzzz']}
        self.assertTrue(B.fresh_in(e(old), qs, prev))
        self.assertTrue(B.fresh_in(e(old, new), qs, prev))
        self.assertFalse(B.fresh_in(e(old, asked('korean', ['Claude'], {'Claude': 2})), qs, prev))  # 새 질문의 지난주 답에 있었을 수 있음
        self.assertFalse(B.fresh_in(e(new), qs, prev))  # 지난주를 모르는 새 질문에만 나옴
        self.assertFalse(B.fresh_in(e(old), qs, {'all': [], 'korean': ['i1']}))  # 지난주에는 다른 질문에 나옴
        self.assertFalse(B.fresh_in(e(old, asked('korean', ['Claude'], {'Claude': 4})), qs, prev))  # 4주 내내 나온 기록

    def test_dropped_question_leaves_prev(self):
        old = dict(self.old, prev={'q': ['a'], 'florists': ['f']})
        self.assertEqual(B.rotate(old, '2026-12-20', {'q': ['b']})['prev'], {'q': ['a']})

    def test_new_week_rotates(self):
        self.assertEqual(B.rotate(self.old, '2026-12-27', {'q': ['c']}), dict(week='2026-12-27', prevWeek='2026-12-20', now={'q': ['c']}, prev={'q': ['b']}))

    def test_same_week_keeps_prev(self):
        self.assertEqual(B.rotate(self.old, '2026-12-20', {'q': ['b', 'd']}), dict(self.old, now={'q': ['b', 'd']}))
        twice = B.rotate(B.rotate(self.old, '2026-12-27', {'q': ['c']}), '2026-12-27', {'q': ['c']})
        self.assertEqual(twice['prev'], {'q': ['b']})

    def test_skipped_week_or_first_run(self):
        self.assertIsNone(B.rotate(self.old, '2027-01-03', {}))
        self.assertIsNone(B.rotate(None, '2026-12-27', {}))


def said(name, ais, weeks=1, i='i1'):
    """브랜드 언급 하나와 그 4주 기록."""
    names = list(B.AI.values())[:ais]
    return dict(id=i, name=name, slug=i, models=names, texts=[(names[0], [f'{name} 은 자리가 넓어 쉬기 좋아요.'])] if names else []), {n: weeks for n in names}


def ask(slug, *es):
    return dict(slug=slug, weight={}, cells={e['id']: c for e, c in es}), {e['id']: e for e, _ in es}


def branch(i, brand, name=None):
    return X.Branch(i, brand, name or brand, 36.5, 127.2 + len(i) / 1000, '', '', '')


class Brand(unittest.TestCase):
    def test_three_ais_in_one_question(self):
        self.assertEqual(X.ranked([ask('q1', said('이디야', 2)), ask('q2', said('이디야', 2))])[0], {})
        self.assertIn('이디야커피', X.ranked([ask('q1', said('이디야', 3))])[0])

    def test_aliases_merge_without_adding(self):
        a, b = said('메가커피', 4, 3, 'a'), said('메가엠지씨커피', 3, 4, 'b')
        got, _ = X.ranked([ask('q1', a, b), ask('q2', said('메가커피', 3, 4, 'a'))])
        self.assertEqual(list(got), ['메가커피'])
        _, q, x = got['메가커피']
        self.assertEqual((q['slug'], len(x['models'])), ('q1', 4))
        self.assertEqual(sorted(q['cells'][x['id']].values()), [3, 4, 4, 4])  # 3 + 4 가 아니라 큰 쪽

    def test_most_ais_question_wins(self):
        got, _ = X.ranked([ask('q1', said('버거킹', 3, 4)), ask('q2', said('버거킹', 5, 1))])
        self.assertEqual(got['버거킹'][1]['slug'], 'q2')

    def test_excluded_and_unknown(self):
        got, unknown = X.ranked([ask('q1', said('두끼', 5, 4, 'a'), said('성심당', 5, 4, 'b'), said('새로운커피', 3, 4, 'c'), said('작은커피', 2, 4, 'd'))])
        self.assertEqual((got, unknown), ({}, ['새로운커피']))
        self.assertFalse(set(X.OUT) & set(X.SAID))
        for q in ('restaurant-brands-best-general', 'restaurant-brands-best-general-5', 'restaurant-brands-best-general-7', 'all-you-can-eat-meat-franchises'):
            self.assertNotIn(q, B.F.BRAND)  # 치킨, 족발, 창업, 무한리필

    def test_shop_name_and_kind(self):
        for name, kind, want in (('투썸플레이스판교', '카페', '투썸플레이스'), ('메가엠지씨커피', '카페', '메가커피'), ('한국맥도날드', '경양식', '맥도날드'), ('샐러디', '피자', '샐러디')):
            s = shop(name, kind)
            self.assertTrue(X.is_branch(s), name)
            self.assertEqual(X.brand_of(name)[0].name, want)
        for name, kind in (('스시로운', '일식 회/초밥'), ('샐러디아', '피자'), ('한솥밥', '백반/한정식'), ('아웃백딜리버리', '경양식'), ('투썸노래클럽', '일반 유흥 주점'), ('버거킹', '카페'),
                           ('우리동네이디야', '카페'), ('스타벅스캡슐무인카페', '카페'), ('신전떡볶이이수원지사', '김밥/만두/분식')):
            self.assertFalse(X.is_branch(shop(name, kind)), name)

    def test_labels(self):
        name = lambda n, br='': X.label(*X.brand_of(n), br)
        self.assertEqual(name('투썸플레이스판교', '역점'), '투썸플레이스 판교역점')
        self.assertEqual(name('파리바게뜨점', '마곡나루역'), '파리바게뜨 마곡나루역점')
        self.assertEqual(name('스타벅스', '용인고림DT'), '스타벅스 용인고림DT점')
        self.assertEqual(name('이디야커피'), '이디야커피')

    def test_same_address_once_and_moved_branch_dropped(self):
        a = shop('샐러디판교역점', '피자')
        self.assertEqual(len(X.branches([a, a._replace(lng=127.27), shop('샐러디', '피자', no='3', lng=127.2601)])), 1)
        self.assertEqual(X.branches([a, a._replace(addr='다른 길 1', lng=127.3)]), [])

    def test_nearest_branch_and_one_per_brand(self):
        tpl = {b: dict(ai=n, sum=1) for b, n in (('가', 6), ('나', 3), ('다', 6))}
        got = X.nearest([(300, branch('a', '가')), (100, branch('aa', '가')), (50, branch('b', '나')), (10, branch('c', '다'))], {'다'}, tpl)
        self.assertEqual([(m, b.brand) for m, b in got], [(100, '가'), (50, '나')])

    def test_limit_keeps_most_named(self):
        tpl = {str(i): dict(ai=6 if i == 12 else 3, sum=i) for i in range(13)}
        got = X.nearest([(i, branch('b' * (i + 1), str(i))) for i in range(13)], set(), tpl)
        self.assertEqual((len(got), got[0][1].brand, got[1][1].brand), (10, '12', '11'))

    def test_local_record_wins(self):
        tpl = {b: dict(ai=6, sum=9) for b in ('투썸플레이스', '이디야커피')}
        local = {'p': dict(id='p', name='투썸플레이스 어진점', lat=36.5, lng=127.0)}
        near, used = B.with_brands(local, [{'place': 'p', 'm': 90}], tpl, [(40, branch('t', '투썸플레이스')), (70, branch('ii', '이디야커피'))])
        self.assertEqual(near, [{'place': 'ii', 'm': 70}, {'place': 'p', 'm': 90}])
        same = branch('t', '투썸플레이스')  # 한 건물의 다른 가게는 좌표가 같다
        near, _ = B.with_brands({'p': dict(id='p', name='어진커피', lat=same.lat, lng=same.lng)}, [{'place': 'p', 'm': 40}], tpl, [(40, same)])
        self.assertEqual({n['place'] for n in near}, {'p', 't'})

    def test_brand_place(self):
        e, cells = said('이디야', 3, 4)
        q = dict(slug='cafes', weight={}, cells={'i1': cells}, answers=[(m, '- 이디야커피: 가맹점이 2,581개로 가장 많아요.\n- 이디야커피: 조용해서 잠깐 쉬기 좋아요.', [e]) for m in e['models']])
        got, _ = B.brand_places([q])
        p = B.branch_place(branch('b-1', '이디야커피', '이디야커피 어진점'), got)
        self.assertEqual((p['brand'], p['name'], p['cat'], p['ai'], p['sum'], p['fresh'], p['best']['quote']), ('이디야커피', '이디야커피 어진점', 'cafe', 3, 12, False, '조용해서 잠깐 쉬기 좋아요.'))
        self.assertTrue(p['entityUrl'].endswith('/e/i1') and p['questionUrl'].endswith('/q/cafes'))


class Files(unittest.TestCase):
    def test_split_keeps_every_station_and_place(self):
        d = dict(slug='etc-x', name='엑스 그 밖', week='w', places=[dict(id=f'p{i}', pad='가' * 200) for i in range(60)],
                 stations=[dict(id=f's{i}', lat=i, near=[{'place': f'p{i}', 'm': 1}]) for i in range(59)])
        with mock.patch.object(B, 'BIG', 9000):
            parts = B.split_file(d)
        self.assertEqual((parts[0]['slug'], parts[1]['slug']), ('etc-x', 'etc-x-2'))
        self.assertEqual(sorted(s['id'] for x in parts for s in x['stations']), sorted(s['id'] for s in d['stations']))
        self.assertEqual({p['id'] for x in parts for p in x['places']}, {p['id'] for p in d['places']})
        self.assertTrue(all(B.size_of(x) <= 9000 and {n['place'] for s in x['stations'] for n in s['near']} <= {p['id'] for p in x['places']} for x in parts))


class Visit(unittest.TestCase):
    def test_areas_and_nature_are_out(self):
        for types in ({'Q56061'}, {'Q486972'}, {'Q123705'}, {'Q8502'}, {'Q23442'}, {'Q40080'}, {'Q46169', 'Q22698'}, {'Q1656682'}, {'Q783794'}, set()):
            self.assertFalse(B.V.judge(types)[0], types)
        for types in ({'Q16560'}, {'Q33506'}, {'Q37654'}, {'Q22698'}, {'Q194195', 'Q783794'}):
            self.assertTrue(B.V.judge(types)[0], types)

    def test_reviewed_table(self):
        t = B.V.read_table()
        for n in ('안동', '송파', '전남', '명동', '강남', '한라산', '설악산 국립공원', '남이섬', '광안리 해수욕장', '에펠탑', '동대문', '서울 빛초롱 축제'):
            self.assertEqual(t[n]['use'], 'no', n)
        for n in ('경복궁', '종묘', '국립중앙박물관', '광장시장', 'N서울타워', '서울숲'):
            self.assertEqual(t[n]['use'], 'yes', n)

    def test_far_apart_names_are_not_guessed(self):
        up = {'Q1': {'Q22698'}, 'Q2': {'Q22698'}}
        self.assertFalse(B.V.find('어린이대공원', {'어린이대공원': {'Q1': (37.5, 127.0, '어린이대공원'), 'Q2': (35.2, 129.0, '어린이대공원')}}, up)[4])
        self.assertTrue(B.V.find('어린이대공원', {'어린이대공원': {'Q1': (37.5, 127.0, '어린이대공원'), 'Q2': (37.501, 127.0, '어린이대공원')}}, up)[4])

    def test_new_name_waits(self):
        q = dict(slug='v', weight={}, cells={'i1': {'Claude': 1}}, answers=[('Claude', '- 숲카페: 좋아요', [dict(id='i1', name='숲카페', slug='s')])])
        self.assertEqual(B.find_visits([q], {}, {}), ([], [], ['숲카페']))


class Fetch(unittest.TestCase):
    def test_brand_questions_are_fetched_but_not_compared(self):
        self.assertEqual(list(B.F.question_sets([], ['brand'])), [('brand', B.F.BRAND)])
        with tempfile.TemporaryDirectory() as d:
            with open(d + '/regions.json', 'w') as f:
                json.dump({'regions': []}, f)
            with mock.patch.object(B.F, 'CACHE', d), mock.patch.object(B.F, 'STATE', d + '/none'), mock.patch.object(B.F, 'genrank', side_effect=AssertionError), contextlib.redirect_stdout(io.StringIO()):
                B.F.fetch_prev(['brand'], False, '2026-12-27')

    def run_daily(self, published, state=None):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(d + '/src/data')
            with open(d + '/src/data/meta.json', 'w') as f:
                json.dump({'week': '2026-12-27'}, f)
            calls, out = [], d + '/gh'

            def genrank(path):
                calls.append(path)
                return json.dumps({'runs': [{'week_start': published, 'status': 'completed'}, {'week_start': '2027-01-10', 'status': 'running'}]}).encode(), {}
            with mock.patch.object(B.F, 'ROOT', d), mock.patch.object(B.F, 'genrank', genrank), mock.patch.dict(os.environ, GITHUB_OUTPUT=out), \
                    mock.patch.object(B.F, 'fetch_answers') as ans, mock.patch.object(B.F, 'fetch_prev'), contextlib.redirect_stdout(io.StringIO()) as text:
                B.F.fetch_new_week(['cafe'], False)
            with open(out) as f:
                return calls, ans.called, f.read(), text.getvalue()

    def test_no_new_week_is_one_call(self):
        calls, answered, out, text = self.run_daily('2026-12-27')
        self.assertEqual((len(calls), answered, out), (1, False, 'new=false\n'))
        self.assertIn('no new week', text)

    def test_new_week_fetches(self):
        _, answered, out, _ = self.run_daily('2027-01-03')
        self.assertEqual((answered, out), (True, 'new=true\n'))


class Tally(unittest.TestCase):
    def test_one_question_only(self):
        e = dict(id='i', name='가', slug='g', models=['Claude'], texts=[])
        a = dict(slug='a', trials=dict.fromkeys(B.AI.values(), 4), cells={'i': {'Claude': 4, 'Gemini': 3}})
        b = dict(slug='b', trials=dict.fromkeys(B.AI.values(), 1), cells={'i': {'Claude': 1}})
        top, by, of = B.tally([(b, e), (a, e)])
        self.assertEqual((top[0]['slug'], by, sum(of)), ('a', [4, 3, 0, 0, 0, 0], 24))
        self.assertEqual(sum(B.tally([(b, e)])[2]), 6)  # 새 질문은 물은 만큼만 센다


if __name__ == '__main__':
    unittest.main()
