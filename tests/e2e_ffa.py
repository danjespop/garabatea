import sys, time, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

import os; os.chdir('/home/claude/pictionary-webos')
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory='docs',**k)
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', 8765), Q)
threading.Thread(target=srv.serve_forever, daemon=True).start()
B='http://127.0.0.1:8765'

def join(ctx, room, name, size=(1024,768)):
    p = ctx.new_page(); p.set_viewport_size({'width':size[0],'height':size[1]})
    p.on('pageerror', lambda e: print('PAGEERR', name, e))
    p.goto(f'{B}/pad/?local=1&r={room}&pid={name.lower()}'); p.fill('#nameIn', name); p.click('#btnJoin', force=True); return p

def draw(p):
    box = p.locator('#pad').bounding_box()
    p.mouse.move(box['x']+box['width']*.2, box['y']+box['height']*.3); p.mouse.down()
    for i in range(20): p.mouse.move(box['x']+box['width']*(.2+i*.03), box['y']+box['height']*(.3+ (i%5)*.05))
    p.mouse.up()


with sync_playwright() as pw:
    br = pw.chromium.launch(); ctx = br.new_context()
    tv = ctx.new_page(); tv.set_viewport_size({'width':1920,'height':1080}); tv.on('pageerror', lambda e: print('TVERR', e))
    tv.goto(f'{B}/tv/?local=1'); time.sleep(.5); room = tv.inner_text('#room')
    pads = {n: join(ctx, room, n) for n in ['Ana','Beto','Cris']}; time.sleep(.8)
    a = pads['Ana']
    a.click('#segMode button[data-v=ffa]')
    for _ in range(2): a.click('.stepper[data-k=rounds] button:first-child')  # 1 ronda
    a.click('#segLevel button[data-v=mixta]')
    a.click('.stepper[data-k=maxPlayers] button:first-child'); time.sleep(.3)
    print('cfg:', tv.inner_text('#cfg').replace('\n',' | '))
    # sala llena: con máx 7 aún cabe; probar cuarto jugador entra
    a.click('#btnStart', force=True); time.sleep(.5)
    for turn in range(3):
        drawer = [n for n,p in pads.items() if p.is_visible('#s-ready')][0]
        pads[drawer].click('#btnReady', force=True); time.sleep(.4)
        word = pads[drawer].inner_text('#drawWord'); print('turno', turn+1, drawer, word)
        guessers = [n for n in pads if n != drawer]
        pads[guessers[0]].fill('#gIn', word); pads[guessers[0]].press('#gIn','Enter'); time.sleep(.4)
        assert 'Acertado' not in tv.inner_text('#overlay'), 'no debe terminar hasta que acierten todos'
        pads[guessers[1]].fill('#gIn', word); pads[guessers[1]].press('#gIn','Enter'); time.sleep(.4)
        print('  TV:', tv.inner_text('#overlay').replace('\n',' | '))
        if turn == 0: tv.screenshot(path='/tmp/tv_ffa.png')
        time.sleep(6.3)
    print('fin:', tv.inner_text('#podium').replace('\n',' '))
    tv.screenshot(path='/tmp/tv_end.png')
    assert a.is_visible('#btnAgain') and not pads['Beto'].is_visible('#btnAgain')
    a.click('#btnAgain', force=True); time.sleep(.5); assert tv.is_visible('#s-lobby')
    # entra un jugador nuevo tras limpiar; partida llena
    br.close()
print('E2E individual OK')
