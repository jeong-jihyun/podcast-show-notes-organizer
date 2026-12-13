import time, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844}); pg=ctx.new_page()
    pg.goto(B+"/login"); pg.wait_for_selector(".wordmark")
    ok(pg.locator(".social-btn.kakao").count()==1 and pg.locator(".social-btn.google").count()==1,"카카오·구글 버튼 (설정됐을 때만)")
    pg.screenshot(path="/home/claude/shots/lg-login-m.png")
    r=pg.request.get(B+"/api/auth/oauth/google/start",max_redirects=0); loc=r.headers.get("location","")
    ok(r.status in (302,307) and loc.startswith("https://accounts.google.com/") and "redirect_uri=http%3A%2F%2Flocalhost%3A3100%2Fapi%2Fauth%2Foauth%2Fgoogle%2Fcallback" in loc,"구글 로그인 주소로 보냄")
    r=pg.request.get(B+"/api/auth/oauth/kakao/start",max_redirects=0); ok(r.headers.get("location","").startswith("https://kauth.kakao.com/oauth/authorize"),"카카오 로그인 주소로 보냄")
    r=pg.request.get(B+"/api/auth/oauth/google/callback?code=x&state=bad",max_redirects=0); ok("error=oauth" in r.headers.get("location",""),"잘못된 state는 거부")
    em=f"lg{int(time.time())}@example.com"
    pg.fill("#email",em); pg.click("button:has-text('로그인 번호 받기')"); pg.wait_for_selector("#code")
    pg.screenshot(path="/home/claude/shots/lg-code-m.png")
    code=open("/tmp/last-login-code.txt").read().strip()
    wrong=str((int(code)+1)%1000000).zfill(6)
    pg.fill("#code",wrong); pg.wait_for_selector(".ferr"); ok("맞지 않아요" in pg.inner_text(".ferr"),"틀린 번호 안내")
    pg.fill("#code",code); pg.wait_for_url(B+"/", timeout=20000); ok(pg.locator(".home-hero").count()==1,"번호 6개 넣으면 바로 로그인 (같은 브라우저)")
    ck=[c for c in ctx.cookies() if c["name"]=="sn_session"][0]; days=(ck["expires"]-time.time())/86400
    ok(360<days<366,f"로그인 1년 유지 ({days:.0f}일)")
    ok(pg.locator(".logo .wordmark").count()==1,"상단 글자 로고 에피노트")
    pg.screenshot(path="/home/claude/shots/lg-home-m.png")
    pg.set_viewport_size({"width":1280,"height":800}); pg.goto(B+"/"); pg.screenshot(path="/home/claude/shots/lg-home-pc.png")
    b.close()
