import time, subprocess, re, json
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
SCRIPT="진행자: 안녕하세요, 오늘은 작은 가게를 1년 동안 꾸린 이야기를 들어 봅니다. 게스트를 모셨어요.\n\n게스트: 반갑습니다. 처음 1년은 숫자를 매일 보는 습관을 들이는 게 가장 어려웠어요.\n\n진행자: 다음 주에는 두 번째 해 계획을 이야기해 볼게요. 고맙습니다.\n"*3
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},accept_downloads=True); pg=ctx.new_page()
    em=f"re{int(time.time())}@example.com"
    pg.goto(B+"/login"); pg.fill("#email",em); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    uid=psql(f"select id from users where email='{em}'")
    pg.goto(B+"/"); ok(pg.locator(".home-hero").count()==1 and pg.locator(".start-grid .type-card").count()==3,"홈: 한 줄 약속 + 시작 카드 3개")
    pg.screenshot(path="/home/claude/shots/rd-home-m.png",full_page=True)
    pg.goto(B+"/episodes/new"); ok(pg.locator(".type-pick .type-card").count()==3 and pg.locator("#title").count()==0,"새 에피소드: 먼저 카드 3개만 보임")
    pg.screenshot(path="/home/claude/shots/rd-new-pick-m.png",full_page=True)
    pg.click(".type-card:has-text('대본(글)')"); ok(pg.locator(".type-chosen:has-text('대본(글)')").count()==1 and pg.locator("#script").count()==1 and pg.locator("text=녹음 파일 고르기").count()==0,"대본 고르면 대본 칸만")
    pg.click(".type-chosen button:has-text('바꾸기')"); ok(pg.locator(".type-pick").count()==1,"바꾸기로 다시 고르기")
    pg.click(".type-card:has-text('대본(글)')")
    pg.fill("#title","작은 가게 1년"); pg.fill("#hosts","진행자"); pg.fill("#script",SCRIPT)
    pg.click("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"), timeout=60000); eid=re.search(r"/episodes/(\d+)",pg.url).group(1)
    for _ in range(60):
        if psql(f"select coalesce(draft_state,'') from episodes where id={eid}")=="done": break
        time.sleep(1)
    pg.goto(B+f"/episodes/{eid}"); pg.wait_for_selector(".ep-tabs")
    tabs=pg.locator(".ep-tabs button").all_inner_texts(); ok([re.sub(r"\d.*","",t).strip() for t in tabs]==["발행","요약","챕터","링크","원문"],"탭 5개: "+" · ".join(tabs))
    ok(pg.locator(".ep-tabs button.on").inner_text().startswith("발행"),"처음엔 발행 탭")
    ok(pg.locator(".next-step").count()==1,"지금 할 일 한 줄: "+pg.locator(".next-step span").first.inner_text())
    ok(pg.locator("text=프로에서 없애기").count()==1,"무료: 발행 글 끝 문구 안내")
    ok(pg.locator("#download a.locked").count()==3,"무료: 워드·PDF·엑셀 잠금")
    with pg.expect_download() as d: pg.click("#download a[href*='fmt=md']")
    ok(d.value.suggested_filename.endswith(".md"),"무료: 마크다운 내려받기")
    r=pg.request.get(B+f"/api/episodes/{eid}/export?fmt=docx"); ok(r.status==402,"무료: 워드 요청은 서버도 막음")
    pg.screenshot(path="/home/claude/shots/rd-ep-publish-m.png",full_page=True)
    pg.click(".ep-tabs button:has-text('요약')"); ok("#summary" in pg.url and pg.locator(".acts button.yes, .acts button.done").count()>0,"요약 탭: 확인 버튼")
    pg.click(".edit-btn"); ok(pg.locator(".edit-btn.on").count()==1,"요약 고치기 켜짐")
    pg.click(".ep-tabs button:has-text('링크')"); ok(pg.locator("input[aria-label='주소']").count()==0,"링크 탭: 보기 모드는 글로만")
    pg.click(".edit-btn"); ok(pg.locator("input[aria-label='주소']").count()>0 or pg.locator("text=언급된 링크가 없어요").count()>0,"링크 고치기 → 입력 칸")
    pg.click(".ep-tabs button:has-text('원문')"); ok(pg.locator(".tr-list .tr").count()>0 and pg.locator("select.who").count()==0,"원문 탭: 보기 모드")
    pg.screenshot(path="/home/claude/shots/rd-ep-summary-m.png",full_page=True)
    # 샘플: 잠금
    pg.goto(B+"/episodes?sample=1"); ok(pg.locator(".sample-list button").count()==3,"샘플 둘러보기 바로 열림")
    pg.click(".sample-list button:has-text('인터뷰')"); pg.wait_for_url(re.compile(r"/episodes/\d+$"), timeout=30000); pg.wait_for_selector(".ep-tabs")
    sid=re.search(r"/episodes/(\d+)",pg.url).group(1)
    ok(pg.locator(".next-step.locked").count()==1,"샘플: 둘러보기 전용 안내")
    ok(pg.locator(".ep-tabs button").count()==6,"샘플: 기획 탭까지 6개")
    for t in ["요약","챕터","링크","원문","기획"]:
        pg.click(f".ep-tabs button:has-text('{t}')"); time.sleep(0.2)
        if pg.locator(".edit-btn, .acts, input.input:not([aria-label='옮긴 글에서 찾기']), select.who, button:has-text('다시 정리')").count(): ok(False,f"샘플 {t} 탭에 고치기 요소가 보임")
    ok(True,"샘플: 모든 탭에 고치기 버튼 없음")
    r=pg.request.patch(B+f"/api/episodes/{sid}/notes",data=json.dumps({"op":"confirmAll"}),headers={"content-type":"application/json"}); ok(r.status==409,"샘플: 서버도 고치기 거부")
    pg.screenshot(path="/home/claude/shots/rd-sample-m.png",full_page=True)
    # 기획 정리 월 2번
    import os; os.makedirs("/tmp/planfiles",exist_ok=True)
    codes=[]
    for i in range(3):
        nr=pg.request.post(B+"/api/episodes",data=json.dumps({"title":f"기획 {i}","number":10+i,"hosts":["진행자"],"guests":[],"source":"plan"}),headers={"content-type":"application/json"})
        nid=nr.json()["data"]["id"]; pn=f"plan/{uid}/{nid}/file-1.txt"; open("/tmp/planfiles/"+pn.replace("/","_"),"w").write("진행자: 안녕하세요\n장면1 오프닝")
        rr=pg.request.post(B+f"/api/episodes/{nid}/plan",data=json.dumps({"files":[{"pathname":pn,"name":"a.txt","size":30}]}),headers={"content-type":"application/json"}); codes.append(rr.status)
    ok(codes==[202,202,402],f"무료: 기획 정리 월 2번 ({codes})")
    # 프로로 바꾸면 풀림
    pg.request.post(B+"/api/plan",data=json.dumps({"plan":"pro"}),headers={"content-type":"application/json"})
    r=pg.request.get(B+f"/api/episodes/{eid}/export?fmt=docx"); ok(r.status==200,"프로: 워드 내려받기")
    pg.goto(B+f"/episodes/{eid}"); ok(pg.locator("#download a.locked").count()==0 and pg.locator("text=프로에서 없애기").count()==0,"프로: 잠금·문구 없음")
    pg.goto(B+"/my#plans"); ok(pg.locator(".plan-table tbody tr").count()==6,"내 정보: 요금제 비교표")
    pg.screenshot(path="/home/claude/shots/rd-my-m.png",full_page=True)
    for w,tag in [(344,"fold"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900})
        for path,name in [("/","home"),("/episodes/new","new"),(f"/episodes/{eid}","ep"),(f"/episodes/{sid}","sample")]:
            pg.goto(B+path); time.sleep(0.7); sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: ok(False,f"{name} {tag} 가로 스크롤 {sw}")
            pg.screenshot(path=f"/home/claude/shots/rd-{name}-{tag}.png",full_page=True)
    ok(True,"폭 점검 끝")
    b.close()
