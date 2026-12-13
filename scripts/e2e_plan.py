import time, subprocess, re
from playwright.sync_api import sync_playwright
B="http://localhost:3100"
def ok(c,m): print(("OK " if c else "FAIL ")+m, flush=True)
def psql(q): return subprocess.run(["psql","-h","/tmp","-p","5433","-U","postgres","shownote","-tAc",q],capture_output=True,text=True).stdout.strip()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=b.new_context(viewport={"width":390,"height":844},accept_downloads=True); pg=ctx.new_page()
    pg.goto(B+"/login"); pg.fill("#email","plan@example.com"); pg.click("button:has-text('로그인 링크 받기')"); pg.wait_for_selector("text=메일을 보냈어요")
    pg.goto(open("/tmp/last-login-link.txt").read()); pg.wait_for_load_state("networkidle")
    pg.goto(B+"/episodes/new"); pg.click("button[role=tab]:has-text('대본·스토리보드')")
    pg.click("button:has-text('워드 스토리보드 넣기')"); pg.wait_for_selector(".plan-files li")
    ok(pg.locator(".plan-files li").count()==1,"샘플 워드 스토리보드가 파일 목록에 들어감")
    pg.fill("#title","작은 가게의 첫 1년"); pg.fill("#hosts","정진행")
    pg.screenshot(path="/home/claude/shots/pl-new-m.png",full_page=True)
    pg.click("button[type=submit]"); pg.wait_for_url(re.compile(r"/episodes/\d+"), timeout=60000); eid=re.search(r"/episodes/(\d+)",pg.url).group(1)
    for _ in range(60):
        if psql(f"select plan_state||'/'||coalesce(draft_state,'') from episodes where id={eid}")=="done/done": break
        time.sleep(1)
    ok(psql(f"select plan_state from episodes where id={eid}")=="done","AI 정리 끝 (장면표·진행 대본·점검)")
    ok(psql(f"select status||'/'||script_format from episodes where id={eid}")=="drafted/plan","녹음 전 대본으로 쇼노트 초안까지 만들어짐")
    ok(psql(f"select coalesce(minutes_used,0) from episodes where id={eid}")=="0","처리 분량 안 씀")
    pg.goto(B+f"/episodes/{eid}"); pg.wait_for_selector("#plan .scene-list")
    ok(pg.locator("#plan .scene-list li").count()==3,"장면표 보임")
    pg.click("#plan button[role=tab]:has-text('진행 대본')"); ok(pg.locator(".run-line").count()==4,"진행 대본 보임")
    pg.click("#plan button[role=tab]:has-text('빠진 부분')"); ok(pg.locator(".gap-list li").count()==1,"빠진 부분 점검 보임")
    ok(pg.locator("text=녹음 전 대본으로 만든 초안").count()>0,"녹음 전 초안 안내")
    ok(pg.locator("text=녹음 파일").count()>0 and pg.locator("#summary").count()==1,"녹음 올리기 칸 + 쇼노트 함께 보임")
    pg.screenshot(path="/home/claude/shots/pl-ep-m.png",full_page=True)
    import os
    for fmt,magic in [("docx",b"PK"),("xlsx",b"PK"),("pdf",b"%PDF"),("md",b"\xef\xbb\xbf#"),("txt",b"\xef\xbb\xbf")]:
        with pg.expect_download() as d: pg.click(f"#download a[href*='fmt={fmt}']")
        path=d.value.path(); data=open(path,"rb").read()
        ok(data.startswith(magic) and len(data)>300, f"내려받기 {fmt} ({len(data)}바이트, {d.value.suggested_filename})")
        if fmt=="pdf":
            open("/tmp/out.pdf","wb").write(data)
            t=subprocess.run(["pdftotext","/tmp/out.pdf","-"],capture_output=True,text=True).stdout
            ok("장면별 정리표" in t and "진행 대본" in t,"PDF 한글이 글자로 들어감")
        if fmt=="xlsx": open("/tmp/out.xlsx","wb").write(data)
        if fmt=="docx": open("/tmp/out.docx","wb").write(data)
    pg.select_option("#dl-part","scenes")
    with pg.expect_download() as d: pg.click("#download a[href*='fmt=md']")
    md=open(d.value.path(),encoding="utf-8-sig").read(); ok("장면별 정리표" in md and "진행 대본" not in md,"부분만 내려받기(장면표)")
    # 샘플 회차에도 정리 결과
    pg.goto(B+"/episodes"); pg.click("button:has-text('샘플 불러오기')"); pg.click(".sample-list button:has-text('인터뷰')")
    pg.wait_for_url(re.compile(r"/episodes/\d+$"), timeout=30000); pg.wait_for_selector("#plan .scene-list")
    ok(pg.locator("#plan .scene-list li").count()==5 and pg.locator("#download").count()==1,"샘플 회차에 장면표·내려받기")
    for w,tag in [(344,"fold"),(1280,"pc")]:
        pg.set_viewport_size({"width":w,"height":900}); pg.goto(B+f"/episodes/{eid}"); time.sleep(0.8)
        sw=pg.evaluate("document.documentElement.scrollWidth"); ok(sw<=w,f"{tag} 가로 스크롤 없음 ({sw})")
        pg.screenshot(path=f"/home/claude/shots/pl-ep-{tag}.png",full_page=True)
        pg.goto(B+"/episodes/new"); pg.click("button[role=tab]:has-text('대본·스토리보드')"); time.sleep(0.3)
        pg.screenshot(path=f"/home/claude/shots/pl-new-{tag}.png",full_page=True)
    b.close()
