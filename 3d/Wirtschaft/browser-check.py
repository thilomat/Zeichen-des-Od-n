"""Optional local integration test. Serve the built directory on port 3123, then run with Playwright."""
from shutil import which
from playwright.sync_api import sync_playwright


def exercise(browser, style):
    page = browser.new_page(viewport={"width": 860, "height": 550})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    url = "http://127.0.0.1:3123/Aventurien.html?ort=tannhag&pruefung"
    if style == "kate":
        url += "&bauweise=bornland&jahreszeit=winter"
    page.goto(url)
    page.frame_locator("iframe").locator("#world").wait_for()
    f = page.frames[-1]
    f.wait_for_function("!!window.pruefung", timeout=90000)

    def js(code):
        return f.evaluate("""async () => {
          const w=window.pruefung, a=w.actions, m=w.move
          const pose=(x,n,yaw=0,pitch=-.12)=>{m.reset(x,n,0,yaw,pitch);w.tick(0)}
          const advance=n=>{for(let i=0;i<n;i++)w.tick(.1)}
          const click=s=>document.querySelector(s).click()
        """ + code + "}")

    assert js("w.engine.stopRenderLoop();w.time=568;return w.style.plan") == style
    if style == "kate":
        assert js("return w.climate.state.schnee") > 0.6
    assert js("""w.role.options();click('[data-op="5"]');w.role.sheet()
        return [a.rules.edition,document.querySelector('.folio').innerText.includes('Betäubung')]""") == ["5", True]
    js("click('#close');a.test('Überreden')")
    f.wait_for_function("!!window.pruefung.actions.last", timeout=25000)
    assert js("""return document.querySelector('#throw output').textContent.includes(a.last.dice.join('   ·   '))""")
    assert js("""pose(3.73,.59);await w.use()
        const el=document.querySelector('[data-buy="bread"]'),price=Number(el.innerText.split(' ').pop())
        el.click();return price""") > 0
    f.wait_for_function("window.pruefung.hero.cargo.bread===1")
    before = js("""click('[data-op="lesson"]');click('[data-op="Feilschen"]');return w.hero.money""")
    f.wait_for_function("window.pruefung.actions.h.skills.Feilschen===11")
    assert js("return [w.hero.money,a.h.AP]") == [before - 44, 138]
    assert js("""click('#close');pose(-2.39,-.68);await w.use();advance(2)
        return a.hero.root.parent?.name""") == "Socket_Saddle"
    # Force just the edge cases after exercising the real physics overlay above.
    assert js("""a.test=async name=>a.rules.probe(name,[20,20,1]);await a.jump();advance(14)
        return [a.mounted,a.job?.name]""") == [False, "Slip_Stumble"]
    assert js("""advance(9);pose(-2.6,-2.16,-1.57);a.test=async name=>a.rules.probe(name,[2,3,4])
        a.rules.edition='4.1';a.h.weapon=false;a.foe.hero.AuP=7;await a.grapple();advance(10)
        return [a.foe.hero.LeP>0,a.foe.hero.AuP,a.rival.lower.current]""") == [True, 0, "Knockout_Fall"]
    assert js("""advance(81);pose(.66,33.66);w.tick(.1);await w.use();advance(1)
        return [a.h.AP,a.outlaw.root.isEnabled()]""") == [146, False]
    assert js("""pose(5.3,5);const original=a.rules.probe.bind(a.rules)
        a.rules.probe=name=>original(name,[2,3,4])
        await a.climb();advance(45);return m.pos.y""") > (3.4 if style=="kate" else 6.7)
    assert not errors, errors
    page.close()
    print("OK", style, flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"), args=[
        "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"])
    for plan in ("fachwerk", "kate"):
        exercise(browser, plan)
    browser.close()
