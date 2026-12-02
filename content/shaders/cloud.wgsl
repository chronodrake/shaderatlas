fn noiseSlice(local:vec2f,depth:i32)->f32 {
 let z=depth & 31;
 let corner=vec2f(f32(z & 7),f32(z >> 3))*34.0;
 return textureSampleLevel(atlasNoise,atlasSampler,(corner+local+1.5)/vec2f(272,136),0).r;
}
fn noise3(p:vec3f)->f32 {
 let cell=vec3i(floor(p));let f=fract(p);let u=f*f*(3-2*f);
 let local=vec2f(cell.xy & vec2i(31))+u.xy;
 return mix(noiseSlice(local,cell.z),noiseSlice(local,cell.z+1),u.z);
}
fn fbm3(point:vec3f,count:i32)->f32 {
 let rotate=mat3x3f(vec3f(.8,.6,0),vec3f(-.48,.64,.6),vec3f(.36,-.48,.8));
 var p=point;var sum=0.0;var weight=.53;
 for(var octave=0;octave<count;octave++){sum+=noise3(p)*weight;p=rotate*p*2.03+vec3f(3.1,9.7,4.4);weight*=.48;}
 return sum;
}
fn density(point:vec3f,octaves:i32)->f32 {
 let bottom=atlas.uHeight.x*2.0-.08;
 let y=(point.y-bottom)/1.08;
 let envelope=smoothstep(0,.28,y)*(1-smoothstep(.56,1,y));
 if(envelope<.001||atlas.uCoverage.x<.001){return 0;}
 let wind=atlas.uWind.xy*atlas.frameInfo.z*2.5;
 let p=(point+vec3f(wind.x,0,wind.y))*vec3f(.68,1.48,.69)+vec3f(1.5,3.7,0);
 let cutoff=mix(.72,.19,atlas.uCoverage.x);
 return max(0,fbm3(p,octaves)+select(.054,0.0,octaves==4)-cutoff)*envelope*atlas.uDensity.x*13.5;
}
fn lightMarch(p:vec3f,sun:vec3f,n:i32)->f32 {
 var optical=0.0;
 for(var i=0;i<8;i++){if(i>=n){break;} optical+=density(p+sun*(f32(i)+.8)*.31,2)*.38;}
 return exp(-optical);
}
fn shade(uv:vec2f)->vec4f {
 let screen=(vec2f(uv.x,1-uv.y)*2-1)*vec2f(atlas.frameInfo.x/atlas.frameInfo.y,1);
 let eye=vec3f(0,0,-3.3);
 let dir=normalize(vec3f(screen.x*.76,screen.y*.58+.15,1));
 let sun=normalize(atlas.uSunDir.xyz+vec3f(.0001,.0002,.0003));
 let glow=pow(max(dot(dir,sun),0),12);
 let sunDisk=smoothstep(.9975,.9996,dot(dir,sun));
 let horizon=exp(-abs(dir.y)*4.0);
 let sky=mix(vec3f(.087,.26,.49),vec3f(.76,.49,.30),horizon)+vec3f(1,.49,.19)*(glow*.29+sunDisk*1.9);
 var total=vec3f(0);var transmission=1.0;
 let bottom=atlas.uHeight.x*2.0-.08;
 let t0=max(0,bottom/max(.0001,dir.y));
 let t1=min(32.0,(bottom+1.08)/max(.0001,dir.y));
 let stepCount=i32(clamp(atlas.uSteps.x*mix(.60,1,atlas.drawInfo.z),16,96));
 let lightCount=i32(clamp(atlas.uLightSteps.x*mix(.72,1,atlas.drawInfo.z),3,8));
 let dt=(t1-t0)/f32(stepCount);
 var fromSun=1.0;var nextLight=0;
 if(dir.y>0&&dt>0){
  for(var i=0;i<96;i++){
   if(i>=stepCount||transmission<.012){break;}
   let t=t0+(f32(i)+.52)*dt;
   let p=eye+dir*t;let sigma=density(p,4);
   if(sigma>.003){
    if(i>=nextLight){fromSun=lightMarch(p,sun,lightCount);nextLight=i+4;}
    let absorbed=1-exp(-sigma*dt);
    let clouds=vec3f(.17,.23,.32)+vec3f(.95,.57,.30)*fromSun*(.47+glow*.80);
    let haze=1-exp(-t*.039);
    total+=transmission*absorbed*mix(clouds,sky,haze);
    transmission*=1-absorbed;
   }
  }
 }
 let linear=(total+transmission*sky)*atlas.uExposure.x;
 let rgb=pow(1-exp(-linear*1.45),vec3f(.86));
 return vec4f(rgb,1);
}
