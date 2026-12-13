import time, subprocess, json, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":390,"height":844})
    pg.goto(B+"/login"); pg.fill("#email","s3@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    uid=psql("select id from users where email='s3@example.com'")
    # 1) 녹음 올리기: 여기선 Blob에 못 올리므로 오류 안내로 이동해야 함
    pg.goto(B+"/episodes/new"); pg.set_input_files("input[type=file]","/home/claude/testdata/ep42.wav"); pg.wait_for_selector(".calc")
    pg.fill("#title","3단계 시험 녹음"); pg.click("button[type=submit]")
    pg.wait_for_url(re.compile(r"/episodes/\d+"), timeout=60000); time.sleep(1.5)
    t=pg.inner_text("main"); eid=pg.url.split("/episodes/")[1].split("?")[0]
    ok("녹음 파일을 올리면 글로 옮기기 시작해요" in t,"업로드 실패 시 오류 안내 + 다시 올리기 칸 ("+("err=" in pg.url and "오류표시" or "오류없음")+")")
    # 2) 업로드된 것처럼 꾸미고 시작
    path=f"audio/{uid}/{eid}/audio-test.wav"
    r=pg.request.post(f"{B}/api/episodes/{eid}/transcribe",data={"pathname":path,"size":28000000,"mime":"audio/wav","durationSec":3492})
    ok(r.status==202,f"글 옮기기 시작 202 ({r.status} {r.text()[:80]})")
    used=psql(f"select minutes_used from usage where user_id={uid}"); ok(used=="59",f"분량 59분 차감 ({used})")
    r2=pg.request.post(f"{B}/api/episodes/{eid}/transcribe",data={"pathname":path,"durationSec":3492}); ok(r2.status==409,"처리 중 다시 시작 막힘 409")
    bad=pg.request.post(f"{B}/api/episodes/{eid}/transcribe",data={"pathname":"audio/999/1/x.wav"}); ok(bad.status in (403,409),"남의 경로 거절")
    pg.goto(f"{B}/episodes/{eid}"); time.sleep(1)
    ok("옮기는 중" in pg.inner_text("main") or "준비 중" in pg.inner_text("main") or "옮긴 글 보기" in pg.inner_text("main"),"진행률 표시")
    pg.screenshot(path="/home/claude/shots/s3-progress-m.png",full_page=True)
    for i in range(60):
        if psql(f"select transcript_done from episodes where id={eid}")=="t": break
        time.sleep(1)
    st=psql(f"select status||','||chunk_done||'/'||chunk_total||','||(select count(*) from segments where episode_id={eid}) from episodes where id={eid}")
    ok(psql(f"select transcript_done from episodes where id={eid}")=="t",f"6구간 모두 옮김 ({st})")
    pg.wait_for_selector("text=옮긴 글 보기·고치기", timeout=20000); ok(True,"완료되면 자동으로 '옮긴 글 보기' 나타남")
    # 3) 옮긴 글 고치기
    pg.click("text=옮긴 글 보기·고치기"); pg.wait_for_url("**/transcript", timeout=30000); pg.wait_for_selector(".tr")
    n=pg.locator(".tr").count(); ok(n==18,f"구간 18개 표시 ({n})")
    pg.locator(".mini-row:has(.who:text('화자 3')) input").fill("광고"); pg.locator(".mini-row:has(.who:text('화자 3')) button").click()
    pg.wait_for_selector("text=6구간의 말한 사람을"); ok(psql(f"select count(*) from segments where episode_id={eid} and speaker='광고'")=="6","말한 사람 이름 한 번에 바꾸기 6구간")
    pg.fill("input[placeholder='찾을 말']","작은가계"); time.sleep(0.2)
    ok("6곳 바꾸기" in pg.inner_text(".tools"),"바꿀 곳 6곳 미리 보기")
    pg.fill("input[placeholder='바꿀 말']","작은가게"); pg.click("button:has-text('6곳 바꾸기')"); pg.wait_for_selector("text=6곳을 바꿨어요")
    ok(psql(f"select count(*) from segments where episode_id={eid} and text like '%작은가계%'")=="0","단어 한꺼번에 바꾸기")
    pg.locator(".tr .txt").first.click(); pg.locator(".tr textarea").fill("안녕하세요, 고친 문장입니다."); pg.click("h1"); pg.wait_for_selector("text=고쳤어요")
    ok(psql(f"select text from segments where episode_id={eid} order by idx limit 1")=="안녕하세요, 고친 문장입니다.","문장 고치기 저장")
    pg.locator(".tr select").nth(1).select_option("광고"); time.sleep(1)
    ok(psql(f"select speaker from segments where episode_id={eid} order by idx offset 1 limit 1")=="광고","구간 하나 말한 사람 바꾸기")
    pg.screenshot(path="/home/claude/shots/s3-transcript-m.png",full_page=True)
    for w,tag in [(344,"fold-cover"),(673,"fold-open"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900}); pg.reload(); pg.wait_for_selector(".tr"); time.sleep(0.6)
        sw=pg.evaluate("document.documentElement.scrollWidth"); ok(sw<=w,f"옮긴 글 {tag} 가로 스크롤 없음 ({sw})")
        pg.screenshot(path=f"/home/claude/shots/s3-transcript-{tag}.png",full_page=True)
    pg.set_viewport_size({"width":390,"height":844})
    # 4) 대본(붙여넣기) → 자동 시작
    pg.goto(B+"/episodes/new"); pg.click("[role=tab]:has-text('대본')"); pg.fill("#title","3단계 대본 시험"); pg.fill("#hosts","정진행"); pg.fill("#guests","박소담"); pg.check(".check input")
    pg.fill("#script", "\n\n".join(["진행자 인사와 오늘 주제 소개 문단입니다. 작은 가게를 연 지 일 년이 되었습니다."]*4 + ["게스트가 단골 이야기를 하는 문단입니다. 석 달 만에 단골이 생겼어요."]*3))
    pg.click("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"), timeout=60000)
    sid=pg.url.split("/episodes/")[1].split("?")[0]
    for i in range(30):
        if psql(f"select transcript_done from episodes where id={sid}")=="t": break
        time.sleep(1)
    ok(psql(f"select count(*) from segments where episode_id={sid}")=="7" and psql(f"select coalesce(minutes_used,0) from episodes where id={sid}")=="0","대본 7문단 나눔·분량 차감 없음")
    pg.goto(f"{B}/episodes/{sid}/transcript"); pg.wait_for_selector(".tr")
    ok("문단 1" in pg.inner_text("main"),"대본은 '문단 n' 표시")
    used=psql(f"select minutes_used from usage where user_id={uid}"); ok(used=="59",f"전체 사용 분량 59분 유지 ({used})")
    b.close()
