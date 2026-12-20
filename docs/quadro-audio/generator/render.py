"""Rebuild the mono QUADRO menu sound bank from oscillators and filtered noise."""
from pathlib import Path
import wave
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'ui'
OUT.mkdir(exist_ok=True)
RATE = 48000
PI = np.pi
TAU = 2 * PI
db = lambda x: 20 * np.log10(max(x,1e-10))
pitch = lambda n: 440 * 2**((n-69)/12)
totals = {}

def pcm(x):
    return np.rint(x * 32767).astype('<i2').tobytes()

def start(label,ms):
    global name,rng,t,y
    name = label
    rng = np.random.default_rng(int.from_bytes(label.encode(), 'little') + 1397)
    t = np.arange(round(ms * RATE / 1000)) / RATE
    y = np.zeros_like(t)

def env(x,a,r):
    return (x>=0)*(1-np.exp(-np.maximum(x,0)*1000/a))*np.exp(-np.maximum(x,0)*1000/r)

def resonator(at,f,g,a,d,bend=0,tm=6,phase=0,flutter=0):
    x=t-at/1000
    ph=TAU*f*(x+bend*tm/1000*(1-np.exp(-np.maximum(0,x)*1000/tm)))
    y[:] += g * env(x,a,d) * np.sin(ph + phase + flutter*np.sin(2.013*ph)*np.exp(-np.maximum(x,0)*92))

def hiss(at,low,high,g,a,d):
    shaped = sosfilt(butter(3, [low,high], btype='bandpass', fs=RATE, output='sos'), rng.normal(size=t.size))
    y[:] += shaped * env(t-at/1000,a,d) * (g/np.std(shaped))

def key(at,tune=1,g=1):
    # spring, keycap, rubber stop
    hiss(at,1200*tune,5300*tune,.21*g,.14,1.15)
    for freq,amp,dec in [(1854,.33,1.3),(1100,.40,2.4),(630,.29,5),(370,.41,6.3)]:
        resonator(at+.35,freq*tune,g*amp,.24,dec,.27,2)
    hiss(at+1.15,320,1240,.14*g,.2,2.75)
    resonator(at+1.2,202*tune,.33*g,.75,7.5,.41,2)
    hiss(at+6.6,1160*tune,3820*tune,.08*g,.2,.9)
    resonator(at+6.6,812*tune,.11*g,.17,2.3,.24,1.2)

def pip(at,n,g=1,d=24,bend=.027,a=1.6):
    f = pitch(n)
    resonator(at,f,g,a,d,bend,5,flutter=.11)
    resonator(at,2.001*f,g*.22,a*.8,d*.5,bend,4)
    resonator(at,3.012*f,g*.091,a*.5,d*.31,bend,3.2)
    resonator(at,1.004*f,g*.23,2*a,d*1.35,-.3*bend,8,.28)
    hiss(at,2650,6170,.022*g,a*.32,d*.28)

def tick(at,v=1,g=1):
    hiss(at,1180*v,4250*v,.22*g,.25,2.7)
    resonator(at,1200*v,.44*g,.31,4.7,.32,1.8)
    resonator(at,566*v,.35*g,.44,5.1,.21,2.3)
    resonator(at,361*v,.30*g,.66,6.2,.35,1.5)

def air(at,g,reverse=False,tail=19):
    for i,fr in enumerate([580,924,1300,2020,2890] if not reverse else [2890,2020,1300,924,580]):
        hiss(at+5*i,.69*fr,fr*1.47,g/(2.3+.3*i),4,tail)
    resonator(at,380 if reverse else 860,g*.48,4,tail,1.3 if reverse else -.58,21)

def write(peak):
    # Short reflections, with a different scale for the tiniest transients.
    raw=y.copy()
    for gap,weight in [(4.3,.071),(7.7,-.052),(11.3,.042),(17.9,.053),(26.1,-.037),(39.2,.031),(61.4,-.014),(80.9,.008)]:
        gap=round(min(.001*gap, .001*gap*t[-1]/.18)*RATE)
        y[gap:]+=raw[:-gap]*weight
    z=sosfilt(butter(2,115, btype='highpass',fs=RATE,output='sos'),y)
    z=sosfilt(butter(2,9800,btype='lowpass',fs=RATE,output='sos'),z)
    z=np.tanh(z*.86/np.max(np.abs(z)))
    z*=np.sin(PI/2*np.minimum(1,t/.00035))**2
    z=sosfilt(butter(2,80,btype='highpass',fs=RATE,output='sos'),z)
    z*=np.sin(PI/2*np.minimum(1,(t[-1]-t)/min(.052,.23*t[-1])))**2
    z*=10**(peak/20)/np.max(np.abs(z))
    with wave.open(str(OUT/f'{name}.wav'),'wb') as w:
        w.setparams((1,2,RATE,len(z),'NONE','not compressed'))
        w.writeframes(pcm(z))
    totals[name]=z

start('hover',46)
tick(0,1.47,.56)
resonator(.2,1200,.31,1.1,6.8,-.25,4)
write(-17)

start('click',84)
key(0,.94,1)
key(14,1.16,.41)
pip(1.7,80,.23,11,-.044,.92)
write(-9.8)

start('open',188)
key(0,.92,.78)
air(0,.17)
pip(4,68,.44,21,-.062)
pip(35,73,.57,31,-.02)
write(-10.1)

start('back',164)
key(0,.82,.97)
air(0,.15,True)
pip(3,73,.42,17,.06)
pip(31,68,.50,26,.017)
write(-10.5)

start('on',122)
tick(0,1.05,.75)
key(11,1.27,.61)
pip(13,80,.64,20,-.26,1.1)
write(-10.1)

start('off',117)
tick(0,1.17,.77)
key(12,.87,.85)
pip(13,73,.5,17,.29,1.1)
write(-10.2)

start('step',39)
tick(0,.87,.84)
hiss(1.25,640,2400,.12,.17,1.42)
resonator(.41,516,.21,.69,4.3,.12,3)
write(-15.8)

start('confirm',274)
key(0,1,.75)
pip(1,73,.46,28)
pip(48,80,.49,32)
pip(92,85,.35,38,-.025)
pip(92,73,.22,31)
write(-9.1)

start('error',224)
# Double muted low knock with a short detuned partial.
for at,v in [(0,1),(82,.87)]:
    key(at,.84*v,.65)
    resonator(at+1,254*v,.5,1.4,22,.22,7,flutter=.68)
    resonator(at+1,492*v,.2,1.47,19,.14,7)
    hiss(at+1,640,1760,.094,.72,12)
write(-9.6)

start('launch',442)
key(0,.86,.93)
pip(2,61,.64,42)
pip(49,68,.47,38)
pip(90,73,.46,44)
pip(129,80,.42,56)
air(35,.19,tail=55)
for i,f in enumerate([235,355,469]):
    resonator(1+i*3,f,.23/(1+i*.36),8,71,-.68,86,flutter=.24)
hiss(63,1950,4800,.04,21,41)
resonator(111,145,.42,3.3,36,.86,13)
write(-8.2)

start('pause',178)
key(0,.88,.86)
air(0,.18,True,18)
pip(4,68,.44,22,.14)
pip(43,61,.53,29,.07)
write(-10.6)

start('resume',195)
tick(0,1.05,1)
air(2,.16,tail=24)
pip(3,61,.55,23,-.14)
pip(38,68,.49,30,-.07)
write(-10)

# Preview leaves relative dynamics untouched. Each group follows a menu action.
order=['hover','click','open','back','on','off','step','confirm','error','launch','pause','resume']
assert set(order)==set(totals)
out=[]
for k in order:
    with wave.open(str(OUT/f'{k}.wav'),'rb') as w:
        assert w.getparams()[:3]==(1,2,RATE)
        x=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').astype('float64') / 32768
    assert np.max(np.abs(totals[k]-x))<.00005 and x[0]==x[-1]==0
    peak = db(np.abs(x).max())
    truepeak = db(np.abs(resample_poly(x,4,1)).max())
    rms = db(np.std(x))
    assert truepeak < -6 and np.abs(x.mean()) < 1e-4
    print(f'{k:<8} {len(x)/RATE*1000:3.0f} ms  peak {peak:5.1f} dBFS   TP {truepeak:5.1f} dBTP    RMS {rms:5.1f} dBFS')
    out.append(x)
lead=int(.22*RATE)
gap=.79
buf=np.zeros(lead+round((len(order)-1)*gap*RATE)+len(out[-1])+round(.35*RATE))
for i,x in enumerate(out):
    start=lead+round(i*gap*RATE)
    buf[start:start+len(x)]+=x
subprocess.run(['ffmpeg','-y','-loglevel','error','-f','s16le','-ar',str(RATE),'-ac','1','-i','pipe:0',
  '-c:a','libmp3lame','-b:a','192k','-metadata','title=Interface • Sound check','-metadata','artist=QUADRO.TEAM SIM',
  '-metadata','comment=', '-metadata','description='+' / '.join(order),str(ROOT/'QUADRO-UI-Sounds.mp3')],
    input=pcm(buf*10**(.25)),check=True)
