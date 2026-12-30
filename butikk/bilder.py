# Lager skjermbildene til App Store (6,9 tommer, 1320 x 2868) fra demoen.
import base64
from playwright.sync_api import sync_playwright as S
OUT='/home/claude/altbra-app/butikk'; F='file:///home/claude/altbra-web/fonts'
INK='#12303A'; SUN='#FFC93C'; SKY='#DCEBF1'
def frame(b,png,bg,bar,title,time,name):
    g=b.new_page(viewport={'width':440,'height':956},device_scale_factor=3)
    im='data:image/png;base64,'+base64.b64encode(png).decode()
    g.goto(F.rsplit('/',1)[0]+'/index.html')
    g.set_content(f'''<style>@font-face{{font-family:A;font-weight:700;src:url({F}/schibsted-700.woff2)}}*{{box-sizing:border-box}}body{{margin:0;background:{bg};color:{INK};font:700 20px A;height:956px;overflow:hidden;text-align:center}}
h1{{font-size:43px;line-height:1.1;letter-spacing:-.01em;margin:0;height:172px;display:flex;align-items:center;justify-content:center;padding:26px 28px 0;text-wrap:balance}}
.p{{width:364px;height:800px;margin:20px auto 0;border-radius:56px;background:{INK};padding:11px}}.s{{border-radius:46px;overflow:hidden;background:{bar};height:778px;position:relative}}.b{{height:50px;display:flex;justify-content:space-between;align-items:center;padding:6px 26px 0 34px;font-size:16px}}
.b i{{position:absolute;left:50%;top:11px;width:98px;height:28px;margin-left:-49px;border-radius:14px;background:{INK}}}.b u{{width:25px;height:12px;border:1.5px solid {INK};border-radius:4px;padding:1.5px}}.b u:after{{content:'';display:block;height:100%;width:80%;background:{INK};border-radius:1.5px}}img{{width:342px;display:block}}</style>
<h1>{title}</h1><div class=p><div class=s><div class=b><span>{time}</span><i></i><u></u></div><img src="{im}"></div></div>''')
    g.wait_for_timeout(500); g.screenshot(path=f'{OUT}/{name}.png'); g.close()
with S() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':402,'height':856},device_scale_factor=3); g.add_init_script('window.REN=1'); g.goto('http://localhost:8084/index.html'); g.wait_for_timeout(1500)
    k=lambda t:(g.get_by_role('button',name=t).first.click(),g.wait_for_timeout(600)); sett=lambda o:(g.evaluate('o=>sett(o)',o),g.wait_for_timeout(1800)); pic=lambda:(g.wait_for_timeout(1200),g.screenshot())[1]
    a=pic(); k('Ja, alt bra'); sett({'role':'family'}); c=pic(); k('Innstillinger'); d=pic(); k('Følg flere'); k('Lås opp'); k('Legg til en til'); g.get_by_label('Hva heter den som bor alene?').fill('Astrid'); g.get_by_label('Hva kaller du').fill('Farmor'); k('Neste'); k('Tilbake til alle'); e=pic()
    k('Farmor'); k('Innstillinger'); k('Koble meg fra'); k('Ja, koble'); sett({'now':'10.31','at':None}); f=pic()
    frame(b,a,SUN,SKY,'Ett trykk om dagen','08:12','1'); frame(b,c,SKY,SUN,'Så vet familien at alt er bra','08:12','2'); frame(b,f,SUN,'#FF9A56','Beskjed hvis svaret uteblir','10:31','3'); frame(b,d,SKY,SUN,'Familien ordner alt det andre','08:12','4'); frame(b,e,SUN,'#FFFFFF','Følg både mamma og farmor','08:12','5')
    # Bildet Apple trenger for å vurdere kjøpene
    g2=b.new_page(viewport={'width':440,'height':956},device_scale_factor=3); g2.add_init_script('window.REN=1'); g2.goto('http://localhost:8084/index.html'); g2.wait_for_timeout(1500); g2.evaluate("sett({role:'family'})"); g2.wait_for_timeout(600)
    q=lambda t:(g2.get_by_role('button',name=t).first.click(),g2.wait_for_timeout(700))
    q('Innstillinger');q('Følg flere');g2.screenshot(path=f'{OUT}/kjop-flere.png');q('Innstillinger');q('Koble meg fra');q('Ja, koble');q('Jeg er pårørende');g2.get_by_label('Hva heter du?').fill('Line');g2.get_by_label('Hva heter den som bor alene?').fill('Bjørg');g2.get_by_label('Hva kaller du').fill('Oldemor');q('Neste');g2.wait_for_timeout(1500);g2.screenshot(path=f'{OUT}/kjop-abonnement.png')
