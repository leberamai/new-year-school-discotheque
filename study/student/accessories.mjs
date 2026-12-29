import { CatmullRomCurve3, Color, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { ParametricGeometry } from 'three/addons/geometries/ParametricGeometry.js'

const { sin, cos, PI, abs } = Math
const tau = 2*PI
// Group coloured components by bone. All measurements are in bind-pose mm.
export function components(attach, joint) {
  const empty = () => ({ positions: [], normals: [], indices: [], colors: [] })
  let mesh = empty()
  function part(geometry, hex) {
    const offset = mesh.positions.length / 3, color = new Color(hex)
    const { position, normal } = geometry.attributes
    for (let i=0; i<position.count; i++) {
      mesh.positions.push(position.getX(i)/1000,position.getY(i)/1000,position.getZ(i)/1000)
      mesh.normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      mesh.colors.push(color.r,color.g,color.b)
    }
    if (geometry.index) {
      for (const i of geometry.index.array) mesh.indices.push(i+offset)
    } else {
      for (let i=0; i<position.count; i++) mesh.indices.push(i+offset)
    }
  }
  function oval(hex,x,y,z,rx,ry,rz) {
    part(new SphereGeometry(1,32,20).scale(rx,ry,rz).translate(x,y,z),hex)
  }
  function tube(hex,r,path) {
    const curve = new CatmullRomCurve3(path.map(p=>new Vector3(...p)))
    part(new TubeGeometry(curve,40,r,10),hex)
  }
  function finish(name,bone) {
    attach(name,mesh,{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:0.78}},joint(bone))
    mesh = empty()
  }
  return { part, oval, tube, finish }
}

export function accessories(attach, joint, style) {
  const { part, oval, tube, finish } = components(attach,joint)
  const navy='#182742', gold='#ffc339', charcoal='#22202a', orange='#ff7627'
  if (style==='hoodie') {
    // Folded hood gathers around the neck and hangs over the shoulder blades.
    part(new ParametricGeometry((u,v,p)=>{
      const a=u*tau,b=v*tau,back=0.5-0.5*cos(a)
      const r=97+33*sin(b)+25*back+6*sin(5*a)
      p.set(r*sin(a),1458+42*cos(b)+22*back-54*back**5-32*cos(a),r*cos(a)-10-12*back)
    },72,20),'#ef8b09')
    oval('#ee8f0a',0,1383,-119,125,98,55)
    for (const s of [-1,1]) {
      const y=1235+18*s
      tube('#fff1cf',4,[[s*47,1455,94],[s*46,1414,142],[s*42,1366,163],[s*54,1297,177],[s*51,y,181]])
      tube(navy,5,[[s*51,y+14,181],[s*51,y,181],[s*51,y-6,181]])
    }
    finish('Hood and cords','Spine2')
    // Tilt the peak to the wearer's right.
    const hat=(x,y,z)=>[x*0.9-z*0.436, y, 18+x*0.436+z*0.9]
    const crown=(a,t)=>hat(102*sin(a)*sin(t),1662+103*cos(t),117*cos(a)*sin(t))
    part(new ParametricGeometry((u,v,p)=>p.set(...crown(tau*u,1.78*v)),64,24),navy)
    part(new ParametricGeometry((u,v,p)=>{
      const x=(u-0.5)*202
      p.set(...hat(x,1660-10*(x/101)**2-6*v,10+v*(188-51*(x/101)**2)))
    },40,8),navy)
    tube(gold,2.5,Array.from({length:31},(_,i)=>{
      const t=i/15-1
      return hat(101*t,1654-10*t*t,198-51*t*t)
    }))
    for(let j=0;j<6;j++) tube('#394668',1.2,Array.from({length:12},(_,i)=>crown(tau*(j+0.5)/6,i*0.15)))
    oval(gold,0,1765,18,9,5,9)
    tube(gold,5,[hat(-24,1700,112),hat(0,1688,118),hat(24,1700,112)])
    finish('Baseball cap','Head')
  } else if (style==='field') {
    const band=Array.from({length:31},(_,i)=>{
      const a=(i-15)*PI/30
      return [124*sin(a),1617+167*cos(a),16]
    })
    for(const z of [-9,0,9]) tube(charcoal,8,band.map(([x,y])=>[x,y,z+16]))
    for (const s of [-1,1]) {
      oval(charcoal,s*109,1606,18,24,61,52)
      oval(orange,s*128,1606,18,16,50,43)
      oval('#393842',s*137,1606,18,13,42,36)
      oval(orange,s*149,1606,18,3,18,16)
    }
    finish('Stereo headphones','Head')
  } else if (style==='track') {
    part(new ParametricGeometry((u,v,p)=>{
      const a=u*tau
      p.set((104-22*v)*sin(a),1455+v*48-14*cos(a),(119-24*v)*cos(a))
    },64,8),'#122944')
    finish('Stand collar','Spine2')
  }
}
