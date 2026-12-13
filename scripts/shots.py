import os
from playwright.sync_api import sync_playwright
base="http://localhost:3100"
pages=[p.split(":") for p in os.environ.get("PAGES","/:home").split(",")]
sizes=[(344,780,"fold-cover"),(390,844,"phone"),(673,840,"fold-open"),(884,1100,"fold-land"),(1280,800,"pc"),(1680,950,"pc-wide")]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    for w,h,tag in sizes:
        pg=b.new_page(viewport={"width":w,"height":h})
        for path,name in pages:
            pg.goto(base+path,wait_until="networkidle"); pg.wait_for_timeout(300)
            sw=pg.evaluate("document.documentElement.scrollWidth")
            if sw>w: print("HSCROLL",name,tag,sw)
            pg.screenshot(path=f"/home/claude/shots/{name}-{tag}.png")
    b.close()
