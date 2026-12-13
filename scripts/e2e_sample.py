import time
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":390,"height":844})
    pg.goto(B+"/login"); pg.fill("#email","sample@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read())
    pg.wait_for_selector("text=샘플 에피소드 넣기"); pg.click("text=샘플 에피소드 넣기")
    pg.wait_for_url("**/episodes/*", timeout=30000); pg.wait_for_selector("text=② 쇼노트 초안"); time.sleep(0.6)
    t=pg.inner_text("main")
    ok("12구간 · 말한 사람 2명" in t,"옮긴 글 12구간·2명"); ok("5/7문장 확인 · 근거 없음 1" in t,"요약 5/7 확인·근거 없음 1")
    ok("유튜브 형식 맞음" in t,"챕터 형식"); ok("샘플이라 차감 없음" in t,"분량 차감 없음")
    pg.click("summary:has-text('유튜브')"); time.sleep(0.3)
    ok("[광고] 동네밀가루" in pg.inner_text("main") and "두 배" not in pg.inner_text("details.pub[open]"),"발행용: 광고 표시·근거 없는 문장 제외")
    pg.screenshot(path="/home/claude/shots/sample-detail-m.png",full_page=True)
    for w,tag in [(344,"fold-cover"),(673,"fold-open"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900}); pg.reload(); time.sleep(0.8)
        sw=pg.evaluate("document.documentElement.scrollWidth"); ok(sw<=w,f"{tag} 가로 스크롤 없음 ({sw})")
        pg.screenshot(path=f"/home/claude/shots/sample-detail-{tag}.png",full_page=True)
    pg.set_viewport_size({"width":390,"height":844})
    r=pg.request.post(B+"/api/episodes/sample"); ok(r.json()["data"].get("existed")==True,"샘플은 1편만")
    pg.goto(B+"/episodes"); ok("샘플" in pg.inner_text("main"),"목록에 샘플 표시")
    pg.goto(B+"/"); ok("0분" not in pg.inner_text(".hero") and "60" in pg.inner_text(".hero"),"남은 분량 그대로 60분")
    pg.goto(pg.url.replace(B+"/",B+"/")); pg.goto(B+"/episodes"); pg.click(".ep-card"); pg.wait_for_selector("text=샘플 지우기")
    pg.click("text=샘플 지우기"); pg.click("button:has-text('지우기'):not(:has-text('샘플'))"); pg.wait_for_url("**/episodes", timeout=20000); time.sleep(0.5)
    ok("샘플 에피소드 넣기" in pg.inner_text("main"),"샘플 지우기 후 빈 목록")
    b.close()
