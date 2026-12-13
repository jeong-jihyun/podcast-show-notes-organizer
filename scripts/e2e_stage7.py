import time, subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
def login(ctx, email):
    pg=ctx.new_page(); pg.goto(B+"/login"); pg.fill("#email",email); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle"); return pg
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    A=b.new_context(viewport={"width":390,"height":844}, permissions=["clipboard-read","clipboard-write"])
    pg=login(A,"owner7@example.com")
    t=pg.inner_text("body"); ok("쇼노트함은 이렇게 써요" in t and "새 녹음" in t and "서식" in t and "발행용" not in pg.inner_text("nav.tabbar"),"첫 화면 3칸 안내·하단 탭 개편")
    pg.click("text=샘플로 먼저 보기"); pg.wait_for_url(re.compile(r"/episodes/\d+$"), timeout=30000); pg.wait_for_selector("#summary"); time.sleep(1)
    sid=pg.url.rsplit("/",1)[1]; t=pg.inner_text("main")
    ok(all(x in t for x in ["발행용 텍스트","요약","챕터","언급된 링크","옮긴 글"]),"회차 한 화면에 5개 칸")
    ok("쉬운 보기" in t and "자세히 고치기" in t,"쉬운 보기/자세히 고치기 전환")
    ok(pg.locator("#summary select").count()==1,"쉬운 보기: 근거 없는 문장에만 근거 고르기 표시 ("+str(pg.locator("#summary select").count())+")")
    ok("스포티파이 ✓" in t and "유튜브 ✓" in t,"챕터: 유튜브·스포티파이 점검 표시")
    pg.click("#summary .copy-btn"); time.sleep(0.5); clip=pg.evaluate("navigator.clipboard.readText()")
    ok("단골" in clip and "두 배" not in clip,"요약 칸 복사(확인한 문장만)")
    pg.locator("#summary details.help summary").click(); time.sleep(0.2); ok("근거 시각" in pg.inner_text("#summary details.help"),"도움말(?) 열림")
    pg.locator("#summary details.help summary").click()
    pg.click("text=자세히 고치기"); time.sleep(0.5)
    ok(pg.locator("#summary select").count()==7,"자세히 고치기: 모든 문장에 근거 고르기 ("+str(pg.locator("#summary select").count())+")")
    ok(pg.locator("#chapters .edit-row").count()==5,"자세히 고치기: 챕터 편집 칸")
    pg.reload(); pg.wait_for_selector("#summary"); time.sleep(0.6)
    ok(pg.locator("#summary select").count()==7,"보기 방식 기억(새로 고침 후에도)")
    pg.click("text=쉬운 보기"); time.sleep(0.3)
    pg.screenshot(path="/home/claude/shots/s7-episode-m.png",full_page=True)
    pg.click("#publish button:has-text('팟캐스트 앱용 복사')"); time.sleep(1)
    ok(psql(f"select status from episodes where id={sid}")=="copied","발행용 복사 → 복사함")
    pg.goto(f"{B}/episodes/{sid}/notes"); time.sleep(1); ok(re.search(rf"/episodes/{sid}$",pg.url.split("#")[0]) is not None,"예전 주소(/notes) → 회차 한 화면")
    pg.goto(B+"/template"); ok("머리말" in pg.inner_text("main"),"서식 탭")
    # 요금제·초대
    pg.goto(B+"/my"); t=pg.inner_text("main"); ok("공동 진행자 초대는 프로 요금제" in t,"무료: 초대 막힘 안내")
    pg.click("button.plan:has-text('프로')"); pg.click("button:has-text('바꾸기')"); pg.wait_for_selector("text=요금제를 바꿨어요"); time.sleep(0.5)
    ok(psql("select plan from users where email='owner7@example.com'")=="pro","모의 요금제 → 프로")
    pg.goto(B+"/"); ok("300" in pg.inner_text(".hero"),"남은 분량 300분 반영")
    pg.goto(B+"/my"); pg.fill("input[type=email]","cohost7@example.com"); pg.click("button:has-text('초대')"); pg.wait_for_selector("text=초대 메일을 보냈어요")
    ok("cohost7@example.com" in open("/tmp/last-invite.txt").read(),"초대 메일 발송")
    # 공동 진행자 로그인
    Bc=b.new_context(viewport={"width":390,"height":844}); pb=login(Bc,"cohost7@example.com")
    ok(psql("select status from members where email='cohost7@example.com'")=="joined","초대받은 사람 로그인 → 함께하는 중")
    pb.goto(B+"/episodes"); ok("작은 가게의 첫 1년" in pb.inner_text("main"),"공동 진행자 목록에 초대한 사람 회차")
    pb.goto(f"{B}/episodes/{sid}"); pb.wait_for_selector("#summary"); ok("owner7@example.com 님의 프로그램" in pb.inner_text("main"),"공동 진행자 안내")
    lid=psql(f"select id from note_lines where episode_id={sid} and not confirmed and evidence_sec is not null limit 1")
    r=pb.request.patch(f"{B}/api/episodes/{sid}/notes",data={"op":"confirm","lineId":int(lid),"confirmed":True}); ok(r.status==200,"공동 진행자가 문장 확인 가능")
    r=pb.request.delete(f"{B}/api/episodes/{sid}"); ok(r.status==404,"공동 진행자는 회차 지우기 불가")
    ok("회차 데이터 지우기" not in pb.inner_text("main"),"공동 진행자 화면엔 지우기 버튼 없음")
    # 남의 회차 접근 차단
    Cc=b.new_context(); pc=login(Cc,"stranger7@example.com"); r=pc.request.get(f"{B}/api/episodes/{sid}/progress"); ok(r.status==404,"초대 안 된 사람은 접근 불가")
    # 회차 지우기
    r=pg.request.post(B+"/api/episodes",data={"title":"지울 회차","source":"script","script":{"text":"가"*120,"format":"paste"}}); did=r.json()["data"]["id"]
    pg.goto(f"{B}/episodes/{did}"); pg.click("text=이 회차 데이터 지우기"); pg.fill("#del-confirm","지우기"); pg.click("button:has-text('영구히 지우기')")
    pg.wait_for_url("**/episodes?deleted=*", timeout=20000); ok(psql(f"select count(*) from episodes where id={did}")=="0","회차 데이터 지우기(입력 확인 후)")
    for w,tag in [(344,"fold-cover"),(673,"fold-open"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900})
        for path,name in [(f"/episodes/{sid}","episode"),("/my","my"),("/","home")]:
            pg.goto(B+path); time.sleep(0.8)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: ok(False,f"{name} {tag} 가로 스크롤 {sw}")
            pg.screenshot(path=f"/home/claude/shots/s7-{name}-{tag}.png",full_page=True)
    ok(True,"폭 점검 끝")
    b.close()
