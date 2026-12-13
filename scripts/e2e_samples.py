import time, subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844}); pg=ctx.new_page()
    pg.goto(B+"/login"); pg.fill("#email","samp@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    uid=psql("select id from users where email='samp@example.com'")
    # 1) 새 녹음: 샘플 불러오기 → 만들기 → 실제(가짜) AI 초안
    pg.goto(B+"/episodes/new"); pg.click("button:has-text('샘플 불러오기')"); pg.click(".sample-list button:has-text('인터뷰')")
    time.sleep(0.3); ok(pg.input_value("#title")=="작은 가게의 첫 1년" and "srt" in pg.inner_text("form") and pg.is_checked(".check input"),"새 녹음: 샘플로 칸 채움(제목·대본 srt·게스트 동의)")
    pg.screenshot(path="/home/claude/shots/sx-new-m.png",full_page=True)
    pg.click("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"), timeout=60000); eid=re.search(r"/episodes/(\d+)",pg.url).group(1)
    for _ in range(40):
        if psql(f"select status from episodes where id={eid}")=="drafted": break
        time.sleep(1)
    ok(psql(f"select status from episodes where id={eid}")=="drafted","샘플 대본으로 만든 회차 → 초안까지 자동 생성")
    ok(psql(f"select coalesce(minutes_used,0) from episodes where id={eid}")=="0" and psql(f"select coalesce(is_sample,false) from episodes where id={eid}")=="f","분량 안 씀·일반 회차로 저장")
    # 2) 에피소드: 샘플 3편 불러오기
    for k,name in [("interview","인터뷰"),("solo","1인 진행"),("panel","대담")]:
        pg.goto(B+"/episodes"); pg.click("button:has-text('샘플 불러오기')"); pg.click(f".sample-list button:has-text('{name}')")
        pg.wait_for_url(re.compile(r"/episodes/\d+$"), timeout=30000); time.sleep(0.5)
    st=psql(f"select string_agg(sample_kind||':'||status, ',' order by sample_kind) from episodes where user_id={uid} and is_sample")
    ok(st=="interview:reviewing,panel:drafted,solo:copied","샘플 3편 상태가 서로 다름 ("+st+")")
    pg.goto(B+"/episodes"); pg.click("button:has-text('샘플 불러오기')"); ok(pg.locator(".sample-list em").count()==3,"이미 불러온 샘플 표시")
    pg.click(".sample-list button:has-text('대담')"); time.sleep(2); ok(psql(f"select count(*) from episodes where user_id={uid} and is_sample")=="3","같은 샘플은 한 번만")
    pg.goto(B+"/episodes"); pg.screenshot(path="/home/claude/shots/sx-episodes-m.png",full_page=True)
    # 3) 서식: 샘플 불러오기 + 미리 보기
    pg.goto(B+"/template"); pg.click("button:has-text('샘플 불러오기')"); pg.click(".sample-list button:has-text('1인 진행')"); time.sleep(0.4)
    ok(pg.input_value("#header").startswith("한 권의 서랍") and "#책추천" in pg.input_value("#tags"),"서식: 샘플로 칸 채움")
    pv=pg.inner_text(".pub-box"); ok(pv.startswith("한 권의 서랍") and "#독서" in pv,"서식 미리 보기에 바로 반영")
    pg.fill("#header","내가 바꾼 머리말"); time.sleep(0.2); ok(pg.inner_text(".pub-box").startswith("내가 바꾼 머리말"),"고치면 미리 보기도 바로 바뀜")
    pg.click("button:has-text('서식 저장')"); pg.wait_for_selector("text=서식을 저장했어요"); ok(psql(f"select tone from templates where user_id={uid}")=="casual","샘플 서식 저장(말투 포함)")
    pg.screenshot(path="/home/claude/shots/sx-template-m.png",full_page=True)
    for w,tag in [(344,"fold-cover"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900})
        for path,name in [("/episodes/new","new"),("/template","template"),("/episodes","episodes")]:
            pg.goto(B+path); time.sleep(0.6)
            if path!="/episodes": pg.click("button:has-text('샘플 불러오기')"); time.sleep(0.3)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: ok(False,f"{name} {tag} 가로 스크롤 {sw}")
            pg.screenshot(path=f"/home/claude/shots/sx-{name}-{tag}.png",full_page=True)
    ok(True,"폭 점검 끝")
    b.close()
