import { TorusGeometry, OctahedronGeometry } from 'three'
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'
import { components } from './accessories.mjs'

const { cos, sin, PI } = Math

export function ornaments({g, attach, outfit}) {
  const joint = name => g.skins[0].joints.findIndex(i=>g.nodes[i].name==='mixamorig:'+name)
  const { part, oval, tube, finish } = components(attach,joint)
  const { style,trim,accent }=outfit
  const gold='#ffca57', pearl='#fcf2dc'
  const arc = (x,y,z,h) => Array.from({length:33},(_,i)=>{
    const a=PI*(i/32-0.5)
    return [x*sin(a),y+h*cos(a),z+11*cos(a)]
  })
  function bow(x,y,z,hex,size,facing=1) {
    for (const s of [-1,1]) {
      oval(hex,x+s*size*0.82,y+size*0.21,z,size*0.94,size*0.68,size*0.35)
      tube(hex,size*0.23,[[x,y,z],[x+s*0.46*size,y-size*0.63,z+1],[x+s*0.82*size,y-size*1.22,z]])
    }
    oval(pearl,x,y,z+facing*size*0.22,size*0.42,size*0.42,size*0.42)
  }
  if (style==='heart') {
    for (const s of [-1,1]) {
      bow(s*86,1654,54,accent,15)
      oval(accent,s*73,1515,25,5,6,5)
    }
    finish('Satin bows','Head')
  } else if (style==='frost') {
    for (const s of [-1,1]) bow(s*69,1269,-133,'#a82744',11,-1)
    finish('Braid ribbons','Spine2')
  } else if (style==='sun') {
    for (const s of [-1,1]) {
      part(new TorusGeometry(20,3.2,9,36).rotateY(s*0.6).translate(80*s,1496,33),gold)
      oval(gold,s*77,1516,27,6,6,6)
    }
    finish('Gold earrings','Head')
  } else if (style==='denim') {
    for (const s of [-1,1]) {
      oval(pearl,74*s,1519,24,3.6,3.6,3.6)
      part(new OctahedronGeometry(8).scale(1,1.63,1).translate(75*s,1505,24),accent)
    }
    for (const dy of [0,7]) tube('#bc407b',2.6,[[54,1611+dy,96],[74,1609+dy,81],[86,1605+dy,62]])
    finish('Clips and drops','Head')
  } else if (style==='dots') {
    for (let k=-2;k<=2;k++) tube(trim,4.7,arc(108,1554,30+k*6,131))
    bow(77,1661,84,trim,23)
    finish('Hair band','Head')
    bow(0,1020,136,trim,23)
    finish('Waist bow','Spine')
  } else if (style==='alpine') {
    // The folded brim clears both the parting and the side locks.
    part(new ParametricGeometry((u,v,p)=>{
      const a=u*2*PI, t=v*PI/2
      const r=sin(t)+0.004*cos(66*a)
      p.set(113*r*sin(a)-32*cos(t),1610+122*cos(t),9+133*r*cos(a)-48*cos(t))
    },144,21),trim)
    part(new ParametricGeometry((u,v,p)=>{
      const a=u*2*PI, r=1+0.014*cos(60*a)+0.045*sin(PI*v)
      p.set(114*r*sin(a),1597+v*38+14*cos(a),8+135*r*cos(a))
    },144,9),'#d7491f')
    oval(accent,-37,1741,-44,32,30,32)
    finish('Knit hat','Head')
  }
}
