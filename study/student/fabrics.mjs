import { png } from './textures.mjs'
const { abs, round, floor, hypot, min, max, cos, atan2, PI } = Math
const repeat = (x,n) => abs(x-round(x/n)*n)
const shade = (rgb,k) => rgb.map(c => min(255,c*k))
const white = [255,248,224]
const heart = [
  '011100', '111110','111111','111111','111110','111100','111000','110000','100000'
]
function flake(x,y) {
  const r=hypot(x,y)
  const a=repeat(atan2(y,x),PI/3)
  const u=r*cos(a), v=r*Math.sin(a)
  return u<30 && (v<2.2 || abs(u-v-16)<2 && v<8 || abs(u-v-9)<1.7 && v<6)
}

// On the blouse x starts at the centre seam, mirrored on the other side.
// The sleeve UVs run down from the shoulder, the skirt UVs up from the hem.
export function fabric(style,{ main,trim,accent,skirt },part) {
  const skirtPanel=part==='skirt', sleeve=part==='sleeves', front=part==='front'
  const width=skirtPanel?400:260, height=skirtPanel?340:460
  function paint(x,y) {
    if (style==='heart') {
      if (sleeve) return y<142 ? main : repeat(y,50)<12 ? trim : accent
      if (front) {
        const col=floor(x/14), row=floor((214-y)/13)
        if (heart[row]?.[col]==='1') {
          if (row===2 && col===3 || row===3 && col===4) return white
          return row>6 ? [241,49,111] : accent
        }
        if (heart[row-1]?.[col]==='1') return trim
        if (abs(x-107)+abs(y-143)<12 || abs(x-91)+abs(y-104)<6) return white
      }
      return y<21 ? trim : main
    }
    if (style==='frost') {
      if (skirtPanel) {
        const band=abs(y-29)
        if (band<4 || abs(band-12)<1.8) return accent
        return shade(skirt,0.76+y/1300+0.085*cos(2*PI*x/40))
      }
      const v=sleeve ? y-277 : y-148
      if (abs(v)<39) return flake(repeat(x,76),v) ? accent : trim
      if (abs(v)<43 || abs(abs(v)-57)<2) return accent
      if (abs(v)<54) return abs(v)-44>repeat(x,20) ? trim : main
      return repeat(x,24)+repeat(y,28)<3 ? accent : main
    }
    if (style==='sun') {
      if (skirtPanel) {
        const a=repeat(x,80)/40, b=repeat(y,112)/56
        if (y<12) return trim
        if (abs(a-b)<0.085) return accent
        if (a+b<0.62) return a+b<0.29?main:trim
        if (a+b>1.41) return a+b>1.68?accent:[133,40,55]
        return skirt
      }
      if (sleeve) return abs(y-353)<19 ? trim : main
      const d=y-204-0.56*x
      if (abs(d)<6 || abs(d-29)<5) return trim
      if (d<0) return main
      return abs(d-15)+repeat(x,24)<9 ? accent : shade(main,0.88)
    }
    if (style==='denim') {
      if (sleeve) return y>300 && y<369 ?
        (floor(y/16)+floor(x/16))%2 ? accent : trim : trim
      const k=0.9+0.1*cos((x-y)*2.8)
      if (front) {
        const d=x-53+max(0,y-192)*0.15
        if (d<0) {
          const r=hypot(x,y-142)
          if (r<43 && (abs(r-36)<4 || abs(x-12)<4 && abs(y-151)<6 ||
              abs(hypot(x,y-139)-19)<3 && y<137)) return accent
          return trim
        }
        if (d<19) return hypot(d-9,repeat(y-18,54))<5 ? accent : d<2 || d>17 ? [152,196,203] : shade(main,0.65)
        const pocket=max(abs(x-111)-32,y-195,121-y+abs(x-111)*0.38)
        if (pocket<2) return pocket>0 || abs(y-174)<1.8 ? accent : shade(main,0.8)
      }
      return shade(main,k)
    }
    if (style==='dots') {
      if (skirtPanel && (y<17 || abs(y-31)<3)) return trim
      if (!skirtPanel && !sleeve && y>239+0.23*x) return accent
      const row=floor(y/40)
      const d=hypot(repeat(x+20*(row%2),40),y%40-20)
      return d<6 ? accent : skirtPanel?shade(skirt,0.81+y*0.00074):main
    }
    if (style==='alpine') {
      if (sleeve) return y<142 ? trim : abs(y-298)<9 || abs(y-328)<7 ? accent : main
      if (y>211) return trim
      if (y<40) return main
      const ridge=max(178-abs(x-64)*0.99,144-abs(x-138)*0.87,127-abs(x)*0.88)
      if (y<ridge) return y>ridge-27+repeat(x,27) ? white : main
      return hypot(x,y-151)<29 ? trim : accent
    }
    throw Error('Unknown fabric '+style)
  }
  return png(768,768,(i,j)=>{
    const rgb=paint(i*width/768,j*height/768)
    const k=(i+j)%3===0 ? 0.94 : 1
    return [rgb[0]*k,rgb[1]*k,rgb[2]*k,255]
  })
}
