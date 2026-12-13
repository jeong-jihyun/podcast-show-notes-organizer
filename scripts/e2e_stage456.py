import time, subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
def until(q, want, sec=60):
    for _ in range(sec):
        if psql(q)==want: return True
        time.sleep(1)
    return False
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844}, permissions=["clipboard-read","clipboard-write"])
    pg=ctx.new_page()
    pg.goto(B+"/login"); pg.fill("#email","full@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    uid=psql("select id from users where email='full@example.com'")
    r=pg.request.post(B+"/api/episodes",data={"title":"끝까지 시험","number":7,"hosts":["정진행"],"guests":["박소담"],"guestConsent":True,"source":"audio","audio":{"fileName":"ep.m4a","durationSec":1800}})
    eid=r.json()["data"]["id"]
    r=pg.request.post(f"{B}/api/episodes/{eid}/transcribe",data={"pathname":f"audio/{uid}/{eid}/a.m4a","durationSec":1800}); ok(r.status==202,"글 옮기기 시작")
    ok(until(f"select status from episodes where id={eid}","drafted",90),"글 옮기기 → 초안까지 자동으로 이어짐 (drafted)")
    ok(psql(f"select count(*) from note_lines where episode_id={eid}")=="3" and psql(f"select count(*) from chapters where episode_id={eid}")=="3","요약 3문장·챕터 3개 생성")
    ok(psql(f"select count(*) from note_lines where episode_id={eid} and evidence_sec is null")=="1","근거 없는 문장 1개 표시")
    ok(psql(f"select min(start_sec) from chapters where episode_id={eid}")=="0","첫 챕터 00:00")
    # 자세히 화면 작업 카드
    pg.goto(f"{B}/episodes/{eid}"); time.sleep(1); t=pg.inner_text("main")
    ok("초안 확인" in t and "0/3문장 확인" in t and "발행용 텍스트" in t,"자세히: 작업 카드 4개")
    pg.screenshot(path="/home/claude/shots/f-detail-m.png",full_page=True)
    # 초안 확인
    pg.goto(f"{B}/episodes/{eid}/notes"); pg.wait_for_selector(".note-card")
    ok("말했습니다" in pg.inner_text("main"),"말투: 격식체 반영")
    r=pg.request.patch(f"{B}/api/episodes/{eid}/notes",data={"op":"confirm","lineId":int(psql(f"select id from note_lines where episode_id={eid} and evidence_sec is null")),"confirmed":True})
    ok(r.status==422,"근거 없는 문장은 확인 불가 422")
    pg.locator(".note-card .yes").first.click(); time.sleep(1)
    ok(psql(f"select status from episodes where id={eid}")=="reviewing","한 문장 확인 → 확인 대기(reviewing)")
    noev=pg.locator(".note-card.noev select"); opts=noev.locator("option").all(); noev.select_option(index=1); time.sleep(1)
    ok(psql(f"select count(*) from note_lines where episode_id={eid} and evidence_sec is null")=="0","근거 시각 골라 붙이기")
    pg.locator(".note-card .text").nth(1).click(); pg.locator(".note-card textarea").fill("진행자는 질문을 이어 갔습니다."); pg.click("h1"); time.sleep(1)
    ok(psql(f"select count(*) from note_lines where episode_id={eid} and text='진행자는 질문을 이어 갔습니다.'")=="1","문장 고치기")
    pg.click("button:has-text('근거 있는 문장 모두 확인')"); time.sleep(1)
    ok(psql(f"select status from episodes where id={eid}")=="confirmed","모두 확인 → 확인 완료(confirmed)")
    pg.screenshot(path="/home/claude/shots/f-notes-m.png",full_page=True)
    # 챕터·링크
    pg.click("a:has-text('다음: 챕터·링크')"); pg.wait_for_url("**/chapters"); pg.wait_for_selector(".edit-row")
    pg.click("button:has-text('챕터 넣기')"); rows=pg.locator(".edit-row"); n=rows.count()
    rows.nth(n-1).locator("input").nth(0).fill("0:05"); rows.nth(n-1).locator("input").nth(1).fill("짧은 챕터"); time.sleep(0.3)
    ok("10초 이상이어야 해요" in pg.inner_text("main"),"짧은 챕터 바로 경고")
    rows.nth(n-1).locator("input").nth(0).fill("25:00"); pg.click("button:has-text('챕터 저장')"); pg.wait_for_selector("text=저장")
    time.sleep(0.8); ok(psql(f"select count(*) from chapters where episode_id={eid}")=="4","챕터 저장 4개")
    lr=pg.locator(".link-row").first; lr.locator("input.input").nth(1).fill("guide.example.com")
    time.sleep(0.2); ok("주소 형식을 확인해 주세요" in pg.inner_text("main"),"주소 형식 오류 표시")
    lr.locator("input.input").nth(1).fill("https://guide.example.com"); lr.locator("input[type=checkbox]").check()
    pg.click("button:has-text('링크 넣기')"); nl=pg.locator(".link-row").nth(1); nl.locator("input.input").nth(0).fill("빈 링크")
    pg.click("button:has-text('링크 저장')"); time.sleep(1)
    ok(psql(f"select count(*) from links where episode_id={eid} and sponsored and url='https://guide.example.com'")=="1","링크 주소·협찬 저장")
    pg.click("button:has-text('링크가 열리는지 확인')"); time.sleep(3)
    ok(psql(f"select reachable from links where episode_id={eid} and url<>''") in ("f","t"),"열림 확인 결과 저장 ("+psql(f"select reachable from links where episode_id={eid} and url<>''")+")")
    pg.screenshot(path="/home/claude/shots/f-chapters-m.png",full_page=True)
    # 발행용
    pg.click("a:has-text('다음: 발행용 텍스트')"); pg.wait_for_url("**/publish"); pg.wait_for_selector(".pub-box")
    pod=pg.inner_text(".pub-box"); pg.click("[role=tab]:has-text('유튜브')"); time.sleep(0.3); yt=pg.inner_text(".pub-box")
    ok(pod!=yt and "타임라인" in pod and "챕터\n00:00" in yt,"팟캐스트 앱·유튜브 텍스트가 다름")
    ok("[광고] 작은가게 회계 안내" in yt,"협찬 링크 [광고]")
    ok("주소가 비어 있는 링크는 빠졌어요: 빈 링크" in pg.inner_text("main"),"빈 링크 경고")
    pg.click("[role=tab]:has-text('블로그')"); time.sleep(0.3); bl=pg.inner_text(".pub-box")
    ok("# EP.7 끝까지 시험" in bl and "](https://guide.example.com)" in bl,"블로그: 제목·마크다운 링크")
    pg.click("button:has-text('블로그·뉴스레터용 복사')"); time.sleep(1.2)
    ok(psql(f"select status from episodes where id={eid}")=="copied","복사 → 복사함(copied)")
    clip=pg.evaluate("navigator.clipboard.readText()"); ok(clip==bl,"클립보드에 그대로 복사")
    pg.screenshot(path="/home/claude/shots/f-publish-m.png",full_page=True)
    # 서식
    pg.goto(B+"/publish/template"); pg.fill("#header","작은 가게 이야기 · 매주 목요일"); pg.fill("#tags","#작은가게 자영업"); pg.click("button:has-text('해요체')")
    pg.click("button:has-text('서식 저장')"); pg.wait_for_selector("text=서식을 저장했어요")
    pg.goto(f"{B}/episodes/{eid}/publish"); pg.wait_for_selector(".pub-box"); t=pg.inner_text(".pub-box")
    ok(t.startswith("작은 가게 이야기 · 매주 목요일") and "#작은가게 #자영업" in t,"서식(머리말·해시태그) 반영")
    ok(psql(f"select tone from templates where user_id={uid}")=="casual","말투 해요체 저장")
    # 탭 목록
    pg.goto(B+"/notes"); ok("끝까지 시험" in pg.inner_text("main"),"쇼노트 탭 목록")
    pg.goto(B+"/publish"); ok("복사함" in pg.inner_text("main"),"발행용 탭 목록")
    # 샘플도 새 화면에서 동작
    pg.goto(B+"/episodes"); pg.click("text=샘플 에피소드로 과정 둘러보기"); pg.wait_for_url(re.compile(r"/episodes/\d+$"), timeout=30000)
    sid=pg.url.rsplit("/",1)[1]; pg.goto(f"{B}/episodes/{sid}/publish"); pg.wait_for_selector(".pub-box")
    ok("열리지 않는 링크가 있어요: 작은가게 회계 안내" in pg.inner_text("main"),"샘플: 안 열리는 링크 경고")
    for w,tag in [(344,"fold-cover"),(673,"fold-open"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900})
        for path,name in [(f"/episodes/{eid}/notes","notes"),(f"/episodes/{eid}/chapters","chapters"),(f"/episodes/{eid}/publish","publish"),(f"/episodes/{eid}","detail")]:
            pg.goto(B+path); time.sleep(0.8)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: ok(False,f"{name} {tag} 가로 스크롤 {sw}")
            pg.screenshot(path=f"/home/claude/shots/f-{name}-{tag}.png",full_page=True)
    ok(True,"폴더블·PC 폭 점검 끝")
    b.close()
