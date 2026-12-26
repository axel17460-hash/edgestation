import ctypes as c, os, subprocess, sys, threading, time, tempfile
from ctypes import wintypes as w
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
PAGE = b"""<!doctype html><title>Probe page</title><body style="margin:0;background:#fff">
<video id=v muted autoplay controls style="width:100vw;height:90vh;background:#333"></video><script>
const k=document.createElement('canvas');k.width=1280;k.height=720;const x=k.getContext('2d');let n=0;
setInterval(()=>{x.fillStyle=`hsl(${n%360} 80% 50%)`;x.fillRect(0,0,1280,720);x.fillStyle='#000';x.font='200px sans-serif';x.fillText(n++,200,400)},33);
v.srcObject=k.captureStream(30);v.play();
const log=t=>fetch('/log',{method:'POST',body:t});
v.addEventListener('pause',()=>log('paused'));v.addEventListener('leavepictureinpicture',()=>log('left'));
onclick=async()=>{if(MODE==='doc'){const p=await documentPictureInPicture.requestWindow({width:480,height:270});p.document.body.append(v);log('doc open')}
else v.requestPictureInPicture?.().then(()=>log('pip open'),e=>log(''+e))};
const MODE=location.search.slice(1);
</script>"""
class H(BaseHTTPRequestHandler):
    def do_GET(s): s.send_response(200); s.send_header("Content-Type","text/html"); s.end_headers(); s.wfile.write(PAGE)
    def do_POST(s): print("   page:", s.rfile.read(int(s.headers["Content-Length"])).decode(), flush=True); s.send_response(204); s.end_headers()
    def log_message(s,*a): pass
threading.Thread(target=ThreadingHTTPServer(("127.0.0.1",8138),H).serve_forever,daemon=True).start()
u=c.WinDLL("user32",use_last_error=True); d=c.WinDLL("dwmapi")
u.SetProcessDpiAwarenessContext(c.c_void_p(-4))
H_=w.HWND
for n in "GetClassNameW GetWindowTextW GetWindowRect IsWindowVisible GetWindowLongW GetWindow GetWindowThreadProcessId SetWindowPos SetWindowLongW PostMessageW".split():
    getattr(u,n).argtypes={"GetClassNameW":[H_,w.LPWSTR,c.c_int],"GetWindowTextW":[H_,w.LPWSTR,c.c_int],"GetWindowRect":[H_,c.POINTER(w.RECT)],
    "IsWindowVisible":[H_],"GetWindowLongW":[H_,c.c_int],"GetWindow":[H_,c.c_uint],"GetWindowThreadProcessId":[H_,c.POINTER(w.DWORD)],
    "SetWindowPos":[H_,H_]+[c.c_int]*4+[c.c_uint],"SetWindowLongW":[H_,c.c_int,c.c_long],"PostMessageW":[H_,c.c_uint,w.WPARAM,w.LPARAM]}[n]
u.GetWindow.restype=H_; u.GetForegroundWindow.restype=H_
ENUM=c.WINFUNCTYPE(w.BOOL,H_,w.LPARAM)
def wins():
    f=[]; u.EnumWindows(ENUM(lambda h,_:f.append(h) or True),0); return f
def txt(call,h): b=c.create_unicode_buffer(256); call(h,b,256); return b.value
def rect(h): r=w.RECT(); u.GetWindowRect(h,c.byref(r)); return (r.left,r.top,r.right-r.left,r.bottom-r.top)
def frame(h): r=w.RECT(); d.DwmGetWindowAttribute(w.HWND(h),9,c.byref(r),16); return (r.left,r.top,r.right-r.left,r.bottom-r.top)
def info(h):
    return f"{h:#x} cls={txt(u.GetClassNameW,h)!r} title={txt(u.GetWindowTextW,h)!r} style={u.GetWindowLongW(h,-16)&0xffffffff:#010x} ex={u.GetWindowLongW(h,-20)&0xffffffff:#010x} owner={u.GetWindow(h,4)} rect={rect(h)} frame={frame(h)}"
def click(x,y):
    u.SetCursorPos(x,y); time.sleep(.2); u.mouse_event(2,0,0,0,0); time.sleep(.05); u.mouse_event(4,0,0,0,0)
def keys(*ks):
    for k in ks: u.keybd_event(k,u.MapVirtualKeyW(k,0),0,0)
    for k in reversed(ks): u.keybd_event(k,u.MapVirtualKeyW(k,0),2,0)
def shot(name):
    subprocess.run(["powershell","-c",f"Add-Type -A System.Windows.Forms,System.Drawing;$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object Drawing.Bitmap $b.Width,$b.Height;[Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size);$i.Save('shots/{name}.png')"])
os.makedirs("shots",exist_ok=True)
P=os.environ["ProgramFiles"]; X=os.environ["ProgramFiles(x86)"]
B={"chrome":P+r"\Google\Chrome\Application\chrome.exe","edge":X+r"\Microsoft\Edge\Application\msedge.exe","firefox":P+r"\Mozilla Firefox\firefox.exe"}
print("screen",u.GetSystemMetrics(0),u.GetSystemMetrics(1))
for name,mode in (("chrome","video"),("chrome","doc"),("edge","video"),("firefox","video")):
    print("=====",name,mode,flush=True)
    prof=tempfile.mkdtemp()
    url="http://127.0.0.1:8138/?"+mode
    if name=="firefox":
        open(prof+"/user.js","w").write('user_pref("browser.aboutwelcome.enabled",false);user_pref("datareporting.policy.dataSubmissionEnabled",false);user_pref("browser.shell.checkDefaultBrowser",false);user_pref("termsofuse.bypassNotification",true);')
        args=[B[name],"-no-remote","-profile",prof,"-width","900","-height","600",url]
    else: args=[B[name],"--user-data-dir="+prof,"--no-first-run","--no-default-browser-check","--window-size=900,600","--window-position=0,0",url]
    before=set(wins()); p=subprocess.Popen(args); time.sleep(15)
    main=[h for h in wins() if h not in before and u.IsWindowVisible(h) and txt(u.GetWindowTextW,h)]
    for h in main: print("main",info(h))
    if not main: shot(name+"-none"); continue
    x,y,W,Hh=rect(main[0]); click(x+W//2,y+Hh//2); time.sleep(2)
    if name=="firefox": keys(0x11,0x10,0xDD); time.sleep(3)
    shot(f"{name}-{mode}-1")
    new=[h for h in wins() if h not in before and h not in main and u.IsWindowVisible(h)]
    for h in new: print("new ",info(h))
    pip=next((h for h in new if u.GetWindowLongW(h,-20)&8),None)
    if not pip: subprocess.run(["taskkill","/f","/t","/pid",str(p.pid)]); continue
    sw,sh=u.GetSystemMetrics(0),u.GetSystemMetrics(1)
    for flags,label in ((0x10,"plain"),(0x410,"nosendchanging")):
        for r in ((10,10,300,169),(0,0,sw,sw*9//16),(20,30,200,112),(0,0,960,680)):
            ok=u.SetWindowPos(pip,H_(-1),*r,flags); time.sleep(1); print(label,"asked",r,"ok",ok,"got",rect(pip),"frame",frame(pip),flush=True)
        shot(f"{name}-{mode}-{label}")
    u.SetWindowPos(pip,H_(-1),100,100,480,270,0x410); time.sleep(1)
    for noact in (0,1):
        u.SetForegroundWindow(main[0]) ; click(5+x+W//2, rect(main[0])[1]+rect(main[0])[3]-20); time.sleep(1)
        if noact: print("setlong",u.SetWindowLongW(pip,-20,u.GetWindowLongW(pip,-20)|0x08000000),c.get_last_error())
        fg=u.GetForegroundWindow(); click(340,235); time.sleep(1)
        print("noact",noact,"before",hex(fg or 0),"after",hex(u.GetForegroundWindow() or 0),"pip",hex(pip),info(pip),flush=True)
        shot(f"{name}-{mode}-click{noact}")
    subprocess.run(["taskkill","/f","/t","/pid",str(p.pid)],stdout=subprocess.DEVNULL); time.sleep(3)
