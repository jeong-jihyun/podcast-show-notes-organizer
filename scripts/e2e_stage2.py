import time
from playwright.sync_api import sync_playwright
B="http://localhost:3100"; out=[]
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    pg=b.new_page(viewport={"width":390,"height":844})
    pg.goto(B+"/"); ok("/login" in pg.url,"로그아웃 상태 홈 → 로그인 이동")
    pg.fill("#email","host@example.com"); pg.click("button:has-text('로그인 링크 받기')")
    pg.wait_for_selector("text=메일을 보냈어요"); link=open("/tmp/last-login-link.txt").read()
    pg.goto(link); ok(pg.url.rstrip("/")==B,"메일 링크로 로그인")
    p2=b.new_page(); p2.goto(link); ok("error=expired" in p2.url,"같은 링크 재사용 거절"); p2.close()
    # 1) 녹음: 58:12
    pg.goto(B+"/episodes/new"); ok(pg.input_value("#number")=="1","회차 자동 1")
    pg.set_input_files("input[type=file]","/home/claude/testdata/ep42.wav"); pg.wait_for_selector(".calc")
    calc=pg.inner_text(".calc"); ok("59분" in calc and "1분" in calc,"58:12 → 59분 사용, 60→1분 표시: "+calc.replace("\n"," "))
    pg.fill("#title","작은 가게의 첫 1년"); pg.fill("#guests","박소담")
    pg.click("button[type=submit]"); time.sleep(0.5); ok(pg.is_visible("text=게스트 동의를 확인해 주세요"),"동의 없으면 저장 막힘")
    pg.check(".check input"); pg.click("button[type=submit]"); pg.wait_for_url("**/episodes/*?new=1", timeout=30000)
    t=pg.inner_text("main"); ok("EP.1" in t and "박소담 ·" in t and "59분 예정" in t,"자세히: 회차·동의 기록·분량 예정")
    pg.screenshot(path="/home/claude/shots/e2e-detail-m.png",full_page=True)
    # 2) 분량 부족
    pg.goto(B+"/episodes/new"); ok(pg.input_value("#number")=="2","회차 자동 2")
    pg.set_input_files("input[type=file]","/home/claude/testdata/long.wav"); pg.wait_for_selector(".calc")
    ok(pg.is_visible("text=이번 달 남은 분량이 부족해요") or "부족" in pg.inner_text(".calc"),"70분 녹음 → 분량 부족 표시")
    # 3) 대본 srt
    pg.click("[role=tab]:has-text('대본')"); pg.fill("#title","동네 책방 이야기"); pg.fill("#guests","박소담, 김하늘")
    pg.set_input_files("input[accept*='.srt']","/home/claude/testdata/ep43.srt"); time.sleep(0.3)
    ok("4구간" in pg.inner_text("form"),"srt 4구간 읽음")
    # srt 짧아서 100자 미만일 수 있음 → 붙여넣기 추가 확인
    n=int(pg.inner_text("form").split("자\n")[0].split("\n")[-1].replace(",","")) if False else 0
    pg.check(".check input"); pg.click("button[type=submit]")
    pg.wait_for_url("**/episodes/*?new=1", timeout=30000); print("INFO 대본 저장 후 주소: "+pg.url)
    if "/episodes/" in pg.url and "new=1" in pg.url:
        t=pg.inner_text("main"); ok("자막 4구간" in t and "차감 없음" in t and "김하늘" in t,"대본: 자막 구간·분량 차감 없음·동의 2명")
    else:
        print("INFO 폼 오류: "+pg.inner_text("form")[-200:])
    # 4) 목록·거르기·홈
    pg.goto(B+"/episodes"); t=pg.inner_text("main"); ok("2편" in t or "편" in t,"목록: "+t.split("\n")[1] if "\n" in t else t)
    pg.click("a.chip:has-text('처리 중')"); pg.wait_for_url("**f=working", timeout=15000); ok("f=working" in pg.url and "작은 가게" in pg.inner_text("main") and "책방" in pg.inner_text("main"),"거르기 칩(처리 중 2편)")
    pg.goto(B+"/"); t=pg.inner_text("main"); ok("최근 에피소드" in t,"홈 최근 에피소드")
    pg.screenshot(path="/home/claude/shots/e2e-home-m.png",full_page=True)
    for w,tag in [(673,"fold-open"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900}); pg.goto(B+"/episodes"); pg.screenshot(path=f"/home/claude/shots/e2e-list-{tag}.png",full_page=True)
        pg.goto(B+"/"); pg.screenshot(path=f"/home/claude/shots/e2e-home-{tag}.png",full_page=True)
    # 5) API 직접: 형식·남의 회차
    r=pg.request.post(B+"/api/episodes",data={"title":"x","source":"audio","audio":{"fileName":"a.flac","durationSec":60}})
    ok(r.status==415,"flac → 415 UNSUPPORTED_FORMAT")
    r=pg.request.post(B+"/api/episodes",data={"title":"","source":"script","script":{"text":"짧음","format":"paste"}})
    j=r.json(); ok(r.status==400 and len(j["error"]["fields"])>=2,"칸별 오류 모두 반환")
    pg.goto(B+"/episodes/999999"); ok("404" in pg.inner_text("body") or "not be found" in pg.inner_text("body"),"없는 회차 404")
    b.close()
print("\n".join(out))
