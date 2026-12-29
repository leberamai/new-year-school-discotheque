// Coordinates are millimetres on the flat panels, measured up from the hem.
const { abs, min, max, hypot, round, floor, cos, sin, atan2, PI } = Math
const repeat = (x, period) => abs(x - period * round(x / period))
const shade = (rgb, k) => rgb.map(c => min(255, c*k))
const ink = [24,22,32], cream = [254,244,221]
function star(x,y,r) {
  const a = repeat(atan2(x,y), 2*PI/5)
  return hypot(x,y) * cos(a - 1.18) < r * cos(1.18)
}
function zip(x,y,rib) {
  const u = abs(x)
  if (u < 4) return repeat(y + (x>0 ? 2 : 0), 5) < 1.2 ? [194,191,178] : ink
  if (u < 10) return rib
}
const skull = [
  '0001111111000','0011111111100','0111111111110','1111111111111',
  '1111111111111','1100011100011','1000001000001','1100011100011',
  '0111110111110','0011100011100','0001111111000','0001010101000',
]
function number(x,y) {
  const a = abs(x+42), b = x-42
  if (a<33 && abs(y)<57)
    return abs(y)>39 || abs(y)<9 || (y>0 ? x+42 : -x-42)>14
  return abs(y)<57 && (abs(b-15)<9 || abs(y+13)<8 && abs(b)<33 ||
    y>-13 && abs(b+21-0.32*y)<10)
}

export const prints = {
  formal({body,rib,sleeves,trim}, part,x,y) {
    if (y>300 && abs(x)>206-0.2*(y-300)) return sleeves
    if (['sleeves','cuffs','neck'].includes(part)) return sleeves
    if (part==='back' || part==='welt') return rib
    const u=abs(x), d=u-(y-246)*0.49
    if (d<0) {
      if (u<24-0.042*(y-246) || y>450 && u<0.38*(y-450)+15)
        return repeat(y-x*0.58,34)<2.7 ? trim : ink
      return d>-6 ? [175,152,148] : sleeves
    }
    if (d<5 || u<2) return rib
    const button=hypot(x-8,repeat(y-23,54))
    if (y<250 && button<7) return button<5 ? trim : ink
    if (abs(u-131)<54 && abs(y-98-0.18*u)<8) return rib
    if (x>76 && x<150 && abs(y-328)<6) return rib
    if (x>76 && x<150 && y>328 && y<352-abs(x-101)*0.57) return cream
    return repeat(x,13)<0.8 ? shade(body,1.24) : body
  },

  hoodie({body,rib,sleeves,trim},part,x,y) {
    if (part==='neck') return sleeves
    if (part==='cuffs'||part.startsWith('welt')) return shade(body,0.84)
    if (part==='sleeves') return abs(y-121)<8 || abs(y-143)<3 ? sleeves : body
    const back=part==='back', u=abs(x)
    if (!back && y<177) {
      const d=max(u-147,y-163,u+0.61*y-188)
      if (d<4) return d>0 ? rib : d>-9 && y>67 && u>86 ? trim : shade(body,0.94)
    }
    // A tilted ringed planet, repeated at larger scale on the back.
    const k=back?1.34:1, a=(x+0.38*(y-313))/k, b=(y-313-0.38*x)/k
    const r=hypot(a,b), ring=hypot(a,b*4.7)
    if (ring<131 && ring>108 && (b<0 || r>74)) return sleeves
    if (ring<108 && ring>96 && b<0) return trim
    if (r<78) return r<69 && (abs(b-39)<6 || abs(b-21)<3) ? trim : sleeves
    if (star(a-95,b-52,21)||star(a+98,b+48,14)) return trim
    return body
  },

  pixel({body,rib,sleeves,trim},part,x,y) {
    if (part==='sleeves' && y<265) return repeat(y,54)<13 ? rib : sleeves
    if (part==='cuffs'||part==='neck') return rib
    if (part==='front') {
      const a=floor(x/13+6.5), b=floor((386-y)/13)
      if (skull[b]?.[a]==='1') return cream
      if ((b===6 && (a===3 || a===9)) || skull[b-1]?.[a-1]==='1') return trim
      if (abs(y-292)<3 && abs(x)<126) return trim
    }
    if (part==='back' && abs(x)<66 && abs(y-417)<31)
      return (floor((x+66)/11)+floor((y-386)/11))%2 ? trim : rib
    return body
  },

  track({body,rib,sleeves,trim},part,x,y) {
    if (part==='sleeves') {
      const stripe=abs(x-227)
      if (stripe<7 || abs(stripe-18)<5) return sleeves
      return y>250 ? body : y>231 ? trim : rib
    }
    if (part==='neck'||part==='cuffs') return abs(y-14)<3 ? trim : rib
    if (part==='weltFront') return zip(x,y,rib) || rib
    if (part==='welt') return rib
    if (part==='front') {
      const line=zip(x,y,rib)
      if (line) return line
      if (abs(abs(x)-141-(y-109)*0.43)<6 && abs(y-109)<68) return sleeves
      if (hypot(x-107,y-398)<34) return star(x-107,y-398,23) ? trim : sleeves
    }
    const d=y-214-0.4*abs(x)
    return d>48 ? body : d>17 ? sleeves : d>10 ? body : d>0 ? trim : rib
  },

  argyle({body,rib,sleeves,trim},part,x,y) {
    if (y>300 && abs(x)>209-0.2*(y-300)) return sleeves
    if (part==='cuffs' || part==='sleeves') return sleeves
    if (part==='neck') return sleeves
    if (part.startsWith('welt')) return rib
    if (part==='back') return body
    const d=abs(x)-(y-315)*0.64
    if (d<0) return hypot(x,repeat(y-349,56))<5 ? rib : sleeves
    if (d<19) return d>7 && d<11 ? trim : rib
    const a=repeat(x,155)/77.5, b=repeat(y-219,216)/108
    if (abs(a-b)<0.024 && repeat(y,5)>0.8) return trim
    return a+b<0.5 ? [156,157,219] : a+b>1.5 ? rib : body
  },

  field({body,rib,sleeves,trim},part,x,y) {
    if (part==='neck') return ink
    if (part==='cuffs') return rib
    if (part==='sleeves' && abs(y-277)<46 && abs(x-223)<42)
      return abs(y-277)<38 && abs(x-223)<34 ? (star(x-223,y-277,31)?trim:rib) : sleeves
    if (part!=='front' && part!=='weltFront') return body
    const u=abs(x), h=part==='front'?y:y-49, d=u-87+max(0,h-360)*0.4
    if (d<0) {
      const r=hypot(x,h-303)
      if (r<19) return r<5 ? ink : trim
      if (r<69) return repeat(r,8)<1.8 ? sleeves : ink
      return ink
    }
    if (d<14) return d<5 || d>11 ? rib : trim
    const pocket=max(abs(u-151)-42,abs(y-327)-53)
    if (pocket<3) return pocket>0 || abs(y-354+abs(u-151)*0.25)<2 ? rib :
      hypot(u-151,y-363)<5 ? trim : shade(body,0.88)
    return body
  },

  hockey({body,rib,sleeves,trim},part,x,y) {
    if (part==='neck'||part==='cuffs'||part.startsWith('welt')) return sleeves
    const arm=part==='sleeves'
    const d=abs(y-(arm?165:76))
    if (d<55) return d<22 ? sleeves : d<32 ? body : rib
    if (arm) return y>299 ? sleeves : body
    if (y>466-0.29*abs(x)) return sleeves
    if (part==='back') return number(-x*0.59,(y-298)*0.59) ? rib : body
    const u=abs(x), r=hypot(x,y-290)
    if (r<89) return r>83 || r<72 ? (star(x,y-290,62)?trim:rib) : body
    if (u<162 && u>69 && abs(y-277-0.32*(u-89))<31)
      return repeat(y-0.32*u,24)<8 ? sleeves : body
    return body
  },
}
