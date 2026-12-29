import { CatmullRomCurve3, Vector3 } from 'three'
const { PI, sin, cos, abs, max, min } = Math
const tau = PI*2
const V = (x,y,z) => new Vector3(x,y,z)
const clamp = x => max(0,min(1,x))

// Work in the shared scalp template, before fitting to the smaller head.
export function cut({ scalp, outward, edge, ribbon, random, style, volume, sweep, fringe }) {
  function point(a,t,h) {
    const p = scalp(a,t)
    return p.addScaledVector(outward(p), h*volume)
  }
  function lock(points,w,shade,steps=12) {
    const path = new CatmullRomCurve3(points)
    ribbon(v=>path.getPoint(clamp(v)), w, shade, steps)
  }
  // Underlayer, including the temples and the nape.
  for (let i=0; i<480; i++) {
    const a = tau*random(), length = edge(a)+random()*0.1
    const lift = 7+random()*10
    ribbon(t=>point(a+sweep*(1-t)*0.24,length*t,lift*sin(t*2.86)),
      7+random()*11,0.55+0.42*random(),8)
  }
  if (style==='coils') {
    // Each coil has its own plane tangent to the head and a changing radius.
    for (let i=0; i<950; i++) {
      const a=random()*tau, front=clamp((cos(a)-0.3)*2)
      const t=Math.acos(1-random()*(1-cos(edge(a)-0.14*front)))
      const p=scalp(a,t), n=outward(p)
      const axis=V(cos(a),0,-sin(a)), other=axis.clone().cross(n).normalize()
      const phase=tau*random(), angle=(1.2+0.6*random())*tau
      const rise=(38+37*random()+12*sin(t))*volume, radius=9+12*random()
      const fall=(24+random()*30)*(1-front*fringe)
      ribbon(v=>{
        const turn=angle*v+phase
        return p.clone().addScaledVector(n, rise*sin(2.32*v)+radius*sin(turn))
          .addScaledVector(axis,radius*cos(turn)).addScaledVector(other,fall*v)
      },6+6*random(),0.48+0.51*random(),15)
    }
    return
  }
  if (style==='buns' || style==='braids') {
    const buns = style==='buns'
    for (const sign of [-1,1]) {
      const target = buns ? V(85*sign,1722,0) : V(60*sign,1587,-37)
      const end = target.clone().sub(V(0,1640,18)).normalize()
      for (let i=0; i<235; i++) {
        const a=PI*random()*sign
        const start=V(sin(a)*sin(edge(a)),cos(edge(a)),cos(a)*sin(edge(a)))
        const lift=8+random()*13
        ribbon(v=>{
          const d=start.clone().lerp(end,v).normalize()
          return point(Math.atan2(d.x,d.z),Math.acos(d.y),4+lift*sin(PI*v))
        },6+random()*9,0.54+random()*0.46)
      }
      if (buns) {
        for (let i=0;i<112;i++) {
          const a=tau*random(), r=31+random()*13
          ribbon(v=>{
            const b=v*PI
            return target.clone().add(V(sign*(r*cos(b)*0.96+10),r*sin(b)*sin(a+b)+16,r*sin(b)*cos(a+b)))
          },8+random()*8,0.62+0.37*random())
        }
      } else {
        // Gather just behind each ear and follow the curve of the upper back.
        const path=new CatmullRomCurve3([target,V(66*sign,1550,-62),V(69*sign,1496,-102),
          V(73*sign,1431,-133),V(78*sign,1358,-144),V(75*sign,1307,-137)])
        for (let i=0;i<48;i++) {
          const phase=(i%3)*tau/3, q=tau*random(), r=8*random()
          ribbon(v=>{
            const a=v*PI*7+phase, w=1.1-0.36*v
            const p=path.getPoint(clamp(v))
            p.x+=sign*w*(13*sin(a)+r*cos(q))
            p.z+=w*(8*sin(a*2)+r*sin(q))
            return p
          },10+random()*5,0.6+random()*0.4,44)
        }
        for (let i=0;i<30;i++) {
          lock([V(76*sign,1330,-137),V((71+random()*8)*sign,1304,-137),
            V((61+random()*22)*sign,1255+random()*22,-131+4*cos(i))],7,0.7+0.29*random(),6)
        }
      }
    }
    for (let i=0;i<115;i++) {
      const a=random()*1.96-0.98, s=Math.sign(a)
      const stop=buns?1.19+fringe*0.28+random()*0.08:1.02+abs(a)*0.4
      lock([point(s*0.05,0.23,2), point(a*0.46,0.84,26),
        point(a,stop,13+random()*6)],5+random()*9,0.57+random()*0.43)
    }
    return
  }
  // Short side-swept layers, retro waves, or straight lengths beneath a knit hat.
  const short=style==='pixie', waves=style==='waves'
  for (let i=0;i<535;i++) {
    const a=tau*(i+random())/535-PI, sign=Math.sign(a)
    const shade=0.59+random()*0.41, lift=11+random()*21, width=5+random()*12
    if (abs(a)<0.99) {
      const b=a*sweep
      if (short) {
        lock([point(-sweep*0.98,0.56,0),point(-sweep*0.42,0.51,lift*0.73),
          point(a*0.61-sweep*0.49,0.94,lift+4),point(a,1.31+fringe*0.38*b+random()*0.1,15)],width,shade)
      } else {
        const part=waves?-0.57:0.22
        const d=abs(a-part)
        lock([point(part,0.42,3),point(a*0.35+part*0.65,0.73,lift+9),
          point(a,1.09+0.17*d,lift+7),
          point(a+sign*0.15,1.12+0.52*abs(a)+0.09*random(),12)],width,shade)
      }
    } else if (short) {
      const end=edge(a)+random()*0.15
      lock([point(a-0.91*sweep,0.12,0),point(a-0.49*sweep,0.78,lift),
        point(a,1.29,lift*0.52),point(a+0.21*sign,end,5)],width,shade)
    } else {
      // Sweep the temple locks behind the ears before they reach the neck.
      // Fan the rest across the back instead of splitting over the shoulders.
      const side = (PI-abs(a))/(PI-0.99)
      const p=point(a+sign*0.42*side,1.49,lift+5)
      const length=(waves?251:393)*(0.83+random()*0.24)
      const depth=16*random()-8
      const bottom=(waves?-146:-159)+25*side**3+depth
      const mid=-123+30*side**2+depth
      const x=sign*side*(113+lift*0.39)
      const wave=sign*(waves?9:3)*sin(a*6+lift*0.1)
      const end=1640-length
      const fall=1518-end
      const tips=waves ? [
        V(x+wave*0.6,1518-fall*0.35,(mid+bottom)/2),
        V(x+wave,1518-fall*0.60,bottom-6),
        V(x-wave*0.4,1518-fall*0.84,bottom-2),V(x-wave*1.6,end,bottom+6)
      ] : [
        V(x-wave,1456,(mid+bottom)/2), V(x+wave,1351,bottom),
        V(x+wave*2,end+31,bottom+6), V(x*0.94-3*wave,end,bottom+10)
      ]
      lock([point(a,-0.18,1),point(a,0.69,lift),p,
        V(0.61*p.x+0.39*x+wave,1578,0.49*p.z+0.51*mid),
        V(x-wave,1518,mid),...tips],width,shade,21)
    }
  }
}
