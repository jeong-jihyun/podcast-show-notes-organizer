# 사용자 흐름 따라가며 불편 찾기 (터치 기기 흉내)
import time, re, json, subprocess
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; OUT="/home/claude/ux"
issues=[]
def note(where, what): issues.append(f"[{where}] {what}"); print("ISSUE", where, what, flush=True)
AUDIT_JS = r"""
() => {
  const vw = innerWidth, out = [];
  const vis = e => { const r=e.getBoundingClientRect(); const s=getComputedStyle(e); return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'; };
  for (const e of document.querySelectorAll('a,button,input,select,textarea,[role=button],[role=tab]')) {
    if (!vis(e)) continue; const r=e.getBoundingClientRect();
    const label=(e.innerText||e.getAttribute('aria-label')||e.placeholder||e.name||e.tagName).trim().slice(0,30);
    if ((r.height<36 || r.width<36) && !e.closest('.ep-tabs') && e.type!=='checkbox' && e.type!=='radio') out.push(`작은 터치 영역 ${Math.round(r.width)}x${Math.round(r.height)}: ${label}`);
  }
  for (const e of document.querySelectorAll('body *')) { if(!vis(e)) continue; const r=e.getBoundingClientRect(); if (r.right>vw+1 && getComputedStyle(e).position!=='fixed' && !e.closest('.ep-tabs,.dl-grid,pre')) { out.push(`화면 밖으로 넘침 (${Math.round(r.right)}>${vw}): ${e.tagName}.${e.className}`); break; } }
  const t=document.body.innerText; const m=t.match(/(Error|undefined|null|NaN|Failed|Exception|\[object)/); if(m) out.push('화면에 개발용 글자: '+m[0]);
  for (const e of document.querySelectorAll('input,textarea,select')) { if(!vis(e)) continue; const fs=parseFloat(getComputedStyle(e).fontSize); if(fs<16) { out.push(`입력칸 글자 ${fs}px(아이폰에서 확대됨): ${e.id||e.name}`); break; } }
  return out;
}"""
def audit(pg, name):
    for x in pg.evaluate(AUDIT_JS): note(name, x)
    pg.screenshot(path=f"{OUT}/{name}.png", full_page=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for vw,vh,tag in [(390,844,"m")]:
        ctx=b.new_context(viewport={"width":vw,"height":vh},has_touch=True,is_mobile=True,device_scale_factor=2,accept_downloads=True,locale="ko-KR")
        pg=ctx.new_page(); errs=[]
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" and "jsdelivr" not in m.text and "Failed to load resource" not in m.text else None)
        pg.on("pageerror", lambda e: errs.append(str(e)))
        # 1 첫 방문
        pg.goto(B+"/"); pg.wait_for_load_state("networkidle")
        if "/login" not in pg.url: note("첫방문","로그인 화면으로 안 감")
        audit(pg,f"01-login-{tag}")
        # 빈 메일로 / 잘못된 메일
        pg.fill("#email","abc"); pg.tap("button:has-text('로그인 번호 받기')"); time.sleep(1)
        if not pg.locator(".ferr").count(): note("로그인","잘못된 메일 형식에 안내 없음")
        em=f"ux{int(time.time())}@example.com"
        pg.fill("#email",em); pg.tap("button:has-text('로그인 번호 받기')"); pg.wait_for_selector("#code")
        audit(pg,f"02-code-{tag}")
        code=open("/tmp/last-login-code.txt").read().strip()
        pg.fill("#code",code); pg.wait_for_url(B+"/welcome",timeout=20000); audit(pg,f"02b-welcome-{tag}")
        pg.tap("button:has-text('동의하고 시작하기')"); time.sleep(0.5)
        if not pg.locator(".ferr").count(): note("동의","동의 없이 시작 눌러도 안내 없음")
        pg.locator(".agree-all").tap(); pg.fill("#name","지현"); pg.tap("button:has-text('동의하고 시작하기')")
        pg.wait_for_url(B+"/",timeout=20000); pg.wait_for_load_state("networkidle")
        audit(pg,f"03-home-{tag}")
        # 새로고침해도 로그인 유지
        pg.reload(); 
        if "/login" in pg.url: note("유지","새로고침하면 로그아웃됨")
        # 에피소드 빈 목록
        pg.locator("nav a:visible", has_text="에피소드").first.tap(); pg.wait_for_load_state("networkidle"); audit(pg,f"04-episodes-empty-{tag}")
        # 새로 만들기 → 녹음 → 빈 제출
        pg.locator("nav a:visible", has_text="새로 만들기").first.tap(); pg.wait_for_selector(".type-pick"); audit(pg,f"05-new-pick-{tag}")
        pg.tap(".type-card:has-text('녹음 파일')"); time.sleep(0.5); audit(pg,f"06-new-audio-{tag}")
        pg.tap("button[type=submit]"); time.sleep(0.6)
        errs_shown=pg.locator(".ferr").all_inner_texts(); print("audio empty submit msgs:",errs_shown)
        if not errs_shown: note("녹음","빈 칸 제출 시 안내 없음")
        audit(pg,f"07-new-audio-errors-{tag}")
        # 뒤로가기: 카드 고르기 화면으로?
        pg.go_back(); time.sleep(0.8); print("after back url:",pg.url, "pick:",pg.locator(".type-pick").count())
        if pg.locator(".type-pick").count()==0: note("뒤로가기","녹음 양식에서 뒤로가기 → 카드 고르기로 안 돌아감")
        if pg.locator(".type-pick").count()==0 and "/episodes/new" in pg.url: note("뒤로가기","녹음 양식에서 뒤로가기 해도 카드 선택으로 안 돌아감")
        # 대본
        pg.goto(B+"/episodes/new?type=script"); pg.wait_for_selector("#script")
        pg.fill("#title","작은 가게 1년"); pg.fill("#hosts","진행자")
        pg.fill("#script","진행자: 안녕하세요, 오늘은 작은 가게 이야기를 나눠요.\n\n게스트: 처음 1년은 매일 숫자를 보는 게 가장 어려웠어요.\n\n진행자: 다음 주에 또 만나요.\n"*3)
        audit(pg,f"08-new-script-{tag}")
        t0=time.time(); pg.tap("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"),timeout=60000)
        eid=re.search(r"/episodes/(\d+)",pg.url).group(1)
        audit(pg,f"09-ep-drafting-{tag}")
        pg.wait_for_selector(".ep-tabs",timeout=90000); print("draft ready sec", round(time.time()-t0,1))
        audit(pg,f"10-ep-publish-{tag}")
        # 뒤로가기하면 새로 만들기 양식이 다시 나와 중복 생성 위험?
        pg.go_back(); time.sleep(1); print("back from episode ->",pg.url)
        if pg.locator("#title").count(): note("뒤로가기","회차 화면에서 뒤로 가면 방금 쓴 양식으로 돌아감(두 번 만들 위험)")
        pg.goto(B+f"/episodes/{eid}"); pg.wait_for_selector(".ep-tabs")
        pg.tap(".ep-tabs button:has-text('요약')"); time.sleep(0.4); audit(pg,f"11-ep-summary-{tag}")
        # 새로고침해도 탭 유지
        pg.reload(); pg.wait_for_selector(".ep-tabs"); 
        if not pg.locator(".ep-tabs button.on").inner_text().startswith("요약"): note("새로고침","새로고침하면 보던 탭이 풀림")
        # 확인 버튼 누르기
        btn=pg.locator(".acts button").first
        if btn.count(): btn.tap(); time.sleep(0.8)
        pg.tap(".ep-tabs button:has-text('챕터')"); time.sleep(0.3); audit(pg,f"12-ep-chapters-{tag}")
        pg.tap(".ep-tabs button:has-text('링크')"); time.sleep(0.3); pg.tap(".edit-btn"); time.sleep(0.3); audit(pg,f"13-ep-links-edit-{tag}")
        pg.tap(".ep-tabs button:has-text('원문')"); time.sleep(0.3); audit(pg,f"14-ep-transcript-{tag}")
        pg.tap(".ep-tabs button:has-text('발행')"); time.sleep(0.3)
        pg.locator("#download").scroll_into_view_if_needed(); audit(pg,f"15-ep-download-{tag}")
        # 기획 문서
        pg.goto(B+"/episodes/new?type=plan"); pg.wait_for_selector(".drop")
        with pg.expect_file_chooser() as fc: pg.tap(".drop")
        fc.value.set_files("public/samples/sample-storyboard.docx"); time.sleep(0.5)
        pg.fill("#title","기획 회차"); pg.fill("#hosts","진행자")
        audit(pg,f"16-new-plan-{tag}")
        pg.tap("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"),timeout=60000); time.sleep(1); audit(pg,f"17-plan-running-{tag}")
        pg.wait_for_selector(".ep-tabs",timeout=120000); pg.tap(".ep-tabs button:has-text('기획')"); time.sleep(0.4); audit(pg,f"18-plan-tab-{tag}")
        # 서식
        pg.locator("nav a:visible", has_text="서식").first.tap(); pg.wait_for_load_state("networkidle"); audit(pg,f"19-template-{tag}")
        # 내 정보
        pg.locator("nav a:visible", has_text="내 정보").first.tap(); pg.wait_for_load_state("networkidle"); audit(pg,f"20-my-{tag}")
        # 에피소드 목록
        pg.locator("nav a:visible", has_text="에피소드").first.tap(); pg.wait_for_load_state("networkidle"); audit(pg,f"21-episodes-{tag}")
        # 존재하지 않는 회차
        pg.goto(B+"/episodes/999999"); audit(pg,f"22-notfound-{tag}")
        # 보안: 다른 기기에서 로그인 → 알림 메일, 기기 목록, 다른 기기 로그아웃
        import os
        if os.path.exists("/tmp/last-device-mail.txt"): os.remove("/tmp/last-device-mail.txt")
        ctx2=b.new_context(viewport={"width":1280,"height":800},user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36")
        p2=ctx2.new_page(); p2.goto(B+"/login"); p2.fill("#email",em); p2.click("button:has-text('로그인 번호 받기')"); p2.wait_for_selector("#code")
        p2.fill("#code",open("/tmp/last-login-code.txt").read().strip()); p2.wait_for_url(B+"/",timeout=20000)
        if not os.path.exists("/tmp/last-device-mail.txt"): note("보안","새 기기 로그인 알림 메일 안 감")
        else: print("device mail:", open("/tmp/last-device-mail.txt").read())
        pg.goto(B+"/my#devices"); pg.wait_for_selector("#devices"); audit(pg,f"23-devices-{tag}")
        print("devices:", pg.locator(".device-list li").all_inner_texts())
        pg.tap("button:has-text('다른 기기 모두 로그아웃')"); time.sleep(1.5)
        p2.goto(B+"/"); time.sleep(1)
        if "/login" not in p2.url: note("보안","다른 기기 모두 로그아웃 후에도 다른 기기 로그인 유지")
        ctx2.close()
        # 탈퇴
        pg.goto(B+"/my"); pg.tap("button:has-text('탈퇴하기')"); pg.fill("#del-confirm","탈퇴"); audit(pg,f"24-delete-{tag}")
        pg.tap("button:has-text('모두 지우고 탈퇴')"); pg.wait_for_url(re.compile(r"/login"),timeout=20000); audit(pg,f"25-bye-{tag}")
        left=subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",f"select count(*) from users where email='{em}'"],capture_output=True,text=True).stdout.strip()
        if left!="0": note("탈퇴","탈퇴 후에도 계정이 남아 있음")
        pg.goto(B+"/episodes")
        if "/login" not in pg.url: note("탈퇴","탈퇴 후에도 로그인 상태")
        for e in errs[:10]: note("콘솔오류", e[:160])
    b.close()
print("\n== ISSUES ==\n"+"\n".join(sorted(set(issues))))
