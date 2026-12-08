import sys, time, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright

import os; os.chdir('/home/claude/garabatea')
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
    tv.on('console', lambda m: print('TVCON', m.text) if m.type=='error' else None)
    tv.goto(f'{B}/tv/?local=1'); time.sleep(.5)
    room = tv.inner_text('#room'); print('room', room)
    a = join(ctx, room, 'Ana'); b = join(ctx, room, 'Beto'); time.sleep(.6)
    print('players on TV:', tv.inner_text('#pcount'))
    # --- modo parejas, host configura
    a.click('#segMode button[data-v=teams]')
    a.click('.stepper[data-k=rounds] button:last-child')   # 4 rondas
    a.click('#segLevel button[data-v=facil]'); a.click('#segAge button[data-v=ninos]')
    time.sleep(.4); print('cfg TV:', tv.inner_text('#cfg').replace('\n',' | '))
    a.screenshot(path='/tmp/pad_lobby.png'); tv.screenshot(path='/tmp/tv_lobby.png')
    a.click('#btnStart', force=True); time.sleep(.5)
    assert a.is_visible('#s-ready'), 'drawer ready screen'
    a.click('#choices button >> nth=0', force=True); time.sleep(.5)
    word = a.inner_text('#drawWord'); print('palabra', word)
    draw(a); time.sleep(.6)
    # pixeles no blancos en TV
    n = tv.evaluate("(function(){var c=document.getElementById('board');var d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;var k=0;for(var i=0;i<d.length;i+=4){if(d[i]<250)k++}return k})()")
    print('pixeles pintados en TV:', n); assert n > 500
    a.screenshot(path='/tmp/pad_draw.png'); tv.screenshot(path='/tmp/tv_draw.png')
    b.fill('#gIn','zzz'); b.press('#gIn','Enter'); time.sleep(.3)
    print('feed:', b.inner_text('#gFeed'))
    b.fill('#gIn', word.upper()); b.press('#gIn','Enter'); time.sleep(.6)
    print('TV overlay:', tv.inner_text('#overlay').replace('\n',' | '))
    tv.screenshot(path='/tmp/tv_reveal.png')
    b.screenshot(path='/tmp/pad_guess_done.png')
    # --- fin de partida rápido: forzar con game interno no accesible; esperar siguiente turno
    time.sleep(6.5)
    print('turno 2 dibuja:', tv.inner_text('#turnInfo'))
    assert 'Beto' in tv.inner_text('#turnInfo').split('dibuja')[0]
    br.close()
print('E2E parejas OK')
