import time, subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":390,"height":844})
    pg.goto(B+"/login"); pg.fill("#email","s3f@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    uid=psql("select id from users where email='s3f@example.com'")
    r=pg.request.post(B+"/api/episodes",data={"title":"실패 시험","source":"audio","audio":{"fileName":"a.mp3","durationSec":600}}); eid=r.json()["data"]["id"]
    r=pg.request.post(f"{B}/api/episodes/{eid}/transcribe",data={"pathname":f"audio/{uid}/{eid}/a.mp3","durationSec":600})
    ok(r.status==202 and psql(f"select minutes_used from usage where user_id={uid}")=="10","시작·10분 차감")
    for i in range(70):
        if psql(f"select status from episodes where id={eid}")=="failed": break
        time.sleep(1)
    ok(psql(f"select status from episodes where id={eid}")=="failed","세 번 실패하면 실패 상태")
    ok(psql(f"select minutes_used from usage where user_id={uid}")=="0","사용한 분량 돌려줌")
    pg.goto(f"{B}/episodes/{eid}"); time.sleep(1)
    ok("다시 시도" in pg.inner_text("main") and "돌려드렸어요" in pg.inner_text("main"),"실패 안내·다시 시도 버튼")
    pg.screenshot(path="/home/claude/shots/s3-failed-m.png",full_page=True)
    b.close()
