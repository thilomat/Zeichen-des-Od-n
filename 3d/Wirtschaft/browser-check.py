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
    # Destruction, fire and repair use real workers, funds and stock, including stream-out/in.
    assert js("""pose(9.64,-1.84,Math.PI,-.33);w.scene.render()
        const d=w.destruction,q=d.ray().obj
        if(q?.kind!=='Loom')return q?.kind
        d.attack(false,true);advance(5);d.attack(false,true);w.tick(0);w.scene.render()
        await d.drain()
        const h=w.state.hazards
        return [w.scene.getPhysicsEngine().getPhysicsPluginName(),d.debris.length,
          d.debris.some(f=>f.agg.body.getLinearVelocity().length()>0),q.hidden,h.blocked.length,h.fine]
    """)==['HavokPlugin',6,True,True,1,64]
    data=js("""const d=w.destruction,read=()=>[w.hero.money,w.state.treasury,w.state.stock.timber,w.people.people.find(p=>p.job==='join').wallet]
        const old=read()
        advance(320);await d.drain();w.tick(0)
        return [read().map((n,i)=>n-old[i]),w.state.hazards,d.debris.length,d.solids.size]""")
    print('Reparatur',data,flush=True)
    assert data[0]==[-64,46,-1.5,18] and not data[1]['blocked'] and data[2:]==[0,0],data
    fire=js("""const d=w.destruction,p=[...d.parts.values()].find(p=>p.kind==='Loom')
        const old=w.hazards.chance;w.hazards.chance=()=>.998
        d.strike(p,0,false,true);advance(3);const count=w.hazards.flames.size
        const fetching=w.people.near.some(v=>v.bucket)
        advance(130);w.hazards.chance=old;await d.drain()
        return [count,fetching,w.hazards.flames.size,w.state.hazards.blocked.length]
    """)
    print("Feuer",fire,flush=True)
    assert fire==[1,True,0,0]
    assert js("""const d=w.destruction
        click('#forecast');click('[data-mode="winter"]');await d.drain();w.tick(.1)
        return [w.climate.state.frozen,w.climate.state.schnee>.6,w.freight.pool[0].vehicle]
    """)==[True,True,"Prop_Winter_Sled"]
    assert js("""const d=w.destruction
        d.post({op:'weather',mode:'thaw'});await d.drain();advance(85);await d.drain()
        const lost=w.state.hazards.lost
        advance(130);await d.drain()
        return [lost>0,w.state.hazards.lost===lost,w.climate.state.level>.1,w.people.near.some(p=>p.h>=2)]
    """)==[True]*4
    assert js("""const d=w.destruction
        d.post({op:'weather',mode:'sun'});await d.drain();w.tick(.1)
        pose(5.3,5);const wall=[...d.parts.values()].find(p=>p.home?.id===1&&/^(Stone|Log)Wall$/.test(p.kind))
        if(!wall)return 'wall missing'
        d.strike(wall,200);await d.drain()
        const down=[...d.parts.values()].some(p=>p.home===wall.home&&p.hidden&&p.kind.includes('Roof'))
        pose(42,0);pose(5.3,5)
        return [down,d.parts.get(wall.key)?.hidden,d.debris.length<=48]
    """)==[True]*3
    # Force exactly one strike on a dry market stall and let the next ignition spread.
    assert js("""const d=w.destruction
        const stall=[...d.parts.values()].find(p=>p.kind==='MarketStall'&&!p.hidden)
        if(!stall)return 'Stand fehlt'
        const old=w.hazards.chance;w.hazards.chance=()=>.5
        const fx=w.hazards
        fx.lightning(stall);w.tick(.01);w.scene.render()
        const flash=w.climate.state.flash>0&&fx.light.isEnabled()
        fx.chance=()=>.001;fx.spread=5;w.tick(.1);await d.drain()
        fx.chance=old
        const origins=w.state.hazards.damage.filter(p=>p.fire)
        return [flash,origins.length>=2,origins.every(p=>!p.player)]
    """)==[True,True,True]
    assert not errors, errors
    page.close()
    print("OK", style, flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"), args=[
        "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"])
    for plan in ("fachwerk", "kate"):
        exercise(browser, plan)
    browser.close()
