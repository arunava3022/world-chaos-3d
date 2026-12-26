import * as T from 'three';
import { landmarks, ll, EARTH } from './geography.js';

// Exaggerated scale for the regional flight camera.
export function monuments(scene,r,previous){
  if(previous){
    scene.remove(previous);
    previous.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  }
  const root=new T.Group();
  scene.add(root);
  for(const [name,id,lon,lat] of landmarks){
    const p=ll(lon,lat).applyQuaternion(r.geo.planet.meshes[id].quaternion);
    const angle=p.angleTo(r.site.point);
    if(angle>0.5) continue;
    const scale=EARTH*(angle ? angle/Math.sin(angle) : 1);
    const x=p.dot(r.frame.east)*scale,z=-p.dot(r.frame.north)*scale;
    if(x<r.x || x>r.x+r.size || z<r.z || z>r.z+r.size) continue;
    const base=new T.Group();
    base.position.set(x,Math.max(0,r.get(x,z)),z);
    root.add(base);
    const stone=0xd7c9ae, iron=0x835d45;
    function part(geometry,x,y,z,color=stone){
      const m=new T.Mesh(geometry,new T.MeshLambertMaterial({color,flatShading:true}));
      m.position.set(x,y,z);
      base.add(m);
      return m;
    }
    const box=(x,y,z,w,h,d,c)=>part(new T.BoxGeometry(w,h,d),x,y,z,c);
    box(0,-.6,0,3,1.4,3,0x90785c);
    if(name==='Giza pyramids'){
      for(let i=0;i<3;i++){
        const h=3-i*.65;
        box(i*4,-.9,i,4,2,4,0xbd955e);
        part(new T.ConeGeometry(h*.95,h,4),i*4,.1+h/2,i,0xe2b774).rotation.y=.785;
      }
    }else if(name==='Christ the Redeemer'){
      box(0,.6,0,1.4,1.2,1.4);
      part(new T.CylinderGeometry(.42,.82,3,10),0,2.7,0);
      box(0,3.96,0,4.6,.42,.6);
      part(new T.SphereGeometry(.4,12,10),0,4.6,0);
    }else if(name==='Eiffel Tower'){
      for(const a of [-1,1]) for(const b of [-1,1]){
        const leg=box(a*.73,1.55,b*.73,.28,3.35,.28,iron);
        leg.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-a,3,-b).normalize());
      }
      box(0,1.6,0,2,.22,2,iron);
      box(0,3,0,1.25,.2,1.25,iron);
      part(new T.CylinderGeometry(.07,.42,3,4),0,4.5,0,iron);
    }else if(name==='Taj Mahal'){
      box(0,.85,0,2,1.6,2,0xfff6ed);
      part(new T.SphereGeometry(.89,20,16),0,1.85,0,0xfff6ed);
      for(const a of [-1,1]) for(const b of [-1,1])
        part(new T.CylinderGeometry(.09,.15,2.25,10),a*1.35,1.2,b*1.35);
      part(new T.ConeGeometry(.19,.6,10),0,2.9,0,0xb59948);
    }else{
      for(let i=0;i<5;i++) box(0,i+.5,0,2-i*.37,1,1.8-i*.32,0xb4b9bc);
      box(0,5.6,0,.09,1.4,.09);
    }
  }
  return root;
}
